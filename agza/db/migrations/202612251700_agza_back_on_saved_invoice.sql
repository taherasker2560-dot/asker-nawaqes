-- 202612251700_agza_back_on_saved_invoice — أجزا (2026-12-25): «−» على سطر في فاتورة مشتريات محفوظة، زي فارما فلاي.
-- قبل كده: الإشعار من شاشة الإدخال وقت الحفظ الأول بس، والفاتورة المحفوظة كانت بتقول «من مرتجع مشتريات»، والسطر اللي رجع مابيرجعش شرا تاني.
-- دلوقتي في «تعديل» الفاتورة (ph.edit_purchase):
--   «−» على سطر: بيرجع للمورد كله (بالبونص) في اشعار مربوط بالفاتورة بتكلفته، ومابيبقاش شرا في قانون التكلفة (زي Returned عندهم).
--     اللي اتباع أو اتنقل منه جزء مايرجعش كله: رسالة، والموجود بيرجع من «مرتجع مشتريات». وسطر جديد بـ«−» في التعديل زي وقت الإدخال.
--   «−» تاني على سطر راجع: بيتشال من اشعاره (والاشعار اللي فضي بيتمسح)، بضاعته بترجع المخزون، وحساب المورد بيرجع بيه، والسطر بيتعدّل عادي.
--   الاشعار اللي اتقفل في «سداد»: السطر مايتشالش منه.
--   والسطر الراجع اللي اتشال من الشاشة («حذف الصنف بعد ان كان مرتجعا»): بيرجع شرا الأول وبعدين بيتمسح.
-- الطلب: سطر الفاتورة {"line_id": 5, ..., "returned": true | false}. من غير returned السطر زي ما هو. والراجع اللي اتشال: "gone": [5].
-- الاشعار على فاتورة محفوظة (عمله أو شيله) للمالك والمدير بس، زي «مرتجع مشتريات» وحذفه. وقت الإدخال الأول زي ما هو.
-- ph.purchase_gone: «طلع منها خلاص» مابتعدّش اللي رجع للمورد باشعار الفاتورة نفسها (كان بيسأل «هيبقى بالسالب» من غير سبب).
-- الرجوع: drop function ph.purchase_line_unback(bigint, bigint), ph.value_line_batch(bigint); و ph.edit_purchase_core من 202612240100
--   و ph.save_purchase_core من 202612250400 و ph.purchase_edit_load من 202612170200 و ph.live_batch من 202612250900 و ph.purchase_gone من اللي قبلها؛
--   drop trigger item_cost_points_off on ph.item_cost_points; drop function ph.cost_points_off(); drop table ph.cost_points_off.

-- رقم نقطة التكلفة اللي اتشالت (السطر رجع للمورد): لو السطر رجع شرا بترجع بنفس دورها، ومابتبقاش «آخر شرا» قدام فاتورة اتسجلت بعدها في نفس اليوم
create table ph.cost_points_off (
  purchase_id bigint not null references ph.purchase_invoices(id),
  item_id     bigint not null references ph.items(id) deferrable,
  point_id    bigint not null,
  primary key (purchase_id, item_id)
);
alter table ph.cost_points_off enable row level security;
revoke all on ph.cost_points_off from public, anon, authenticated;
create function ph.cost_points_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into ph.cost_points_off as x (purchase_id, item_id, point_id)
  select o.purchase_id, o.item_id, max(o.id) from gone o where o.purchase_id is not null group by 1, 2
  on conflict (purchase_id, item_id) do update set point_id = greatest(x.point_id, excluded.point_id);
  return null;
end $$;
revoke all on function ph.cost_points_off() from public, anon, authenticated;
create trigger item_cost_points_off after delete on ph.item_cost_points referencing old table as gone for each statement execute function ph.cost_points_off();

