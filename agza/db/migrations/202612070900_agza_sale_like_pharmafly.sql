-- 202612070900_agza_sale_like_pharmafly — أجزا المرحلة 2 (2026-12-07): البيع والمرتجع زي فارما فلاي.
-- اتعرف من نسخة فارما فلاي (قراية بس) ومن شاشة البيع اللي اتنسخت منها (ar/desk-pos.js):
--   1) سعر واحد للصنف: جدول رصيد فارما فلاي (Work) مافيهوش سعر لكل صلاحية، والسعر في كارت الصنف بس. فالبيع بسعر الصنف النهارده
--      مش سعر التشغيلة. الشريط = سعر العلبة ÷ عددها مقرّب لأقرب 5 قروش (زي سطور فارما فلاي). والسعر بيتغيّر من الشاشة للصنف
--      «سعر متغيّر» (VariableSalesPrice) و«أصناف متنوعة» بس.
--   2) الصلاحية اللي الكاشير يختارها (batch_id في السطر) بتطلع منها؛ ولو ماختارش: الأقرب صلاحية زي الأول.
--   3) البيع بالسالب: فارما فلاي سامح بيه، فالنقل بيفتح الإعداد ده لما التاريخ نفسه فيه بيع من غير رصيد (ph.import_sale_rules).
--   4) «/» (مبيعات غير مكودة) = سطر على «أصناف متنوعة» بالمبلغ اللي اتكتب ومن غير حركة مخزون (no_stock). البيع بكود الصنف
--      بيطلّع من الرصيد (كلام المالك 12-02: «علم علشان هتعمله لنا في السيستم بتاعنا برضو نفس الطريقة دي»).
--   5) الكارت «بالقرص» (ContainerItem ومحتواه في Ingredients): بيعه بيطلّع المحتوى من الصنف الأصلي على سطر بسعر صفر في نفس
--      الفاتورة، والكمية = كمية الكارت بالوحدة × وحدات المحتوى لكل وحدة (اتطابقت على كل سطور آخر التذاكر). الكارت نفسه مالوش رصيد.
--   6) خصم الفاتورة ممكن يبقى بالسالب = «زيادة» (تقريب لفوق)، زي فارما فلاي.
--   7) المرتجع ممكن يبقى فاتورة لوحده من غير فاتورة بيع أصلية (زي تذكرة المرتجع في فارما فلاي)، بنفس قواعد السعر والصلاحية.
-- الرجوع: post_sale و post_sale_return من db/07-sales.sql، و pos_lookup من 202611130900_app_screens، و health_check من
--   202612070700_agza_stock_ledger، وبعدين
--   drop function ph.import_sale_rules(), ph.sale_portions(bigint, smallint, numeric, bigint), ph.take_batch(bigint, smallint, bigint, numeric),
--   ph.no_stock_batch(bigint), ph.line_value(numeric, integer, numeric, numeric); drop table ph.item_contents, stage.item_contents;
--   alter table ph.sale_lines drop column content_of, drop column no_stock; alter table ph.items drop column variable_price;
--   alter table stage.items drop column variable_price; والقيدين اللي اتشالوا يرجعوا.

-- ---------------------------------------------------------------- الجداول
alter table ph.items add column variable_price boolean not null default false;
comment on column ph.items.variable_price is 'سعر متغيّر (فارما فلاي VariableSalesPrice): الكاشير يكتب سعر البيع، وجاهز فيه سعر الكارت';
alter table stage.items add column variable_price boolean not null default false;

-- محتوى الكارت «بالقرص»: بيع وحدة من الكارت بيطلّع qty_units من الصنف الأصلي
create table ph.item_contents (
  master_item_id bigint not null references ph.items (id),
  item_id        bigint not null references ph.items (id),
  qty_units      numeric(14, 4) not null check (qty_units > 0),
  primary key (master_item_id, item_id),
  check (master_item_id <> item_id)
);
comment on table ph.item_contents is 'الكارت «بالقرص»: كل وحدة بتتباع منه بتطلّع الكمية دي من الصنف الأصلي (فارما فلاي Ingredients)';
alter table ph.item_contents enable row level security;
create policy managers_read on ph.item_contents for select to authenticated using (ph.has_role(array['owner', 'manager']));
create policy staff_read on ph.item_contents for select to authenticated using (ph.has_role(array['pharmacist', 'cashier']));
create policy items_write on ph.item_contents for all to authenticated
  using (ph.has_role(array['owner', 'manager', 'pharmacist'])) with check (ph.has_role(array['owner', 'manager', 'pharmacist']));
grant select, insert, update, delete on ph.item_contents to authenticated;

