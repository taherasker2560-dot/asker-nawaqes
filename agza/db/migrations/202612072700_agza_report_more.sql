-- 202612072700_agza_report_more — أجزا (2026-12-07): «تقرير المخزون في وقت سابق» و«رسومات بيانية» زي فارما فلاي. قراية بس.
-- المخزون في وقت = رصيد الصنف دلوقتي ناقص كل حركة حصلت من الوقت ده لحد دلوقتي. القيمة بسعر البيع الحالي (الدفتر مابيشيلش سعر
-- الصنف القديم)، والتكلفة على قانون التكلفة: آخر شرا قبل اليوم ده.
-- الرسومات: «متوسط البيع في اليوم» = مبيعات الشهر (ناقص المرتجع، بيوم النتيجة) على عدد أيامه؛ الشهر الجاري على الأيام اللي عدّت.
-- للمالك والمدير. الرجوع: drop function ph.report_stock_at(jsonb), ph.report_chart(jsonb);

create function ph.report_stock_at(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_day  date := coalesce(nullif(p ->> 'day', '')::date, (now() at time zone v_tz)::date);
  v_time time := coalesce(nullif(p ->> 'time', '')::time, '23:59');
  v_at   timestamptz;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  v_at := (v_day + v_time + interval '1 minute') at time zone v_tz;   -- «لحد الساعة دي» بالدقيقة كلها
  with later as (
    select m.item_id, sum(m.qty_units) as units from ph.stock_moves m
    where m.business_day >= v_day - 1 and m.at >= v_at group by 1
  ),
  bal as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb group by 1),
  o as (
    select item_id, coalesce(bal.units, 0) - coalesce(later.units, 0) as units
    from bal full join later using (item_id)
  ),
  now_cost as (   -- لو الصنف مالوش شرا قبل التاريخ: متوسط تكلفة تشغيلاته
    select b.item_id, avg(b.unit_cost) as unit_cost from ph.batches b where b.unit_cost > 0 group by 1
  )
  select jsonb_build_object('day', v_day, 'time', to_char(v_time, 'HH24:MI'), 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'price', i.public_price, 'packs', round(o.units / i.pack_parts, 2),
           'value', round(o.units / i.pack_parts * coalesce(i.public_price, 0), 2),
           'cost', round(o.units * coalesce(ph.law_unit_cost(i.id, v_day), n.unit_cost, 0), 2),
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص')) order by i.name_en), '[]'::jsonb))
  into v_res
  from o join ph.items i on i.id = o.item_id
  left join now_cost n on n.item_id = o.item_id
  left join ph.suppliers s on s.id = i.supplier_id
  left join ph.categories c on c.id = i.category_id
  where o.units > 0 and i.track_stock;
  return v_res;
end $$;

-- mode: '24' و'12' = آخر كذا شهر · 'year' = شهور سنة · 'month' = أيام شهر
create function ph.report_chart(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_today date := (now() at time zone v_tz)::date;
  v_mode  text := coalesce(nullif(p ->> 'mode', ''), '12');
  v_year  integer := coalesce(nullif(p ->> 'year', '')::integer, extract(year from v_today)::integer);
  v_month integer := coalesce(nullif(p ->> 'month', '')::integer, extract(month from v_today)::integer);
  v_a     date;
  v_b     date;
  v_step  interval := interval '1 month';
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_mode not in ('24', '12', 'year', 'month') then raise exception 'نوع الرسم مش معروف: %', v_mode; end if;
  if v_year < 2000 or v_year > 2100 or v_month < 1 or v_month > 12 then raise exception 'الشهر أو السنة غلط'; end if;
  if v_mode in ('24', '12') then
    v_a := (date_trunc('month', v_today) - make_interval(months => v_mode::integer - 1))::date;
    v_b := v_today;
  elsif v_mode = 'year' then
    v_a := make_date(v_year, 1, 1);
    v_b := make_date(v_year, 12, 31);
  else
    v_a := make_date(v_year, v_month, 1);
    v_b := (v_a + interval '1 month - 1 day')::date;
    v_step := interval '1 day';
  end if;
  v_b := least(v_b, v_today);   -- اللي لسه ماجاش مالوش عمود

  with g as (
    select d::date as start, least((d + v_step - interval '1 day')::date, v_b) as finish
    from generate_series(v_a::timestamp, v_b::timestamp, v_step) d
  ),
  x as (
    select (at at time zone v_tz)::date as day, total as v from ph.sales
     where status = 'posted' and business_day between v_a - 1 and v_b + 1
    union all
    select (at at time zone v_tz)::date, -total from ph.sale_returns where business_day between v_a - 1 and v_b + 1
  ),
  t as (select g.start, g.finish, coalesce(sum(x.v), 0) as total from g left join x on x.day between g.start and g.finish group by 1, 2)
  select jsonb_build_object('mode', v_mode, 'year', v_year, 'month', v_month,
    'first_year', coalesce(extract(year from (select min(business_day) from ph.sales))::integer, v_year),
    'points', coalesce(jsonb_agg(jsonb_build_object('start', t.start, 'total', t.total, 'days', t.finish - t.start + 1,
                                                    'avg', round(t.total / (t.finish - t.start + 1), 2)) order by t.start), '[]'::jsonb))
  into v_res
  from t;
  return v_res;
end $$;

do $$
declare f text;
begin
  foreach f in array array['report_stock_at(jsonb)', 'report_chart(jsonb)'] loop
    execute 'revoke all on function ph.' || f || ' from public, anon';
    execute 'grant execute on function ph.' || f || ' to authenticated';
  end loop;
end $$;
