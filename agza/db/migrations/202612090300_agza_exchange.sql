-- 202612090300_agza_exchange — أجزا (2026-12-09): «عمليات تبادل البضائع» (Ctrl+K) زي فارما فلاي (Exchange / posTicketsX / posItemsX).
--   العملية = اسم (مكان بنبدّل معاه بضاعة). تحتها مستندات «خروج بضائع» (صرف بضائع لـ …) و«دخول بضائع» (استلام بضائع من …)،
--   كل سطر: الصنف + عبوة وأجزاء بسعر البيع + الصلاحية. الخروج بيطلع من رصيد الصلاحية اللي اتختارت (ومايعدّيش الموجود)، والدخول
--   بيدخل على تشغيلة نفس الشهر أو تشغيلة «من غير فاتورة» بآخر تكلفة معروفة للصنف (زي «تعديل المخزون»).
--   «حركة العملية»: المنصرف والمستلم بالقيمة، خصم لكل ناحية، و«فرق القيمة» = المنصرف بعد الخصم − المستلم بعد الخصم.
--   «انهاء عملية التبادل» بيقفلها (تروح «العمليات السابقة»)، ولو اتختار حساب خزنة الفرق بيتسجل عليه: موجب = داخل الخزنة
--   (الطرف التاني دفع الفرق)، سالب = خارج منها. من غير حساب = بتتقفل بس.
--   للمالك والمدير بس (زي «تعديل المخزون»).
--   النقل من فارما فلاي: العمليات ومستنداتها بتتنقل للعرض بس (source = 'pharmafly')؛ حركتها في المخزن جاية خلاص من تاريخ الأصناف.
-- الرجوع: drop function ph.exchange_list(), ph.save_exchange(jsonb), ph.delete_exchange(bigint), ph.save_exchange_doc(jsonb),
--   ph.exchange_moves(bigint), ph.exchange_doc(bigint), ph.finish_exchange(jsonb), ph.import_exchanges();
--   drop table ph.exchange_lines, ph.exchange_docs, ph.exchanges, stage.exchange_lines, stage.exchange_docs, stage.exchanges;
--   رجّع قيود doc_type في ph.stock_moves و ph.money_moves من غير 'exchange'؛
--   delete from ph.menu_rpcs where path in ('rpc/save_exchange', 'rpc/delete_exchange', 'rpc/save_exchange_doc', 'rpc/finish_exchange');

alter table ph.stock_moves drop constraint stock_moves_doc_type_check,
  add constraint stock_moves_doc_type_check
  check (doc_type in ('opening', 'purchase', 'purchase_return', 'sale', 'sale_return', 'transfer', 'count', 'adjust', 'exchange'));
alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening', 'exchange'));

create table stage.exchanges (code bigint, name text, settled boolean, in_discount double precision, out_discount double precision);
create table stage.exchange_docs (code bigint, exchange_code bigint, direction text, at timestamp, total double precision);
create table stage.exchange_lines (doc_code bigint, line_no integer, item_code bigint, packs double precision, units double precision,
                                   price double precision, expiry date);

create table ph.exchanges (
  id           bigint generated always as identity primary key,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  settled      boolean not null default false,
  out_discount numeric(14, 2) not null default 0 check (out_discount >= 0),   -- خصم البضائع المنصرفة (بالقيمة)
  in_discount  numeric(14, 2) not null default 0 check (in_discount >= 0),    -- خصم البضائع المستلمة (بالقيمة)
  difference   numeric(14, 2),                                               -- وقت الانهاء
  account_id   smallint references ph.cash_accounts (id),
  settled_at   timestamptz,
  settled_by   uuid,
  source       text not null default 'ph' check (source in ('ph', 'pharmafly')),
  pf_code      bigint unique,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);
