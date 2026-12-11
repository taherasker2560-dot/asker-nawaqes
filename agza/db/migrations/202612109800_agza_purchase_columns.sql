-- 202612109800_agza_purchase_columns — أجزا (2026-12-11): أعمدة فاتورة الشرا الناقصة زي فارما فلاي (البنود 246، 248، 250، 254).
--   1) «أجزاء» (فارما فلاي PurchaseItems.units): الكمية علب + أجزاء. ph.purchase_invoice_lines.packs بقت numeric لحد 6 أرقام عشان العلب
--      والأجزاء يتسجلوا بالظبط (جزء من علبة 3 أجزاء = 0.333333، والمخزون بيدخل جزء واحد مش 0.99)؛ العلب من غير أجزاء بتتسجل برقمين زي
--      الأول (التريجر ph.purchase_line_packs). وده كمان بيصلّح تقريب النقل
--      (packs + units ÷ parts كانت بتتقرّب لرقمين). «الخصم الفعلي» (real_discount) والفيوز اللي بتقرا الكمية أو الخصم
--      (v_item_buys، v_purchase_invoices، v_supplier_card، v_best_offer وv_order_advice اللي عليه) بيتعملوا تاني زي ما هم بالظبط.
--      الحفظ والتعديل (ph.save_purchase_core / ph.edit_purchase_core، نفس 202612094900 و202612106500) بياخدوا "units" في السطر:
--      الكمية = العلب (صحيحة) + الأجزاء ÷ أجزاء العلبة. من غير "units" زي الأول (لحد رقمين بعد العلامة).
--   2) «رقم التشغيلة» (PurchaseItems.PatchNumber): ph.purchase_line_patch جنب السطر (السطر من غيره مالوش صف).
--   3) «رقم المنشأة للفاتورة» (InvoiceRef2) و«خصم اضافى» / «تكاليف اضافية» على الفاتورة كلها (extradiscount / extracharge):
--      ph.purchase_extras جنب الفاتورة. الخصم والتكاليف جوه «الفرق على الفاتورة كلها» (header_adjust) زي الضريبة، والإجمالي زي ما هو.
--   4) ph.save_purchase / ph.edit_purchase (بتوع 202612109600) بيكتبوا كمان رقم التشغيلة والمنشأة والخصم والتكاليف
--      (ph.write_purchase_extras)، والتغيير فيهم بيتكتب في سجل التعديل. ph.purchase_edit_load وph.purchase_view بيرجّعوهم،
--      والكمية فيهم علب + «أجزاء» (ph.packs_split).
--   5) النقل: ph.import_purchase_extras() بعد ph.import_vat (رقم التشغيلة، رقم المنشأة، الخصم والتكاليف الإضافية).
-- الرجوع: ph.save_purchase / ph.edit_purchase / ph.purchase_edit_load / ph.purchase_view من 202612109600، و_core من 202612094900
--   و202612106500 (بالاسم الجديد)؛ drop function ph.write_purchase_extras(bigint, jsonb, bigint), ph.purchase_extras_state(bigint),
--   ph.packs_split(numeric, integer), ph.import_purchase_extras()؛ drop table ph.purchase_line_patch, ph.purchase_extras؛
--   alter table stage.purchase_lines drop column patch_no؛ alter table stage.purchases drop column ref2, drop column extra_discount,
--   drop column extra_charge. (الكمية numeric والتريجر ph.purchase_line_packs بيفضلوا: الرجوع لـ numeric(12, 2) بيقرّب الأجزاء تاني.)

-- -----------------------------------------------------------------------------------------------------
-- 1) الكمية بالظبط: الفيوز والخصم الفعلي بيتشالوا ويتعملوا تاني زي ما هم
drop view ph.v_order_advice, ph.v_best_offer, ph.v_item_buys, ph.v_purchase_invoices, ph.v_supplier_card;
alter table ph.purchase_invoice_lines drop column real_discount;
alter table ph.purchase_invoice_lines alter column packs type numeric;
-- الكمية بتتسجل بشكلها القديم (رقمين بعد العلامة) لما تكون علب، وبـ6 أرقام لما فيها أجزاء (من الشاشة أو النقل)
create function ph.purchase_line_packs() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.packs := case when new.packs = round(new.packs, 2) then round(new.packs, 2) else round(new.packs, 6) end;
  return new;
end $$;
create trigger purchase_invoice_lines_packs before insert or update of packs on ph.purchase_invoice_lines
  for each row execute function ph.purchase_line_packs();
alter table ph.purchase_invoice_lines add constraint purchase_invoice_lines_packs_scale check (packs = round(packs, 6));
alter table ph.purchase_invoice_lines add column real_discount numeric(7, 4) generated always as
  (1 - cost_total / nullif(public_price * (packs + bonus_packs), 0)) stored;
comment on column ph.purchase_invoice_lines.packs is
  'الكمية بالعلبة: العلب + الأجزاء ÷ أجزاء العلبة («أجزاء» زي فارما فلاي PurchaseItems.units). علب = رقمين بعد العلامة، وبالأجزاء 6 أرقام';

-- كارت المورد: رصيده، فواتيره وخصمه الفعلي في 90 يوم، وعروضه في 30 يوم (202611130900 زي ما هو)
create view ph.v_supplier_card with (security_invoker = true) as
select s.id, s.name, s.kind, coalesce(pb.balance, 0) as balance,
  (select count(*) from ph.purchase_invoices i where i.supplier_id = s.id and i.status = 'posted' and i.invoice_date > current_date - 90) as invoices_90d,
  (select round(100 * (1 - sum(l.cost_total) / nullif(sum(l.public_price * (l.packs + l.bonus_packs)), 0)), 2)
     from ph.purchase_invoice_lines l join ph.purchase_invoices i on i.id = l.invoice_id
    where i.supplier_id = s.id and i.status = 'posted' and i.invoice_date > current_date - 90) as avg_discount_90d,
  (select max(i.invoice_date) from ph.purchase_invoices i where i.supplier_id = s.id and i.status = 'posted') as last_invoice,
  (select count(*) from ph.supplier_offers o where o.supplier_id = s.id and o.offered_at > now() - interval '30 days') as offers_30d
from ph.suppliers s
left join ph.party_balances pb on pb.party_type = 'supplier' and pb.party_id = s.id
where s.active;

-- آخر شرا للصنف من كل مورد (الخصم الفعلي بعد البونص) (202611130900 زي ما هو)
create view ph.v_item_buys with (security_invoker = true) as
select distinct on (l.item_id, i.supplier_id) l.item_id, i.supplier_id, s.name as supplier, i.invoice_date,
       round(l.real_discount * 100, 2) as discount_pct, l.packs, l.bonus_packs, l.public_price
