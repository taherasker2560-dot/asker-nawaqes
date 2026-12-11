-- أجزا (2026-12-11، الدفعة 132): «بحث عن مستند» زي فارما فلاي (TicketFinderForm «بحث عن مستند»: كود البيع أو التاريخ، و«نتيجة البحث
-- عن مستند»: تحميل / خروج) من «خيارات» في شاشة البيع والمرتجع. الفاتورة القديمة بتتفتح بأصنافها، واللي رجع منها قبل كده، واللي لسه
-- يترجع؛ ومنها: مرتجع مربوط بالفاتورة (ph.post_sale_return بـ sale_id: نفس سعرها ونصيبها من خصمها وضريبتها، ومايترجعش أكتر من اللي
-- اتباع)، أو طباعتها تاني، أو بيع نفس الأصناف تاني. لمستنا: البحث كمان بـ«فيها صنف» (كود أو أول الاسم) مع التاريخ أو الكود.
-- الرجوع: drop function ph.find_sale_doc(jsonb), ph.sale_doc(bigint);
--   delete from ph.menu_rpcs where path in ('rpc/find_sale_doc', 'rpc/sale_doc');

-- {q: كود البيع (S-2026-000123 أو الرقم بس أو رقم تذكرة فارما فلاي)، day: يوم، item: كود صنف أو أول اسمه}
create function ph.find_sale_doc(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_d    text := nullif(btrim(coalesce(p ->> 'day', '')), '');
  v_it   text := nullif(btrim(coalesce(p ->> 'item', '')), '');
  v_day  date;
  v_nos  text[];
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_q is not null and char_length(v_q) > 40 then raise exception 'كود البيع طويل'; end if;
  if v_it is not null and char_length(v_it) > 60 then raise exception 'اسم الصنف طويل'; end if;
  if v_d is not null then
    if v_d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'التاريخ غلط'; end if;
    v_day := v_d::date;
  end if;
  if v_q is null and v_day is null then raise exception 'اكتب كود البيع أو اختار التاريخ'; end if;
  -- الرقم لوحده: فاتورة أجزا بالرقم ده في أي سنة، أو تذكرة فارما فلاي بنفس الرقم
  if v_q ~ '^[0-9]{1,9}$' then
    select array_agg('S-' || y || '-' || lpad(ltrim(v_q, '0'), 6, '0')) into v_nos
    from generate_series(2000, extract(year from ph.business_day())::int + 1) y;
  end if;
  with s as (
    select s.* from ph.sales s
    where s.status = 'posted'
      and (v_q is null or s.no = upper(v_q) or s.legacy_no = v_q or s.no = any(coalesce(v_nos, '{}')))
      and (v_q is not null or s.business_day = v_day)
      and (v_it is null or exists (select 1 from ph.sale_lines l join ph.items i on i.id = l.item_id
                                   where l.sale_id = s.id and (i.id::text = v_it or i.name_en ilike replace(replace(v_it, '%', ''), '_', '') || '%'
                                                               or coalesce(i.name_ar, '') ilike replace(replace(v_it, '%', ''), '_', '') || '%')))
    order by s.at desc
    limit 300
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'no', coalesce(s.legacy_no, s.no), 'pf', s.source = 'pharmafly',
           'day', s.business_day, 'time', to_char(s.at at time zone v_tz, 'HH24:MI'),
           'customer', c.name, 'by', st.name, 'total', s.total, 'credit', s.on_credit > 0,
           'lines', (select count(*) from ph.sale_lines l where l.sale_id = s.id and l.content_of is null),
           'items', (select string_agg(x.name_en, ' · ' order by x.id) from (select l.id, i.name_en from ph.sale_lines l join ph.items i on i.id = l.item_id
                                                                          where l.sale_id = s.id and l.content_of is null order by l.id limit 3) x),
           'returned', coalesce((select sum(r.total) from ph.sale_returns r where r.sale_id = s.id), 0))
         order by s.at desc), '[]'::jsonb)
  into v_res
  from s
  left join ph.customers c on c.id = s.customer_id
  left join ph.staff st on st.user_id = s.by_user;
  return v_res;
end $$;
comment on function ph.find_sale_doc(jsonb) is '«بحث عن مستند» (فارما فلاي TicketFinderForm): فواتير البيع المرحّلة بكود البيع أو اليوم، و«فيها صنف»';

-- الفاتورة نفسها لـ«نتيجة البحث عن مستند ← تحميل»: سطورها (من غير محتوى الكارت «بالقرص») واللي رجع من كل سطر واللي فاضل،
-- و«قيمة الوحدة» اللي هترجع (سعر البيع بعد نصيبها من خصم الفاتورة، زي ph.post_sale_return بالظبط)، ونسبة ضريبتها، ومرتجعاتها
create function ph.sale_doc(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select jsonb_build_object(
    'id', s.id, 'no', coalesce(s.legacy_no, s.no), 'pf', s.source = 'pharmafly', 'status', s.status,
    'day', s.business_day, 'time', to_char(s.at at time zone v_tz, 'HH24:MI'),
    'customer_id', s.customer_id, 'customer', c.name, 'by', st.name, 'note', s.note,
    'subtotal', s.subtotal, 'discount', s.discount, 'vat', s.vat, 'fee', s.fee, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
    'refund', case when s.on_credit > 0 and s.customer_id is not null then 'credit' else 'cash' end,
    'factor', case when s.subtotal > 0 then 1 - greatest(s.discount, 0) / s.subtotal else 1 end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                 'line_id', l.id, 'item_id', i.id, 'name', i.name_en, 'name_ar', i.name_ar, 'parts', i.pack_parts, 'unit', i.unit_name,
                 'sell_by_unit', i.sell_by_unit, 'variable', i.variable_price or i.pass_through,
                 'qty_units', l.qty_units, 'unit_price', l.unit_price, 'line_total', l.line_total,
                 'expiry', to_char(b.expiry, 'YYYY-MM'),
                 'vat_pct', coalesce((select v.vat_pct from ph.sale_line_vat v where v.line_id = l.id), 0),
                 'returned', coalesce((select sum(rl.qty_units) from ph.sale_return_lines rl where rl.sale_line_id = l.id), 0)) order by l.id)
               from ph.sale_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
               where l.sale_id = s.id and l.content_of is null), '[]'::jsonb),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('no', coalesce(r.legacy_no, r.no), 'day', r.business_day,
                                                             'time', to_char(r.at at time zone v_tz, 'HH24:MI'), 'total', r.total) order by r.id)
                         from ph.sale_returns r where r.sale_id = s.id), '[]'::jsonb))
  into v_res
  from ph.sales s
  left join ph.customers c on c.id = s.customer_id
  left join ph.staff st on st.user_id = s.by_user
  where s.id = p_id;
  if v_res is null then raise exception 'Sales Ticket not found: الفاتورة مش موجودة'; end if;
  return v_res;
end $$;
comment on function ph.sale_doc(bigint) is '«نتيجة البحث عن مستند ← تحميل»: فاتورة بيع بسطورها واللي رجع منها واللي فاضل، لمرتجع مربوط بيها أو طباعتها أو بيعها تاني';

revoke all on function ph.find_sale_doc(jsonb), ph.sale_doc(bigint) from public, anon;
grant execute on function ph.find_sale_doc(jsonb), ph.sale_doc(bigint) to authenticated;

-- من «خيارات» في البيع والمرتجع، ومن «متابعة المبيعات»
insert into ph.menu_rpcs (path, keys) values
  ('rpc/find_sale_doc', '{sales,returns,salesfollow}'), ('rpc/sale_doc', '{sales,returns,salesfollow}');
