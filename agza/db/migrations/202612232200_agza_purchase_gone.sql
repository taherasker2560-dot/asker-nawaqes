-- 202612232200_agza_purchase_gone — أجزا (2026-12-23): قبل حذف فاتورة مشتريات، اللي دخل بيها وطلع خلاص (اتباع أو رجع أو اتنقل).
--   لما «البيع بالسالب» مسموح الحذف كان بيعدّي ساكت والتشغيلة بتبقى بالسالب؛ الشاشة بقت تسأل بالاسم والكمية الأول (purchases.js askGone).
--   قراية بس، والأرقام بالعلب. مابتغيّرش ph.delete_purchase ولا قواعده.
-- الرجوع: drop function ph.purchase_gone(bigint);

create function ph.purchase_gone(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name', x.name,
             'came', trim_scale(round(x.came / x.parts, 2)), 'gone', trim_scale(round((x.came - greatest(x.have, 0)) / x.parts, 2))) order by x.name)
    from (
      select m.item_id, i.name_en as name, greatest(i.pack_parts, 1) as parts, sum(m.qty_units) as came,
             coalesce((select sum(b.qty_units) from ph.stock_balances b where b.batch_id = m.batch_id and b.location_id = m.location_id), 0) as have
      from ph.stock_moves m join ph.items i on i.id = m.item_id
      where m.doc_type = 'purchase' and m.doc_id = p_id
      group by m.item_id, i.name_en, i.pack_parts, m.batch_id, m.location_id
    ) x where x.came > 0 and x.have < x.came), '[]'::jsonb);
end $$;

revoke all on function ph.purchase_gone(bigint) from public, anon;
grant execute on function ph.purchase_gone(bigint) to authenticated;
