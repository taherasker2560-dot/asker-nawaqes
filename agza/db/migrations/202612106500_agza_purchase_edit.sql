-- 202612106500_agza_purchase_edit — أجزا (2026-12-10): «تعديل» فاتورة مشتريات محفوظة زي فارما فلاي (البند 238).
--   فارما فلاي بيفتح الفاتورة المحفوظة في شاشة الشرا تاني وتتعدّل: الكمية والخصم والسعر والصلاحية والبونص، حذف صنف وإضافة صنف،
--   ورقم فاتورة المورد وتاريخها والمورد والإجمالي، وبيكتب كل تغيير في السجل («تعديل فاتورة مشتريات - تعديل الصنف / حذف الصنف /
--   اضافة صنف جديد»). وده الطريق اللي غلطة الفاتورة بتتصلح بيه من الفاتورة نفسها، مش بالجرد.
--   الدفاتر في أجزا مابتتعدلش ولا بتتمسح، فالتعديل بيتكتب حركات بالفرق بس:
--     1) ph.edit_purchase(p): الفاتورة بحالتها الجديدة (رأسها وسطورها)، والفرق في المخزون (على تشغيلة السطر، في مخزن الفاتورة، بيوم
--        حركة الشرا الأصلية) وفي حساب المورد (بيوم الفاتورة في الحساب). التشغيلة بتاخد الصلاحية والسعر والتكلفة الجديدة.
--        قانون التكلفة: نقط الفاتورة بتتكتب تاني، وتكلفة البيع من يومها لأصنافها بتتحسب تاني (ومعاها تكلفة الأيام المحفوظة).
--        مايتعدلش: مخزن الفاتورة (البضاعة اتحطت فيه: «تحويل»)، السطر اللي رجع للمورد بإشعار، كمية اتباعت أو اتنقلت (الرصيد
--        مايكفيش)، ومورد فاتورة اتسدد منها أو عليها إشعار. الفاتورة المنقولة من فارما فلاي بتتعدل في فارما فلاي (والنسخة الليلية بتجيبها).
--     2) ph.purchase_edits: سجل كل تعديل (اللي اتغيّر، والفاتورة قبله) زي سجل فارما فلاي، مابيتعدلش ولا بيتمسح.
--     3) الصلاحيات زي فارما فلاي: «يمكنه تعديل فواتير الشراء» (perms.edit_purchases)، والفاتورة المسددة للي له حق الاشراف بس.
--     4) القفل على الفاتورة المرحّلة بيفتح لـ ph.edit_purchase بس، للفاتورة دي بس، جوه نفس العملية (ph.editing_purchase).
--     5) ph.purchase_edit_load: الفاتورة بسطورها للشاشة؛ وph.purchase_view فيها «آخر تعديل» وهل تتعدل.
-- الرجوع: drop function ph.edit_purchase(jsonb), ph.purchase_edit_load(bigint), ph.purchase_edit_block(bigint); drop table ph.purchase_edits;
--   ph.forbid_posted_header و ph.forbid_posted_lines من 01-core.sql، وph.purchase_view من 202612093100؛
--   delete from ph.menu_rpcs where path in ('rpc/edit_purchase', 'rpc/purchase_edit_load').

-- -----------------------------------------------------------------------------------------------------
-- 1) سجل التعديلات
create table ph.purchase_edits (
  id          bigint generated always as identity primary key,
  purchase_id bigint not null references ph.purchase_invoices (id),
  at          timestamptz not null default now(),
  by_user     uuid default auth.uid(),
  client_uuid uuid unique,                        -- نفس التعديل اتبعت مرتين (النت قطع): بيتسجل مرة
  old_total   numeric(14, 2) not null,
  new_total   numeric(14, 2) not null,
  changes     jsonb not null,                     -- [{kind: add | edit | delete | doc | date | supplier | note | total, …}]
  before      jsonb not null                      -- الفاتورة قبل التعديل (رأسها وسطورها)
);
create index purchase_edits_doc on ph.purchase_edits (purchase_id, id);
comment on table ph.purchase_edits is 'سجل «تعديل فاتورة مشتريات» زي فارما فلاي: اللي اتغيّر والفاتورة قبله. مابيتعدلش ولا بيتمسح';
create trigger purchase_edits_locked before update or delete on ph.purchase_edits for each row execute function ph.forbid_change();
alter table ph.purchase_edits enable row level security;
create policy staff_read on ph.purchase_edits for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist'])));
revoke all on ph.purchase_edits from public, anon, authenticated;
grant select on ph.purchase_edits to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 4) القفل: الفاتورة المرحّلة مابتتعدلش، إلا من ph.edit_purchase للفاتورة اللي بتتعدل بس
create or replace function ph.forbid_posted_header() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'posted' then
    if tg_table_name = 'purchase_invoices' and tg_op = 'UPDATE' and new.status = 'posted'
       and current_setting('ph.editing_purchase', true) = old.id::text then
      return new;
    end if;
    raise exception 'المستند % اترحّل: مابيتعدلش. اعمل مستند عكسي', coalesce(old.no, old.id::text) using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

