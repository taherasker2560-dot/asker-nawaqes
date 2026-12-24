-- 202612250200_agza_piasters
-- المطلوب: فروق القروش اللي فاضلة بين أجزا وفارما فلاي (طلب المالك 2026-12-24: «و صلح فرق القروش معاك»).
--   1) «عمليات تبادل البضائع» وعرض الأسعار و«حجز بضائع» و«فاتورة مبيعات غير مرصدة»: الاجمالي كان مجموع السطور، وكل سطر شرايط مرفوع لوحده
--      لأقرب 5 قروش. فارما فلاي بيجمع القيم بكسورها ويرفع الاجمالي مرة واحدة (زي فاتورة البيع عندنا من #806)، فـ3 سطور من علبة بـ100 على 3
--      = 100.00 مش 100.05. و«تسليم» الحجز بيعمل فاتورة بنفس الاجمالي.
--   2) تكلفة سطر رجع على كذا مرة: كل مرتجع كان بيتقرّب لوحده، فمجموعهم ممكن يفرق قرش عن تكلفة السطر. دلوقتي بالتراكم.
--      وكذلك محتوى الكارت «بالقرص» اللي رجع على كذا مرة: الرصيد بيرجع كامل.
--   3) تغيير «الوحدات بالعبوة» لعدد مابيتقسمش ورجوعه (3 ← 2 ← 3): الشريط كان بيرجع 1.01. دلوقتي الرقم من غير تقريب متشال، ويرجع زي ما كان.
--      والمرتجع اللي بيكمّل سطر اتباع بعدد أجزاء تاني بيشيل نفس كمية السطر من غير تقريب، والرصيد بيتحسب من دفتر الحركة.
--   4) «حفظ للإسترجاع» (S): لو الرد ضاع والتذكرة اتحفظت، المحاولة التانية بتعدّل نفس التذكرة بدل ما تتكرر، والتحميل كذلك مابيضيّعش الفاتورة.
--   5) «تسليم» الحجز: المبلغ اللي بيتقال قبل التسليم من الدفتر (بأسعار وعروض وضريبة دلوقتي)، وكان مجموع الأصناف بس.
--   (الجديد بس: المستندات اللي اتحفظت قبل كده زي ما هي. الجملة زي ما هي.)
-- الرجوع: الدوال من ملفاتها قبل كده، و drop table ph.item_parts_exact; drop function ph.line_over, ph.round_total, ph.part_value, ph.parts_rescale, ph.parts_return_exact, ph.reservation_sale, ph.drop_held_uuid;
--   و alter table ph.held_sales drop column client_uuid, drop column taken_token.

-- اللي السطر اترفع بيه فوق قيمته بالكسور (سطور الأجزاء بس، زي ph.line_value)
create function ph.line_over(p_pack_price numeric, p_parts integer, p_packs numeric, p_units numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when coalesce(p_parts, 1) <= 1 or coalesce(p_units, 0) % p_parts = 0 then 0
              else ph.line_value(p_pack_price, p_parts, p_packs, p_units) - (coalesce(p_packs, 0) * p_pack_price + p_units * p_pack_price / p_parts) end
$$;

-- «تقريب اجمالى الفاتورة» (settings.total_round) زي شاشة البيع (riseC في sales.js): المجموع بكسوره، ونص القرش بيقع، وبيترفع لفوق مرة واحدة
create function ph.round_total(p_gross numeric, p_over numeric default 0) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when s.step <= 0.01 or p_gross <= 0 then p_gross
              else greatest(0, round(ceil(round((p_gross - coalesce(p_over, 0) - 0.005) / s.step, 6)) * s.step, 2)) end
  from (select coalesce((select x.total_round from ph.settings x where x.id = 1), 0) as step) s
$$;

-- نصيب p_qty من p_value (قيمة كمية p_of)، بعد اللي راح منه قبل كده (p_done): مجموع الأنصبة = قيمة السطر بالقرش
create function ph.part_value(p_qty numeric, p_done numeric, p_value numeric, p_of numeric default 1) returns numeric
language sql immutable set search_path = '' as $$
  select round((p_done + p_qty) * p_value / p_of, 2) - round(p_done * p_value / p_of, 2)
$$;
revoke all on function ph.line_over(numeric, integer, numeric, numeric), ph.round_total(numeric, numeric), ph.part_value(numeric, numeric, numeric, numeric) from public, anon;

-- اختيارات الشاشات + تقريب الاجمالي (الشاشة بتعرض نفس اللي الدفتر هيحفظه)
create or replace function ph.shop_options() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('purchase_max_diff', s.purchase_max_diff, 'purchase_validity_months', s.purchase_validity_months,
                            'new_item_variable_price', s.new_item_variable_price, 'tasks_at_start', s.tasks_at_start, 'total_round', s.total_round)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

create or replace function ph.save_exchange_doc(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_dir   text := p ->> 'direction';
  e       ph.exchanges;
  d       ph.exchange_docs;
  v_loc   ph.locations;
  l       jsonb;
  i       ph.items;
  r       record;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_qty   numeric;
  v_price numeric;
  v_line  numeric;
  v_sum   numeric := 0;
  v_over  numeric := 0;
  v_month text;
  v_have  numeric;
  v_left  numeric;
  v_batch bigint;
  v_cost  numeric;
  v_exp   date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into d from ph.exchange_docs x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', d.id, 'no', d.no, 'total', d.total, 'repeat', true); end if;
  end if;
  if v_dir is null or v_dir not in ('out', 'in') then raise exception 'نوع الحركة مش معروف'; end if;
  select * into e from ph.exchanges x where x.id = nullif(p ->> 'exchange_id', '')::bigint for update;
  if not found then raise exception 'اختار العملية'; end if;
  if e.settled then raise exception 'العملية دي اتقفلت (عمليات سابقة)'; end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف'; end if;
  select * into v_loc from ph.locations x where x.is_default_sale order by x.id limit 1;
  if not found then raise exception 'مفيش مخزن افتراضي'; end if;

  insert into ph.exchange_docs (no, exchange_id, direction, location_id, client_uuid)
  values (ph.next_doc_no(case v_dir when 'out' then 'XO' else 'XI' end, v_loc.branch_id, ph.business_day()), e.id, v_dir, v_loc.id, v_uuid)
  returning * into d;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = nullif(l ->> 'item_id', '')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    v_packs := round(coalesce(nullif(l ->> 'packs', '')::numeric, 0), 2);
    v_units := round(coalesce(nullif(l ->> 'units', '')::numeric, 0), 2);
    if i.pack_parts <= 1 and v_units > 0 then v_packs := v_packs + v_units; v_units := 0; end if;
    v_qty := v_packs * i.pack_parts + v_units;
    if v_packs < 0 or v_units < 0 or v_qty <= 0 or v_qty <> trunc(v_qty) then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    v_price := case when i.variable_price or i.public_price is null then nullif(l ->> 'price', '')::numeric else i.public_price end;
    if v_price is null or v_price < 0 then raise exception 'سطر %: «%» اكتب السعر', v_n, i.name_en; end if;
    v_month := nullif(l ->> 'expiry', '');
    if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'سطر %: تاريخ الصلاحية مش مظبوط', v_n; end if;
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    v_exp := null;

    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id for update;
    if v_dir = 'out' then
      -- من الصلاحية اللي اتختارت بس، ومايعدّيش الموجود فيها
      select coalesce(sum(sb.qty_units), 0) into v_have
      from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
        and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month);
      if v_have < v_qty then
        raise exception 'سطر %: «%» الكمية أكتر من الموجود%', v_n, i.name_en,
          case when v_month is null then '' else ' بنفس تاريخ الصلاحية' end;
      end if;
      v_left := v_qty;
      for r in select sb.batch_id, sb.qty_units, b.unit_cost, b.expiry from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
                 and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month)
               order by b.expiry nulls last, b.id loop
        exit when v_left <= 0;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (i.id, r.batch_id, v_loc.id, -least(v_left, r.qty_units), r.unit_cost, 'exchange', d.id);
        v_left := v_left - least(v_left, r.qty_units);
        v_exp := coalesce(v_exp, r.expiry);
      end loop;
    else
      if v_month is null and exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then
        raise exception 'سطر %: «%» له تاريخ صلاحية، اكتبه', v_n, i.name_en;
      end if;
      select b.id, b.unit_cost, b.expiry into v_batch, v_cost, v_exp from ph.batches b
      where b.item_id = i.id and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month
      order by b.id desc limit 1;
      if not found then
        select b.unit_cost into v_cost from ph.batches b where b.item_id = i.id and b.unit_cost is not null order by b.id desc limit 1;
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (i.id, (v_month || '-28')::date, i.public_price, v_cost, 'unbatched') returning id, expiry into v_batch, v_exp;
      end if;
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (i.id, v_batch, v_loc.id, v_qty, v_cost, 'exchange', d.id);
    end if;

    insert into ph.exchange_lines (doc_id, line_no, item_id, packs, units, price, expiry, line_total)
    values (d.id, v_n, i.id, v_packs, v_units, v_price, case when v_month is not null then v_exp end, v_line);
    v_sum := v_sum + v_line;
    v_over := v_over + ph.line_over(v_price, i.pack_parts, v_packs, v_units);
  end loop;

  update ph.exchange_docs x set total = ph.round_total(v_sum, v_over) where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'total', d.total, 'repeat', false);
