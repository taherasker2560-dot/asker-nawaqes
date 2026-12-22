-- 202612221300_agza_home_counts — أجزا (2026-12-22): «الرئيسية» في التصميم «عصري» عليها 4 كروت: فواتير النهارده، أصناف ناقصة،
--   صلاحيتها قربت، طلبات توصيل. المطلوب: أعداد بس (من غير أي مبلغ)، وكل واحد بصلاحياته.
--   ph.home_counts(): العدّ السريع. ph.home_shortages(): عدد سطور «تقرير النواقص» (لكل الشركات) بنفس حسبته، في سؤال لوحده عشان مايأخرش الباقي.
--   null = الكارت مش للمستخدم ده (دوره، أو القوايم اللي اتحددتله).
-- الرجوع: drop function ph.home_counts(); drop function ph.home_shortages(); drop function ph.home_can(text, text[]);

create function ph.home_can(p_menu text, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.role = any(p_roles) and (s.role in ('owner', 'manager') or s.menus is null or p_menu = any(s.menus))
                   from ph.staff s where s.user_id = auth.uid() and s.active), false)
$$;
revoke all on function ph.home_can(text, text[]) from public, anon, authenticated;

create function ph.home_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_all text[] := array['owner', 'manager', 'pharmacist', 'cashier'];
  v_day date := ph.business_day();
begin
  perform ph.require_role(v_all);
  return jsonb_build_object(
    'day', v_day,
    'sales', case when ph.home_can('sales', v_all) then (select count(*) from ph.sales s where s.status = 'posted' and s.business_day = v_day) end,
    'last_at', case when ph.home_can('sales', v_all) then (select s.at from ph.sales s where s.status = 'posted' order by s.id desc limit 1) end,
    -- نفس «مبيعات توصيل لم تسلم»
    'deliveries', case when ph.home_can('undelivered', v_all) then (select count(*) from ph.sales s join ph.customers c on c.id = s.customer_id
      where s.status = 'posted' and s.open_kind = 'delivery' and s.delivered_at is null) end,
    -- عليه رصيد وصلاحيته خلصت أو هتخلص في 30 يوم: عدد الأصناف مش عدد التشغيلات
    'expiring', case when ph.home_can('rep-expiry', array['owner', 'manager', 'pharmacist']) then (select count(distinct x.item_id) from ph.v_expiring x where x.level in ('expired', 'red')) end);
end $$;

create function ph.home_shortages() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ph.home_can('rep-shortages', array['owner', 'manager', 'pharmacist']) then return null; end if;
  return jsonb_array_length(ph.shortages('{"list": "all"}') -> 'rows');
end $$;

revoke all on function ph.home_counts(), ph.home_shortages() from public, anon;
grant execute on function ph.home_counts(), ph.home_shortages() to authenticated;