create table stage.item_contents (
  master_code bigint not null,
  item_code   bigint not null,
  qty_units   numeric not null,
  primary key (master_code, item_code)
);
revoke all on stage.item_contents from public, anon, authenticated;

-- سطر البيع: سطر محتوى (بيتبع سطر الكارت)، وسطر من غير حركة مخزون («/»، صنف مالوش رصيد، الكارت نفسه)
alter table ph.sale_lines add column content_of bigint references ph.sale_lines (id);
alter table ph.sale_lines add column no_stock boolean not null default false;
create index on ph.sale_lines (content_of) where content_of is not null;

-- «زيادة» على الفاتورة = خصم بالسالب (القيد discount <= subtotal فاضل)
alter table ph.sales drop constraint if exists sales_discount_check;

-- المرتجع من غير فاتورة أصلية مسموح للبيع الجديد كمان (مش لفارما فلاي بس)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'ph.sale_returns'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%pharmafly%' loop
    execute format('alter table ph.sale_returns drop constraint %I', c);
  end loop;
end $$;

-- ---------------------------------------------------------------- مساعدين
-- قيمة سطر زي فارما فلاي: العلبة بسعرها، والوحدة = سعر العلبة ÷ عددها مقرّب لأقرب 5 قروش
create function ph.line_value(p_pack_price numeric, p_parts integer, p_packs numeric, p_units numeric) returns numeric
language sql immutable set search_path = '' as $$
  select round(coalesce(p_packs, 0) * p_pack_price
             + coalesce(p_units, 0) * case when coalesce(p_parts, 1) <= 1 then p_pack_price
                                            else round(p_pack_price / p_parts / 0.05) * 0.05 end, 2)
$$;

-- تشغيلة «من غير صلاحية» للسطر اللي مابيحرّكش المخزون (سطر البيع لازم يبقى على تشغيلة)
create function ph.no_stock_batch(p_item bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select b.id into v from ph.batches b where b.item_id = p_item and b.source = 'unbatched' order by b.id limit 1;
  if v is null then
    insert into ph.batches (item_id, public_price, source)
    values (p_item, (select i.public_price from ph.items i where i.id = p_item), 'unbatched')
    returning id into v;
  end if;
  return v;
end $$;

-- الصلاحية اللي الكاشير اختارها: الكمية كلها منها. لو مش كفاية والبيع بالسالب مسموح، تنزل بالسالب زي فارما فلاي
create function ph.take_batch(p_item bigint, p_location smallint, p_batch bigint, p_units numeric)
returns table (batch_id bigint, qty_units numeric, public_price numeric, unit_cost numeric)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_b    ph.batches;
  v_have numeric;
begin
  select * into v_b from ph.batches b where b.id = p_batch and b.item_id = p_item;
  if not found then raise exception 'الصلاحية دي مش بتاعة الصنف ده'; end if;
  if v_b.expiry is not null and v_b.expiry < current_date then
    raise exception 'الصلاحية دي منتهية (%): مابتتباعش', to_char(v_b.expiry, 'MM/YYYY');
  end if;
  select sb.qty_units into v_have from ph.stock_balances sb
   where sb.item_id = p_item and sb.location_id = p_location and sb.batch_id = p_batch for update;
  if coalesce(v_have, 0) < p_units and not coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false) then
    raise exception 'الرصيد مايكفيش: % من الصلاحية دي (فيها %)', (select i.name_en from ph.items i where i.id = p_item), coalesce(v_have, 0)
      using errcode = '23514';
  end if;
  batch_id := v_b.id; qty_units := p_units; public_price := v_b.public_price; unit_cost := v_b.unit_cost;
  return next;
end $$;

-- منين الكمية تطلع: الصلاحية المختارة، أو الأقرب صلاحية
create function ph.sale_portions(p_item bigint, p_location smallint, p_units numeric, p_batch bigint)
returns table (batch_id bigint, qty_units numeric, unit_cost numeric)
language plpgsql security definer set search_path = '' as $$
begin
  if p_batch is not null then
    return query select t.batch_id, t.qty_units, t.unit_cost from ph.take_batch(p_item, p_location, p_batch, p_units) t;
  else
    return query select t.batch_id, t.qty_units, t.unit_cost from ph.pick_batches(p_item, p_location, p_units) t;
  end if;