end $$;

create or replace function ph.save_quote(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id    bigint := nullif(p ->> 'id', '')::bigint;
  q       ph.quotes;
  l       jsonb;
  i       ph.items;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_price numeric;
  v_line  numeric;
  v_sub   numeric := 0;
  v_over  numeric := 0;
  v_disc  numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_name  text := nullif(left(btrim(coalesce(p ->> 'customer_name', '')), 80), '');
  v_day   date := coalesce(nullif(p ->> 'date', '')::date, ph.business_day());
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is not null then
    select * into q from ph.quotes x where x.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('id', q.id, 'no', q.no, 'total', q.total, 'repeat', true);
    end if;
  end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف في العرض'; end if;
  if v_disc < 0 then raise exception 'الخصم مايبقاش بالسالب'; end if;
  if v_cust is not null and not exists (select 1 from ph.customers c where c.id = v_cust) then raise exception 'العميل مش موجود'; end if;
  if v_cust is not null then v_name := null; end if;

  if v_id is null then
    insert into ph.quotes (no, branch_id, quote_date, customer_id, customer_name, discount, note, client_uuid, created_by)
    values (ph.next_doc_no('QT', (select min(b.id) from ph.branches b), v_day), (select min(b.id) from ph.branches b), v_day, v_cust, v_name,
            v_disc, nullif(left(btrim(coalesce(p ->> 'note', '')), 300), ''), v_uuid, auth.uid())
    returning * into q;
  else
    update ph.quotes x set quote_date = v_day, customer_id = v_cust, customer_name = v_name, discount = v_disc,
      note = nullif(left(btrim(coalesce(p ->> 'note', '')), 300), ''), client_uuid = coalesce(v_uuid, x.client_uuid), updated_at = now()
    where x.id = v_id returning * into q;
    if not found then raise exception 'العرض ده مش موجود'; end if;
    delete from ph.quote_lines x where x.quote_id = q.id;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    v_packs := round(coalesce(nullif(l ->> 'packs', '')::numeric, 0), 2);
    v_units := round(coalesce(nullif(l ->> 'units', '')::numeric, 0), 2);
    if v_packs < 0 or v_units < 0 or v_packs + v_units <= 0 then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    if i.pack_parts <= 1 and v_units > 0 then v_packs := v_packs + v_units; v_units := 0; end if;
    v_price := case when i.variable_price or i.public_price is null then nullif(l ->> 'price', '')::numeric else i.public_price end;
    if v_price is null or v_price < 0 then raise exception 'سطر %: «%» اكتب السعر', v_n, i.name_en; end if;
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    insert into ph.quote_lines (quote_id, line_no, item_id, packs, units, price, line_total)
    values (q.id, v_n, i.id, v_packs, v_units, v_price, v_line);
    v_sub := v_sub + v_line;
    v_over := v_over + ph.line_over(v_price, i.pack_parts, v_packs, v_units);
  end loop;
  v_sub := ph.round_total(v_sub, v_over);   -- زي فاتورة البيع: الاجمالي بيترفع مرة واحدة قبل الخصم
  if v_disc > v_sub then raise exception 'الخصم أكبر من الاجمالي'; end if;
  update ph.quotes x set subtotal = v_sub, total = v_sub - v_disc where x.id = q.id returning * into q;
  return jsonb_build_object('id', q.id, 'no', q.no, 'total', q.total, 'repeat', false);
end $$;

create or replace function ph.save_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id    bigint := nullif(p ->> 'id', '')::bigint;
  r       ph.reservations;
  l       jsonb;
  i       ph.items;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_price numeric;
  v_line  numeric;
  v_sub   numeric := 0;
  v_over  numeric := 0;
  v_dep   numeric := round(coalesce(nullif(p ->> 'deposit', '')::numeric, 0), 2);
  v_old   numeric := 0;
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_name  text := nullif(left(btrim(coalesce(p ->> 'customer_name', '')), 80), '');
  v_day   date := coalesce(nullif(p ->> 'date', '')::date, ph.business_day());
  v_who   text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is not null then
    select * into r from ph.reservations x where x.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('id', r.id, 'no', r.no, 'total', r.total, 'deposit', r.deposit, 'repeat', true);
    end if;
  end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف في الحجز'; end if;
  if v_dep < 0 then raise exception 'مبلغ الحجز مايبقاش بالسالب'; end if;
  if v_cust is not null and not exists (select 1 from ph.customers c where c.id = v_cust) then raise exception 'العميل مش موجود'; end if;
  if v_cust is not null then v_name := null; end if;
  if v_cust is null and v_name is null then raise exception 'اكتب اسم العميل'; end if;

  if v_id is null then
    insert into ph.reservations (no, branch_id, res_date, customer_id, customer_name, note, client_uuid, created_by)
    values (ph.next_doc_no('RS', (select min(b.id) from ph.branches b), v_day), (select min(b.id) from ph.branches b), v_day, v_cust, v_name,
            nullif(left(btrim(coalesce(p ->> 'note', '')), 300), ''), v_uuid, auth.uid())
    returning * into r;
  else
    select * into r from ph.reservations x where x.id = v_id for update;
    if not found then raise exception 'الحجز ده مش موجود'; end if;
    if r.status = 'delivered' then raise exception 'الحجز % اتسلّم: مايتعدّلش', r.no; end if;
    if r.status = 'cancelled' then raise exception 'الحجز % اتلغى: مايتعدّلش', r.no; end if;
    v_old := r.deposit;
    update ph.reservations x set res_date = v_day, customer_id = v_cust, customer_name = v_name,
      note = nullif(left(btrim(coalesce(p ->> 'note', '')), 300), ''), client_uuid = coalesce(v_uuid, x.client_uuid), updated_at = now()
    where x.id = r.id returning * into r;
    delete from ph.reservation_lines x where x.reservation_id = r.id;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    v_packs := round(coalesce(nullif(l ->> 'packs', '')::numeric, 0), 2);
    v_units := round(coalesce(nullif(l ->> 'units', '')::numeric, 0), 2);
    if v_packs < 0 or v_units < 0 or v_packs + v_units <= 0 then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    if i.pack_parts <= 1 and v_units > 0 then v_packs := v_packs + v_units; v_units := 0; end if;
    v_price := case when i.variable_price or i.public_price is null then nullif(l ->> 'price', '')::numeric else i.public_price end;
    if v_price is null or v_price < 0 then raise exception 'سطر %: «%» اكتب السعر', v_n, i.name_en; end if;
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    insert into ph.reservation_lines (reservation_id, line_no, item_id, packs, units, price, line_total)
    values (r.id, v_n, i.id, v_packs, v_units, v_price, v_line);
    v_sub := v_sub + v_line;
    v_over := v_over + ph.line_over(v_price, i.pack_parts, v_packs, v_units);
  end loop;
  v_sub := ph.round_total(v_sub, v_over);   -- زي الفاتورة اللي هتطلع منه
  if v_dep > v_sub then raise exception 'مبلغ الحجز (%) أكبر من اجمالى الاصناف (%)', v_dep, v_sub; end if;
  update ph.reservations x set total = v_sub, deposit = v_dep where x.id = r.id returning * into r;

  -- العربون في درج الكاش: الجديد كله، والتعديل بفرقه بس
  if v_dep <> v_old then
    v_who := coalesce((select c.name from ph.customers c where c.id = r.customer_id), r.customer_name, '');
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
    values (ph.cash_sale_account(), v_dep - v_old, 'reservation', r.id,
            left(case when v_old = 0 then 'عربون حجز ' else 'تعديل عربون حجز ' end || r.no || ': ' || v_who, 120));
  end if;
  return jsonb_build_object('id', r.id, 'no', r.no, 'total', r.total, 'deposit', r.deposit, 'repeat', false);
end $$;

-- الحجز لو اتسلّم دلوقتي: سطور الفاتورة ومجموعها (gross) واللي هيتدفع (due) بأسعار وعروض وضريبة دلوقتي. due فاضي = فيه صنف مالوش سعر
create function ph.reservation_sale(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with l as (
    select rl.line_no, rl.item_id, rl.packs, rl.units, i.pack_parts, case when i.variable_price or i.pass_through then rl.price end as own,
           case when i.variable_price or i.pass_through then rl.price else i.public_price end as price,
           ph.offer_pct(rl.item_id, now()) as pct, ph.sale_vat_pct(rl.item_id) as vat
    from ph.reservation_lines rl join ph.items i on i.id = rl.item_id where rl.reservation_id = p_id
  ), v as (
    select l.*, ph.offer_value(ph.line_value(l.price, l.pack_parts, l.packs, l.units), l.pct) as val,
           case when coalesce(l.pct, 0) = 0 then ph.line_over(l.price, l.pack_parts, l.packs, l.units) else 0 end as over   -- زي شاشة البيع
    from l
  ), t as (
    -- ضريبة الصنف فوق القيمة زي ph.post_sale، وإلا المدفوع بيطلع أقل من الإجمالي: الحجز مايتسلّمش أو الفرق يبقى آجل على العميل
    select count(*) as n, bool_or(v.price is null) as bad, sum(v.val + round(v.val * v.vat / 100, 2)) as gross, sum(v.over) as over,
           jsonb_agg(jsonb_build_object('item_id', v.item_id, 'packs', v.packs, 'units', v.units, 'price', v.own) order by v.line_no) as lines
    from v
  )
  select jsonb_build_object('n', t.n, 'lines', coalesce(t.lines, '[]'::jsonb), 'gross', case when not t.bad then t.gross end,
                            'due', case when not t.bad then ph.round_total(t.gross, t.over) end) from t
$$;
revoke all on function ph.reservation_sale(bigint) from public, anon, authenticated;

create or replace function ph.deliver_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := coalesce(nullif(p ->> 'client_uuid', '')::uuid, pg_catalog.gen_random_uuid());
  r       ph.reservations;
  v_now   jsonb;
  v_lines jsonb;
  v_total numeric;
  v_sale  jsonb;
  v_sno   text;
  v_due   numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into r from ph.reservations x where x.id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'الحجز ده مش موجود'; end if;
  if r.status = 'delivered' then
    select s.no into v_sno from ph.sales s where s.id = r.sale_id and s.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('id', r.id, 'sale_no', v_sno, 'total', (select s.total from ph.sales s where s.id = r.sale_id),
                                'deposit', r.deposit, 'collect', (select s.total from ph.sales s where s.id = r.sale_id) - r.deposit, 'repeat', true);
    end if;
    raise exception 'الحجز % اتسلّم قبل كده', r.no;
  end if;
  if r.status = 'cancelled' then raise exception 'الحجز % اتلغى', r.no; end if;

  -- السطور بنفس قاعدة البيع: السعر من الشاشة للصنف «سعر متغيّر» بس، وغير كده سعر الصنف دلوقتي وعرضه لو عليه عرض
  v_now := ph.reservation_sale(r.id);
  if (v_now ->> 'n')::int = 0 then raise exception 'مفيش أصناف في الحجز'; end if;
  if v_now ->> 'due' is null then raise exception 'صنف في الحجز مالوش سعر: اكتب سعره في كارت الصنف'; end if;
  v_lines := v_now -> 'lines';
  v_total := (v_now ->> 'gross')::numeric;
  v_due := (v_now ->> 'due')::numeric;   -- والرفع بيتسجل على خصم الفاتورة (بالسالب = زيادة) زي شاشة البيع
  v_sale := ph.post_sale(jsonb_build_object('client_uuid', v_uuid, 'customer_id', r.customer_id, 'lines', v_lines, 'discount', v_total - v_due,
              'note', left('تسليم حجز ' || r.no || coalesce(' · ' || r.customer_name, ''), 300),
              'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', v_due))));
  if r.deposit <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
    values (ph.cash_sale_account(), -r.deposit, 'reservation', r.id,
            left('عربون الحجز ' || r.no || ' اتخصم من فاتورة ' || (v_sale ->> 'no'), 120));
  end if;
  update ph.reservations x set status = 'delivered', sale_id = (v_sale ->> 'sale_id')::bigint, closed_at = now(), closed_by = auth.uid()
   where x.id = r.id;
  return jsonb_build_object('id', r.id, 'sale_no', v_sale ->> 'no', 'total', (v_sale ->> 'total')::numeric, 'deposit', r.deposit,
                            'collect', (v_sale ->> 'total')::numeric - r.deposit, 'repeat', false);