from ph.purchase_invoice_lines l
join ph.purchase_invoices i on i.id = l.invoice_id
join ph.suppliers s on s.id = i.supplier_id
where i.status = 'posted'
order by l.item_id, i.supplier_id, i.invoice_date desc, l.id desc;

-- فواتير الشرا للشاشة: المورد، والإجمالي (المسودة من سطورها)، وعدد الأصناف، والخصم الفعلي (202611131400 زي ما هو)
create view ph.v_purchase_invoices with (security_invoker = true) as
select i.id, i.no, i.legacy_no, i.source, i.status, i.supplier_id, s.name as supplier, i.supplier_doc_no, i.invoice_date,
       i.location_id, i.order_id, i.paid_amount, i.paid_account_id, i.created_at, i.posted_at,
       coalesce(i.total, x.cost) as total, x.lines, x.packs, x.bonus, round(100 * (1 - x.cost / nullif(x.pub, 0)), 2) as real_discount_pct
from ph.purchase_invoices i
join ph.suppliers s on s.id = i.supplier_id
left join lateral (
  select count(*) as lines, coalesce(sum(l.packs), 0) as packs, coalesce(sum(l.bonus_packs), 0) as bonus,
         coalesce(sum(l.cost_total), 0) as cost, sum(l.public_price * (l.packs + l.bonus_packs)) as pub
  from ph.purchase_invoice_lines l where l.invoice_id = i.id
) x on true;
-- أحسن خصم لكل صنف: آخر عرض من كل مورد (وارد أو قايمة في آخر 30 يوم) أو آخر فاتورة شرا فعلية، والأحدث بيكسب (08-links.sql زي ما هو)
create view ph.v_best_offer as
with seen as (
  select o.item_id, o.supplier_id, o.discount_pct, o.offered_at as at, o.source
  from ph.supplier_offers o
  where o.discount_pct is not null and o.match = 'sure' and o.offered_at > now() - interval '30 days'
  union all
  select l.item_id, pi.supplier_id, round(l.real_discount * 100, 2), pi.posted_at, 'purchase'
  from ph.purchase_invoice_lines l join ph.purchase_invoices pi on pi.id = l.invoice_id
  where pi.status = 'posted' and l.real_discount is not null
),
latest as (
  select distinct on (item_id, supplier_id) item_id, supplier_id, discount_pct, at, source
  from seen order by item_id, supplier_id, at desc
),
ranked as (
  select l.*, row_number() over (partition by item_id order by discount_pct desc, at desc) as rnk,
         count(*) over (partition by item_id) as suppliers_count
  from latest l
)
select b.item_id, b.supplier_id as best_supplier_id, b.discount_pct as best_pct, b.source as best_source, b.at as best_at,
       s2.supplier_id as second_supplier_id, s2.discount_pct as second_pct,
       b.discount_pct - coalesce(s2.discount_pct, b.discount_pct) as gap_pct, b.suppliers_count
from ranked b left join ranked s2 on s2.item_id = b.item_id and s2.rnk = 2
where b.rnk = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'bot']);

-- النواقص مع أحسن مورد (202611130900 زي ما هو)
create view ph.v_order_advice as
select sh.item_id, sh.name_en, sh.name_ar, sh.pack_parts, sh.onhand_units, sh.sold_30d_units, sh.min_units, sh.order_packs,
       sh.qty_by_owner, sh.ordered_today_from, bo.best_supplier_id, s.name as best_supplier, bo.best_pct, bo.second_pct,
       bo.gap_pct, bo.suppliers_count
from ph.v_shortages sh
left join ph.v_best_offer bo on bo.item_id = sh.item_id
left join ph.suppliers s on s.id = bo.best_supplier_id;
grant select on ph.v_supplier_card, ph.v_item_buys, ph.v_purchase_invoices, ph.v_best_offer, ph.v_order_advice to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 2) «رقم التشغيلة» و3) «رقم المنشأة» و«خصم اضافى» / «تكاليف اضافية»
create table ph.purchase_line_patch (
  line_id  bigint primary key references ph.purchase_invoice_lines (id) on delete cascade,
  patch_no text not null check (char_length(patch_no) between 1 and 25)   -- PurchaseItems.PatchNumber (varchar 25)
);
comment on table ph.purchase_line_patch is '«رقم التشغيلة» لسطر فاتورة الشرا (المكتوب على العلبة). السطر من غيره مالوش صف';
create table ph.purchase_extras (
  invoice_id     bigint primary key references ph.purchase_invoices (id) on delete cascade,
  ref2           text check (char_length(ref2) between 1 and 100),             -- InvoiceRef2 (varchar 100)
  extra_discount numeric(14, 2) not null default 0 check (extra_discount >= 0),
  extra_charge   numeric(14, 2) not null default 0 check (extra_charge >= 0)
);
comment on table ph.purchase_extras is '«رقم المنشأة للفاتورة» و«خصم اضافى» / «تكاليف اضافية» على فاتورة الشرا كلها. الخصم والتكاليف جوه header_adjust، والإجمالي زي ما هو';
alter table ph.purchase_line_patch enable row level security;
alter table ph.purchase_extras enable row level security;
create policy staff_read on ph.purchase_line_patch for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist'])));
create policy staff_read on ph.purchase_extras for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist'])));
revoke all on ph.purchase_line_patch, ph.purchase_extras from public, anon, authenticated;
grant select on ph.purchase_line_patch, ph.purchase_extras to authenticated;

-- النقل
alter table stage.purchase_lines add column patch_no text;
alter table stage.purchases add column ref2 text, add column extra_discount numeric, add column extra_charge numeric;

-- -----------------------------------------------------------------------------------------------------
-- الكمية للشاشة: علب + «أجزاء» لو الكسر أجزاء صحيحة (0.333333 من 3 = جزء)، وإلا الكمية زي ما هي (2.5 علبة مثلًا)
create function ph.packs_split(p_packs numeric, p_parts integer) returns jsonb
language sql immutable set search_path = '' as $$
  select case when coalesce(p_parts, 1) > 1 and p_packs <> trunc(p_packs)
                   and abs((p_packs - trunc(p_packs)) * p_parts - round((p_packs - trunc(p_packs)) * p_parts)) < 0.001
                   and round((p_packs - trunc(p_packs)) * p_parts) between 1 and p_parts - 1
              then jsonb_build_object('packs', trunc(p_packs), 'units', round((p_packs - trunc(p_packs)) * p_parts))
              else jsonb_build_object('packs', p_packs, 'units', 0) end
$$;
comment on function ph.packs_split(numeric, integer) is 'الكمية بالعلبة ← علب + «أجزاء» للشاشة (زي فارما فلاي packs / units)';

