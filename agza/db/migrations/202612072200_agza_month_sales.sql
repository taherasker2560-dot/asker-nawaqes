-- 202612072200_agza_month_sales — أجزا المرحلة 3 (2026-12-07): «نتيجة المبيعات الشهرية» (Ctrl+G): قراية بس.
--   لكل يوم صيدلية في الشهر: الفواتير ناقص المرتجعات (المبلغ)، وعدد فواتير البيع. «نقدي» = فاتورة من غير آجل ومرتجع فلوسه كاش؛
--   «آجل» = فاتورة عليها آجل ومرتجع على الحساب. للمالك والمدير (زي أرقام الشهر في فارما فلاي).
-- الرجوع: drop function ph.month_sales(integer, integer, text);

create function ph.month_sales(p_year integer default null, p_month integer default null, p_kind text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := ph.business_day();
  v_y     integer := coalesce(p_year, extract(year from v_today)::integer);
  v_m     integer := coalesce(p_month, extract(month from v_today)::integer);
  v_kind  text := coalesce(nullif(p_kind, ''), 'all');
  v_from  date;
  v_to    date;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_kind not in ('all', 'cash', 'credit') then raise exception 'نوع البيع مش معروف: %', v_kind; end if;
  if v_m not between 1 and 12 or v_y not between 2000 and 2100 then raise exception 'الشهر أو السنة غلط'; end if;
  v_from := make_date(v_y, v_m, 1);
  v_to := (v_from + interval '1 month' - interval '1 day')::date;

  with m as (
    select s.business_day as day, s.total as amount, 1 as n
    from ph.sales s
    where s.status = 'posted' and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or s.on_credit = 0)
      and (v_kind <> 'credit' or s.on_credit > 0)
    union all
    select r.business_day, -r.total, 0
    from ph.sale_returns r
    where r.business_day between v_from and v_to
      and (v_kind = 'all' or r.refund = v_kind)
  ), d as (
    select extract(day from m.day)::integer as d, sum(m.amount) as amount, sum(m.n) as n from m group by 1
  )
  select jsonb_build_object(
    'year', v_y, 'month', v_m, 'kind', v_kind, 'today', v_today,
    'first_year', coalesce((select extract(year from min(s.business_day))::integer from ph.sales s where s.status = 'posted'), v_y),
    'days', coalesce(jsonb_agg(jsonb_build_object('d', d.d, 'amount', d.amount, 'n', d.n) order by d.d), '[]'::jsonb),
    'total', coalesce(sum(d.amount), 0), 'n', coalesce(sum(d.n), 0), 'active_days', count(d.d))
  into v_res
  from d;
  return v_res;
end $$;
comment on function ph.month_sales(integer, integer, text) is 'نتيجة المبيعات الشهرية: المبيعات ناقص المرتجعات وعدد الفواتير لكل يوم في الشهر';
revoke all on function ph.month_sales(integer, integer, text) from public, anon;
grant execute on function ph.month_sales(integer, integer, text) to authenticated;