end $$;

create or replace function ph.save_unposted_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_name  text := btrim(regexp_replace(coalesce(p ->> 'customer_name', ''), '\s+', ' ', 'g'));
  v_at    timestamptz := nullif(p ->> 'doc_at', '')::timestamptz;
  v_disc  numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_ref   text := nullif(btrim(coalesce(p ->> 'sale_no', '')), '');
  v_sale  ph.sales;
  v_loc   ph.locations;
  d       ph.unposted_sales;
  l       jsonb;
  i       ph.items;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_price numeric;
  v_line  numeric;
  v_sum   numeric := 0;
  v_over  numeric := 0;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into d from ph.unposted_sales x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', d.id, 'no', d.no, 'gross', d.gross, 'discount', d.discount, 'net', d.gross - d.discount, 'repeat', true); end if;
  end if;
  if v_name = '' then raise exception 'اكتب اسم العميل'; end if;
  if char_length(v_name) > 80 then raise exception 'اسم العميل طويل'; end if;
  if v_at is null then raise exception 'اكتب تاريخ ووقت الفاتورة'; end if;
  if v_at > now() + interval '5 minutes' then raise exception 'تاريخ الفاتورة لسه ماجاش'; end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف'; end if;
  if jsonb_array_length(p -> 'lines') > 200 then raise exception 'أصناف كتير في فاتورة واحدة'; end if;
  if v_ref is not null then
    select * into v_sale from ph.sales s where (s.no = upper(v_ref) or s.legacy_no = v_ref) and s.status = 'posted' order by s.id desc limit 1;
    if not found then raise exception 'مفيش فاتورة بيع بالرقم ده: %', v_ref; end if;
  end if;
  select * into v_loc from ph.locations x where x.is_default_sale order by x.id limit 1;
  if not found then raise exception 'مفيش مخزن افتراضي'; end if;

  insert into ph.unposted_sales (no, client_uuid, customer_name, customer_id, doc_at, sale_id, gross, discount, note)
  values (ph.next_doc_no('US', v_loc.branch_id, ph.business_day()), v_uuid, v_name, nullif(p ->> 'customer_id', '')::bigint, v_at, v_sale.id, 0, 0,
          nullif(btrim(coalesce(p ->> 'note', '')), ''))
  returning * into d;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = nullif(l ->> 'item_id', '')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    v_packs := coalesce(nullif(l ->> 'packs', '')::numeric, 0);
    v_units := case when i.pack_parts > 1 then coalesce(nullif(l ->> 'units', '')::numeric, 0) else 0 end;
    if v_packs < 0 or v_units < 0 or v_packs + v_units <= 0 then raise exception 'الكمية لازم أكبر من صفر: %', coalesce(i.name_ar, i.name_en); end if;
    v_price := round(coalesce(nullif(l ->> 'price', '')::numeric, i.public_price, 0), 2);
    if v_price < 0 then raise exception 'السعر مايبقاش بالسالب: %', coalesce(i.name_ar, i.name_en); end if;
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    v_sum := v_sum + v_line;
    v_over := v_over + ph.line_over(v_price, i.pack_parts, v_packs, v_units);
    insert into ph.unposted_sale_lines (doc_id, line_no, item_id, item_name, packs, units, parts, price, value)
    values (d.id, v_n, i.id, coalesce(i.name_en, i.name_ar), v_packs, v_units, greatest(i.pack_parts, 1), v_price, v_line);
  end loop;
  v_sum := ph.round_total(v_sum, v_over);   -- زي فاتورة البيع
  if v_disc < 0 then raise exception 'الخصم مايبقاش بالسالب'; end if;
  if v_disc > v_sum then raise exception 'الخصم أكبر من الفاتورة'; end if;
  update ph.unposted_sales x set gross = v_sum, discount = v_disc where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'gross', d.gross, 'discount', d.discount, 'net', d.gross - d.discount, 'repeat', false);
