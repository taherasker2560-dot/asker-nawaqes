-- 202612121100_agza_unposted_sales — أجزا (2026-12-12): «فاتورة مبيعات غير مرصدة» و«متابعة فواتير المبيعات الغير مرصدة» زي فارما فلاي
--   (frmPosFakeSales، وزرارها في «خيارات المبيعات»، وقالب FakeSalesInvoiceTemplate): فاتورة مبيعات مطبوعة باسم العميل وبتاريخ ووقت
--   يختارهم، بالأصناف اللي على الشاشة وخصم، ومابتأثرش على الأرصدة («غير مرصدة») ولا الخزنة. مثال: عميل اشترى قبل كده من غير اسم
--   وعايز فاتورة باسمه (للشغل أو التأمين): الأصناف اتخصمت ساعتها، فالفاتورة دي ورقة بس.
--   لمستنا: «رقم فاتورة البيع الأصلية» (اختياري) بيربطها بالبيعة الحقيقية، والمتابعة بتقول مين عملها وإمتى جنب التاريخ المطبوع،
--   والحذف للمالك بس (بيفضل في المتابعة متشال). للمالك والمدير زي AllowFakeSales في فارما فلاي (لغير المشرفين مقفولة).
-- الرجوع: drop function ph.save_unposted_sale(jsonb), ph.unposted_sales_list(jsonb), ph.unposted_sale(bigint), ph.delete_unposted_sale(bigint);
--   drop table ph.unposted_sale_lines, ph.unposted_sales; delete from ph.menu_rpcs where path like 'rpc/%unposted_sale%';

create table ph.unposted_sales (
  id            bigint generated always as identity primary key,
  no            text not null unique,
  client_uuid   uuid unique,
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  customer_id   bigint references ph.customers (id),
  doc_at        timestamptz not null,                         -- التاريخ والوقت اللي بيتطبعوا على الفاتورة
  sale_id       bigint references ph.sales (id),               -- البيعة الحقيقية (اختياري)
  gross         numeric(14, 2) not null check (gross >= 0),
  discount      numeric(14, 2) not null default 0 check (discount >= 0 and discount <= gross),
  note          text check (char_length(note) <= 300),
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  deleted_at    timestamptz,
  deleted_by    uuid
);
create index on ph.unposted_sales (doc_at);

create table ph.unposted_sale_lines (
  doc_id    bigint not null references ph.unposted_sales (id),
  line_no   smallint not null,
  item_id   bigint not null references ph.items (id),
  item_name text not null,
  packs     numeric(12, 3) not null default 0 check (packs >= 0),
  units     numeric(12, 3) not null default 0 check (units >= 0),
  parts     smallint not null default 1 check (parts >= 1),
  price     numeric(12, 2) not null check (price >= 0),           -- سعر العلبة
  value     numeric(14, 2) not null check (value >= 0),
  primary key (doc_id, line_no),
  check (packs + units > 0)
);

alter table ph.unposted_sales enable row level security;
alter table ph.unposted_sale_lines enable row level security;
revoke all on ph.unposted_sales, ph.unposted_sale_lines from public, anon, authenticated;

-- {"client_uuid", "customer_name", "customer_id"?, "doc_at", "discount", "sale_no"?, "note"?, "lines": [{"item_id", "packs", "units", "price"}]}
create function ph.save_unposted_sale(p jsonb) returns jsonb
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
    v_line := round(v_packs * v_price + v_units * v_price / greatest(i.pack_parts, 1), 2);
    v_sum := v_sum + v_line;
    insert into ph.unposted_sale_lines (doc_id, line_no, item_id, item_name, packs, units, parts, price, value)
    values (d.id, v_n, i.id, coalesce(i.name_en, i.name_ar), v_packs, v_units, greatest(i.pack_parts, 1), v_price, v_line);
  end loop;
  if v_disc < 0 then raise exception 'الخصم مايبقاش بالسالب'; end if;
  if v_disc > v_sum then raise exception 'الخصم أكبر من الفاتورة'; end if;
  update ph.unposted_sales x set gross = v_sum, discount = v_disc where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'gross', d.gross, 'discount', d.discount, 'net', d.gross - d.discount, 'repeat', false);