-- رقم التشغيلة والمنشأة والخصم والتكاليف دلوقتي (عشان السجل)
create function ph.purchase_extras_state(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ref2', (select x.ref2 from ph.purchase_extras x where x.invoice_id = p_id),
    'extra_discount', coalesce((select x.extra_discount from ph.purchase_extras x where x.invoice_id = p_id), 0),
    'extra_charge', coalesce((select x.extra_charge from ph.purchase_extras x where x.invoice_id = p_id), 0),
    'patches', coalesce((select jsonb_object_agg(pp.line_id::text, pp.patch_no)
                         from ph.purchase_line_patch pp join ph.purchase_invoice_lines l on l.id = pp.line_id where l.invoice_id = p_id), '{}'::jsonb))
$$;
revoke all on function ph.purchase_extras_state(bigint) from public, anon, authenticated;

-- بعد الحفظ أو التعديل: نفس ترتيب السطور بتاع ph.write_purchase_vat (السطر من غير line_id = الجديد اللي بعده بالترتيب).
-- السطر من غير "patch" في الطلب بيفضل زي ما هو، والفاتورة من غير "ref2" / "extra_discount" / "extra_charge" كمان.
create function ph.write_purchase_extras(p_id bigint, p jsonb, p_after bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_new   bigint[];
  v_i     integer := 0;
  l       jsonb;
  v_lid   bigint;
  v_patch text;
  v_name  text;
  v_old   ph.purchase_extras;
  v_ref2  text;
  v_xd    numeric;
  v_xc    numeric;
begin
  select coalesce(array_agg(x.id order by x.id), '{}') into v_new
  from ph.purchase_invoice_lines x where x.invoice_id = p_id and x.id > coalesce(p_after, 0);
  for l in select value from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_lid := nullif(l ->> 'line_id', '')::bigint;
    if v_lid is null or p_after is null then
      v_i := v_i + 1;
      if v_i > cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع رقم التشغيلة: احفظ تاني'; end if;
      v_lid := v_new[v_i];
    end if;
    if not (l ? 'patch') then continue; end if;
    select i.name_en into v_name from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id where x.id = v_lid and x.invoice_id = p_id;
    if not found then continue; end if;          -- سطر اترجع بإشعار واتشال من الطلب: زي ما هو
    v_patch := nullif(btrim(coalesce(l ->> 'patch', '')), '');
    if char_length(v_patch) > 25 then raise exception 'رقم التشغيلة في % طويل: أقصاه 25 حرف', v_name; end if;
    if v_patch is null then
      delete from ph.purchase_line_patch where line_id = v_lid;
    else
      insert into ph.purchase_line_patch (line_id, patch_no) values (v_lid, v_patch)
      on conflict (line_id) do update set patch_no = excluded.patch_no;
    end if;
  end loop;
  if v_i <> cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع رقم التشغيلة: احفظ تاني'; end if;

  select * into v_old from ph.purchase_extras x where x.invoice_id = p_id;
  v_ref2 := case when p ? 'ref2' then nullif(btrim(coalesce(p ->> 'ref2', '')), '') else v_old.ref2 end;
  if char_length(v_ref2) > 100 then raise exception 'رقم المنشأة طويل: أقصاه 100 حرف'; end if;
  begin
    v_xd := case when p ? 'extra_discount' then round(coalesce(nullif(p ->> 'extra_discount', '')::numeric, 0), 2) else coalesce(v_old.extra_discount, 0) end;
    v_xc := case when p ? 'extra_charge' then round(coalesce(nullif(p ->> 'extra_charge', '')::numeric, 0), 2) else coalesce(v_old.extra_charge, 0) end;
  exception when others then
    raise exception 'الخصم الإضافي والتكاليف الإضافية أرقام بس';
  end;
  if v_xd < 0 then raise exception 'الخصم الإضافي بالسالب'; end if;
  if v_xc < 0 then raise exception 'التكاليف الإضافية بالسالب'; end if;
  if v_ref2 is null and v_xd = 0 and v_xc = 0 then
    delete from ph.purchase_extras where invoice_id = p_id;
  else
    insert into ph.purchase_extras (invoice_id, ref2, extra_discount, extra_charge) values (p_id, v_ref2, v_xd, v_xc)
    on conflict (invoice_id) do update set ref2 = excluded.ref2, extra_discount = excluded.extra_discount, extra_charge = excluded.extra_charge;
  end if;
  return jsonb_build_object('ref2', v_ref2, 'extra_discount', v_xd, 'extra_charge', v_xc);
end $$;
revoke all on function ph.write_purchase_extras(bigint, jsonb, bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الحفظ والتعديل نفسهم بـ«أجزاء»: نفس 202612094900 و202612106500 بالظبط، والفرق في الكمية بس
create or replace function ph.save_purchase_core(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_inv   ph.purchase_invoices;
  v_old   ph.purchase_invoices;
  v_sup   ph.suppliers;
  v_doc   text := nullif(btrim(coalesce(p ->> 'supplier_doc_no', '')), '');
  v_date  date := coalesce((p ->> 'invoice_date')::date, ph.business_day());
  v_loc   smallint;
  l       jsonb;
  it      ph.items;
  r       record;
  v_packs numeric;
  v_parts numeric;
  v_bonus numeric;
  v_d1    numeric;
  v_d2    numeric;
  v_price numeric;
  v_exp   date;
  v_cost  numeric;
  v_back  boolean;
  v_lid   bigint;
  v_lids  bigint[] := '{}';
  v_sum   numeric := 0;
  v_net   numeric;
  v_no    text;
  v_ret   bigint;
  v_rno   text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_inv from ph.purchase_invoices where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', v_inv.id, 'no', v_inv.no, 'total', v_inv.total, 'repeat', true,
                              'return_no', (select x.no from ph.purchase_returns x where x.purchase_id = v_inv.id order by x.id limit 1));
  end if;

  select * into v_sup from ph.suppliers where id = (p ->> 'supplier_id')::integer;
  if not found then raise exception 'اختار المورد'; end if;
  if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
  if v_doc is null then raise exception 'اكتب رقم فاتورة المورد'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم فاتورة المورد طويل: أقصاه 60 حرف'; end if;
  select * into v_old from ph.purchase_invoices where supplier_id = v_sup.id and supplier_doc_no = v_doc;
  if found then
    raise exception 'فاتورة المورد رقم % اتسجلت قبل كده على % (فاتورتنا %)', v_doc, v_sup.name, coalesce(v_old.no, 'مسودة') using errcode = '23505';
  end if;
  if v_date > current_date then raise exception 'تاريخ الفاتورة (%) بعد النهارده', v_date; end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;
  -- «المخزن» زي فارما فلاي (PurchaseInvoices.StoreID): المخزن اللي اتختار في الشاشة، أو الافتراضي
  if (p ->> 'location_id') is not null then
    select id into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
    if v_loc is null then raise exception 'اختار المخزن'; end if;
  else
    select id into v_loc from ph.locations where is_default_sale order by id limit 1;
    if v_loc is null then raise exception 'مفيش مخزن افتراضي'; end if;
  end if;

  insert into ph.purchase_invoices (supplier_id, supplier_doc_no, invoice_date, location_id, source, client_uuid, note)
  values (v_sup.id, v_doc, v_date, v_loc, 'ph', v_uuid, nullif(btrim(coalesce(p ->> 'note', '')), ''))
  returning * into v_inv;

  perform set_config('ph.price_source', 'purchase', true);
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found or not it.active then raise exception 'صنف مش موجود أو ملغى: %', l ->> 'item_id'; end if;
    if it.pass_through or not it.track_stock then raise exception '% مالوش مخزون: مايتشريش في فاتورة', it.name_en; end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    -- «أجزاء» زي فارما فلاي (PurchaseItems.units): العلب صحيحة + الأجزاء، والكمية بالعلبة بالظبط (جزء من 3 = 0.333333)
    begin
      v_parts := coalesce(nullif(l ->> 'units', '')::numeric, 0);
    exception when others then
      raise exception 'الأجزاء في % رقم بس', it.name_en;
    end;
    if v_parts <> 0 then
      if v_parts < 0 or v_parts <> trunc(v_parts) then raise exception 'الأجزاء في % عدد صحيح', it.name_en; end if;
      if it.pack_parts <= 1 then raise exception '% العلبة منه جزء واحد: اكتب الكمية علب من غير أجزاء', it.name_en; end if;
      if v_packs < 0 or v_packs <> trunc(v_packs) then raise exception 'الكمية مع الأجزاء علب صحيحة في %', it.name_en; end if;
      v_packs := round(v_packs + v_parts / it.pack_parts, 6);
    elsif v_packs <> round(v_packs, 2) then
      raise exception 'كمية غلط في %', it.name_en;
    end if;    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    v_back := coalesce((l ->> 'returned')::boolean, false);
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;

    -- السعر: سعر الصنف (سعر واحد زي فارما فلاي)، والسعر الجديد اللي اتحفظ بـ I بيتكتب في الكارت
    if coalesce((l ->> 'set_price')::boolean, false) then
      v_price := (l ->> 'price')::numeric;
      if v_price is null or v_price <= 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      if it.public_price is distinct from v_price then
        update ph.items set public_price = v_price where id = it.id;
      end if;
    else
      -- السعر اللي الشاشة عرضته اتغيّر في الكارت من ساعتها: الحساب اللي قدامه مابقاش صح، يراجع الأول
      if it.public_price is not null and (l ->> 'price') is not null and (l ->> 'price')::numeric <> it.public_price then
        raise exception 'سعر % في الكارت اتغيّر (% بدل %): راجع الفاتورة واحفظ تاني', it.name_en, it.public_price, (l ->> 'price')::numeric;
      end if;
      v_price := coalesce(it.public_price, (l ->> 'price')::numeric);
    end if;
    if v_price is null or v_price <= 0 then raise exception '% مالوش سعر بيع: دوس I واكتب سعره', it.name_en; end if;

    v_exp := (l ->> 'expiry')::date;
    if v_exp is not null and v_exp < date_trunc('month', current_date)::date and not v_back then
      raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
    end if;
    if v_exp is null and coalesce(ph.item_has_expiry(it.id), false) then
      raise exception '% له تاريخ صلاحية: اكتبه', it.name_en;
    end if;

    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
    values (v_inv.id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp)
    returning id into v_lid;
    if v_back then v_lids := v_lids || v_lid; end if;
    v_sum := v_sum + v_cost;
  end loop;

  -- «اجمالي قيمة الفاتورة» = إجمالي الفاتورة؛ الفرق عن السطور على الفاتورة كلها (خصم إضافي بالسالب، تكاليف بالموجب)
  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum);
  if v_net < 0 then raise exception 'إجمالي الفاتورة بالسالب'; end if;
  update ph.purchase_invoices set header_adjust = v_net - v_sum where id = v_inv.id;
  v_no := ph.post_purchase_invoice(v_inv.id);

  -- «−» (إشعار): السطر بيرجع للمورد كله (بالبونص) في مرتجع مربوط بالفاتورة، بتكلفة السطر
  if cardinality(v_lids) > 0 then
    insert into ph.purchase_returns (supplier_id, location_id, reason, credit_note_no, source, return_date, purchase_id)
    values (v_sup.id, v_loc, 'other', left('~' || v_doc, 60), 'ph', v_date, v_inv.id)
    returning id into v_ret;
    insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
    select v_ret, pl.batch_id, (pl.packs + pl.bonus_packs) * it2.pack_parts, pl.cost_total
    from ph.purchase_invoice_lines pl join ph.items it2 on it2.id = pl.item_id
    where pl.id = any (v_lids);
    v_rno := ph.book_purchase_return(v_ret);
    -- والسطر اللي اترجع كله مش شرا في قانون التكلفة (زي Returned في فارما فلاي): نقطته تتشال
    for r in select pl.item_id, round(pl.cost_total / (pl.packs * greatest(it2.pack_parts, 1)), 4) as uc
             from ph.purchase_invoice_lines pl join ph.items it2 on it2.id = pl.item_id
             where pl.id = any (v_lids) and pl.cost_total > 0 loop
      delete from ph.item_cost_points
       where id = (select c.id from ph.item_cost_points c
                   where c.purchase_id = v_inv.id and c.item_id = r.item_id and c.unit_cost = r.uc order by c.id desc limit 1);
    end loop;
  end if;

  return jsonb_build_object('purchase_id', v_inv.id, 'no', v_no, 'total', v_net, 'lines_total', v_sum,
                            'header_adjust', v_net - v_sum, 'return_no', v_rno, 'repeat', false);
end $$;

create or replace function ph.edit_purchase_core(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      bigint := (p ->> 'purchase_id')::bigint;
  v_uuid    uuid := (p ->> 'client_uuid')::uuid;
  v_doc     text := nullif(btrim(coalesce(p ->> 'supplier_doc_no', '')), '');
  v_inv     ph.purchase_invoices;
  v_sup     ph.suppliers;
  e         ph.purchase_edits;
  ol        ph.purchase_invoice_lines;
  it        ph.items;
  l         jsonb;
  v_date    date;
  v_note    text;
  v_block   text;
  v_settled boolean;
  v_allow   boolean;
  v_back    bigint[];
  v_keep    bigint[] := '{}';
  v_items   bigint[] := '{}';
  v_before  jsonb;
  v_changes jsonb := '[]'::jsonb;
  v_day     date;          -- يوم حركة الشرا الأصلية في المخزون
  v_lday    date;          -- يوم الفاتورة في حساب المورد
  v_lid     bigint;
  v_packs   numeric;
  v_parts   numeric;
  v_bonus   numeric;
  v_d1      numeric;
  v_d2      numeric;
  v_price   numeric;
  v_exp     date;
  v_cost    numeric;
  v_u0      numeric;
  v_u1      numeric;
  v_bal     numeric;
  v_batch   bigint;
  v_sum     numeric := 0;
  v_net     numeric;
  v_lines   boolean := false;  -- سطر اتضاف أو اتعدّل أو اتمسح
  v_oday    date;
  v_nday    date;
  v_pitems  bigint[];
  v_from    date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس التعديل اتبعت قبل كده (النت قطع بعد ما اتسجل): رجّع اللي اتسجل
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', e.purchase_id, 'no', (select x.no from ph.purchase_invoices x where x.id = e.purchase_id),
                              'total', e.new_total, 'old_total', e.old_total, 'changes', jsonb_array_length(e.changes), 'repeat', true);
  end if;

  select * into v_inv from ph.purchase_invoices where id = v_id for update;
  v_block := ph.purchase_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  v_before := ph.purchase_edit_load(v_id);
  v_settled := exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = v_id);
  select coalesce(array_agg(distinct rl.batch_id), '{}') into v_back
  from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id where r.purchase_id = v_id;
  select coalesce(min(m.business_day), ph.business_day(v_inv.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
  v_allow := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);

  -- الرأس: المورد ورقم فاتورته وتاريخها والملاحظة (المخزن زي ما هو)
  select * into v_sup from ph.suppliers where id = coalesce((p ->> 'supplier_id')::integer, v_inv.supplier_id);
  if not found then raise exception 'اختار المورد'; end if;
  if v_sup.id <> v_inv.supplier_id then
    if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
    if v_settled or v_inv.paid_amount > 0 then
      raise exception 'الفاتورة اتسدد منها للمورد: موردها مايتغيرش (اعمل مرتجع، وفاتورة على المورد الصح)';
    end if;
    if cardinality(v_back) > 0 then raise exception 'على الفاتورة اشعار مرتجع للمورد: موردها مايتغيرش'; end if;
  end if;
  if v_doc is null then raise exception 'اكتب رقم فاتورة المورد'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم فاتورة المورد طويل: أقصاه 60 حرف'; end if;
  if exists (select 1 from ph.purchase_invoices x where x.supplier_id = v_sup.id and x.supplier_doc_no = v_doc and x.id <> v_id) then
    raise exception 'فاتورة المورد رقم % اتسجلت قبل كده على %', v_doc, v_sup.name using errcode = '23505';
  end if;
  v_date := coalesce((p ->> 'invoice_date')::date, v_inv.invoice_date);
  if v_date > current_date then raise exception 'تاريخ الفاتورة (%) بعد النهارده', v_date; end if;
  if (p ->> 'location_id') is not null and (p ->> 'location_id')::smallint is distinct from v_inv.location_id then
    raise exception 'مخزن الفاتورة مايتغيرش في التعديل: البضاعة اتحطت فيه، انقلها بـ«تحويل»';
  end if;
  v_note := case when p ? 'note' then nullif(btrim(coalesce(p ->> 'note', '')), '') else v_inv.note end;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;

  perform set_config('ph.editing_purchase', v_id::text, true);
  perform set_config('ph.price_source', 'purchase', true);

  -- السطور
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_lid := (l ->> 'line_id')::bigint;
    if v_lid is not null then
      select * into ol from ph.purchase_invoice_lines where id = v_lid and invoice_id = v_id;
      if not found then raise exception 'سطر مش من الفاتورة دي (%)', v_lid; end if;
      if v_lid = any (v_keep) then raise exception 'السطر % متكرر', v_lid; end if;
      v_keep := v_keep || v_lid;
      if ol.batch_id = any (v_back) then            -- رجع للمورد بإشعار: بيفضل زي ما هو
        v_sum := v_sum + ol.cost_total;
        continue;
      end if;
    end if;
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if v_lid is not null and it.id <> ol.item_id then raise exception 'الصنف في السطر مايتغيرش: امسح السطر وضيف الصنف الصح'; end if;
    if v_lid is null and (not it.active or it.pass_through or not it.track_stock) then
      raise exception '% ملغى أو مالوش مخزون: مايتشريش في فاتورة', it.name_en;
    end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    -- «أجزاء» زي فارما فلاي (PurchaseItems.units): العلب صحيحة + الأجزاء، والكمية بالعلبة بالظبط (جزء من 3 = 0.333333)
    begin
      v_parts := coalesce(nullif(l ->> 'units', '')::numeric, 0);
    exception when others then
      raise exception 'الأجزاء في % رقم بس', it.name_en;
    end;
    if v_parts <> 0 then
      if v_parts < 0 or v_parts <> trunc(v_parts) then raise exception 'الأجزاء في % عدد صحيح', it.name_en; end if;
      if it.pack_parts <= 1 then raise exception '% العلبة منه جزء واحد: اكتب الكمية علب من غير أجزاء', it.name_en; end if;
      if v_packs < 0 or v_packs <> trunc(v_packs) then raise exception 'الكمية مع الأجزاء علب صحيحة في %', it.name_en; end if;
      v_packs := round(v_packs + v_parts / it.pack_parts, 6);
    elsif v_packs <> round(v_packs, 2) then
      raise exception 'كمية غلط في %', it.name_en;
    end if;    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;

    -- السعر: سعر السطر زي ما هو، أو سعر الكارت، أو السعر الجديد بـ I (بيتكتب في الكارت)
    v_price := (l ->> 'price')::numeric;
    if coalesce((l ->> 'set_price')::boolean, false) then
      if v_price is null or v_price <= 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      if it.public_price is distinct from v_price then
        update ph.items set public_price = v_price where id = it.id;
        it.public_price := v_price;
      end if;
    elsif v_lid is not null and (v_price is null or v_price = ol.public_price) then
      v_price := ol.public_price;
    else
      if it.public_price is not null and v_price is not null and v_price <> it.public_price then
        raise exception 'سعر % في الكارت اتغيّر (% بدل %): راجع الفاتورة واحفظ تاني', it.name_en, it.public_price, v_price;
      end if;
      v_price := coalesce(it.public_price, v_price);
    end if;
    if v_price is null or v_price <= 0 then raise exception '% مالوش سعر بيع: دوس I واكتب سعره', it.name_en; end if;

    -- الصلاحية: بتتراجع لو اتغيّرت (السطر القديم بتاريخه زي ما هو)
    v_exp := (l ->> 'expiry')::date;
    if v_lid is null or v_exp is distinct from ol.expiry then
      if v_exp is not null and v_exp < date_trunc('month', current_date)::date then
        raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
      end if;
      if v_exp is null and coalesce(ph.item_has_expiry(it.id), false) then raise exception '% له تاريخ صلاحية: اكتبه', it.name_en; end if;
    end if;

    -- التكلفة زي الحفظ؛ والسطر اللي عدده وسعره وخصمه زي ما هم بياخد تكلفته المحفوظة بالقرش
    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    if v_lid is not null and v_packs = ol.packs and v_price = ol.public_price and v_d2 = 0 and ol.packs * ol.public_price > 0
       and v_d1 = round(100 * (1 - ol.cost_total / (ol.packs * ol.public_price)), 4) then
      v_cost := ol.cost_total;
    end if;
    v_u1 := round((v_packs + v_bonus) * it.pack_parts, 2);   -- الأجزاء: 0.333333 × 3 = جزء واحد

    if v_lid is null then
      -- «اضافة صنف جديد»: تشغيلة وحركة دخول زي الترحيل
      insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
      values (it.id, v_exp, v_price, round(v_cost / v_u1, 4), 'purchase')
      returning id into v_batch;
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, it.id, v_batch, v_inv.location_id, v_u1, round(v_cost / v_u1, 4), 'purchase', v_id);
      insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry, batch_id)
      values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp, v_batch)
      returning id into v_lid;
      v_keep := v_keep || v_lid;
      if it.public_price is null or v_price > it.public_price then update ph.items set public_price = v_price where id = it.id; end if;
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', it.id, 'name', it.name_en,
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    elsif (v_packs, v_bonus, v_price, v_cost, v_exp) is distinct from (ol.packs, ol.bonus_packs, ol.public_price, ol.cost_total, ol.expiry) then
      -- «تعديل الصنف»: الفرق في المخزون على تشغيلة السطر، والتشغيلة بصلاحيتها وسعرها وتكلفتها الجديدة
      if ol.batch_id is null then raise exception 'سطر % مالوش تشغيلة: مايتعدلش', it.name_en; end if;
      select coalesce(sum(m.qty_units), 0) into v_u0
      from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
      if v_packs = ol.packs and v_bonus = ol.bonus_packs and v_u0 > 0 then v_u1 := v_u0; end if;   -- العدد زي ما هو: نفس الوحدات اللي دخلت
      if v_u1 < v_u0 and not v_allow then
        select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
        if v_bal < v_u0 - v_u1 then
          raise exception 'من % اتباع أو اتنقل جزء: الموجود من السطر ده % علبة، والتعديل بينقّص %. قلّل على قد الموجود', it.name_en,
            trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round((v_u0 - v_u1) / greatest(it.pack_parts, 1), 2));
        end if;
      end if;
      if v_u1 <> v_u0 then
        insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_day, it.id, ol.batch_id, v_inv.location_id, v_u1 - v_u0, round(v_cost / v_u1, 4), 'purchase', v_id);
      end if;
      update ph.batches set expiry = v_exp, public_price = v_price, unit_cost = round(v_cost / v_u1, 4)
       where id = ol.batch_id and (expiry, public_price, unit_cost) is distinct from (v_exp, v_price, round(v_cost / v_u1, 4));
      update ph.purchase_invoice_lines set packs = v_packs, bonus_packs = v_bonus, public_price = v_price, cost_total = v_cost, expiry = v_exp
       where id = ol.id;
      if v_price <> ol.public_price and v_price > coalesce(it.public_price, 0) then
        update ph.items set public_price = v_price where id = it.id;   -- السعر الرسمي بيزيد بس، زي الترحيل
      end if;
      v_changes := v_changes || jsonb_build_object('kind', 'edit', 'item_id', it.id, 'name', it.name_en,
        'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry),
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    end if;
    v_sum := v_sum + v_cost;
  end loop;

  -- «حذف الصنف»: السطر القديم اللي مش في السطور. حركته بتطلع، والسطر بيتشال (السجل فيه قبل التعديل)
  for ol in select * from ph.purchase_invoice_lines x where x.invoice_id = v_id and not (x.id = any (v_keep)) order by x.id loop
    if ol.batch_id = any (v_back) then v_sum := v_sum + ol.cost_total; continue; end if;
    select * into it from ph.items where id = ol.item_id;
    select coalesce(sum(m.qty_units), 0) into v_u0
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
    if not v_allow then
      select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      if v_bal < v_u0 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): السطر مايتمسحش، قلّل كميته على قد الموجود', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u0 / greatest(it.pack_parts, 1), 2));
      end if;
    end if;
    if v_u0 <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, ol.item_id, ol.batch_id, v_inv.location_id, -v_u0, (select b.unit_cost from ph.batches b where b.id = ol.batch_id), 'purchase', v_id);
    end if;
    delete from ph.purchase_invoice_lines where id = ol.id;
    v_changes := v_changes || jsonb_build_object('kind', 'delete', 'item_id', ol.item_id, 'name', it.name_en,
      'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry));
    v_items := v_items || ol.item_id;
    v_lines := true;
  end loop;
  if not exists (select 1 from ph.purchase_invoice_lines x where x.invoice_id = v_id) then raise exception 'الفاتورة فاضية'; end if;

  -- «اجمالي قيمة الفاتورة»: الفرق عن السطور على الفاتورة كلها، زي الحفظ
  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum + v_inv.header_adjust);
  if v_net < 0 then raise exception 'إجمالي الفاتورة بالسالب'; end if;
  if v_inv.paid_amount > v_net then raise exception 'المدفوع (%) أكتر من الفاتورة (%)', v_inv.paid_amount, v_net; end if;
  if v_doc is distinct from v_inv.supplier_doc_no then
    v_changes := v_changes || jsonb_build_object('kind', 'doc', 'before', v_inv.supplier_doc_no, 'after', v_doc);
  end if;
  if v_date <> v_inv.invoice_date then
    v_changes := v_changes || jsonb_build_object('kind', 'date', 'before', v_inv.invoice_date, 'after', v_date);
  end if;
  if v_sup.id <> v_inv.supplier_id then
    v_changes := v_changes || jsonb_build_object('kind', 'supplier', 'before', (select s.name from ph.suppliers s where s.id = v_inv.supplier_id), 'after', v_sup.name);
  end if;
  if v_note is distinct from v_inv.note then
    v_changes := v_changes || jsonb_build_object('kind', 'note', 'before', v_inv.note, 'after', v_note);
  end if;
  if v_net <> v_inv.total then
    v_changes := v_changes || jsonb_build_object('kind', 'total', 'before', v_inv.total, 'after', v_net);
  end if;
  if jsonb_array_length(v_changes) = 0 then
    perform set_config('ph.editing_purchase', '', true);
    return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'total', v_inv.total, 'old_total', v_inv.total, 'changes', 0,
                              'unchanged', true, 'repeat', false);
  end if;

  update ph.purchase_invoices
     set supplier_id = v_sup.id, supplier_doc_no = v_doc, invoice_date = v_date, note = v_note,
         header_adjust = v_net - v_sum, total = v_net
   where id = v_id;

  -- حساب المورد: الفرق بس (والمورد اللي اتغيّر: الفاتورة بتطلع من حسابه وتدخل حساب الجديد)، بيوم الفاتورة في الحساب
  if v_sup.id <> v_inv.supplier_id then
    if v_inv.total <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_inv.supplier_id, -v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات: المورد اتغيّر');
    end if;
    if v_net <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_sup.id, v_net, 'purchase', v_id, 'تعديل فاتورة مشتريات');
    end if;
  elsif v_net <> v_inv.total then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_sup.id, v_net - v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات');
  end if;

  -- قانون التكلفة: نقط الفاتورة دي تتكتب تاني (اليوم = تاريخ الفاتورة، إلا لو بعد يوم ترحيلها)، وتكلفة البيع من يومها تتحسب تاني
  if v_lines or v_date <> v_inv.invoice_date then
    select min(c.day), coalesce(array_agg(distinct c.item_id), '{}') into v_oday, v_pitems from ph.item_cost_points c where c.purchase_id = v_id;
    delete from ph.item_cost_points where purchase_id = v_id;
    v_nday := least(v_date, ph.business_day(v_inv.posted_at));
    insert into ph.item_cost_points (item_id, day, unit_cost, purchase_id)
    select x.item_id, v_nday, round(x.cost_total / (x.packs * greatest(i.pack_parts, 1)), 4), v_id
    from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id
    where x.invoice_id = v_id and x.cost_total > 0 and not coalesce(x.batch_id = any (v_back), false)
    order by x.id;
    v_items := array(select distinct u from unnest(v_items || v_pitems
                       || array(select x.item_id from ph.purchase_invoice_lines x where x.invoice_id = v_id)) u);
    v_from := least(coalesce(v_oday, v_nday), v_nday);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from;
    delete from ph.sales_day_cost where business_day >= v_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
  end if;

  insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, v_inv.total, v_net, v_changes, v_before);
  perform set_config('ph.editing_purchase', '', true);
  return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'code', v_doc, 'total', v_net, 'old_total', v_inv.total,
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 4) الحفظ: ph.save_purchase_core، وبعدها الضريبة (202612109600) ورقم التشغيلة والمنشأة والخصم والتكاليف
create or replace function ph.save_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v    jsonb;
  v_id bigint;