end $$;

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
  v_note   text := nullif(left(btrim(coalesce(p ->> 'note', '')), 300), '');   -- «مذكرة» (M) زي xMemo في فارما فلاي
  v_disc   numeric;   -- «الخصم» على المرتجع (شباك «مبيعات / مرتجعات» في فارما فلاي)
  v_vpct   numeric;   -- «ضريبة القيمة المضافة» اللي بترجع مع السطر
  v_vline  numeric;
  v_vat    numeric := 0;
  v_rl     bigint;
  v_crl    bigint;
  v_mv     bigint;
  -- فاتورة الجملة: السطر بيرجع بنصيبه من «الاضافة» و«ضريبة المبيعات» كمان (الدمغة على الفاتورة كلها مابترجعش في المرتجع العادي)
  v_wf     numeric := 1;
  -- «تعديل» فاتورة جملة (ph.wholesale_edit بس، جوه نفس العملية): الفاتورة كلها بترجع بإجماليها بالظبط، وآخر سطر بياخد الكسور
  v_full   boolean := coalesce(current_setting('ph.full_reversal', true), '') = 'on';
  v_n      integer := 0;
  v_cnt    integer;
  -- المرتجع بالقرش: كل سطر بيتحسب تراكمي (اللي رجع قبل كده + اللي راجع دلوقتي − اللي اتدفع فيه قبل كده)، ولما الفاتورة تكمل رجوع آخر سطر
  -- بياخد كسور التقريب: مجموع المرتجعات = اللي اتدفع في الفاتورة بالظبط
  v_up     numeric := 0;   -- قروش «تقريب الإجمالي» اللي بترجع مع آخر مرتجع
  v_net    numeric;   -- بضاعة الفاتورة بعد خصمها: نصيب السطر = قيمته × v_net ÷ مجموع السطور
  v_goods  numeric;   -- البضاعة من قيمة السطر، والباقي (v_value − v_goods) نصيبه من «الاضافة» و«ضريبة المبيعات» (والدمغة في التعديل)
  v_dval   numeric;
  v_dgoods numeric;
  v_dvat   numeric;
  v_last   boolean := false;   -- المرتجع ده بيكمّل الفاتورة كلها
  v_vlast  bigint;             -- آخر سطر عليه ضريبة، لو المرتجع بيكمّل كل السطور اللي عليها ضريبة
  v_sg     numeric := 0;
  v_tol    numeric := 0;
  v_diff   numeric;
  v_rem    record;
  v_out    numeric;   -- «المدفوع للعميل» في «مرتجعات آجلة»: فلوس بتطلع من الدرج وحسابه بينزل بيها (سند رد فلوس RF)
  v_rpay   jsonb;