create table ph.exchange_docs (
  id           bigint generated always as identity primary key,
  no           text not null unique,
  exchange_id  bigint not null references ph.exchanges (id),
  direction    text not null check (direction in ('out', 'in')),
  at           timestamptz not null default now(),
  business_day date not null default ph.business_day(),
  location_id  smallint references ph.locations (id),
  total        numeric(14, 2) not null default 0,
  client_uuid  uuid unique,
  source       text not null default 'ph' check (source in ('ph', 'pharmafly')),
  pf_code      bigint unique,
  by_user      uuid default auth.uid()
);
create index on ph.exchange_docs (exchange_id, at);
create table ph.exchange_lines (
  doc_id     bigint not null references ph.exchange_docs (id) on delete cascade,
  line_no    integer not null,
  item_id    bigint not null references ph.items (id),
  packs      numeric(10, 2) not null default 0 check (packs >= 0),
  units      numeric(10, 2) not null default 0 check (units >= 0),
  price      numeric(12, 2) not null check (price >= 0),          -- سعر البيع للعلبة
  expiry     date,
  line_total numeric(14, 2) not null,
  primary key (doc_id, line_no)
);
alter table ph.exchanges enable row level security;
alter table ph.exchange_docs enable row level security;
alter table ph.exchange_lines enable row level security;
revoke all on ph.exchanges, ph.exchange_docs, ph.exchange_lines from public, anon, authenticated;

-- الشاشة الرئيسية: العمليات (الحالية الأول، والسابقة) بقيمة المنصرف والمستلم
create function ph.exchange_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'settled', e.settled, 'settled_at', e.settled_at,
             'out_total', coalesce(d.out_total, 0), 'in_total', coalesce(d.in_total, 0), 'docs', coalesce(d.n, 0), 'last_at', d.last_at)
             order by e.settled, coalesce(d.last_at, e.created_at) desc, e.id desc)
    from ph.exchanges e
    left join (select x.exchange_id, count(*) as n, max(x.at) as last_at,
                      sum(x.total) filter (where x.direction = 'out') as out_total,
                      sum(x.total) filter (where x.direction = 'in') as in_total
               from ph.exchange_docs x group by 1) d on d.exchange_id = e.id), '[]'::jsonb);
end $$;

-- «اضافة عملية» ({"name"}) و«تعديل الاسم» ({"id", "name"})
create function ph.save_exchange(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   bigint := nullif(p ->> 'id', '')::bigint;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  e      ph.exchanges;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_name = '' then raise exception 'اكتب اسم العملية'; end if;
  if char_length(v_name) > 80 then raise exception 'الاسم طويل (80 حرف بالكتير)'; end if;
  if v_id is null then
    insert into ph.exchanges (name) values (v_name) returning * into e;
  else
    update ph.exchanges x set name = v_name where x.id = v_id returning * into e;
    if not found then raise exception 'العملية دي مش موجودة'; end if;
  end if;
  return jsonb_build_object('id', e.id, 'name', e.name);
end $$;

-- «حذف العملية»: اللي مالهاش حركة بس (اللي عليها بضاعة خرجت أو دخلت بتفضل في الدفتر)
create function ph.delete_exchange(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if exists (select 1 from ph.exchange_docs d where d.exchange_id = p_id) then
    raise exception 'العملية دي عليها حركة بضاعة، مش هتتمسح';
  end if;
  delete from ph.exchanges x where x.id = p_id;
  if not found then raise exception 'العملية دي مش موجودة'; end if;
  return jsonb_build_object('deleted', p_id);
end $$;

-- «خروج بضائع» / «دخول بضائع»:
-- {"client_uuid", "exchange_id": 3, "direction": "out"|"in", "lines": [{"item_id": 5, "packs": 1, "units": 2, "price": 40, "expiry": "2028-07"|null}]}
-- price بيتاخد من الشاشة للصنف «سعر متغيّر» أو اللي مالوش سعر بس، وغير كده سعر الصنف. القيمة بنفس حساب البيع (ph.line_value)
create function ph.save_exchange_doc(p jsonb) returns jsonb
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
  end loop;

  update ph.exchange_docs x set total = v_sum where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'total', d.total, 'repeat', false);
end $$;

-- «حركة العملية»: المنصرف والمستلم بالمستند، والخصم والفرق
create function ph.exchange_moves(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  e    ph.exchanges;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into e from ph.exchanges x where x.id = p_id;
  if not found then raise exception 'العملية دي مش موجودة'; end if;
  return jsonb_build_object('id', e.id, 'name', e.name, 'settled', e.settled, 'settled_at', e.settled_at,
    'out_discount', e.out_discount, 'in_discount', e.in_discount, 'difference', e.difference,
    'account_id', e.account_id, 'account', (select a.name from ph.cash_accounts a where a.id = e.account_id),
    'out', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'no', coalesce(d.pf_code::text, d.no), 'day', (d.at at time zone v_tz)::date,
                       'time', to_char(d.at at time zone v_tz, 'HH24:MI'), 'total', d.total) order by d.at, d.id)
                     from ph.exchange_docs d where d.exchange_id = e.id and d.direction = 'out'), '[]'::jsonb),
    'in', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'no', coalesce(d.pf_code::text, d.no), 'day', (d.at at time zone v_tz)::date,
                      'time', to_char(d.at at time zone v_tz, 'HH24:MI'), 'total', d.total) order by d.at, d.id)
                    from ph.exchange_docs d where d.exchange_id = e.id and d.direction = 'in'), '[]'::jsonb));