end $$;
revoke all on function ph.line_value(numeric, integer, numeric, numeric), ph.no_stock_batch(bigint),
  ph.take_batch(bigint, smallint, bigint, numeric), ph.sale_portions(bigint, smallint, numeric, bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- ph.post_sale: فاتورة كاملة في نداء واحد
-- {
--   "client_uuid": "…",  "at": "2026-11-13T20:15:00+02:00",  "location_id": 1,  "shift_id": 5,
--   "customer_id": 100001,  "channel": "counter",  "discount": 0,  "override_limit": false,
--   "rx": {"patient": "…", "doctor": "…", "no": "…"},
--   "lines":    [{"item_id": 3, "packs": 1, "units": 1, "batch_id": 7, "price": 40, "no_stock": false}],
--   "payments": [{"method": "cash", "amount": 120}]        ← الباقي (لو فيه) آجل على العميل
-- }
--   batch_id اختياري (الصلاحية اللي الكاشير اختارها)، price سعر العلبة للصنف «سعر متغيّر» و«أصناف متنوعة» بس،
--   no_stock = «/» على «أصناف متنوعة»، discount بالسالب = «زيادة».
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.post_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_sale   ph.sales;
  v_loc    ph.locations;
  v_at     timestamptz := coalesce((p ->> 'at')::timestamptz, now());
  v_cust   ph.customers;
  v_shift  ph.shifts;
  l        jsonb;
  pay      jsonb;
  it       ph.items;
  ci       ph.items;
  b        record;
  c        record;
  v_need   numeric;
  v_cneed  numeric;
  v_pack   numeric;
  v_value  numeric;
  v_left   numeric;
  v_qleft  numeric;
  v_line   numeric;
  v_slash  boolean;
  v_first  bigint;
  v_lid    bigint;
  v_sub    numeric := 0;
  v_disc   numeric := coalesce((p ->> 'discount')::numeric, 0);
  v_total  numeric;
  v_paid   numeric := 0;
  v_credit numeric;
  v_amount numeric;
  v_method ph.payment_methods;
  v_acc    smallint;
  v_bal    numeric;
  v_items  bigint[] := '{}';
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'repeat', true);
  end if;

  if (p ->> 'location_id') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
  end if;
  if v_loc.id is null then raise exception 'مفيش مكان بيع'; end if;
  if (p ->> 'customer_id') is not null then
    select * into strict v_cust from ph.customers where id = (p ->> 'customer_id')::bigint;
  end if;
  if (p ->> 'shift_id') is not null then
    select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint;
  end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;

  -- صنف جدول (أو كارت محتواه صنف جدول): لازم اسم المريض والدكتور قبل أي حاجة
  if exists (select 1 from jsonb_array_elements(p -> 'lines') x join ph.items i on i.id = (x ->> 'item_id')::bigint where i.is_controlled
             union all
             select 1 from jsonb_array_elements(p -> 'lines') x join ph.item_contents ic on ic.master_item_id = (x ->> 'item_id')::bigint
             join ph.items i on i.id = ic.item_id where i.is_controlled)
     and (coalesce(btrim(p #>> '{rx,patient}'), '') = '' or coalesce(btrim(p #>> '{rx,doctor}'), '') = '') then
    raise exception 'في الفاتورة صنف جدول: لازم اسم المريض والدكتور';
  end if;

  insert into ph.sales (branch_id, location_id, at, business_day, shift_id, customer_id, channel, client_uuid,
                        rx_patient, rx_doctor, rx_no, note)
  values (v_loc.branch_id, v_loc.id, v_at, ph.business_day(v_at), v_shift.id, v_cust.id,
          coalesce(p ->> 'channel', 'counter'), v_uuid, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}', p ->> 'note')
  returning * into v_sale;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint and active;
    if not found then raise exception 'صنف مش موجود أو موقوف: %', l ->> 'item_id'; end if;
    if coalesce((l ->> 'units')::numeric, 0) > 0 and not it.sell_by_unit then
      raise exception '% مابيتباعش بالـ%', it.name_en, it.unit_name;
    end if;
    v_need := coalesce((l ->> 'packs')::numeric, 0) * it.pack_parts + coalesce((l ->> 'units')::numeric, 0);
    if v_need <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    v_items := v_items || it.id;

    -- «/» (مبيعات غير مكودة): على «أصناف متنوعة» بس، ومن غير حركة مخزون
    v_slash := coalesce((l ->> 'no_stock')::boolean, false);
    if v_slash and not it.pass_through then
      raise exception '«/» (مبيعات غير مكودة) بيتسجل على «أصناف متنوعة» بس، مش على %', it.name_en;
    end if;

    -- السعر: سعر الصنف الواحد (مش سعر التشغيلة)، والشاشة تغيّره للصنف «سعر متغيّر» و«أصناف متنوعة» بس
    if (l ->> 'price') is not null then
      if not (it.variable_price or it.pass_through) then
        raise exception 'سعر % ثابت: مايتغيّرش من شاشة البيع', it.name_en;
      end if;
      v_pack := (l ->> 'price')::numeric;
      if v_pack < 0 then raise exception 'سعر غلط في %', it.name_en; end if;
    else
      v_pack := it.public_price;
    end if;
    if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', it.name_en; end if;
    v_value := ph.line_value(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);
    v_first := null;

    if v_slash or not it.track_stock then
      -- مالوش رصيد («/»، خدمة، الكارت «بالقرص» نفسه): السطر بيتسجل من غير حركة مخزون
      insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, no_stock)
      values (v_sale.id, it.id, ph.no_stock_batch(it.id), v_need, round(v_value / v_need, 4), v_value, null, true)
      returning id into v_first;
      if it.is_controlled then
        insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
        values (v_sale.id, it.id, v_need, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
      end if;
      v_sub := v_sub + v_value;
    else
      -- الصلاحية المختارة أو الأقرب صلاحية؛ قيمة السطر بتتوزع على التشغيلات بالكمية
      v_left := v_value; v_qleft := v_need;
      for b in select * from ph.sale_portions(it.id, v_loc.id, v_need, (l ->> 'batch_id')::bigint) loop
        v_line := case when b.qty_units >= v_qleft then v_left else least(round(v_value * b.qty_units / v_need, 2), v_left) end;
        v_left := v_left - v_line; v_qleft := v_qleft - b.qty_units;
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost)
        values (v_sale.id, it.id, b.batch_id, b.qty_units, round(v_line / b.qty_units, 4), v_line, b.unit_cost)
        returning id into v_lid;
        v_first := coalesce(v_first, v_lid);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, it.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if it.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, it.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
        v_sub := v_sub + v_line;
      end loop;
    end if;

    -- الكارت «بالقرص»: المحتوى بيطلع من الصنف الأصلي على سطر بسعر صفر
    for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
      select * into ci from ph.items where id = c.item_id;
      v_cneed := round(v_need * c.qty_units, 2);
      continue when v_cneed <= 0 or not ci.track_stock;
      for b in select * from ph.sale_portions(ci.id, v_loc.id, v_cneed, null) loop
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, content_of)
        values (v_sale.id, ci.id, b.batch_id, b.qty_units, 0, 0, b.unit_cost, v_first);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, ci.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if ci.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, ci.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
      end loop;
    end loop;
  end loop;

  -- الخصم بالسالب = «زيادة» (تقريب لفوق)، زي فارما فلاي
  if v_disc > v_sub then raise exception 'الخصم (%) أكبر من الفاتورة (%)', v_disc, v_sub; end if;
  v_total := v_sub - v_disc;

  for pay in select * from jsonb_array_elements(coalesce(p -> 'payments', '[]')) loop
    v_amount := (pay ->> 'amount')::numeric;
    continue when coalesce(v_amount, 0) = 0 or pay ->> 'method' = 'credit';
    select * into v_method from ph.payment_methods where code = pay ->> 'method';
    if not found then raise exception 'طريقة دفع مش معروفة: %', pay ->> 'method'; end if;
    -- الكاش بيدخل درج الوردية لو فيه وردية، وغير كده الخزنة المتسجلة للطريقة
    v_acc := case when v_method.code = 'cash' and v_shift.id is not null then v_shift.account_id else v_method.account_id end;
    insert into ph.sale_payments (sale_id, method, account_id, amount) values (v_sale.id, v_method.code, v_acc, v_amount);
    insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, shift_id)
    values (v_at, v_sale.business_day, v_acc, v_amount, 'sale', v_sale.id, v_shift.id);
    v_paid := v_paid + v_amount;
  end loop;
  if v_paid > v_total then raise exception 'المدفوع (%) أكتر من الإجمالي (%): سجّل اللي اتاخد بس', v_paid, v_total; end if;

  -- الباقي آجل: لازم عميل، ومايعدّيش حده إلا بصلاحية
  v_credit := v_total - v_paid;
  if v_credit > 0 then
    if v_cust.id is null then raise exception 'فاضل % ومفيش عميل: اختار العميل أو كمّل الدفع', v_credit; end if;
    select coalesce(pb.balance, 0) into v_bal from ph.party_balances pb
     where pb.party_type = 'customer' and pb.party_id = v_cust.id;
    v_bal := coalesce(v_bal, 0);
    if v_bal + v_credit > v_cust.credit_limit
       and not (coalesce((p ->> 'override_limit')::boolean, false)
                and exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.active and s.can_override_limit)) then
      raise exception 'العميل % هيعدّي حده: الحد % وعليه % والفاتورة دي %', v_cust.name, v_cust.credit_limit, v_bal, v_credit
        using errcode = '23514';
    end if;
    insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
    values (v_at, v_sale.business_day, 'customer', v_cust.id, v_credit, 'sale', v_sale.id);
  end if;

  if v_cust.id is not null then
    update ph.customer_meds set last_bought = v_sale.business_day
     where customer_id = v_cust.id and item_id = any (v_items) and active;
  end if;

  update ph.sales
     set status = 'posted', posted_at = now(), subtotal = v_sub, discount = v_disc, total = v_total,
         paid = v_paid, on_credit = v_credit, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- مرتجع البيع
