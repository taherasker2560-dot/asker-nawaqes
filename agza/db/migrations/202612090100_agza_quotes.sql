-- 202612090100_agza_quotes — أجزا (2026-12-09): «عرض أسعار» زي فارما فلاي (QuotationTickets / QuotationItems).
--   فوق: رقم العرض · تاريخ العرض · اسم العميل (كارت عميل أو اسم مكتوب). السطور: الصنف + عبوة وأجزاء بسعر البيع (نفس حساب البيع:
--   الوحدة = سعر العلبة ÷ عددها مقرّب لأقرب 5 قروش). تحت: الاجمالي · الخصم · الاجمالي النهائي. «بحث» بيجيب عرض قديم يتطبع أو يتعدّل.
--   العرض ورقة للعميل بس: مابيحرّكش رصيد ولا فلوس ولا حساب عميل. العروض القديمة من فارما فلاي مش بتتنقل.
-- الرجوع: drop function ph.save_quote(jsonb), ph.quote_list(jsonb), ph.quote_get(bigint); drop table ph.quote_lines, ph.quotes;
--   delete from ph.menu_rpcs where path in ('rpc/save_quote', 'rpc/quote_list', 'rpc/quote_get');

create table ph.quotes (
  id            bigint generated always as identity primary key,
  no            text not null unique,
  branch_id     smallint not null references ph.branches (id),
  quote_date    date not null,
  customer_id   bigint references ph.customers (id),
  customer_name text check (char_length(customer_name) <= 80),     -- اسم مكتوب لعميل مالوش كارت
  subtotal      numeric(14, 2) not null default 0,
  discount      numeric(14, 2) not null default 0 check (discount >= 0),
  total         numeric(14, 2) not null default 0,
  note          text check (char_length(note) <= 300),
  client_uuid   uuid unique,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz
);
create table ph.quote_lines (
  quote_id   bigint not null references ph.quotes (id) on delete cascade,
  line_no    integer not null,
  item_id    bigint not null references ph.items (id),
  packs      numeric(10, 2) not null default 0 check (packs >= 0),
  units      numeric(10, 2) not null default 0 check (units >= 0),
  price      numeric(12, 2) not null check (price >= 0),           -- سعر العلبة وقت العرض
  line_total numeric(14, 2) not null,
  primary key (quote_id, line_no)
);
create index on ph.quotes (quote_date desc);
alter table ph.quotes enable row level security;
alter table ph.quote_lines enable row level security;
revoke all on ph.quotes, ph.quote_lines from public, anon, authenticated;

-- {"id": null|5, "client_uuid", "date": "2026-12-09", "customer_id": 100001|null, "customer_name": "…", "discount": 5, "note": "…",
--  "lines": [{"item_id": 3, "packs": 1, "units": 2, "price": 40}]}
-- id موجود = تعديل العرض ده (السطور كلها بتتكتب من جديد). price بيتاخد من الشاشة للصنف «سعر متغيّر» أو اللي مالوش سعر بس،
-- وغير كده سعر الصنف دلوقتي. القيمة بنفس حساب البيع (ph.line_value)
create function ph.save_quote(p jsonb) returns jsonb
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
  end loop;
  if v_disc > v_sub then raise exception 'الخصم أكبر من الاجمالي'; end if;
  update ph.quotes x set subtotal = v_sub, total = v_sub - v_disc where x.id = q.id returning * into q;
  return jsonb_build_object('id', q.id, 'no', q.no, 'total', q.total, 'repeat', false);
end $$;

-- «بحث»: العروض من تاريخ لتاريخ (فاضي = آخر 90 يوم)، وبالرقم أو اسم العميل
create function ph.quote_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day() - 90);
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, ph.business_day());
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.no, 'date', x.quote_date, 'customer', x.customer, 'lines', x.lines, 'total', x.total)
             order by x.quote_date desc, x.id desc)
    from (select q.id, q.no, q.quote_date, coalesce(c.name, q.customer_name) as customer, q.total,
                 (select count(*) from ph.quote_lines l where l.quote_id = q.id) as lines
          from ph.quotes q left join ph.customers c on c.id = q.customer_id
          where (v_q is not null and (q.no ilike '%' || v_q || '%' or coalesce(c.name, q.customer_name, '') ilike '%' || v_q || '%'))
             or (v_q is null and q.quote_date between v_from and v_to)
          order by q.quote_date desc, q.id desc limit 500) x), '[]'::jsonb);
end $$;

-- عرض واحد بسطوره (للفتح والطباعة والتعديل)
create function ph.quote_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q ph.quotes;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into q from ph.quotes x where x.id = p_id;
  if not found then raise exception 'العرض ده مش موجود'; end if;
  return jsonb_build_object('id', q.id, 'no', q.no, 'date', q.quote_date, 'customer_id', q.customer_id,
    'customer', coalesce((select c.name from ph.customers c where c.id = q.customer_id), q.customer_name),
    'customer_name', q.customer_name, 'subtotal', q.subtotal, 'discount', q.discount, 'total', q.total, 'note', q.note,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts,
               'unit_name', i.unit_name, 'variable', i.variable_price or i.public_price is null, 'packs', l.packs, 'units', l.units,
               'price', l.price, 'line_total', l.line_total) order by l.line_no)
      from ph.quote_lines l join ph.items i on i.id = l.item_id where l.quote_id = q.id), '[]'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.save_quote(jsonb)', 'ph.quote_list(jsonb)', 'ph.quote_get(bigint)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/save_quote', '{quotes}'), ('rpc/quote_list', '{quotes}'), ('rpc/quote_get', '{quotes}');