begin
  v := ph.save_purchase_core(p);
  v_id := (v ->> 'purchase_id')::bigint;
  if coalesce((v ->> 'repeat')::boolean, false) then   -- نفس الفاتورة اتبعتت قبل كده: اتكتب ساعتها
    return v || coalesce((select jsonb_build_object('vat_total', pv.vat_total, 'one_pct_value', pv.one_pct_value)
                          from ph.purchase_vat pv where pv.invoice_id = v_id), '{}'::jsonb)
             || coalesce((select jsonb_build_object('ref2', x.ref2, 'extra_discount', x.extra_discount, 'extra_charge', x.extra_charge)
                          from ph.purchase_extras x where x.invoice_id = v_id), '{}'::jsonb);
  end if;
  return v || ph.write_purchase_vat(v_id, p, null) || ph.write_purchase_extras(v_id, p, null);
end $$;
comment on function ph.save_purchase(jsonb) is 'حفظ فاتورة مشتريات: ph.save_purchase_core (الفاتورة نفسها) وبعدها ضريبة القيمة المضافة ورقم التشغيلة والمنشأة والخصم والتكاليف الإضافية. التعديل في الحفظ نفسه يتعمل في _core';

-- «تعديل»: ph.edit_purchase_core، وبعدها الضريبة والإضافات. اللي اتغيّر فيهم لوحده بيتكتب في السجل
create or replace function ph.edit_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'purchase_id')::bigint;
  v_after  bigint;
  v_before jsonb;
  v_old    jsonb;
  v_new    jsonb;
  v_xold   jsonb;
  v_xnew   jsonb;
  v_ch     jsonb := '[]'::jsonb;
  v_same   boolean;
  v        jsonb;
  w        jsonb;
  x        jsonb;
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
begin
  if v_uuid is not null and exists (select 1 from ph.purchase_edits e where e.client_uuid = v_uuid) then
    return ph.edit_purchase_core(p);                  -- اتسجل قبل كده (النت قطع): زي ما رجع
  end if;
  select coalesce(max(l.id), 0) into v_after from ph.purchase_invoice_lines l where l.invoice_id = v_id;
  v_old := ph.purchase_vat_state(v_id);
  v_xold := ph.purchase_extras_state(v_id);
  v_before := ph.purchase_edit_load(v_id);            -- بيرفض زي التعديل نفسه لو الفاتورة ماتتعدلش
  v := ph.edit_purchase_core(p);
  if coalesce((v ->> 'repeat')::boolean, false) then return v; end if;
  w := ph.write_purchase_vat(v_id, p, v_after);
  x := ph.write_purchase_extras(v_id, p, v_after);
  v_new := ph.purchase_vat_state(v_id);
  v_xnew := ph.purchase_extras_state(v_id);
  v_same := coalesce((v ->> 'unchanged')::boolean, false);
  if v_same and v_new is distinct from v_old then
    v_ch := v_ch || jsonb_build_object('kind', 'vat', 'before', v_old, 'after', v_new);
  end if;
  if v_xnew is distinct from v_xold then
    v_ch := v_ch || jsonb_build_object('kind', 'extras', 'before', v_xold, 'after', v_xnew);
  end if;
  if jsonb_array_length(v_ch) > 0 then
    -- الفاتورة نفسها ماتغيرتش: ده تعديلها (برقم الطلب)؛ اتغيرت: سطر تاني في السجل للإضافات
    insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
    values (v_id, case when v_same then v_uuid end, (v ->> 'total')::numeric, (v ->> 'total')::numeric, v_ch, v_before);
    v := v || jsonb_build_object('unchanged', false, 'changes', case when v_same then 0 else coalesce((v ->> 'changes')::integer, 0) end + jsonb_array_length(v_ch));
  end if;
  return v || w || x;
