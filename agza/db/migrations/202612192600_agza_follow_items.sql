-- «أجزا»: «تقرير مبيعات فترة بالأصناف» (قالب فارما فلاي SalesMonitorDetails): سطر لكل صنف في فواتير الفترة، بنفس فلاتر «متابعة المبيعات».
create function ph.sales_follow_items(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v    jsonb := ph.sales_follow(p);   -- الصلاحية والفلاتر والحد من نفس المتابعة
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  with d as (
    select r ->> 'kind' as kind, (r ->> 'id')::bigint as id, coalesce(r ->> 'legacy_no', r ->> 'no') as no, (r ->> 'at')::timestamptz as at,
           (r ->> 'subtotal')::numeric as subtotal, (r ->> 'discount')::numeric as discount, (r ->> 'total')::numeric as total
    from jsonb_array_elements(v -> 'rows') r
  ),
  l as (
    select d.kind, d.id, l.id as lid, l.item_id, l.qty_units as qty, l.line_total as value, coalesce(l.offer_pct, 0) as offer
    from d join ph.sale_lines l on d.kind = 'sale' and l.sale_id = d.id
    union all
    select d.kind, d.id, x.id, x.item_id, -x.qty_units, -x.value, 0
    from d join ph.sale_return_lines x on d.kind = 'return' and x.return_id = d.id
  ),
  t as (
    select d.kind, d.no, d.at, d.id, l.lid, i.name_en as name, i.pack_parts as parts, l.qty, l.value, l.offer,
           round(l.value / nullif(l.qty, 0) * i.pack_parts, 2) as after_price,
           case when d.kind = 'sale' and d.subtotal > 0 then round(d.discount / d.subtotal * 100, 2) else 0 end as doc_pct,
           case when d.kind = 'return' then -d.total else d.total end as total
    from l join d on d.kind = l.kind and d.id = l.id join ph.items i on i.id = l.item_id
  ),
  cut as (select * from t order by t.at, t.id, t.lid limit 5000)
  select jsonb_build_object('from', v -> 'from', 'to', v -> 'to', 'n', (select count(*) from t),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
              'kind', c.kind, 'no', c.no, 'day', (c.at at time zone v_tz)::date, 'time', to_char(c.at at time zone v_tz, 'HH24:MI'), 'name', c.name,
              'price', case when c.offer > 0 and c.offer < 100 then round(c.after_price / (1 - c.offer / 100), 2) else c.after_price end,
              'packs', trunc(c.qty / c.parts), 'units', c.qty - trunc(c.qty / c.parts) * c.parts, 'parts', c.parts,
              'offer', c.offer, 'after', c.after_price, 'doc_pct', c.doc_pct, 'value', c.value, 'total', c.total)
              order by c.at, c.id, c.lid) from cut c), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;
revoke all on function ph.sales_follow_items(jsonb) from public;
grant execute on function ph.sales_follow_items(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) select 'rpc/sales_follow_items', m.keys from ph.menu_rpcs m where m.path = 'rpc/sales_follow'
on conflict (path) do nothing;