end $$;

-- «متابعة»: مستند واحد بسطوره
create function ph.exchange_doc(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  d    ph.exchange_docs;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into d from ph.exchange_docs x where x.id = p_id;
  if not found then raise exception 'المستند ده مش موجود'; end if;
  return jsonb_build_object('id', d.id, 'no', coalesce(d.pf_code::text, d.no), 'direction', d.direction, 'total', d.total,
    'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'), 'source', d.source,
    'name', (select e.name from ph.exchanges e where e.id = d.exchange_id),
    'user', (select st.name from ph.staff st where st.user_id = d.by_user),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar,
               'pack_parts', i.pack_parts, 'packs', l.packs, 'units', l.units, 'price', l.price, 'expiry', to_char(l.expiry, 'YYYY-MM'),
               'line_total', l.line_total) order by l.line_no)
             from ph.exchange_lines l join ph.items i on i.id = l.item_id where l.doc_id = d.id), '[]'::jsonb));
end $$;

-- «انهاء عملية التبادل»: {"id", "out_discount": 10, "in_discount": 0, "account_id": 2|null}
create function ph.finish_exchange(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e      ph.exchanges;
  v_out  numeric;
  v_in   numeric;
  v_od   numeric := round(coalesce(nullif(p ->> 'out_discount', '')::numeric, 0), 2);
  v_idc  numeric := round(coalesce(nullif(p ->> 'in_discount', '')::numeric, 0), 2);
  v_acc  smallint := nullif(p ->> 'account_id', '')::smallint;
  v_diff numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into e from ph.exchanges x where x.id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'العملية دي مش موجودة'; end if;
  if e.settled then raise exception 'العملية دي اتقفلت قبل كده'; end if;
  select coalesce(sum(d.total) filter (where d.direction = 'out'), 0), coalesce(sum(d.total) filter (where d.direction = 'in'), 0)
    into v_out, v_in from ph.exchange_docs d where d.exchange_id = e.id;
  if v_out = 0 and v_in = 0 then raise exception 'العملية دي مفيهاش حركة: امسحها بدل ما تقفلها'; end if;
  if v_od < 0 or v_idc < 0 then raise exception 'الخصم مايبقاش بالسالب'; end if;
  if v_od > v_out then raise exception 'خصم المنصرف أكبر من قيمته'; end if;
  if v_idc > v_in then raise exception 'خصم المستلم أكبر من قيمته'; end if;
  if v_acc is not null and not exists (select 1 from ph.cash_accounts a where a.id = v_acc and a.active) then
    raise exception 'الحساب ده مش موجود أو متوقف';
  end if;
  v_diff := (v_out - v_od) - (v_in - v_idc);
  update ph.exchanges x set settled = true, settled_at = now(), settled_by = auth.uid(), out_discount = v_od, in_discount = v_idc,
    difference = v_diff, account_id = v_acc
  where x.id = e.id returning * into e;
  if v_acc is not null and v_diff <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
    values (v_acc, v_diff, 'exchange', e.id, 'تبادل بضائع: ' || e.name);
  end if;
  return jsonb_build_object('id', e.id, 'difference', v_diff, 'account_id', v_acc, 'money', v_acc is not null and v_diff <> 0);
end $$;

-- النقل من فارما فلاي: العمليات ومستنداتها للعرض بس (من غير حركة مخزن: حركتها جاية من تاريخ الأصناف)
create function ph.import_exchanges() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_ops  integer;
  v_docs integer;
  v_skip integer;
begin
  if not exists (select 1 from ph.import_runs) then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  insert into ph.exchanges (name, settled, settled_at, source, pf_code, created_at, created_by)
  select left(coalesce(nullif(btrim(s.name), ''), 'عملية ' || s.code), 80), coalesce(s.settled, false),
         case when s.settled then (select max(d.at) from stage.exchange_docs d where d.exchange_code = s.code) end,
         'pharmafly', s.code, coalesce((select min(d.at) from stage.exchange_docs d where d.exchange_code = s.code), now()), null
  from stage.exchanges s
  order by s.code
  on conflict (pf_code) do nothing;
  get diagnostics v_ops = row_count;

  insert into ph.exchange_docs (no, exchange_id, direction, at, business_day, total, source, pf_code, by_user)
  select 'PFX-' || d.code, e.id, d.direction, coalesce(d.at, now()), coalesce(d.at, now())::date,
         round(abs(coalesce(d.total, 0))::numeric, 2), 'pharmafly', d.code, null
  from stage.exchange_docs d join ph.exchanges e on e.pf_code = d.exchange_code
  where d.direction in ('out', 'in')
  order by d.code
  on conflict (pf_code) do nothing;
  get diagnostics v_docs = row_count;

  insert into ph.exchange_lines (doc_id, line_no, item_id, packs, units, price, expiry, line_total)
  select x.id, row_number() over (partition by x.id order by l.line_no), i.id,
         round(abs(coalesce(l.packs, 0))::numeric, 2), round(abs(coalesce(l.units, 0))::numeric, 2), round(greatest(coalesce(l.price, 0), 0)::numeric, 2),
         l.expiry,
         ph.line_value(round(greatest(coalesce(l.price, 0), 0)::numeric, 2), i.pack_parts,
                       round(abs(coalesce(l.packs, 0))::numeric, 2), round(abs(coalesce(l.units, 0))::numeric, 2))
  from stage.exchange_lines l
  join ph.exchange_docs x on x.pf_code = l.doc_code
  join ph.items i on i.id = l.item_code
  where not exists (select 1 from ph.exchange_lines z where z.doc_id = x.id)
  order by x.id, l.line_no;
  select count(*) into v_skip from stage.exchange_lines l where not exists (select 1 from ph.items i where i.id = l.item_code);
  return jsonb_build_object('operations', v_ops, 'docs', v_docs, 'lines_skipped', v_skip);
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.exchange_list()', 'ph.save_exchange(jsonb)', 'ph.delete_exchange(bigint)', 'ph.save_exchange_doc(jsonb)',
                           'ph.exchange_moves(bigint)', 'ph.exchange_doc(bigint)', 'ph.finish_exchange(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function ph.import_exchanges() from public, anon, authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/save_exchange', '{exchange}'), ('rpc/delete_exchange', '{exchange}'),
  ('rpc/save_exchange_doc', '{exchange}'), ('rpc/finish_exchange', '{exchange}');