end $$;
comment on function ph.edit_purchase(jsonb) is '«تعديل» فاتورة مشتريات: ph.edit_purchase_core (الفاتورة نفسها) وبعدها ضريبة القيمة المضافة ورقم التشغيلة والمنشأة والخصم والتكاليف الإضافية. التعديل في التعديل نفسه يتعمل في _core';

-- الفاتورة بسطورها لشاشة الشرا (وضع التعديل): الضريبة (202612109600)، والكمية علب + «أجزاء»، ورقم التشغيلة، والمنشأة والخصم والتكاليف
create or replace function ph.purchase_edit_load(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := ph.purchase_edit_load_core(p_id);
  x ph.purchase_extras;
begin
  if v is null then return null; end if;
  select * into x from ph.purchase_extras e where e.invoice_id = p_id;
  return v || jsonb_build_object(
    'vat_total', coalesce((select pv.vat_total from ph.purchase_vat pv where pv.invoice_id = p_id), 0),
    'one_pct', coalesce((select pv.one_pct from ph.purchase_vat pv where pv.invoice_id = p_id), false),
    'one_pct_value', coalesce((select pv.one_pct_value from ph.purchase_vat pv where pv.invoice_id = p_id), 0),
    'ref2', x.ref2, 'extra_discount', coalesce(x.extra_discount, 0), 'extra_charge', coalesce(x.extra_charge, 0),
    'lines', coalesce((select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'vat_pct', coalesce(lv.vat_pct, 0), 'patch', pp.patch_no)
                                        || ph.packs_split((t.x ->> 'packs')::numeric, (t.x ->> 'parts')::integer) order by t.o)
                       from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
                       left join ph.purchase_line_vat lv on lv.line_id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_patch pp on pp.line_id = (t.x ->> 'line_id')::bigint), '[]'::jsonb));
