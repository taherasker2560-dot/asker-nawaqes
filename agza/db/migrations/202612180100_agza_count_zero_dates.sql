-- 202612180100_agza_count_zero_dates — أجزا (2026-12-18): «جدول تعديل الكمية» بيعرض كل تواريخ الصنف في المخزن حتى اللي رصيدها صفر،
--   زي فارما فلاي (اتشافت في فرجة قراية بس على شاشة الجرد: صنف رصيده صفر وصنف فيه تاريخ بصفر مع تاريخ برصيد، الجدول عرض كل تواريخهم).
--   كانت ph.count_months بتشيل التاريخ اللي رصيده صفر (having bool_or(qty_units <> 0)).
-- الرجوع: نفس الدالة من 202612110000_agza_deferred_count.sql (بالـ having).

create or replace function ph.count_months(p_item bigint, p_store integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('month', x.m, 'units', x.u, 'neg', x.neg) order by x.m nulls first)
    from (select to_char(bt.expiry, 'YYYY-MM') as m, sum(sb.qty_units) as u, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where sb.item_id = p_item and sb.location_id = p_store
          group by 1) x), '[]'::jsonb);
end $$;
