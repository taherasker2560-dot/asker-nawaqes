-- 202612095100_agza_purchase_po_items — أجزا (2026-12-09): «[F2] البحث عن الأصناف المطلوبة من هذا المورد فقط» في فاتورة الشرا
--   زي فارما فلاي (frmPurchaseInvoice chkPOFrom و Items.LastPOFrom): الصنف «مطلوب من المورد» لو آخر طلبية ليه (مش ملغية) من المورد ده،
--   ولسه ماتشراش منه في فاتورة مترحّلة من ساعة الطلب (فارما فلاي بيشيل العلامة أول ما الصنف يتشرى من نفس المورد).
--   ph.purchase_po_items(المورد) بيرجّع أكواد الأصناف دي (لحد 2000، الأحدث طلبًا الأول)؛ الشاشة بتدوّر فيهم الأول بالاسم.
-- الرجوع: drop function ph.purchase_po_items(integer).

create function ph.purchase_po_items(p_supplier integer) returns bigint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(y.item_id order by y.at desc, y.item_id), '{}')
  from (
    select x.item_id, x.at
    from (
      select distinct on (pl.item_id) pl.item_id, po.supplier_id, coalesce(po.sent_at, po.created_at) as at
      from ph.purchase_order_lines pl join ph.purchase_orders po on po.id = pl.order_id
      where po.status <> 'cancelled'
        and pl.item_id in (select pl2.item_id from ph.purchase_order_lines pl2 join ph.purchase_orders po2 on po2.id = pl2.order_id
                           where po2.supplier_id = p_supplier and po2.status <> 'cancelled')
      order by pl.item_id, coalesce(po.sent_at, po.created_at) desc, po.id desc
    ) x
    where x.supplier_id = p_supplier
      and ph.has_role(array['owner', 'manager', 'pharmacist'])
      and not exists (select 1 from ph.purchase_invoice_lines l join ph.purchase_invoices pi on pi.id = l.invoice_id
                      where l.item_id = x.item_id and pi.supplier_id = p_supplier and pi.status = 'posted'
                        and coalesce(pi.posted_at, pi.created_at) > x.at)
    order by x.at desc, x.item_id
    limit 2000
  ) y
$$;
comment on function ph.purchase_po_items(integer) is 'شاشة الشرا: «البحث عن الأصناف المطلوبة من هذا المورد فقط» (فارما فلاي LastPOFrom): أصناف آخر طلبية ليها من المورد ولسه ماتشرتش منه';
revoke all on function ph.purchase_po_items(integer) from public, anon;
grant execute on function ph.purchase_po_items(integer) to authenticated;