end $$;
comment on function ph.purchase_edit_load(bigint) is '«تعديل» فاتورة مشتريات: ph.purchase_edit_load_core ومعاها ضريبة كل سطر و«1% ضريبة»، والكمية علب + «أجزاء»، ورقم التشغيلة، ورقم المنشأة والخصم والتكاليف الإضافية';

-- الفاتورة المحفوظة في «بحث» (F3): الضريبة (202612109600)، والكمية علب + «أجزاء»، ورقم التشغيلة، والمنشأة والخصم والتكاليف
create or replace function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v    jsonb := ph.purchase_view_core(p_kind, p_id);
  v_pv ph.purchase_vat;
  x    ph.purchase_extras;
begin
  if v is null or p_kind <> 'purchase' then return v; end if;
  select * into v_pv from ph.purchase_vat pv where pv.invoice_id = p_id;
  select * into x from ph.purchase_extras e where e.invoice_id = p_id;
  return v || jsonb_build_object(
    'vat_total', coalesce(v_pv.vat_total, 0), 'one_pct_value', coalesce(v_pv.one_pct_value, 0),
    'total_taxless', (v ->> 'total')::numeric - coalesce(v_pv.vat_total, 0) + coalesce(v_pv.one_pct_value, 0),
    'ref2', x.ref2, 'extra_discount', coalesce(x.extra_discount, 0), 'extra_charge', coalesce(x.extra_charge, 0),
    'lines', coalesce((
      select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'patch', pp.patch_no, 'parts', greatest(it.pack_parts, 1), 'unit_name', it.unit_name)
                           || ph.packs_split(k.packs, greatest(it.pack_parts, 1)) order by t.o)
      from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
      left join (select l.id, l.packs, row_number() over (order by l.id) as o from ph.purchase_invoice_lines l where l.invoice_id = p_id) k on k.o = t.o
      left join ph.items it on it.id = (t.x ->> 'code')::bigint
      left join ph.purchase_line_vat lv on lv.line_id = k.id
      left join ph.purchase_line_patch pp on pp.line_id = k.id), '[]'::jsonb));