begin
  -- «السماح للكاشير بعمل مرتجع» (فارما فلاي NoReturnForNonAdmin): مقفول = المالك والمدير والصيدلي بس زي الأول
  perform ph.require_role(case when (select cfg.cashier_returns from ph.settings cfg where cfg.id = 1)
                               then array['owner', 'manager', 'pharmacist', 'cashier'] else array['owner', 'manager', 'pharmacist'] end);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.sale_returns where client_uuid = v_uuid;
  if found then return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'vat', v_ret.vat, 'repeat', true); end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;
  if nullif(btrim(coalesce(p ->> 'discount', '')), '') is not null and btrim(p ->> 'discount') !~ '^-?[0-9]+(\.[0-9]+)?$' then
    raise exception 'الخصم أرقام بس';
  end if;
  v_disc := round(coalesce(nullif(btrim(coalesce(p ->> 'discount', '')), '')::numeric, 0), 2);
  -- بالسالب كان هيبقى «زيادة» على اللي بيرجع للعميل: مش مسموح
  if v_disc < 0 then raise exception 'الخصم على المرتجع مايبقاش بالسالب'; end if;
  if nullif(btrim(coalesce(p ->> 'paid_out', '')), '') is not null and btrim(p ->> 'paid_out') !~ '^-?[0-9]+(\.[0-9]+)?$' then
    raise exception 'المدفوع للعميل أرقام بس';
  end if;
  v_out := round(coalesce(nullif(btrim(coalesce(p ->> 'paid_out', '')), '')::numeric, 0), 2);
  if v_out < 0 then raise exception 'المدفوع للعميل مايبقاش بالسالب'; end if;

  if (p ->> 'sale_id') is not null then
    -- ------------------------------------------------ من فاتورة بيع
    select * into strict s from ph.sales where id = (p ->> 'sale_id')::bigint for update;   -- مرتجعين في نفس اللحظة: التاني يستنى ويشوف اللي رجع
    v_wf := coalesce((select (1 + w.charge_pct / 100) * (1 + w.tax_pct / 100) from ph.sale_wholesale w where w.sale_id = s.id), 1);
    v_cnt := jsonb_array_length(p -> 'lines');
    v_net := s.subtotal - greatest(s.discount, 0);
    -- «تقريب اجمالى الفاتورة» اترفع كام قرش على العميل (متسجل زيادة أقل من خطوة التقريب): بيرجعله مع آخر مرتجع. «الزيادة» اللي اتكتبت بالإيد مابترجعش
    if v_wf = 1 and s.discount < 0 and -s.discount < coalesce((select x.total_round from ph.settings x where x.id = 1), 0) then v_up := -s.discount; end if;
    with x as (
      select x.id, q.o, x.line_total as lt,
             x.qty_units > coalesce((select sum(rl.qty_units) from ph.sale_return_lines rl where rl.sale_line_id = x.id), 0) + coalesce(q.qty, 0) as more,
             exists (select 1 from ph.sale_line_vat v join ph.sale_lines y on y.id = v.line_id
                     where y.sale_id = s.id and y.item_id = x.item_id and y.content_of is null) as taxed
      from ph.sale_lines x
      left join (select (e.v ->> 'sale_line_id')::bigint as id, sum((e.v ->> 'qty_units')::numeric) as qty, max(e.o) as o
                 from jsonb_array_elements(p -> 'lines') with ordinality e(v, o) group by 1) q on q.id = x.id
      where x.sale_id = s.id and x.content_of is null)
    -- v_cnt = السطر اللي بياخد الكسور: آخر سطر راجع وله تمن (السطر المجاني مابيقدرش يشيل كسر بالسالب)
    select not bool_or(x.more), 0.01 * (1 + count(*)),
           case when not bool_or(x.more and x.taxed) then (select y.id from x y where y.taxed and y.o is not null order by (y.lt > 0) desc, y.o desc limit 1) end,
           coalesce(max(x.o) filter (where x.lt > 0), v_cnt)
    into v_last, v_tol, v_vlast, v_cnt from x;
    -- اللي رجع قبل كده من الفاتورة: القيمة، والبضاعة منها، والضريبة
    select coalesce(sum(rl.value), 0) as val, coalesce(sum(rl.value - rl.fee), 0) as goods, coalesce(sum(v.vat), 0) as vat into v_rem
    from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id left join ph.sale_return_line_vat v on v.line_id = rl.id
    where r.sale_id = s.id;
    if s.status <> 'posted' then raise exception 'الفاتورة دي مش مرحّلة'; end if;
    -- بيعة لسه عليها باقي ماتحصّلش (جزء من الثمن / للكاشير / توصيل لسه ماتسلّمش): المرتجع النقدي كان بيطلّع من الدرج فلوس مادخلتش،
    -- والباقي يفضل يتحصّل كامل. المرتجع منها بعد ما الباقي يتحصّل
    if s.open_kind is not null and s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0) > 0 then
      raise exception 'الفاتورة % لسه عليها % ماتحصّلتش: حصّل الباقي الأول وبعدين اعمل المرتجع', s.no,
        to_char(s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0), 'FM999999990.00');
    end if;
    -- المرتجع من فاتورة بياخد نصيبه من خصمها لوحده (تحت)
    if v_disc <> 0 then raise exception 'المرتجع من فاتورة بياخد خصمها لوحده: مايتكتبلوش خصم'; end if;
    v_refund := coalesce(p ->> 'refund', case when s.on_credit > 0 then 'credit' else 'cash' end);
    if v_refund = 'credit' and s.customer_id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid, note)
    values (ph.next_doc_no('SR', s.branch_id), s.id, s.location_id, s.customer_id, v_refund, v_uuid, v_note) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into strict sl from ph.sale_lines where id = (l ->> 'sale_line_id')::bigint and sale_id = s.id;
      if sl.content_of is not null then raise exception 'رجّع الكارت نفسه: المحتوى بيرجع معاه'; end if;
      v_qty := (l ->> 'qty_units')::numeric;
      select coalesce(sum(rl.qty_units), 0), coalesce(sum(rl.value), 0), coalesce(sum(rl.value - rl.fee), 0), coalesce(sum(v.vat), 0)
      into v_done, v_dval, v_dgoods, v_dvat
      from ph.sale_return_lines rl left join ph.sale_return_line_vat v on v.line_id = rl.id where rl.sale_line_id = sl.id;
      if v_qty <= 0 or v_done + v_qty > sl.qty_units then
        raise exception 'مايتنفعش ترجّع % (اتباع % ورجع قبل كده %)', v_qty, sl.qty_units, v_done;
      end if;
      -- القيمة بنفس سعر البيع بعد نصيبها من خصم الفاتورة («الزيادة» مابترجعش)
      v_n := v_n + 1;
      v_value := case when v_full and v_n = v_cnt then s.total - v_total
                      when v_full then coalesce(round(sl.line_total * v_qty / sl.qty_units * s.total / nullif(s.subtotal, 0), 2), 0)
                      else greatest(coalesce(round(sl.line_total * (v_done + v_qty) * v_net * v_wf / (sl.qty_units * nullif(s.subtotal, 0)), 2), 0) - v_dval, 0) end;
      v_goods := greatest(coalesce(round(sl.line_total * (v_done + v_qty) * v_net / (sl.qty_units * nullif(s.subtotal, 0)), 2), 0) - v_dgoods, 0);
      if v_last and v_n = v_cnt then   -- آخر سطر له تمن في آخر مرتجع: كسور التقريب
        if not v_full then
          v_diff := (s.total - s.vat - coalesce((select w.fixed_fee from ph.sale_wholesale w where w.sale_id = s.id), s.fee) + least(s.discount, 0)) - (v_rem.val + v_total + v_value);
          if abs(v_diff) <= v_tol then v_value := greatest(v_value + v_diff, 0) + v_up; end if;
        end if;
        v_diff := v_net - (v_rem.goods + v_sg + v_goods);
        if abs(v_diff) <= v_tol then v_goods := greatest(v_goods + v_diff, 0); end if;
      end if;
      v_goods := case when v_wf = 1 and not v_full then v_value else least(v_goods, v_value) end;
      v_sg := v_sg + v_goods;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value, fee)
      values (v_ret.id, sl.id, sl.item_id, sl.batch_id, v_qty, v_value, v_value - v_goods) returning id into v_rl;
      -- الضريبة بنسبة الصنف في البيعة دي، على قيمة الكمية اللي راجعة قبل خصم الفاتورة (زي ما اتحسبت في البيع)
      select v.vat_pct into v_vpct from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id
       where x.sale_id = s.id and x.item_id = sl.item_id and x.content_of is null order by x.id limit 1;
      v_vline := greatest(round(sl.line_total * (v_done + v_qty) * coalesce(v_vpct, 0) / (sl.qty_units * 100), 2) - v_dvat, 0);
      if sl.id = v_vlast and abs(s.vat - (v_rem.vat + v_vat + v_vline)) <= v_tol then
        v_vline := greatest(s.vat - (v_rem.vat + v_vat), 0);
      end if;
      if v_vline > 0 then
        insert into ph.sale_return_line_vat (line_id, vat_pct, vat) values (v_rl, v_vpct, v_vline);
        v_vat := v_vat + v_vline;
      end if;
      v_mv := null;
      if not sl.no_stock and (select i.track_stock from ph.items i where i.id = sl.item_id) then
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (sl.item_id, sl.batch_id, s.location_id, v_qty, sl.unit_cost, 'sale_return', v_ret.id) returning id into v_mv;
      end if;
      perform ph.parts_return_exact(sl.id, v_rl, v_mv);
      -- محتوى الكارت «بالقرص» بيرجع بنفس النسبة
      for cl in select * from ph.sale_lines x where x.content_of = sl.id order by x.id loop
        -- بالتراكم: لو الكارت رجع على كذا مرة، المحتوى كله بيرجع بالظبط
        v_cq := round(cl.qty_units * (v_done + v_qty) / sl.qty_units, 2)
                - coalesce((select sum(z.qty_units) from ph.sale_return_lines z where z.sale_line_id = cl.id), 0);
        continue when v_cq <= 0;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, cl.id, cl.item_id, cl.batch_id, v_cq, 0) returning id into v_crl;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (cl.item_id, cl.batch_id, s.location_id, v_cq, cl.unit_cost, 'sale_return', v_ret.id) returning id into v_mv;
        perform ph.parts_return_exact(cl.id, v_crl, v_mv);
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

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid, note)
    values (ph.next_doc_no('SR', v_loc.branch_id), null, v_loc.id, v_cust.id, v_refund, v_uuid, v_note) returning * into v_ret;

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
      -- فارما فلاي: المرتجع غير المكود للمشرف بس (المالك والمدير)
      if v_slash and not ph.has_role(array['owner', 'manager']) then
        raise exception 'لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين';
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
        -- الصلاحية المطبوعة على العلبة (الشاشة بتسألها mm/yyyy زي فارما فلاي): تشغيلة الشهر ده، ولو مفيش بتتعمل بالتاريخ ده
        if v_batch is null and nullif(btrim(l ->> 'expiry'), '') is not null then
          if btrim(l ->> 'expiry') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then
            raise exception 'صلاحية غلط في %: اكتبها mm/yyyy', it.name_en;
          end if;
          select b.id into v_batch from ph.batches b
          where b.item_id = it.id and to_char(b.expiry, 'YYYY-MM') = btrim(l ->> 'expiry') order by b.id desc limit 1;
          if v_batch is null then
            insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
            values (it.id, (btrim(l ->> 'expiry') || '-28')::date, nullif(it.public_price, 0),
                    (select b.unit_cost from ph.batches b where b.item_id = it.id and b.unit_cost is not null order by b.id desc limit 1), 'unbatched')
            returning id into v_batch;
          end if;
        end if;
        v_batch := coalesce(v_batch, (select b.id from ph.batches b where b.item_id = it.id order by b.id desc limit 1), ph.no_stock_batch(it.id));
        select b.unit_cost into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (it.id, v_batch, v_loc.id, v_need, v_cost, 'sale_return', v_ret.id);
      end if;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, null, it.id, v_batch, v_need, v_value) returning id into v_rl;
      -- الضريبة زي البيع: نسبة نوع ضريبة الصنف لو شغال وعلى المبيعات، والشاشة بتبعت اللي حسبت بيه
      v_vpct := ph.sale_vat_pct(it.id);
      if (l ->> 'vat') is not null and round((l ->> 'vat')::numeric, 2) <> v_vpct then
        raise exception 'الضريبة على % اتغيّرت (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_vpct;
      end if;
      v_vline := round(v_value * v_vpct / 100, 2);
      if v_vline > 0 then
        insert into ph.sale_return_line_vat (line_id, vat_pct, vat) values (v_rl, v_vpct, v_vline);
        v_vat := v_vat + v_vline;
      end if;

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

  -- الخصم من إجمالي المرتجع: الهيدر بالصافي (اللي رجع للعميل)، والسطور بقيمتها قبل الخصم، زي مرتجعات فارما فلاي المنقولة
  -- (التقارير بتجيب الخصم = مجموع السطور − الإجمالي)
  if v_disc > v_total then raise exception 'الخصم أكبر من قيمة المرتجع'; end if;
  if v_out > 0 and v_refund <> 'credit' then raise exception 'المدفوع للعميل في «مرتجعات آجلة» بس (على حساب عميل)'; end if;
  v_total := v_total - v_disc + v_vat;   -- الضريبة بترجع للعميل فوق الصافي، زي البيع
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
  -- «المدفوع للعميل» (فارما فلاي «مرتجعات آجلة»): بيطلع من الدرج زي المرتجع النقدي (درج الوردية لو اتبعتت، وإلا حساب «نقدي»)،
  -- وبيتسجل سند «رد فلوس لعميل» (RF) فحسابه بينزل بيه. ده اللي بيدّي بيه العميل فلوسه اللي ليه على الحساب: «/» بصفر والمبلغ هنا
  if v_out > 0 then
    if (p ->> 'shift_id') is not null then
      select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint and status = 'open';
    end if;
    v_acc := coalesce(v_shift.account_id, (select pm.account_id from ph.payment_methods pm where pm.code = 'cash'));
    if v_acc is null then raise exception '«نقدي» مالهاش حساب: اختار حسابها في الإعدادات'; end if;
    perform set_config('ph.return_payout', 'on', true);   -- للدالة دي بس، جوه المعاملة (الشاشة ماتقدرش تحطه)
    v_rpay := ph.post_payment(jsonb_build_object('kind', 'to_customer', 'party_id', v_ret.customer_id, 'amount', v_out, 'account_id', v_acc,
                                                 'shift_id', v_shift.id, 'note', 'رد فلوس مع المرتجع ' || v_ret.no));
    perform set_config('ph.return_payout', '', true);
  end if;
  -- الإجمالي بيتكتب مرة واحدة هنا (الجدول مالوش تريجر قفل على الرأس، والتعديل من برا ممنوع بالصلاحيات)
  update ph.sale_returns set total = v_total, vat = v_vat where id = v_ret.id;
  return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_total, 'discount', v_disc, 'vat', v_vat,
                            'paid_out', v_out, 'pay_no', v_rpay ->> 'no', 'repeat', false);
end $$;