--   من فاتورة: {"client_uuid": "…", "sale_id": 12, "refund": "cash" | "credit", "shift_id": 7, "lines": [{"sale_line_id": 30, "qty_units": 1}]}
--     بيرجع لنفس التشغيلة، ومحتوى الكارت «بالقرص» بيرجع معاه.
--   لوحده (زي تذكرة المرتجع في فارما فلاي): {"client_uuid": "…", "location_id": 1, "customer_id": …, "refund": "cash", "shift_id": 7,
--     "lines": [{"item_id": 3, "packs": 1, "units": 0, "batch_id": 7, "price": 40, "no_stock": false}]}
--     بسعر الصنف (نفس قاعدة البيع)، وبيرجع للصلاحية المختارة أو آخر تشغيلة للصنف.
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.post_sale_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_ret    ph.sale_returns;
  s        ph.sales;
  l        jsonb;
  sl       ph.sale_lines;
  cl       ph.sale_lines;
  it       ph.items;
  ci       ph.items;
  c        record;
  v_loc    ph.locations;
  v_cust   ph.customers;
  v_done   numeric;
  v_qty    numeric;
  v_cq     numeric;
  v_need   numeric;
  v_pack   numeric;
  v_value  numeric;
  v_slash  boolean;
  v_batch  bigint;
  v_cost   numeric;
  v_total  numeric := 0;
  v_refund text;
  v_acc    smallint;
  v_shift  ph.shifts;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.sale_returns where client_uuid = v_uuid;
  if found then return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'repeat', true); end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;

  if (p ->> 'sale_id') is not null then
    -- ------------------------------------------------ من فاتورة بيع
    select * into strict s from ph.sales where id = (p ->> 'sale_id')::bigint;
    if s.status <> 'posted' then raise exception 'الفاتورة دي مش مرحّلة'; end if;
    v_refund := coalesce(p ->> 'refund', case when s.on_credit > 0 then 'credit' else 'cash' end);
    if v_refund = 'credit' and s.customer_id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid)
    values (ph.next_doc_no('SR', s.branch_id), s.id, s.location_id, s.customer_id, v_refund, v_uuid) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into strict sl from ph.sale_lines where id = (l ->> 'sale_line_id')::bigint and sale_id = s.id;
      if sl.content_of is not null then raise exception 'رجّع الكارت نفسه: المحتوى بيرجع معاه'; end if;
      v_qty := (l ->> 'qty_units')::numeric;
      select coalesce(sum(rl.qty_units), 0) into v_done from ph.sale_return_lines rl where rl.sale_line_id = sl.id;
      if v_qty <= 0 or v_done + v_qty > sl.qty_units then
        raise exception 'مايتنفعش ترجّع % (اتباع % ورجع قبل كده %)', v_qty, sl.qty_units, v_done;
      end if;
      -- القيمة بنفس سعر البيع بعد نصيبها من خصم الفاتورة («الزيادة» مابترجعش)
      v_value := round(sl.line_total * v_qty / sl.qty_units * (1 - greatest(s.discount, 0) / nullif(s.subtotal, 0)), 2);
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, sl.id, sl.item_id, sl.batch_id, v_qty, v_value);
      if not sl.no_stock and (select i.track_stock from ph.items i where i.id = sl.item_id) then
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (sl.item_id, sl.batch_id, s.location_id, v_qty, sl.unit_cost, 'sale_return', v_ret.id);
      end if;
      -- محتوى الكارت «بالقرص» بيرجع بنفس النسبة
      for cl in select * from ph.sale_lines x where x.content_of = sl.id order by x.id loop
        v_cq := round(cl.qty_units * v_qty / sl.qty_units, 2);
        continue when v_cq <= 0;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, cl.id, cl.item_id, cl.batch_id, v_cq, 0);
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (cl.item_id, cl.batch_id, s.location_id, v_cq, cl.unit_cost, 'sale_return', v_ret.id);
      end loop;
      v_total := v_total + v_value;
    end loop;
  else
    -- ------------------------------------------------ لوحده من غير فاتورة أصلية
    if (p ->> 'location_id') is not null then
      select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
    else
      select * into v_loc from ph.locations where is_default_sale order by id limit 1;
    end if;
    if v_loc.id is null then raise exception 'مفيش مكان بيع'; end if;
    if (p ->> 'customer_id') is not null then
      select * into strict v_cust from ph.customers where id = (p ->> 'customer_id')::bigint;
    end if;
    v_refund := coalesce(p ->> 'refund', 'cash');
    if v_refund = 'credit' and v_cust.id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid)
    values (ph.next_doc_no('SR', v_loc.branch_id), null, v_loc.id, v_cust.id, v_refund, v_uuid) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into it from ph.items where id = (l ->> 'item_id')::bigint;
      if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
      if coalesce((l ->> 'units')::numeric, 0) > 0 and not it.sell_by_unit then
        raise exception '% مابيتباعش بالـ%', it.name_en, it.unit_name;
      end if;
      v_need := coalesce((l ->> 'packs')::numeric, 0) * it.pack_parts + coalesce((l ->> 'units')::numeric, 0);
      if v_need <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
      v_slash := coalesce((l ->> 'no_stock')::boolean, false);
      if v_slash and not it.pass_through then
        raise exception '«/» (مبيعات غير مكودة) بيتسجل على «أصناف متنوعة» بس، مش على %', it.name_en;
      end if;
      if (l ->> 'price') is not null then
        if not (it.variable_price or it.pass_through) then raise exception 'سعر % ثابت: مايتغيّرش من الشاشة', it.name_en; end if;
        v_pack := (l ->> 'price')::numeric;
        if v_pack < 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      else
        v_pack := it.public_price;
      end if;
      if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', it.name_en; end if;
      v_value := ph.line_value(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);

      if v_slash or not it.track_stock then
        v_batch := ph.no_stock_batch(it.id);
      else
        -- الصلاحية المختارة، أو آخر تشغيلة للصنف، أو «من غير صلاحية»
        v_batch := (l ->> 'batch_id')::bigint;
        if v_batch is not null and not exists (select 1 from ph.batches b where b.id = v_batch and b.item_id = it.id) then
          raise exception 'الصلاحية دي مش بتاعة الصنف ده';
        end if;
        v_batch := coalesce(v_batch, (select b.id from ph.batches b where b.item_id = it.id order by b.id desc limit 1), ph.no_stock_batch(it.id));
        select b.unit_cost into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (it.id, v_batch, v_loc.id, v_need, v_cost, 'sale_return', v_ret.id);
      end if;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, null, it.id, v_batch, v_need, v_value);

      -- محتوى الكارت «بالقرص» بيرجع للصنف الأصلي
      for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
        select * into ci from ph.items where id = c.item_id;
        v_cq := round(v_need * c.qty_units, 2);
        continue when v_cq <= 0 or not ci.track_stock;
        v_batch := coalesce((select b.id from ph.batches b where b.item_id = ci.id order by b.id desc limit 1), ph.no_stock_batch(ci.id));
        select b.unit_cost into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, null, ci.id, v_batch, v_cq, 0);
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (ci.id, v_batch, v_loc.id, v_cq, v_cost, 'sale_return', v_ret.id);
      end loop;
      v_total := v_total + v_value;
    end loop;
  end if;

  if v_refund = 'cash' then
    -- الفلوس بتطلع من درج الوردية المفتوحة دلوقتي (لو اتبعتت)، وإلا خزنة الكاش
    if (p ->> 'shift_id') is not null then
      select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint and status = 'open';
    end if;
    v_acc := coalesce(v_shift.account_id, (select pm.account_id from ph.payment_methods pm where pm.code = 'cash'));
    if v_total <> 0 then
      insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id) values (v_acc, -v_total, 'sale_return', v_ret.id, v_shift.id);
    end if;
  elsif v_total <> 0 then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('customer', v_ret.customer_id, -v_total, 'sale_return', v_ret.id);
  end if;
  -- الإجمالي بيتكتب مرة واحدة هنا (الجدول مالوش تريجر قفل على الرأس، والتعديل من برا ممنوع بالصلاحيات)
  update ph.sale_returns set total = v_total where id = v_ret.id;
  return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_total, 'repeat', false);