create or replace function ph.forbid_posted_lines() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_id     bigint := (to_jsonb(coalesce(new, old)) ->> tg_argv[1])::bigint;
  v_status text;
begin
  if ph.importing() then return coalesce(new, old); end if;   -- النقل بيكتب المستند مرحّل من الأول
  if tg_argv[0] = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = v_id::text then
    return coalesce(new, old);                                 -- «تعديل فاتورة مشتريات» (ph.edit_purchase) للفاتورة دي بس
  end if;
  execute format('select status from ph.%I where id = $1', tg_argv[0]) into v_status using v_id;
  if v_status = 'posted' then
    raise exception 'سطور مستند مرحّل مابتتعدلش (%)', tg_table_name using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 3) ليه الفاتورة دي ماتتعدلش للمستخدم ده؟ (فاضي = تتعدل)
create function ph.purchase_edit_block(p_id bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inv ph.purchase_invoices;
begin
  select * into v_inv from ph.purchase_invoices where id = p_id;
  if not found or v_inv.status <> 'posted' then return 'الفاتورة دي مش موجودة'; end if;
  if not ph.has_role(array['owner', 'manager', 'pharmacist'])
     or (not ph.has_role(array['owner']) and (select s.perms ->> 'edit_purchases' from ph.staff s where s.user_id = auth.uid()) = 'false') then
    return 'غير مسموح لك بتعديل فواتير المشتريات';
  end if;
  if v_inv.source <> 'ph' then
    return 'الفاتورة دي منقولة من فارما فلاي: بتتعدل في فارما فلاي، والنسخة الليلية بتجيب التعديل';
  end if;
  if not ph.has_role(array['owner', 'manager'])
     and exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = p_id) then
    return 'غير مسموح لك بتعديل فواتير المشتريات بعد السداد: متاح بس للي له حق الاشراف';
  end if;
  return null;
end $$;
revoke all on function ph.purchase_edit_block(bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 5) الفاتورة بسطورها لشاشة الشرا (وضع التعديل)
create function ph.purchase_edit_load(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_block text;
  v_back  bigint[];
  v       jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  v_block := ph.purchase_edit_block(p_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  -- السطور اللي رجعت للمورد بإشعار على الفاتورة («−»): بتتعرض ومابتتعدلش
  select coalesce(array_agg(distinct rl.batch_id), '{}') into v_back
  from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id where r.purchase_id = p_id;
  select jsonb_build_object(
    'id', i.id, 'no', i.no, 'code', i.supplier_doc_no, 'day', i.invoice_date, 'location_id', i.location_id, 'location', lo.name,
    'supplier', jsonb_build_object('id', s.id, 'name', s.name, 'no', s.legacy_id),
    'note', i.note, 'total', i.total, 'adjust', i.header_adjust, 'paid', i.paid_amount,
    'settled', exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = i.id),
    'has_return', cardinality(v_back) > 0,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
               'line_id', l.id, 'item_id', it.id, 'name', it.name_en, 'ar', it.name_ar, 'parts', greatest(it.pack_parts, 1), 'unit', it.unit_name,
               'packs', l.packs, 'bonus', l.bonus_packs, 'price', l.public_price, 'cost_total', l.cost_total,
               'disc', case when l.packs * l.public_price > 0 then round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4) else 0 end,
               'expiry', l.expiry, 'returned', coalesce(l.batch_id = any (v_back), false), 'card_price', it.public_price,
               'has_expiry', ph.item_has_expiry(it.id),
               'onhand', coalesce((select sum(b.qty_units) from ph.stock_balances b where b.item_id = it.id), 0),
               'left', coalesce((select sum(b.qty_units) from ph.stock_balances b where b.batch_id = l.batch_id and b.location_id = i.location_id), 0))
             order by l.id)
      from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id
      where l.invoice_id = i.id), '[]'::jsonb))
    into v
  from ph.purchase_invoices i
  join ph.suppliers s on s.id = i.supplier_id
  left join ph.locations lo on lo.id = i.location_id
  where i.id = p_id;
  return v;
end $$;
comment on function ph.purchase_edit_load(bigint) is '«تعديل» فاتورة مشتريات محفوظة: رأسها وسطورها لشاشة الشرا (السطر اللي رجع بإشعار متعلّم)';

