-- 202612095300_agza_stock_period_report — أجزا (2026-12-09): «تقرير حركة المخزون فى فترة» زي فارما فلاي (ReportStockFromTo). قراية بس.
-- لكل صنف: «المخزون اول المدة»، «مشتريات» (ناقص مرتجع المشتريات)، «مبيعات» (ناقص مرتجع المبيعات)، «عمليات اخرى» (جرد، تحويل،
-- هالك، تبادل، تعديل، رصيد بداية الفترة)، «المخزون اخر المدة». بالعبوة، والأجزاء كسر من العبوة زي فارما فلاي.
-- اول المدة = رصيد الصنف دلوقتي ناقص كل حركة من أول الفترة، واخر المدة = رصيده دلوقتي ناقص كل حركة بعد آخرها (زي «المخزون في
-- وقت سابق»)، فاول المدة + مشتريات − مبيعات + عمليات اخرى = اخر المدة دايمًا.
-- فارما فلاي بيعرض كل صنف مش مأرشف حتى لو كله أصفار؛ هنا الصنف اللي فيه رقم واحد على الأقل.
-- للمالك والمدير والصيدلي (كميات وسعر البيع بس، زي «تقرير حركة الأصناف»).
-- الرجوع: drop function ph.report_stock_period(jsonb); delete from ph.menu_rpcs where path = 'rpc/report_stock_period';

create function ph.report_stock_period(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r     record;
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into r from ph.report_range(p);
  with since as (   -- كل حركة من أول الفترة: اللي جوه الفترة بنوعها، واللي بعدها
    select m.item_id,
           sum(m.qty_units) as all_units,
           sum(m.qty_units) filter (where m.at >= r.t_to) as late_units,
           sum(m.qty_units) filter (where m.at < r.t_to and m.doc_type in ('purchase', 'purchase_return')) as buy_units,
           sum(-m.qty_units) filter (where m.at < r.t_to and m.doc_type in ('sale', 'sale_return')) as sold_units,
           sum(m.qty_units) filter (where m.at < r.t_to and m.doc_type not in ('purchase', 'purchase_return', 'sale', 'sale_return')) as other_units
    from ph.stock_moves m
    where m.business_day >= r.d_from - 1 and m.at >= r.t_from
    group by 1
  ),
  bal as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb group by 1),
  o as (
    select coalesce(b.item_id, s.item_id) as item_id,
           coalesce(b.units, 0) - coalesce(s.all_units, 0) as open_units,
           coalesce(s.buy_units, 0) as buy_units,
           coalesce(s.sold_units, 0) as sold_units,
           coalesce(s.other_units, 0) as other_units,
           coalesce(b.units, 0) - coalesce(s.late_units, 0) as close_units
    from bal b full join since s on s.item_id = b.item_id
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'price', i.public_price,
           'open', round(o.open_units / i.pack_parts, 2), 'purchases', round(o.buy_units / i.pack_parts, 2),
           'sales', round(o.sold_units / i.pack_parts, 2), 'other', round(o.other_units / i.pack_parts, 2),
           'close', round(o.close_units / i.pack_parts, 2)) order by i.name_en), '[]'::jsonb))
  into v_res
  from o join ph.items i on i.id = o.item_id
  where i.track_stock
    and (o.open_units <> 0 or o.buy_units <> 0 or o.sold_units <> 0 or o.other_units <> 0 or o.close_units <> 0);
  return v_res;
end $$;
revoke all on function ph.report_stock_period(jsonb) from public, anon;
grant execute on function ph.report_stock_period(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/report_stock_period', '{rep-stockperiod}');
