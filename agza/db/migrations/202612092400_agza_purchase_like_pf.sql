-- 202612092400_agza_purchase_like_pf — أجزا (2026-12-09): فاتورة المشتريات زي فارما فلاي
--   1) مربع الصنف فيه «المورد الاساسى» (form lblPrimeVendor): ph.purchase_item بيرجّع supplier = اسم المورد الأساسي للصنف،
--      و negative = له صلاحية رصيدها بالسالب (الشاشة بتسأل «له ارصدة ذات قيمة سالبة هل تود فى الاستمرار»).
--   2) رقم فاتورة المورد المكرر بيتقال أول ما المورد يتختار («تم ادخال فاتورة سابقة لها نفس هذا الرقم»)، مش بعد ما الفاتورة كلها تتكتب:
--      ph.purchase_doc_used(المورد، الرقم) بيرجّع رقم فاتورتنا اللي عليها نفس الرقم (أو null). الحفظ لسه بيرفض التكرار زي ما هو.
-- الرجوع: ph.purchase_item من 202612071700 تاني، و drop function ph.purchase_doc_used(integer, text).

-- نفس 202612071700 + المورد الأساسي
create or replace function ph.purchase_item(q text, p_supplier integer default null, p_location smallint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select coalesce(p_location, (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1)) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
    'price', i.public_price, 'active', i.active, 'track_stock', i.track_stock, 'pass_through', i.pass_through,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    -- «له ارصدة ذات قيمة سالبة»: صلاحية (أي مخزن) رصيدها بالسالب
    'negative', exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units < 0),
    'onhand', coalesce((select o.units from ph.v_onhand o where o.item_id = i.id), 0),
    'has_expiry', case when exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = i.id) then false end,
    'last', (select jsonb_build_object('day', h.invoice_date, 'supplier_id', h.supplier_id, 'supplier', s.name,
                                       'same_supplier', h.supplier_id is not distinct from p_supplier,
                                       'price', l.public_price, 'packs', l.packs, 'bonus', l.bonus_packs,
                                       'pack_cost', round(l.cost_total / l.packs, 3),
                                       'disc', least(100, greatest(0, round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4))))
             from ph.purchase_invoice_lines l
             join ph.purchase_invoices h on h.id = l.invoice_id and h.status = 'posted'
             join ph.suppliers s on s.id = h.supplier_id
             where l.item_id = i.id and l.cost_total > 0
             order by (h.supplier_id is not distinct from p_supplier) desc, h.invoice_date desc, l.id desc
             limit 1),
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('batch_id', sb.batch_id, 'expiry', bt.expiry, 'qty', sb.qty_units) order by bt.expiry nulls last, bt.id)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = (select loc.id from loc) and sb.qty_units > 0), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

create function ph.purchase_doc_used(p_supplier integer, p_doc text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(pi.no, 'مسودة')
  from ph.purchase_invoices pi
  where pi.supplier_id = p_supplier and pi.supplier_doc_no = nullif(btrim(coalesce(p_doc, '')), '')
    and ph.has_role(array['owner', 'manager', 'pharmacist'])
  order by pi.id
  limit 1
$$;
comment on function ph.purchase_doc_used(integer, text) is 'شاشة الشرا: رقم فاتورة المورد ده اتدخل قبل كده؟ بيرجّع رقم فاتورتنا (زي «تم ادخال فاتورة سابقة لها نفس هذا الرقم» في فارما فلاي)';
revoke all on function ph.purchase_doc_used(integer, text) from public, anon;
grant execute on function ph.purchase_doc_used(integer, text) to authenticated;