end $$;
comment on function ph.purchase_view(text, bigint) is 'الفاتورة المحفوظة (ph.purchase_view_core) ومعاها ضريبة كل سطر و«الاجمالى بدون ضرائب»، والكمية علب + «أجزاء»، ورقم التشغيلة، ورقم المنشأة والخصم والتكاليف الإضافية';

-- -----------------------------------------------------------------------------------------------------
-- 5) النقل من فارما فلاي: رقم التشغيلة (السطر)، رقم المنشأة والخصم والتكاليف الإضافية (الفاتورة). بعد ph.import_vat
create function ph.import_purchase_extras() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;

  -- السطر: نفس الفاتورة والصنف والتكلفة والصلاحية، وبالترتيب لو اتكرر (زي ph.import_vat)
  with s as (
    select h.legacy_no, l.item_code, round(l.cost_total, 2) as cost, l.expiry, left(btrim(l.patch_no), 25) as patch_no,
           row_number() over (partition by l.doc_key, l.item_code, round(l.cost_total, 2), l.expiry order by l.line_no) as k
    from stage.purchase_lines l join stage.purchases h on h.doc_key = l.doc_key
    where not h.is_return and l.packs > 0 and l.cost_total >= 0
  ), d as (
    select x.id, i.legacy_no, x.item_id, x.cost_total, x.expiry,
           row_number() over (partition by x.invoice_id, x.item_id, x.cost_total, x.expiry order by x.id) as k
    from ph.purchase_invoice_lines x join ph.purchase_invoices i on i.id = x.invoice_id
    where i.source = 'pharmafly'
  )
  insert into ph.purchase_line_patch (line_id, patch_no)
  select d.id, s.patch_no
  from s join d on d.legacy_no = s.legacy_no and d.item_id = s.item_code and d.cost_total = s.cost
                 and d.expiry is not distinct from s.expiry and d.k = s.k
  where nullif(s.patch_no, '') is not null
  on conflict (line_id) do update set patch_no = excluded.patch_no;

  insert into ph.purchase_extras (invoice_id, ref2, extra_discount, extra_charge)
  select i.id, nullif(left(btrim(s.ref2), 100), ''),
         round(least(greatest(coalesce(s.extra_discount, 0), 0), 1e9), 2), round(least(greatest(coalesce(s.extra_charge, 0), 0), 1e9), 2)
  from stage.purchases s join ph.purchase_invoices i on i.legacy_no = s.legacy_no and i.source = 'pharmafly'
  where not s.is_return and (nullif(btrim(s.ref2), '') is not null or coalesce(s.extra_discount, 0) >= 0.005 or coalesce(s.extra_charge, 0) >= 0.005)
  on conflict (invoice_id) do update set ref2 = excluded.ref2, extra_discount = excluded.extra_discount, extra_charge = excluded.extra_charge;

  select jsonb_build_object('patches', (select count(*) from ph.purchase_line_patch),
                            'ref2', (select count(*) from ph.purchase_extras where ref2 is not null),
                            'extra_discount', (select count(*) from ph.purchase_extras where extra_discount > 0),
                            'extra_charge', (select count(*) from ph.purchase_extras where extra_charge > 0)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('purchase_extras', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_purchase_extras() from public, anon, authenticated;

revoke all on function ph.save_purchase(jsonb), ph.edit_purchase(jsonb), ph.purchase_edit_load(bigint), ph.purchase_view(text, bigint) from public, anon;
grant execute on function ph.save_purchase(jsonb), ph.edit_purchase(jsonb), ph.purchase_edit_load(bigint), ph.purchase_view(text, bigint) to authenticated;
revoke all on function ph.save_purchase_core(jsonb), ph.edit_purchase_core(jsonb) from public, anon, authenticated;