create or replace function ph.report_profit(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_basis text := coalesce(nullif(p ->> 'basis', ''), 'law');
  v_item  boolean;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_by not in ('ticket', 'item', 'item_sum') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  if v_basis not in ('law', 'item') then raise exception 'أساس التكلفة لازم يبقى law (آخر شرا: القانون) أو item (حساب الارباح في كارت الصنف)'; end if;
  v_item := v_basis = 'item';
  select * into r from ph.report_range(p);

  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           case when i.pass_through then sl.line_total
                else round(sl.qty_units * coalesce(case when v_item then ic.item_cost end, lc.law_cost, sl.unit_cost, 0), 2) end as cost,
           sl.id as lid,
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' else 'نقدية' end as type, s.customer_id
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    left join ph.sale_line_item_costs ic on ic.sale_line_id = sl.id
    where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -(rl.value - rl.fee),
           -case when i.pass_through then coalesce(ph.part_value(rl.qty_units, dn.q, sl.line_total, nullif(sl.qty_units, 0)), rl.value - rl.fee)
                 else ph.part_value(rl.qty_units, dn.q, case when rl.sale_line_id is not null
                                                then coalesce(case when v_item then sic.item_cost end, slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end) end,
           rl.id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end, x.customer_id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    left join ph.sale_line_item_costs sic on sic.sale_line_id = rl.sale_line_id
    cross join lateral (select coalesce(sum(z.qty_units), 0) as q from ph.sale_return_lines z where z.sale_line_id = rl.sale_line_id and z.id < rl.id) dn   -- اللي رجع من السطر ده قبل كده
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  d as (   -- خصم الفاتورة بينزل من ربحها، والخصم اللي على المرتجع (من غير فاتورة) بيرجع له: العميل خد أقل من قيمة الأصناف
    select g.kind, g.id, g.no, g.at, g.value - x.disc as value, g.cost, x.disc as discount
    from (select l.kind, l.id, l.no, l.at, sum(l.value) as value, sum(l.cost) as cost from l group by l.kind, l.id, l.no, l.at) g
    cross join lateral (select case when g.kind = 'sale' then (select s.discount from ph.sales s where s.id = g.id)
                                    else (select sr.total - sr.vat - (select sum(y.value) from ph.sale_return_lines y where y.return_id = sr.id)
                                          from ph.sale_returns sr where sr.id = g.id) end as disc) x
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'basis', v_basis,
    'discount', (select coalesce(sum(d.discount), 0) from d),
    'rows', coalesce(
      case v_by
        when 'ticket' then (
          select jsonb_agg(jsonb_build_object(
                   'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                   'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                   'total', d.value, 'cost', d.cost, 'profit', d.value - d.cost) order by d.at, d.id)
          from d)
        when 'item' then (   -- زي فارما فلاي: بند الفاتورة في السطر
          select jsonb_agg(jsonb_build_object(
                   'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', l.type, 'customer', c.name,
                   'day', (l.at at time zone v_tz)::date, 'code', i.id, 'name', i.name_en,
                   'price', round(l.value / nullif(l.qty, 0) * i.pack_parts, 2), 'unit_cost', round(l.cost / nullif(l.qty, 0) * i.pack_parts, 2),
                   'packs', trunc(l.qty / i.pack_parts), 'units', l.qty - trunc(l.qty / i.pack_parts) * i.pack_parts,
                   'total', l.value, 'cost', l.cost, 'profit', l.value - l.cost,
                   'main_category', mc.name, 'category', ct.name_ar, 'supplier', su.name) order by l.at desc, l.id desc, l.lid)
          from l
          join ph.items i on i.id = l.item_id
          left join ph.customers c on c.id = l.customer_id
          left join ph.main_categories mc on mc.id = i.main_category_id
          left join ph.categories ct on ct.id = i.category_id
          left join ph.suppliers su on su.id = i.supplier_id)
        else (
          select jsonb_agg(to_jsonb(g) order by g.profit desc, g.code)
          from (select i.id as code, i.name_en as name, round(sum(l.qty) / i.pack_parts, 2) as packs, sum(l.value) as total,
                       sum(l.cost) as cost, sum(l.value) - sum(l.cost) as profit
                from l join ph.items i on i.id = l.item_id group by i.id, i.name_en, i.pack_parts) g)
      end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

create or replace function ph.customer_lines(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cust   bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_open   boolean := coalesce((p ->> 'unsettled')::boolean, false);
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cost   boolean := ph.has_role(array['owner', 'manager']);
  r        record;
  v_res    jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if not exists (select 1 from ph.customers c where c.id = v_cust) then raise exception 'اختار العميل'; end if;
  select * into r from ph.report_range(p);
  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           -- نصيب السطر من خصم الفاتورة، بالتراكم: مجموع الأنصبة = الخصم بالقرش
           coalesce(round(s.discount * sum(sl.line_total) over (partition by s.id order by sl.id) / nullif(s.subtotal, 0), 2)
                    - round(s.discount * (sum(sl.line_total) over (partition by s.id order by sl.id) - sl.line_total) / nullif(s.subtotal, 0), 2), 0) as disc,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost, sl.id as lid
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.customer_id = v_cust and s.status = 'posted'
      and case when v_open then s.on_credit > 0 and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
               else s.at >= r.t_from and s.at < r.t_to end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -(rl.value - rl.fee),
           -- والمرتجع اللي عليه خصم (من غير فاتورة): العميل خد أقل من قيمة الأصناف، ونصيب السطر من الفرق ده بالسالب
           coalesce(round((x.total - x.vat - sum(rl.value) over (partition by x.id)) * sum(rl.value) over (partition by x.id order by rl.id) / nullif(sum(rl.value) over (partition by x.id), 0), 2)
                    - round((x.total - x.vat - sum(rl.value) over (partition by x.id)) * (sum(rl.value) over (partition by x.id order by rl.id) - rl.value) / nullif(sum(rl.value) over (partition by x.id), 0), 2), 0),
           -case when i.pass_through then coalesce(ph.part_value(rl.qty_units, dn.q, sl.line_total, nullif(sl.qty_units, 0)), rl.value - rl.fee)
                 else ph.part_value(rl.qty_units, dn.q, case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end) end,
           rl.id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    cross join lateral (select coalesce(sum(z.qty_units), 0) as q from ph.sale_return_lines z where z.sale_line_id = rl.sale_line_id and z.id < rl.id) dn   -- اللي رجع من السطر ده قبل كده
    where x.customer_id = v_cust
      and case when v_open then x.refund = 'credit' and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale_return' and z.doc_id = x.id)
               else x.at >= r.t_from and x.at < r.t_to end
  ),
  t as (select * from l order by l.at desc, l.id desc, l.lid limit 5000)
  select jsonb_build_object('from', case when v_open then null else r.d_from end, 'to', case when v_open then null else r.d_to end,
    'n', (select count(*) from l), 'cost', v_cost,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
              'kind', case t.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'no', t.no,
              'day', (t.at at time zone v_tz)::date, 'time', to_char(t.at at time zone v_tz, 'HH24:MI'),
              'item_id', i.id, 'code', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'qty', t.qty,
              'packs', trunc(t.qty / i.pack_parts), 'units', t.qty - trunc(t.qty / i.pack_parts) * i.pack_parts,
              'price', round(t.value / nullif(t.qty, 0) * i.pack_parts, 2), 'total', t.value,
              'discount', t.disc, 'cost', case when v_cost then t.cost end, 'profit', case when v_cost then t.value - t.disc - t.cost end)
              order by t.at desc, t.id desc, t.lid)
            from t join ph.items i on i.id = t.item_id), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- الرقم من غير تقريب لأي سطر اتقرّب بتغيير «الوحدات بالعبوة»: exact = الكمية بالعلبة (أو تكلفة العلبة)، و written = اللي اتكتب في الدفتر.
-- لو الدفتر اتغيّر بعدها (written مش هو) الرقم المتشال مابيتستعملش
create table ph.item_parts_exact (
  col     text not null,
  k       text not null,
  written numeric not null,
  exact   numeric not null,
  primary key (col, k)
);
alter table ph.item_parts_exact enable row level security;
revoke all on ph.item_parts_exact from public, anon, authenticated;

-- p_old و p_new = أجزاء العلبة قبل وبعد. الكمية بتتضرب في (الجديد ÷ القديم)، وسعر الوحدة وتكلفتها (p_money) بالعكس
create function ph.parts_rescale(p_col text, p_k text, p_val numeric, p_old numeric, p_new numeric, p_dec integer, p_money boolean default false) returns numeric
language plpgsql security definer set search_path = '' set enable_seqscan = off as $$   -- الجدول بيبدأ فاضي ويكبر في نفس العملية: من غير الفهرس كان بيتقرا كله لكل سطر
declare
  v_exact numeric;   -- كمية بالعلبة، أو تكلفة العلبة
  v_full  numeric;
  v_new   numeric;
begin
  if p_val is null then return null; end if;
  select x.exact into v_exact from ph.item_parts_exact x where x.col = p_col and x.k = p_k and x.written = p_val;
  v_exact := coalesce(v_exact, case when p_money then p_val * p_old else p_val / p_old end);
  v_full := case when p_money then v_exact / p_new else v_exact * p_new end;
  v_new := round(v_full, p_dec);
  if abs(v_full - v_new) < 0.0000001 then
    delete from ph.item_parts_exact x where x.col = p_col and x.k = p_k;
  else
    insert into ph.item_parts_exact as x (col, k, written, exact) values (p_col, p_k, v_new, v_exact)
    on conflict (col, k) do update set written = excluded.written, exact = excluded.exact;
  end if;
  return v_new;
end $$;
revoke all on function ph.parts_rescale(text, text, numeric, numeric, numeric, integer, boolean) from public, anon, authenticated;

-- مرتجع كمّل سطر البيع، والسطر كميته اتقرّبت بتغيير «الوحدات بالعبوة»: كمية المرتجع من غير تقريب = اللي باقي من كمية السطر من غير تقريب
create function ph.parts_return_exact(p_line bigint, p_ret_line bigint, p_move bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sold  numeric;
  v_exact numeric;
  v_parts numeric;
  v_back  numeric;
  v_was   numeric;
  v_qty   numeric;
begin
  select sl.qty_units, x.exact, i.pack_parts into v_sold, v_exact, v_parts
  from ph.item_parts_exact x join ph.sale_lines sl on sl.id = p_line and sl.qty_units = x.written join ph.items i on i.id = sl.item_id
  where x.col = 'sale_lines.qty_units' and x.k = p_line::text;
  if not found then return; end if;
  select sum(rl.qty_units), coalesce(sum(coalesce(y.exact, rl.qty_units / v_parts)) filter (where rl.id <> p_ret_line), 0),
         max(rl.qty_units) filter (where rl.id = p_ret_line)
  into v_back, v_was, v_qty
  from ph.sale_return_lines rl
  left join ph.item_parts_exact y on y.col = 'sale_return_lines.qty_units' and y.k = rl.id::text and y.written = rl.qty_units
  where rl.sale_line_id = p_line;
  if v_back is distinct from v_sold then return; end if;
  insert into ph.item_parts_exact (col, k, written, exact)
  select e.col, e.k, v_qty, v_exact - v_was
  from (values ('sale_return_lines.qty_units', p_ret_line::text), ('stock_moves.qty_units', p_move::text)) e (col, k) where e.k is not null
  on conflict (col, k) do update set written = excluded.written, exact = excluded.exact;
end $$;
revoke all on function ph.parts_return_exact(bigint, bigint, bigint) from public, anon, authenticated;

create or replace function ph.items_rescale_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_o     numeric := old.pack_parts;
  v_n     numeric := new.pack_parts;
  v_on  numeric;
  v_box numeric;   -- الموجود بالعلبة من غير تقريب، من دفتر الحركة
  v_log bigint;
  v_mv  bigint;
  v_id  text;
  v_col text;
  r     record;
  q     record;
begin
  if ph.importing() then return null; end if;
  perform 1 from ph.stock_balances b where b.item_id = new.id for update;
  select coalesce(sum(b.qty_units), 0) into v_on from ph.stock_balances b where b.item_id = new.id;
  select coalesce(sum(coalesce(e.exact, m.qty_units / v_o)), 0) into v_box
  from ph.stock_moves m join ph.stock_balances b on b.item_id = m.item_id and b.batch_id = m.batch_id and b.location_id = m.location_id and b.qty_units <> 0
  left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
  where m.item_id = new.id;
  -- الموجود علب كاملة: بالمكتوب، أو من غير تقريب (3 تشغيلات فيهم شريط من علبة 3 = علبة، ومكتوبين على 2: 0.67 + 0.67 + 0.66)
  v_box := case when mod(v_on, v_o) = 0 then v_on / v_o when abs(v_box - round(v_box)) < 0.0001 then round(v_box)
                when abs(v_box * v_o - v_on) < 0.1 then v_box else v_on / v_o end;
  if v_o > 1 and v_box <> round(v_box) then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف';
  end if;
  insert into ph.item_parts_changes (item_id, old_parts, new_parts) values (new.id, old.pack_parts, new.pack_parts) returning id into v_log;

  begin
    -- التشغيلة اللي خلصت (رصيدها صفر) وحركتها بالكسور مش صفر: آخر حركة هي اللي كمّلتها، فبتشيل الباقي بالظبط، ومعاها سطر فاتورتها
    for r in select g.location_id, g.batch_id, g.d, g.last, z.doc_type, z.doc_id, z.qty_units as q
             from (select m.location_id, m.batch_id, sum(coalesce(e.exact, m.qty_units / v_o)) as d, max(m.id) as last
                   from ph.stock_moves m left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
                   where m.item_id = new.id group by 1, 2) g
             join ph.stock_moves z on z.id = g.last
             where abs(g.d) > 0.000001 and not exists (select 1 from ph.stock_balances b where b.item_id = new.id and b.batch_id = g.batch_id
                                                       and b.location_id = g.location_id and b.qty_units <> 0) loop
      insert into ph.item_parts_exact as x (col, k, written, exact) values ('stock_moves.qty_units', r.last::text, r.q, r.q / v_o - r.d)
      on conflict (col, k) do update set exact = case when x.written = excluded.written then x.exact - r.d else excluded.exact end, written = excluded.written;
      v_id := null;
      if r.doc_type = 'sale' then
        v_col := 'sale_lines.qty_units';
        select l.id::text into v_id from ph.sale_lines l where l.sale_id = r.doc_id and l.batch_id = r.batch_id and l.qty_units = -r.q order by l.id desc limit 1;
      elsif r.doc_type = 'purchase_return' then
        v_col := 'purchase_return_lines.qty_units';
        select l.return_id || ':' || l.batch_id into v_id from ph.purchase_return_lines l where l.return_id = r.doc_id and l.batch_id = r.batch_id and l.qty_units = -r.q limit 1;
      end if;
      if v_id is not null then
        insert into ph.item_parts_exact (col, k, written, exact)
        select v_col, v_id, -r.q, -x.exact from ph.item_parts_exact x where x.col = 'stock_moves.qty_units' and x.k = r.last::text
        on conflict (col, k) do update set written = excluded.written, exact = excluded.exact;
      end if;
    end loop;
    -- الرصيد من دفتر الحركة من غير تقريب، ومجموع التشغيلات = الموجود (كسر القرش من التقريب على أكبر تشغيلة)
    update ph.stock_balances x set qty_units = round((x.qty_units - g.w) / v_o * v_n + g.e * v_n, 2)
    from (select m.location_id, m.batch_id, sum(m.qty_units) as w, sum(coalesce(e.exact, m.qty_units / v_o)) as e
          from ph.stock_moves m left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
          where m.item_id = new.id group by 1, 2) g
    where x.item_id = new.id and x.batch_id = g.batch_id and x.location_id = g.location_id and x.qty_units <> 0;
    update ph.stock_balances x set qty_units = x.qty_units + g.d
    from (select round(v_box * v_n, 2) - sum(b.qty_units) as d, count(*) as n from ph.stock_balances b where b.item_id = new.id and b.qty_units <> 0) g
    where x.ctid = (select b.ctid from ph.stock_balances b where b.item_id = new.id and b.qty_units <> 0 order by b.qty_units desc, b.batch_id desc limit 1)
      and g.d <> 0 and abs(g.d) <= 0.01 * g.n;
    -- الكمية بالوحدة الصغيرة × (الجديد ÷ القديم)، وسعر وتكلفة الوحدة × (القديم ÷ الجديد)
    update ph.batches x set unit_cost = ph.parts_rescale('batches.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id and x.unit_cost is not null;
    update ph.stock_moves x set qty_units = ph.parts_rescale('stock_moves.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2), unit_cost = ph.parts_rescale('stock_moves.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id;
    update ph.item_cost_points x set unit_cost = ph.parts_rescale('item_cost_points.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id;
    update ph.sale_line_costs x set law_cost = ph.parts_rescale('sale_line_costs.law_cost', (x.sale_line_id)::text, x.law_cost, v_o, v_n, 4, true) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_line_item_costs x set item_cost = ph.parts_rescale('sale_line_item_costs.item_cost', (x.sale_line_id)::text, x.item_cost, v_o, v_n, 4, true) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_lines x set qty_units = ph.parts_rescale('sale_lines.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2), unit_price = ph.parts_rescale('sale_lines.unit_price', (x.id)::text, x.unit_price, v_o, v_n, 4, true), unit_cost = ph.parts_rescale('sale_lines.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true)
     where x.item_id = new.id;
    update ph.sale_return_lines x set qty_units = ph.parts_rescale('sale_return_lines.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    -- سطر رجع على كذا مرة: مجموع المرتجع بعد التقريب مايعدّيش اللي اتباع (12.33 اتباعوا، و 6.17 + 6.17 رجعوا)
    for r in select x.sale_line_id, sum(x.qty_units) - sl.qty_units as d from ph.sale_return_lines x join ph.sale_lines sl on sl.id = x.sale_line_id
             where x.item_id = new.id group by x.sale_line_id, sl.qty_units having sum(x.qty_units) > sl.qty_units loop
      for q in select x.id, x.qty_units, (select m.id from ph.stock_moves m where m.doc_type = 'sale_return' and m.doc_id = x.return_id and m.item_id = x.item_id
                                            and m.batch_id = x.batch_id and m.qty_units = x.qty_units order by m.id desc limit 1) as mv
               from ph.sale_return_lines x where x.sale_line_id = r.sale_line_id and x.qty_units > r.d order by x.qty_units desc, x.id desc limit 1 loop
        insert into ph.item_parts_exact (col, k, written, exact)
        select e.col, e.k, q.qty_units - r.d, q.qty_units / v_n
        from (values ('sale_return_lines.qty_units', q.id::text), ('stock_moves.qty_units', q.mv::text)) e (col, k) where e.k is not null
        on conflict (col, k) do update set written = excluded.written;
        update ph.sale_return_lines x set qty_units = x.qty_units - r.d where x.id = q.id;
        update ph.stock_moves m set qty_units = m.qty_units - r.d where m.id = q.mv;
      end loop;
    end loop;
    update ph.purchase_return_lines x set qty_units = ph.parts_rescale('purchase_return_lines.qty_units', (x.return_id || ':' || x.batch_id)::text, x.qty_units, v_o, v_n, 2) from ph.batches b where b.id = x.batch_id and b.item_id = new.id;
    update ph.controlled_register x set qty_units = ph.parts_rescale('controlled_register.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.transfer_lines x set qty_units = ph.parts_rescale('transfer_lines.qty_units', (x.transfer_id || ':' || x.line_no)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.stock_count_lines x set counted_units = ph.parts_rescale('stock_count_lines.counted_units', (x.count_id || ':' || x.batch_id)::text, x.counted_units, v_o, v_n, 2), system_units = ph.parts_rescale('stock_count_lines.system_units', (x.count_id || ':' || x.batch_id)::text, x.system_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.pending_counts x set units = ph.parts_rescale('pending_counts.units', (x.id)::text, x.units, v_o, v_n, 2), units_before = ph.parts_rescale('pending_counts.units_before', (x.id)::text, x.units_before, v_o, v_n, 2),
           months = (select jsonb_agg(m.v || jsonb_build_object('units', ph.parts_rescale('pending_counts.months', x.id || ':' || m.i, (m.v ->> 'units')::numeric, v_o, v_n, 2)) order by m.i)
                     from jsonb_array_elements(x.months) with ordinality m (v, i))
     where x.item_id = new.id;
    update ph.item_stock_rules x set min_units = ph.parts_rescale('item_stock_rules.min_units', (x.item_id)::text, x.min_units, v_o, v_n, 2), max_units = ph.parts_rescale('item_stock_rules.max_units', (x.item_id)::text, x.max_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.item_contents x set qty_units = ph.parts_rescale('item_contents.qty_units', (x.master_item_id || ':' || x.item_id)::text, x.qty_units, v_o, v_n, 4) where x.item_id = new.id;
    update ph.item_recipes x set qty_units = ph.parts_rescale('item_recipes.qty_units', (x.master_item_id || ':' || x.item_id)::text, x.qty_units, v_o, v_n, 4) where x.item_id = new.id;
    -- العلب مكتوبة لوحدها هنا، و«أجزاء» جنبها
    update ph.quote_lines x set units = ph.parts_rescale('quote_lines.units', (x.quote_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'quote_lines.units' and e.k = x.quote_id || ':' || x.line_no and e.written = 0));
    update ph.reservation_lines x set units = ph.parts_rescale('reservation_lines.units', (x.reservation_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'reservation_lines.units' and e.k = x.reservation_id || ':' || x.line_no and e.written = 0));
    update ph.exchange_lines x set units = ph.parts_rescale('exchange_lines.units', (x.doc_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'exchange_lines.units' and e.k = x.doc_id || ':' || x.line_no and e.written = 0));
    update ph.sale_wholesale_lines x set units = ph.parts_rescale('sale_wholesale_lines.units', (x.sale_id || ':' || x.n)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'sale_wholesale_lines.units' and e.k = x.sale_id || ':' || x.n and e.written = 0));
    -- من 3 لـ 2 مثلًا فيه كسور بتتقرّب: الرصيد هو الأصل، والفرق على حركة من نفس التشغيلة (مش بيع) عشان الرصيد يفضل = دفتر الحركة
    -- (والتشغيلة اللي خلصت ومالهاش سطر رصيد: حركتها لازم تفضل صفر، زي ما كانت)
    for r in select m.location_id, m.batch_id, coalesce(b.qty_units, 0) - m.u as d
             from (select x.location_id, x.batch_id, sum(x.qty_units) as u from ph.stock_moves x where x.item_id = new.id group by 1, 2) m
             left join ph.stock_balances b on b.item_id = new.id and b.batch_id = m.batch_id and b.location_id = m.location_id loop
      continue when r.d = 0;
      select x.id into v_mv from ph.stock_moves x where x.item_id = new.id and x.batch_id = r.batch_id and x.location_id = r.location_id
      order by (x.doc_type in ('sale', 'sale_return')), x.id desc limit 1;
      -- الكمية من غير تقريب للحركة دي بتفضل زي ما هي، والمكتوب بس اللي اتغيّر
      insert into ph.item_parts_exact (col, k, written, exact)
      select 'stock_moves.qty_units', m.id::text, m.qty_units + r.d, m.qty_units / v_n from ph.stock_moves m where m.id = v_mv
      on conflict (col, k) do update set written = excluded.written;
      update ph.stock_moves m set qty_units = m.qty_units + r.d where m.id = v_mv;
    end loop;
  exception when check_violation then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة: فيه حركات قديمة بأجزاء مابتتقسمش على العدد الجديد';
  end;

  update ph.item_parts_changes set done_at = now() where id = v_log;
  return null;
end $$;

-- «اسم الحجز» على الشاشة + due = المبلغ لو اتسلّم دلوقتي (الحجز المفتوح بس)
create or replace function ph.reservation_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r ph.reservations;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into r from ph.reservations x where x.id = p_id;
  if not found then raise exception 'الحجز ده مش موجود'; end if;
  return jsonb_build_object('id', r.id, 'no', r.no, 'date', r.res_date, 'customer_id', r.customer_id,
    'customer', coalesce((select c.name from ph.customers c where c.id = r.customer_id), r.customer_name),
    'customer_name', r.customer_name, 'deposit', r.deposit, 'total', r.total, 'note', r.note, 'status', r.status,
    'due', case when r.status = 'open' then ph.reservation_sale(r.id) -> 'due' end,
    'sale_no', (select s.no from ph.sales s where s.id = r.sale_id), 'closed_at', r.closed_at,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts,
               'unit_name', i.unit_name, 'variable', i.variable_price or i.public_price is null, 'packs', l.packs, 'units', l.units,
               'price', l.price, 'line_total', l.line_total) order by l.line_no)
      from ph.reservation_lines l join ph.items i on i.id = l.item_id where l.reservation_id = r.id), '[]'::jsonb));
end $$;

-- التذاكر المحفوظة: client_uuid = المحاولة التانية (الرد ضاع) بتعدّل نفس التذكرة، و taken_token = نفس الشاشة بتاخد نفس التذكرة تاني لو الرد ضاع
alter table ph.held_sales add column client_uuid uuid, add column taken_token uuid;
create unique index held_sales_uuid on ph.held_sales (client_uuid) where client_uuid is not null;

create or replace function ph.hold_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v      ph.held_sales;
  v_uuid uuid := nullif(p ->> 'client_uuid', '')::uuid;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if coalesce(btrim(p ->> 'name'), '') = '' then raise exception 'ادخل اسم لتعريف تذكرة البيع'; end if;
  if char_length(btrim(p ->> 'name')) > 60 then raise exception 'الاسم طويل: 60 حرف بالكتير'; end if;
  if jsonb_typeof(p #> '{bill,lines}') is distinct from 'array' or jsonb_array_length(p #> '{bill,lines}') = 0 then
    raise exception 'الفاتورة فاضية: مفيش حاجة تتحفظ';
  end if;
  insert into ph.held_sales as h (kind, name, bill, total, client_uuid)
  values (coalesce(p ->> 'kind', 'sale'), btrim(p ->> 'name'), p -> 'bill', coalesce((p ->> 'total')::numeric, 0), v_uuid)
  on conflict (client_uuid) where client_uuid is not null
  do update set kind = excluded.kind, name = excluded.name, bill = excluded.bill, total = excluded.total where h.taken_at is null
  returning * into v;
  if v.id is null then raise exception 'الفاتورة دي كانت اتحفظت واتحمّلت من الاسترجاع: راجعها قبل ما تحفظها تاني'; end if;
  return jsonb_build_object('id', v.id, 'name', v.name);
end $$;

drop function ph.take_held(bigint);
create function ph.take_held(p_id bigint, p_token uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v ph.held_sales;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  update ph.held_sales h set taken_at = now(), taken_by = auth.uid(), taken_token = p_token where h.id = p_id and h.taken_at is null returning * into v;
  if not found then select * into v from ph.held_sales h where h.id = p_id and h.taken_token = p_token and not h.dropped; end if;
  if not found then raise exception 'التذكرة دي اتحمّلت أو اتلغت قبل كده'; end if;
  return jsonb_build_object('id', v.id, 'kind', v.kind, 'name', v.name, 'bill', v.bill);
end $$;

-- الفاتورة اتباعت أو اتلغت بعد حفظ رده ضاع: تذكرتها (لو موجودة ولسه ماتاخدتش) بتتشال
create function ph.drop_held_uuid(p_uuid uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  update ph.held_sales h set taken_at = now(), taken_by = auth.uid(), dropped = true where h.client_uuid = p_uuid and h.taken_at is null;
  return found;
end $$;
revoke all on function ph.take_held(bigint, uuid), ph.drop_held_uuid(uuid) from public, anon;
grant execute on function ph.take_held(bigint, uuid), ph.drop_held_uuid(uuid) to authenticated;