end $$;

-- بحث الكاشير: نفس اللي قبل، والسعر اللي بيبان = سعر الصنف الواحد اللي هيتباع بيه (مش سعر أقرب تشغيلة)
create or replace function ph.pos_lookup(q text, max_rows integer default 12)
returns table (id bigint, name_en text, name_ar text, pack_parts integer, pack_name text, unit_name text, sell_by_unit boolean,
               price_pack numeric, onhand_units numeric, nearest_expiry date, is_controlled boolean, needs_rx boolean,
               gkey text, exact boolean)
language sql stable security definer set search_path = '' as $$
  with hits as (
    select b.item_id as id, true as exact from ph.item_barcodes b where b.barcode = btrim(q)
    union all
    select i.id, i.id::text = btrim(q) from ph.items i
    where i.active and char_length(btrim(q)) >= 2
      and (i.name_en ilike '%' || btrim(q) || '%' or i.name_ar ilike '%' || btrim(q) || '%' or i.id::text = btrim(q))
  ), best as (select h.id, bool_or(h.exact) as exact from hits h group by h.id)
  select i.id, i.name_en, i.name_ar, i.pack_parts, i.pack_name, i.unit_name, i.sell_by_unit,
         i.public_price, coalesce(o.units, 0), fb.expiry, i.is_controlled, i.needs_rx, i.gkey, b.exact
  from best b
  join ph.items i on i.id = b.id and i.active
  left join ph.v_onhand o on o.item_id = i.id
  left join lateral (
    select bt.expiry from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
    join ph.locations l on l.id = sb.location_id and l.is_default_sale
    where sb.item_id = i.id and sb.qty_units > 0 and (bt.expiry is null or bt.expiry >= current_date)
    order by bt.expiry nulls last, bt.id limit 1
  ) fb on true
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
  order by b.exact desc, (coalesce(o.units, 0) > 0) desc, i.name_en
  limit least(greatest(coalesce(max_rows, 12), 1), 50)
