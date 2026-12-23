-- 202612240200_agza_strip_price_like_pf
-- المطلوب: سعر الشريط (الوحدة من العلبة) زي فارما فلاي بالقرش (طلب المالك 2026-12-23 «تتاكد انها شغاله بنفس طريقه فارمافلاي»).
-- القاعدة اتقاست على تذاكر فارما فلاي (قراية بس): القيمة بتترفع لفوق لأقرب 5 قروش بعد ما تتقرّب لقرش، على الكمية كلها مش على الوحدة.
--   مثال: علبة 200 فيها 3 شرايط → الشريط 66.67 → 66.70 (كان هنا 66.65)، والشريطين من علبة 40 = 26.67 → 26.70.
-- فارما فلاي بيرفع مجموع الفاتورة مرة واحدة، وهنا كل سطر لوحده عشان السطور تجمع الإجمالي؛ الفرق بينهم 5 قروش بس لو الفاتورة فيها
--   كذا صنف متقسّم كسورهم مع بعض بتقفل.
-- الفواتير القديمة زي ما هي: القيمة محفوظة في السطر.
-- الرجوع: ph.line_value من 202612070900_agza_sale_like_pharmafly، و ph.save_unposted_sale من آخر ملف قبل ده عرّفها.

create or replace function ph.line_value(p_pack_price numeric, p_parts integer, p_packs numeric, p_units numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_parts, 1) <= 1 then round((coalesce(p_packs, 0) + coalesce(p_units, 0)) * p_pack_price, 2)
    when coalesce(p_units, 0) % p_parts = 0 then round((coalesce(p_packs, 0) + coalesce(p_units, 0) / p_parts) * p_pack_price, 2)   -- علب كاملة
    -- نص القرش بيتشال (3.305 → 3.30) زي فارما فلاي، وأي حاجة فوقه بترفع لـ 5 قروش
    else greatest(0, round(ceil((coalesce(p_packs, 0) * p_pack_price + p_units * p_pack_price / p_parts - 0.005) / 0.05) * 0.05, 2))
  end
$$;

-- «فاتورة مبيعات غير مرصدة»: نفس قيمة السطر اللي على شاشة البيع
CREATE OR REPLACE FUNCTION ph.save_unposted_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    v_sum := v_sum + v_line;
    insert into ph.unposted_sale_lines (doc_id, line_no, item_id, item_name, packs, units, parts, price, value)
    values (d.id, v_n, i.id, coalesce(i.name_en, i.name_ar), v_packs, v_units, greatest(i.pack_parts, 1), v_price, v_line);
  end loop;
  if v_disc < 0 then raise exception 'الخصم مايبقاش بالسالب'; end if;
  if v_disc > v_sum then raise exception 'الخصم أكبر من الفاتورة'; end if;
  update ph.unposted_sales x set gross = v_sum, discount = v_disc where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'gross', d.gross, 'discount', d.discount, 'net', d.gross - d.discount, 'repeat', false);
end $function$;