end $$;

-- «متابعة فواتير المبيعات الغير مرصدة»: بالتاريخ المطبوع، وجنبه مين عملها وإمتى. {"from", "to", "q"?, "deleted"?}
create function ph.unposted_sales_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_from date := coalesce(nullif(p ->> 'from', '')::date, (now() at time zone v_tz)::date - 30);
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, (now() at time zone v_tz)::date);
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', u.id, 'no', u.no, 'customer', u.customer_name,
             'day', to_char(u.doc_at at time zone v_tz, 'YYYY-MM-DD'), 'time', to_char(u.doc_at at time zone v_tz, 'HH24:MI'),
             'gross', u.gross, 'discount', u.discount, 'net', u.gross - u.discount, 'lines', (select count(*) from ph.unposted_sale_lines x where x.doc_id = u.id),
             'sale_no', coalesce(s.legacy_no, s.no), 'by', st.name, 'made_at', to_char(u.created_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'),
             'deleted', u.deleted_at is not null)
             order by u.doc_at desc, u.id desc)
    from ph.unposted_sales u
    left join ph.sales s on s.id = u.sale_id
    left join ph.staff st on st.user_id = u.created_by
    where (u.doc_at at time zone v_tz)::date between v_from and v_to
      and (coalesce((p ->> 'deleted')::boolean, false) or u.deleted_at is null)
      and (v_q is null or u.no = upper(v_q) or u.customer_name ilike '%' || v_q || '%')), '[]'::jsonb);
end $$;

-- الفاتورة نفسها (للطباعة تاني)
create function ph.unposted_sale(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  u    ph.unposted_sales;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into u from ph.unposted_sales x where x.id = p_id;
  if not found then raise exception 'الفاتورة مش موجودة'; end if;
  return jsonb_build_object('id', u.id, 'no', u.no, 'customer', u.customer_name, 'at', to_char(u.doc_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI:SS'),
    'gross', u.gross, 'discount', u.discount, 'net', u.gross - u.discount, 'deleted', u.deleted_at is not null,
    'sale_no', (select coalesce(s.legacy_no, s.no) from ph.sales s where s.id = u.sale_id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name', l.item_name, 'packs', l.packs, 'units', l.units, 'parts', l.parts,
                         'unit', i.unit_name, 'price', l.price, 'value', l.value) order by l.line_no)
                       from ph.unposted_sale_lines l join ph.items i on i.id = l.item_id where l.doc_id = u.id), '[]'::jsonb));
end $$;

-- حذف (المالك بس): بتفضل في المتابعة متشال عليها
create function ph.delete_unposted_sale(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u ph.unposted_sales;
begin
  perform ph.require_role(array['owner']);
  update ph.unposted_sales x set deleted_at = now(), deleted_by = auth.uid() where x.id = p_id and x.deleted_at is null returning * into u;
  if not found then raise exception 'الفاتورة مش موجودة أو اتحذفت قبل كده'; end if;
  return jsonb_build_object('id', u.id, 'no', u.no);
end $$;

revoke all on function ph.save_unposted_sale(jsonb), ph.unposted_sales_list(jsonb), ph.unposted_sale(bigint), ph.delete_unposted_sale(bigint) from public, anon;
grant execute on function ph.save_unposted_sale(jsonb), ph.unposted_sales_list(jsonb), ph.unposted_sale(bigint), ph.delete_unposted_sale(bigint) to authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/save_unposted_sale', '{sales}'), ('rpc/unposted_sales_list', '{sales}'), ('rpc/unposted_sale', '{sales}'), ('rpc/delete_unposted_sale', '{sales}');
