-- 202612090500_agza_reservations — أجزا (2026-12-09): «حجز بضائع من عميل» (قايمة مبيعات) زي استمارة فارما فلاي.
--   فوق: رقم الحجز · اسم العميل (كارت عميل أو اسم مكتوب) · التاريخ · مبلغ الحجز (العربون). السطور زي البيع: الصنف + عبوة وأجزاء
--   بسعر البيع (نفس حساب البيع: الوحدة = سعر العلبة ÷ عددها مقرّب لأقرب 5 قروش). تحت: اجمالى الاصناف، ولمستنا: الباقي على العميل.
--   الفلوس: العربون بيدخل نفس حساب البيع الكاش (درج الكاشير، ph.payment_methods 'cash') ساعة الحفظ، وتعديله بيكتب الفرق بس.
--   «تسليم للعميل» = فاتورة بيع بالأصناف (ph.post_sale: الرصيد بيطلع والفاتورة كاش بقيمتها) والعربون بيتخصم من الدرج، فاللي بيتحصّل
--   ساعتها = قيمة الفاتورة − العربون. «إلغاء الحجز» = العربون بيرجع للعميل (بيخرج من الدرج). الحجز المقفول مابيتعدّلش.
--   الحجز مابيحجزش رصيد (زي فارما فلاي). جدول الحجز في فارما فلاي فاضي (محدش استعمله)، فمفيش نقل.
-- الرجوع: drop function ph.save_reservation(jsonb), ph.reservation_list(jsonb), ph.reservation_get(bigint), ph.deliver_reservation(jsonb),
--   ph.cancel_reservation(jsonb); drop table ph.reservation_lines, ph.reservations; رجّع قيد doc_type في ph.money_moves من غير 'reservation'؛
--   delete from ph.menu_rpcs where path in ('rpc/save_reservation', 'rpc/reservation_list', 'rpc/reservation_get', 'rpc/deliver_reservation',
--   'rpc/cancel_reservation');

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening', 'exchange',
                      'reservation'));

create table ph.reservations (
  id            bigint generated always as identity primary key,
  no            text not null unique,
  branch_id     smallint not null references ph.branches (id),
  res_date      date not null,
  customer_id   bigint references ph.customers (id),
  customer_name text check (char_length(customer_name) <= 80),     -- اسم مكتوب لعميل مالوش كارت
  deposit       numeric(14, 2) not null default 0 check (deposit >= 0),
  total         numeric(14, 2) not null default 0,
  note          text check (char_length(note) <= 300),
  status        text not null default 'open' check (status in ('open', 'delivered', 'cancelled')),
  sale_id       bigint references ph.sales (id),
  closed_at     timestamptz,
  closed_by     uuid,
  client_uuid   uuid unique,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz
);
create table ph.reservation_lines (
  reservation_id bigint not null references ph.reservations (id) on delete cascade,
  line_no        integer not null,
  item_id        bigint not null references ph.items (id),
  packs          numeric(10, 2) not null default 0 check (packs >= 0),
  units          numeric(10, 2) not null default 0 check (units >= 0),
  price          numeric(12, 2) not null check (price >= 0),           -- سعر العلبة وقت الحجز
  line_total     numeric(14, 2) not null,
  primary key (reservation_id, line_no)
);
create index on ph.reservations (res_date desc);
create index on ph.reservations (status) where status = 'open';
alter table ph.reservations enable row level security;
alter table ph.reservation_lines enable row level security;
revoke all on ph.reservations, ph.reservation_lines from public, anon, authenticated;

-- حساب الكاش (اللي البيع الكاش بيدخله)
create function ph.cash_sale_account() returns smallint
language plpgsql stable security definer set search_path = '' as $$
declare v smallint;
begin
  select pm.account_id into v from ph.payment_methods pm where pm.code = 'cash';
  if v is null then raise exception 'سجّل حساب الكاش في طرق الدفع الأول'; end if;
  return v;
end $$;
revoke all on function ph.cash_sale_account() from public, anon, authenticated;

-- {"id": null|5, "client_uuid", "date": "2026-12-09", "customer_id": 100001|null, "customer_name": "…", "deposit": 50, "note": "…",
--  "lines": [{"item_id": 3, "packs": 1, "units": 2, "price": 40}]}
-- id موجود = تعديل الحجز ده (السطور بتتكتب من جديد، والعربون لو اتغيّر بيتكتب فرقه بس). price بيتاخد من الشاشة للصنف «سعر متغيّر»
-- أو اللي مالوش سعر بس، وغير كده سعر الصنف دلوقتي
create function ph.save_reservation(p jsonb) returns jsonb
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
  end loop;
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