-- -----------------------------------------------------------------------------------------------------
-- 1) التعديل نفسه. {"client_uuid", "purchase_id", "supplier_id", "supplier_doc_no", "invoice_date", "net_total", "note",
--    "lines": [{"line_id" (السطر القديم؛ من غيره = صنف جديد), "item_id", "packs", "bonus", "disc", "disc2", "price", "set_price", "expiry"}]}
--    السطر القديم اللي مش في السطور = اتمسح.
create function ph.edit_purchase(p jsonb) returns jsonb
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
    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 or v_packs <> round(v_packs, 2) then raise exception 'كمية غلط في %', it.name_en; end if;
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
    v_u1 := (v_packs + v_bonus) * it.pack_parts;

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
comment on function ph.edit_purchase(jsonb) is '«تعديل» فاتورة مشتريات محفوظة زي فارما فلاي: الفاتورة بحالتها الجديدة، والفرق حركات في المخزون وحساب المورد';

-- -----------------------------------------------------------------------------------------------------
-- 5) الفاتورة المحفوظة في «بحث» (F3): زي 202612093100، وزيادة «آخر تعديل» وهل تتعدل
create or replace function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_kind = 'purchase' then
    perform ph.require_role(array['owner', 'manager', 'pharmacist']);
    select jsonb_build_object(
      'kind', 'purchase', 'id', i.id, 'code', coalesce(i.supplier_doc_no, i.legacy_no, i.no), 'our_no', i.no, 'day', i.invoice_date,
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'note', i.note, 'by', st.name,
      'at', to_char(i.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(i.total, 0), 'adjust', i.header_adjust, 'paid', i.paid_amount,
      'settled', exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = i.id),
      'return_no', (select coalesce(r.credit_note_no, r.no) from ph.purchase_returns r where r.purchase_id = i.id and r.status = 'posted' order by r.id limit 1),
      'source', i.source,
      'edit_block', ph.purchase_edit_block(i.id),
      'edits', (select count(*) from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_at', (select to_char(max(e.at) at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_by', (select st2.name from ph.purchase_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.purchase_id = i.id order by e.id desc limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'packs', l.packs, 'bonus', l.bonus_packs, 'price', l.public_price,
                 'disc', case when l.packs * l.public_price > 0 then round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4) end,
                 'cost', round(l.cost_total / l.packs, 3), 'total', l.cost_total, 'expiry', l.expiry,
                 'returned', exists (select 1 from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                     where r.purchase_id = i.id and rl.batch_id = l.batch_id)) order by l.id)
        from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id
        where l.invoice_id = i.id), '[]'::jsonb))
      into v
    from ph.purchase_invoices i
    join ph.suppliers s on s.id = i.supplier_id
    left join ph.locations lo on lo.id = i.location_id
    left join ph.staff st on st.user_id = i.by_user
    where i.id = p_id and i.status = 'posted';
  elsif p_kind = 'purchase_return' then
    perform ph.require_role(array['owner', 'manager']);
    select jsonb_build_object(
      'kind', 'purchase_return', 'id', x.id, 'code', coalesce(x.credit_note_no, x.legacy_no, x.no), 'our_no', x.no,
      'day', coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date),
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'by', st.name,
      'at', to_char(x.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(x.total, 0), 'adjust', x.header_adjust,
      'settled', exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = x.id),
      'purchase_no', (select coalesce(pi.supplier_doc_no, pi.no) from ph.purchase_invoices pi where pi.id = x.purchase_id),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'expiry', b.expiry, 'units', l.qty_units, 'parts', it.pack_parts, 'unit_name', it.unit_name,
                 'packs', round(l.qty_units / it.pack_parts, 2), 'price', b.public_price,
                 'disc', case when l.qty_units * b.public_price > 0
                              then round(100 * (1 - coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) / (l.qty_units / it.pack_parts * b.public_price)), 4) end,
                 'total', coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2))) order by it.name_en, b.expiry)
        from ph.purchase_return_lines l join ph.batches b on b.id = l.batch_id join ph.items it on it.id = b.item_id
        where l.return_id = x.id), '[]'::jsonb))
      into v
    from ph.purchase_returns x
    join ph.suppliers s on s.id = x.supplier_id
    left join ph.locations lo on lo.id = x.location_id
    left join ph.staff st on st.user_id = x.by_user
    where x.id = p_id and x.status = 'posted';
  else
    raise exception 'نوع مش معروف: %', p_kind;
  end if;
  return v;
end $$;

revoke all on function ph.purchase_edit_load(bigint), ph.edit_purchase(jsonb) from public, anon;
grant execute on function ph.purchase_edit_load(bigint), ph.edit_purchase(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/edit_purchase', '{purchases}'), ('rpc/purchase_edit_load', '{purchases}');