create or replace function ph.purchase_gone(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name', x.name,
             'came', trim_scale(round(x.came / x.parts, 2)), 'gone', trim_scale(round((x.came - greatest(x.have, 0)) / x.parts, 2))) order by x.name)
    from (
      select m.item_id, i.name_en as name, greatest(i.pack_parts, 1) as parts,
             sum(m.qty_units) - coalesce((select sum(rl.qty_units) from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                          where r.purchase_id = p_id and r.status = 'posted' and rl.batch_id = m.batch_id), 0) as came,
             coalesce((select sum(b.qty_units) from ph.stock_balances b where b.batch_id = m.batch_id and b.location_id = m.location_id), 0) as have
      from ph.stock_moves m join ph.items i on i.id = m.item_id
      where m.doc_type = 'purchase' and m.doc_id = p_id
      group by m.item_id, i.name_en, i.pack_parts, m.batch_id, m.location_id
    ) x where x.came > 0 and x.have < x.came), '[]'::jsonb);
end $$;
create function ph.purchase_line_unback(p_purchase bigint, p_batch bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r      ph.purchase_returns;
  rl     ph.purchase_return_lines;
  bt     ph.batches;
  v_out  numeric;
  v_val  numeric;
  v_day  date;
  v_lday date;
  v_last boolean;
begin
  select x.* into r from ph.purchase_returns x join ph.purchase_return_lines y on y.return_id = x.id
   where x.purchase_id = p_purchase and y.batch_id = p_batch and x.status = 'posted' order by x.id desc limit 1 for update of x;
  if not found then raise exception 'السطر ده مالوش اشعار مرتجع على الفاتورة'; end if;
  if not ph.has_role(array['owner', 'manager']) then raise exception 'اشعار المرتجع على فاتورة محفوظة: للمالك والمدير بس' using errcode = '42501'; end if;
  if exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = r.id) then
    raise exception 'اشعار السطر ده اتقفل في «سداد»: مايتشالش من الفاتورة';
  end if;
  select * into rl from ph.purchase_return_lines y where y.return_id = r.id and y.batch_id = p_batch;
  select * into bt from ph.batches where id = p_batch;
  select coalesce(min(m.business_day), ph.business_day(r.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = r.id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = r.id;
  v_val := coalesce(rl.value, round(rl.qty_units * coalesce(bt.unit_cost, 0), 2));

  perform set_config('ph.editing_return', r.id::text, true);
  select coalesce(-sum(m.qty_units), 0) into v_out from ph.stock_moves m
   where m.doc_type = 'purchase_return' and m.doc_id = r.id and m.batch_id = p_batch;
  if v_out <> 0 then
    insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    values (v_day, bt.item_id, bt.id, r.location_id, v_out, bt.unit_cost, 'purchase_return', r.id);
  end if;
  delete from ph.purchase_return_lines y where y.return_id = r.id and y.batch_id = p_batch;
  v_last := not exists (select 1 from ph.purchase_return_lines y where y.return_id = r.id);
  if v_last then v_val := coalesce(r.total, 0); end if;             -- آخر سطر: الاشعار كله بيطلع بإجماليه
  if v_last then
    update ph.purchase_returns set status = 'deleted', header_adjust = 0, total = 0 where id = r.id;
  else
    update ph.purchase_returns set total = total - v_val where id = r.id;
  end if;
  if v_val <> 0 then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', r.supplier_id, v_val, 'purchase_return', r.id, 'سطر اترجع شرا على الفاتورة');
  end if;
  insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
  values (r.id, null, coalesce(r.total, 0), coalesce(r.total, 0) - v_val,
          jsonb_build_array(jsonb_build_object('kind', case when v_last then 'delete_return' else 'delete' end, 'code', r.credit_note_no, 'lines', 1,
            'item_id', bt.item_id, 'name', (select i.name_en from ph.items i where i.id = bt.item_id))),
          jsonb_build_object('id', r.id, 'code', r.credit_note_no, 'total', r.total, 'purchase_id', p_purchase,
            'line', jsonb_build_object('batch_id', p_batch, 'qty_units', rl.qty_units, 'value', rl.value)));
  perform set_config('ph.editing_return', '', true);
end $$;
revoke all on function ph.purchase_line_unback(bigint, bigint) from public, anon, authenticated;

-- «−» على سطر «بالقيمة» (الصنف اللي مالوش مخزون، زي كود 1 «أصناف متنوعة»): فارما فلاي بيرجّعه للمورد في اشعار الفاتورة زي أي سطر، وأجزا كان
-- بيرفضه. السطر بياخد تشغيلة لوحده من غير مخزون ولا صلاحية (زي ph.no_stock_batch)، فاشعاره بيتربط بيه هو، ومن غير حركة مخزون
create function ph.value_line_batch(p_line bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  x ph.purchase_invoice_lines;
  v bigint;
begin
  select * into strict x from ph.purchase_invoice_lines where id = p_line;
  perform ph.no_stock_batch(x.item_id);   -- التشغيلة العامة للصنف بتفضل الأولى: البيع والمرتجع عليها
  insert into ph.batches (item_id, public_price, source) values (x.item_id, x.public_price, 'unbatched') returning id into v;
  update ph.purchase_invoice_lines set batch_id = v where id = p_line;
  return v;
end $$;
revoke all on function ph.value_line_batch(bigint) from public, anon, authenticated;

-- نفس 202612250900، وبيع الصنف مابينزلش على تشغيلة سطر «بالقيمة» راجع
CREATE OR REPLACE FUNCTION ph.live_batch(p_item bigint, p_location smallint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v bigint;
begin
  select m.batch_id into v
  from ph.stock_moves m join ph.batches b on b.id = m.batch_id
  where m.item_id = p_item and m.location_id = p_location and (b.expiry is null or b.expiry >= current_date)
  order by m.at desc, m.id desc limit 1;
  if v is null then
    select m.batch_id into v
    from ph.stock_moves m join ph.batches b on b.id = m.batch_id
    where m.item_id = p_item and (b.expiry is null or b.expiry >= current_date)
    order by m.at desc, m.id desc limit 1;
  end if;
  if v is null then
    select b.id into v from ph.batches b
    where b.item_id = p_item and (b.expiry is null or b.expiry >= current_date) order by b.id desc limit 1;
  end if;
  -- صنف من غير أي حركة: التشغيلة العامة، مش تشغيلة سطر «بالقيمة» رجع للمورد (ph.value_line_batch)
  if exists (select 1 from ph.batches b where b.id = v and b.source = 'unbatched' and b.expiry is null) and not exists (select 1 from ph.stock_moves m where m.item_id = p_item and m.batch_id = v) then
    v := null;
  end if;
  v := coalesce(v, ph.no_stock_batch(p_item));
  -- «من غير فاتورة» من غير تكلفة ومفيهاش رصيد: الناقص عليها كان بيتعدّ في قيمة المخزون بصفر (لو فيها رصيد بتفضل زي ما هي)
  update ph.batches b set unit_cost = ph.component_cost(p_item)
  where b.id = v and b.source = 'unbatched' and b.expiry is null and b.unit_cost is null and ph.component_cost(p_item) is not null
    and not exists (select 1 from ph.stock_balances sb where sb.batch_id = v and sb.qty_units > 0);
  return v;
end $function$;

-- نفس 202612250400، و«−» على سطر «بالقيمة»
CREATE OR REPLACE FUNCTION ph.save_purchase_core(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_free  boolean;
  v_lid   bigint;
  v_lids  bigint[] := '{}';
  v_ltax  numeric[] := '{}';   -- ضريبة السطر اللي بيرجع بإشعار (بترجع معاه)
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
  select * into v_old from ph.purchase_invoices where supplier_id = v_sup.id and supplier_doc_no = v_doc order by id desc limit 1;
  -- زي فارما فلاي (2026-12-17): الشاشة سألت «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» واتقال نعم (dup_ok) = نفس الرقم مسموح
  if found and not coalesce((p ->> 'dup_ok')::boolean, false) then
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
    v_free := it.pass_through or not it.track_stock;   -- «بالقيمة» (2026-12-17): مالوش تشغيلة ولا صلاحية ولا حركة مخزون (ph.post_purchase_invoice)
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

    v_exp := case when v_free then null else (l ->> 'expiry')::date end;   -- «بالقيمة»: مالوش صلاحية
    if v_exp is not null and v_exp < date_trunc('month', current_date)::date and not v_back then
      raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
    end if;
    if v_exp is null and not v_free and coalesce(ph.item_has_expiry(it.id), false) then
      raise exception '% له تاريخ صلاحية: اكتبه', it.name_en;
    end if;

    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
    values (v_inv.id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp)
    returning id into v_lid;
    if v_back then
      if v_free then perform ph.value_line_batch(v_lid); end if;
      v_lids := v_lids || v_lid;
      begin
        v_ltax := v_ltax || round(coalesce(nullif(l ->> 'tax', '')::numeric, 0) * (v_packs + v_bonus), 2);
      exception when others then
        raise exception 'ضريبة % رقم بس', it.name_en;
      end;
    end if;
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
    select v_ret, pl.batch_id, (pl.packs + pl.bonus_packs) * it2.pack_parts, pl.cost_total + v_ltax[array_position(v_lids, pl.id)]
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
end $function$;

-- نفس 202612170200، والسطر «بالقيمة» اللي راجع بيفضل «بالقيمة» على الشاشة
CREATE OR REPLACE FUNCTION ph.purchase_edit_load(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    'cost_mode', coalesce(x.cost_mode, false),
    'lines', coalesce((select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'vat_pct', coalesce(lv.vat_pct, 0), 'patch', pp.patch_no,
                                                                  'cost_exact', round(pl.cost_total / nullif(pl.packs, 0), 12),
                                                                  'stockless', pl.id is not null
                                                                    and (pl.batch_id is null or exists (select 1 from ph.batches b where b.id = pl.batch_id and b.source = 'unbatched'))
                                                                    and coalesce((select i.pass_through or not i.track_stock from ph.items i where i.id = pl.item_id), false))
                                        || ph.packs_split((t.x ->> 'packs')::numeric, (t.x ->> 'parts')::integer) order by t.o)
                       from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
                       left join ph.purchase_invoice_lines pl on pl.id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_vat lv on lv.line_id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_patch pp on pp.line_id = (t.x ->> 'line_id')::bigint), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION ph.edit_purchase_core(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_free    boolean;        -- «بالقيمة»: سطر من غير تشغيلة ولا حركة مخزون
  v_sum     numeric := 0;
  v_net     numeric;
  v_lines   boolean := false;  -- سطر اتضاف أو اتعدّل أو اتمسح
  v_oday    date;
  v_nday    date;
  v_pts    jsonb;
  v_pitems  bigint[];
  v_from    date;
  v_ret     boolean;            -- «−» على السطر ده
  v_rets    bigint[] := '{}';   -- السطور اللي بترجع للمورد في الحفظ ده
  v_rtax    numeric[] := '{}';
  v_rqty    jsonb := '{}';      -- كمية كل سطر راجع في الاشعار، بالوحدة
  v_rid     bigint;
  v_rno     text;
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
  if not coalesce((p ->> 'dup_ok')::boolean, false)   -- «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم (2026-12-17)
     and exists (select 1 from ph.purchase_invoices x where x.supplier_id = v_sup.id and x.supplier_doc_no = v_doc and x.id <> v_id) then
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

  -- «−» تاني على سطر راجع («متأكد من ازالة ارجاع هذا الصنف على الفاتورة؟»): بيتشال من اشعاره وبيرجع سطر شرا عادي، قبل أي تعديل عليه
  for ol in select x.* from jsonb_array_elements(p -> 'lines') t join ph.purchase_invoice_lines x on x.id = (t ->> 'line_id')::bigint and x.invoice_id = v_id
            where (t ->> 'returned') = 'false' and x.batch_id = any (v_back)
            union
            select x.* from ph.purchase_invoice_lines x where x.invoice_id = v_id and x.batch_id = any (v_back)
              and x.id in (select z::bigint from jsonb_array_elements_text(coalesce(p -> 'gone', '[]')) z) order by 1 loop
    perform ph.purchase_line_unback(v_id, ol.batch_id);
    -- والسطر «بالقيمة» بيرجع زي ما كان: من غير تشغيلة (ph.value_line_batch)
    update ph.purchase_invoice_lines x set batch_id = null
     where x.id = ol.id and exists (select 1 from ph.batches b where b.id = ol.batch_id and b.source = 'unbatched');
    v_back := array_remove(v_back, ol.batch_id);
    v_changes := v_changes || jsonb_build_object('kind', 'unback', 'item_id', ol.item_id, 'name', (select i.name_en from ph.items i where i.id = ol.item_id),
      'after', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry));
    v_items := v_items || ol.item_id;
    v_lines := true;
  end loop;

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
    if v_lid is null and not it.active then
      raise exception '% ملغى: مايتشريش في فاتورة', it.name_en;
    end if;
    -- «بالقيمة» (2026-12-17): الصنف اللي مالوش مخزون (كود 1 «أصناف متنوعة») في سطر جديد، أو سطره القديم اللي اتحفظ من غير تشغيلة.
    -- سطره القديم اللي ليه تشغيلة بيفضل زي الأول (الفرق حركة على تشغيلته)
    v_free := (it.pass_through or not it.track_stock) and (v_lid is null or ol.batch_id is null);
    v_ret := coalesce((l ->> 'returned')::boolean, false);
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
    elsif v_packs <> round(v_packs, 2) and (v_lid is null or v_packs is distinct from ol.packs) then   -- سطر قديم كميته زي ما هي بكسورها (أجزاء العلبة اتغيّرت بعده)
      raise exception 'كمية غلط في %', it.name_en;
    end if;    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_lid is not null and v_d1 < 0 and v_d1 > -0.01 then v_d1 := 0; end if;   -- شريط من علبة من غير خصم: الخصم الراجع من التكلفة بيطلع −0.0001 تقريب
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
    v_exp := case when v_free then null else (l ->> 'expiry')::date end;   -- «بالقيمة»: مالوش صلاحية
    if not v_free and (v_lid is null or v_exp is distinct from ol.expiry) then
      if v_exp is not null and v_exp < date_trunc('month', current_date)::date and not v_ret then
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
      if v_free then
        -- «بالقيمة»: السطر بقيمته بس، من غير تشغيلة ولا حركة
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, null)
        returning id into v_lid;
      else
        -- «اضافة صنف جديد»: تشغيلة وحركة دخول زي الترحيل
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (it.id, v_exp, v_price, round(v_cost / v_u1, 4), 'purchase')
        returning id into v_batch;
        insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_day, it.id, v_batch, v_inv.location_id, v_u1, round(v_cost / v_u1, 4), 'purchase', v_id);
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry, batch_id)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp, v_batch)
        returning id into v_lid;
      end if;
      v_keep := v_keep || v_lid;
      if it.public_price is null or v_price > it.public_price then update ph.items set public_price = v_price where id = it.id; end if;
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', it.id, 'name', it.name_en,
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    elsif (v_packs, v_bonus, v_price, v_cost, v_exp) is distinct from (ol.packs, ol.bonus_packs, ol.public_price, ol.cost_total, ol.expiry) then
      -- «تعديل الصنف»: الفرق في المخزون على تشغيلة السطر، والتشغيلة بصلاحيتها وسعرها وتكلفتها الجديدة
      if ol.batch_id is null and not v_free then raise exception 'سطر % مالوش تشغيلة: مايتعدلش', it.name_en; end if;
      -- والسطر «بالقيمة» (من غير تشغيلة): قيمته بس، مفيش حركة مخزون
      if not v_free then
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
      end if;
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
    if v_ret then
      v_rets := v_rets || v_lid;
      begin
        v_rtax := v_rtax || round(coalesce(nullif(l ->> 'tax', '')::numeric, 0) * (v_packs + v_bonus), 2);
      exception when others then
        raise exception 'ضريبة % رقم بس', it.name_en;
      end;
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

  -- «−» على سطر في فاتورة محفوظة («متأكد من ارجاع هذا الصنف على الفاتورة؟»، فارما فلاي): السطر بيرجع للمورد كله (بالبونص) في اشعار
  -- مربوط بالفاتورة بتكلفته، زي «−» وقت الإدخال. اللي اتباع منه مايرجعش
  if cardinality(v_rets) > 0 then
    if not ph.has_role(array['owner', 'manager']) then raise exception 'اشعار المرتجع على فاتورة محفوظة: للمالك والمدير بس' using errcode = '42501'; end if;
    for ol in select * from ph.purchase_invoice_lines x where x.id = any (v_rets) order by x.id loop
      select * into it from ph.items where id = ol.item_id;
      v_u1 := round((ol.packs + ol.bonus_packs) * it.pack_parts, 2);
      v_free := (it.pass_through or not it.track_stock) and ol.batch_id is null;
      if ol.batch_id is null and not v_free then
        raise exception '% كان «بالقيمة» (مالوش مخزون) وقت الفاتورة ودلوقتي ليه رصيد: رجّعه من «مرتجع مشتريات»', it.name_en;
      end if;
      if v_free then
        ol.batch_id := ph.value_line_batch(ol.id);   -- «بالقيمة»: مالوش رصيد يتقاس عليه
      else
        select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      end if;
      -- شريط من علبة اتغيّر عدد أجزائها بيتقرّب مع الرصيد، زيادة أو نقص 0.01: تقريب مش بيع، والاشعار بياخد الموجود كله
      if not v_free and v_bal <> v_u1 and abs(v_bal - v_u1) <= 0.02 and v_u1 > 0.02 and exists (select 1 from ph.item_parts_changes c where c.item_id = it.id) then v_u1 := v_bal; end if;
      v_rqty := v_rqty || jsonb_build_object(ol.id::text, v_u1);
      if not v_free and v_bal < v_u1 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): السطر مايرجعش كله، رجّع الموجود من «مرتجع مشتريات»', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u1 / greatest(it.pack_parts, 1), 2));
      end if;
      v_changes := v_changes || jsonb_build_object('kind', 'back', 'item_id', it.id, 'name', it.name_en,
        'after', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry));
      v_items := v_items || it.id;
      v_back := v_back || ol.batch_id;
    end loop;
    insert into ph.purchase_returns (supplier_id, location_id, reason, credit_note_no, source, return_date, purchase_id)
    values (v_sup.id, v_inv.location_id, 'other', left('~' || v_doc, 60), 'ph', current_date, v_id)
    returning id into v_rid;
    insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
    select v_rid, pl.batch_id, (v_rqty ->> pl.id::text)::numeric, pl.cost_total + v_rtax[array_position(v_rets, pl.id)]
    from ph.purchase_invoice_lines pl where pl.id = any (v_rets);
    v_rno := ph.book_purchase_return(v_rid);
    v_lines := true;
  end if;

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
    -- النقط بترجع بنفس دورها (رقمها القديم): التعديل مايخليش فاتورة قديمة «آخر شرا» قدام فاتورة اتسجلت بعدها في نفس اليوم.
    -- آخر سطر للصنف في الفاتورة هو اللي بيتحسب، فبياخد أكبر رقم كان ليها، وصنف جديد على الفاتورة بياخد رقم جديد
    v_pts := coalesce((select jsonb_object_agg(q.item_id, q.id) from (select c.item_id, max(c.id) as id from ph.item_cost_points c
                                                                      where c.purchase_id = v_id group by c.item_id) q), '{}'::jsonb);
    delete from ph.item_cost_points where purchase_id = v_id;
    v_nday := least(v_date, ph.business_day(v_inv.posted_at));
    insert into ph.item_cost_points (id, item_id, day, unit_cost, purchase_id) overriding system value
    select coalesce((v_pts ->> z.item_id::text)::bigint, (select f.point_id from ph.cost_points_off f where f.purchase_id = v_id and f.item_id = z.item_id), nextval(pg_get_serial_sequence('ph.item_cost_points', 'id'))), z.item_id, v_nday, z.uc, v_id
    from (select distinct on (x.item_id) x.id, x.item_id, round(x.cost_total / (x.packs * greatest(i.pack_parts, 1)), 4) as uc
          from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id
          where x.invoice_id = v_id and x.cost_total > 0 and not coalesce(x.batch_id = any (v_back), false)
            -- «بالقيمة»: مش شرا صنف. وصنف كان ليه رصيد وقت الشرا وبقى كارت بمكونات بعدين: شراه بيفضل زي ما هو
            and not (i.pass_through or (not i.track_stock and v_pts ->> x.item_id::text is null
                                        and not exists (select 1 from ph.cost_points_off f where f.purchase_id = v_id and f.item_id = x.item_id)))
          order by x.item_id, x.id desc) z
    order by z.id;
    -- الصنف pass_through (كود 1): تكلفة بيعه سعره (ph.sale_line_law_cost) مش من الفاتورة، فمابتتحسبش تاني
    v_items := array(select distinct t.u from unnest(v_items || v_pitems
                       || array(select x.item_id from ph.purchase_invoice_lines x where x.invoice_id = v_id)) as t(u)
                     join ph.items i on i.id = t.u where not i.pass_through);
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
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'return_no', v_rno, 'repeat', false);
end $function$;
revoke all on function ph.edit_purchase_core(jsonb) from public, anon, authenticated;