$$;

-- -----------------------------------------------------------------------------------------------------
-- النقل: قواعد البيع من فارما فلاي (بعد ph.import_history): «سعر متغيّر»، ومحتوى الكروت «بالقرص»، والبيع بالسالب
-- -----------------------------------------------------------------------------------------------------
create function ph.import_sale_rules() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.item_contents) then raise exception 'قواعد البيع اتنقلت قبل كده'; end if;
  update ph.items i set variable_price = true from stage.items s where s.code = i.id and s.variable_price and not i.variable_price;
  insert into ph.item_contents (master_item_id, item_id, qty_units)
  select c.master_code, c.item_code, round(c.qty_units, 4)
  from stage.item_contents c
  where c.qty_units > 0 and c.master_code <> c.item_code
    and c.master_code in (select id from ph.items) and c.item_code in (select id from ph.items);
  -- فارما فلاي سامح بالبيع من غير رصيد: لو التاريخ فيه كده، الدفتر يسمح بيه زيه
  update ph.settings set allow_negative_stock = true
   where id = 1 and not allow_negative_stock
     and exists (select 1 from ph.import_issues where run_id = v_run and kind = 'sold_without_stock');
  select jsonb_build_object(
    'variable_price', (select count(*) from ph.items where variable_price),
    'contents', (select count(*) from ph.item_contents),
    'allow_negative_stock', (select allow_negative_stock from ph.settings where id = 1))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('sale_rules', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_sale_rules() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الفحص الذاتي: زي 202612070700، والقاعدة 5 مابتعدّش السطر اللي مابيحرّكش المخزون («/» والكارت نفسه)
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.health_check() returns table (check_name text, ok boolean, detail text)
language plpgsql stable security definer set search_path = '' set work_mem = '64MB' set jit = off as $$
declare
  n     bigint;
  n5    bigint;
  v_txt text;
begin
  -- من البرنامج: المالك والمدير بس. من اتصال مباشر بالقاعدة (سكريبتات اللاب): مسموح
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager']); end if;

  -- 1) رصيد كل تشغيلة = مجموع دفتر الحركة
  select count(*) into n from (
    select m.item_id from (select item_id, location_id, batch_id, sum(qty_units) q from ph.stock_moves group by 1, 2, 3) m
    full join ph.stock_balances b using (item_id, location_id, batch_id)
    where coalesce(m.q, 0) <> coalesce(b.qty_units, 0)) d;
  return query select 'الرصيد = دفتر الحركة', n = 0, n || ' تشغيلة مختلفة';

  -- 2) مفيش رصيد بالسالب (إلا لو الإعداد سامح)
  select count(*) into n from ph.stock_balances where qty_units < 0;
  return query select 'مفيش رصيد بالسالب',
    n = 0 or coalesce((select allow_negative_stock from ph.settings where id = 1), false), n || ' تشغيلة بالسالب';

  -- 3) حساب كل عميل ومورد = مجموع دفتره
  select count(*) into n from (
    select l.party_id from (select party_type, party_id, sum(amount) a from ph.party_ledger group by 1, 2) l
    full join ph.party_balances b using (party_type, party_id)
    where coalesce(l.a, 0) <> coalesce(b.balance, 0)) d;
  return query select 'الحسابات = دفتر الحسابات', n = 0, n || ' حساب مختلف';

  -- 4) و 5) في لفّة واحدة على فواتير البيع
  select count(*) filter (where s.subtotal <> coalesce(l.st, 0)
                             or s.total <> s.subtotal - s.discount
                             or s.paid + s.on_credit <> s.total
                             or s.paid <> coalesce(p.a, 0)),
         count(*) filter (where s.source <> 'pharmafly' and coalesce(l.q, 0) <> -coalesce(m.q, 0))
  into n, n5
  from ph.sales s
  left join (select x.sale_id, sum(x.line_total) as st, sum(x.qty_units) filter (where i.track_stock and not x.no_stock) as q
             from ph.sale_lines x join ph.items i on i.id = x.item_id group by 1) l on l.sale_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_payments group by 1) p on p.sale_id = s.id
  left join (select doc_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'sale' group by 1) m on m.doc_id = s.id
  where s.status = 'posted';
  -- 4) كل فاتورة بيع: الإجمالي = السطور − الخصم، والمدفوع + الآجل = الإجمالي، والدفع = المدفوع
  return query select 'حساب فواتير البيع مظبوط', n = 0, n || ' فاتورة';
  -- 5) كل سطر بيع ليه حركة مخزون بنفس الكمية (اللي مالوش رصيد أو «/» مالوش حركة). على البيع اللي اتعمل في أجزا بس:
  --    حركة تاريخ فارما فلاي من سلسلة أرصدته (سطر ما حرّكش الرصيد هناك مالوش حركة هنا)، وبتتراجع بالمقارنة مع فارما فلاي
  return query select 'البيع طلّع من المخزون نفس الكمية', n5 = 0, n5 || ' فاتورة';

  -- 6) كل فاتورة شرا: الإجمالي = تكلفة السطور + اللي على الفاتورة كلها (header_adjust)
  select count(*) into n from ph.purchase_invoices i
  left join (select invoice_id, sum(cost_total) as c from ph.purchase_invoice_lines group by 1) l on l.invoice_id = i.id
  where i.status = 'posted' and i.total <> coalesce(l.c, 0) + i.header_adjust;
  return query select 'حساب فواتير الشرا مظبوط', n = 0, n || ' فاتورة';

  -- 7) أرقام المستندات مسلسلة من غير فراغات ولا تكرار (لكل نوع وسنة). الرقم فريد في كل جدول، فبيتعد في جدوله
  select string_agg(k || ' ناقص ' || gap, '، ') into v_txt from (
    select k, max(mx) - sum(c) as gap from (
      select split_part(no, '-', 1) || '-' || split_part(no, '-', 2) as k, max(split_part(no, '-', 3)::integer) as mx, count(*) as c
      from (select no from ph.sales union all select no from ph.sale_returns union all select no from ph.purchase_invoices
            union all select no from ph.purchase_returns union all select no from ph.payments union all select no from ph.expenses
            union all select no from ph.stock_adjustments union all select no from ph.transfers union all select no from ph.stock_counts) x
      where no ~ '^[A-Z]+-[0-9]{4}-[0-9]+$'
      group by 1) t
    group by k) g
  where gap <> 0;
  return query select 'الأرقام مسلسلة', v_txt is null, coalesce(v_txt, '');

  -- 8) مفيش بيع من تشغيلة منتهية (بعد البرنامج ما اشتغل، مش تاريخ فارمافلاي)
  select count(*) into n from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.batches b on b.id = l.batch_id
  where s.source = 'ph' and b.expiry is not null and b.expiry < s.business_day;
  return query select 'مفيش بيع منتهي', n = 0, n || ' سطر';

  -- 9) وضع النقل مقفول
  return query select 'وضع النقل مقفول', not coalesce((select import_mode from ph.settings where id = 1), false), '';

  -- 10) مفيش وردية مفتوحة من أكتر من يوم (تنبيه)
  select count(*) into n from ph.shifts where status = 'open' and opened_at < now() - interval '24 hours';
  return query select 'الورديات اتقفلت', n = 0, n || ' وردية مفتوحة من أكتر من يوم';
end $$;