-- «بحث»: الحجوزات المفتوحة كلها + اللي اتقفلت من تاريخ لتاريخ (فاضي = آخر 90 يوم)، وبالرقم أو اسم العميل
create function ph.reservation_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day() - 90);
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, ph.business_day());
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.no, 'date', x.res_date, 'customer', x.customer, 'lines', x.lines, 'total', x.total,
                                        'deposit', x.deposit, 'status', x.status)
             order by x.status = 'open' desc, x.res_date desc, x.id desc)
    from (select r.id, r.no, r.res_date, coalesce(c.name, r.customer_name) as customer, r.total, r.deposit, r.status,
                 (select count(*) from ph.reservation_lines l where l.reservation_id = r.id) as lines
          from ph.reservations r left join ph.customers c on c.id = r.customer_id
          where (v_q is not null and (r.no ilike '%' || v_q || '%' or coalesce(c.name, r.customer_name, '') ilike '%' || v_q || '%'))
             or (v_q is null and (r.status = 'open' or r.res_date between v_from and v_to))
          order by r.status = 'open' desc, r.res_date desc, r.id desc limit 500) x), '[]'::jsonb);
end $$;

-- حجز واحد بسطوره (للفتح والطباعة والتعديل والتسليم)
create function ph.reservation_get(p_id bigint) returns jsonb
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
    'sale_no', (select s.no from ph.sales s where s.id = r.sale_id), 'closed_at', r.closed_at,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts,
               'unit_name', i.unit_name, 'variable', i.variable_price or i.public_price is null, 'packs', l.packs, 'units', l.units,
               'price', l.price, 'line_total', l.line_total) order by l.line_no)
      from ph.reservation_lines l join ph.items i on i.id = l.item_id where l.reservation_id = r.id), '[]'::jsonb));
end $$;

-- «تسليم للعميل»: فاتورة بيع بالأصناف بسعر النهارده (زي البيع)، كاش بقيمتها، والعربون بيتخصم من الدرج.
-- {"id": 5, "client_uuid": "…"}. نفس الطلب مرتين (client_uuid) = تسليم واحد
create function ph.deliver_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := coalesce(nullif(p ->> 'client_uuid', '')::uuid, pg_catalog.gen_random_uuid());
  r       ph.reservations;
  l       record;
  v_lines jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_price numeric;
  v_sale  jsonb;
  v_sno   text;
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

  -- السطور بنفس قاعدة البيع: السعر من الشاشة للصنف «سعر متغيّر» بس، وغير كده سعر الصنف دلوقتي
  for l in select rl.*, i.variable_price, i.pass_through, i.public_price, i.pack_parts
           from ph.reservation_lines rl join ph.items i on i.id = rl.item_id where rl.reservation_id = r.id order by rl.line_no loop
    v_price := case when l.variable_price or l.pass_through then l.price else l.public_price end;
    if v_price is null then raise exception 'صنف في الحجز مالوش سعر: اكتب سعره في كارت الصنف'; end if;
    v_total := v_total + ph.line_value(v_price, l.pack_parts, l.packs, l.units);
    v_lines := v_lines || jsonb_build_object('item_id', l.item_id, 'packs', l.packs, 'units', l.units,
                                             'price', case when l.variable_price or l.pass_through then l.price end);
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'مفيش أصناف في الحجز'; end if;

  v_sale := ph.post_sale(jsonb_build_object('client_uuid', v_uuid, 'customer_id', r.customer_id, 'lines', v_lines,
              'note', left('تسليم حجز ' || r.no || coalesce(' · ' || r.customer_name, ''), 300),
              'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', v_total))));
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

-- «إلغاء الحجز»: العربون بيرجع للعميل (بيخرج من درج الكاش). للمالك والمدير والصيدلي
create function ph.cancel_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r ph.reservations;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into r from ph.reservations x where x.id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'الحجز ده مش موجود'; end if;
  if r.status = 'delivered' then raise exception 'الحجز % اتسلّم: مايتلغيش من هنا (اعمل مرتجع بيع)', r.no; end if;
  if r.status = 'cancelled' then raise exception 'الحجز % اتلغى قبل كده', r.no; end if;
  if r.deposit <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
    values (ph.cash_sale_account(), -r.deposit, 'reservation', r.id, left('رجوع عربون الحجز ' || r.no || ' للعميل', 120));
  end if;
  update ph.reservations x set status = 'cancelled', closed_at = now(), closed_by = auth.uid() where x.id = r.id;
  return jsonb_build_object('id', r.id, 'no', r.no, 'refund', r.deposit);
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.save_reservation(jsonb)', 'ph.reservation_list(jsonb)', 'ph.reservation_get(bigint)',
                           'ph.deliver_reservation(jsonb)', 'ph.cancel_reservation(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/save_reservation', '{reserve}'), ('rpc/reservation_list', '{reserve}'),
  ('rpc/reservation_get', '{reserve}'), ('rpc/deliver_reservation', '{reserve}'), ('rpc/cancel_reservation', '{reserve}');
