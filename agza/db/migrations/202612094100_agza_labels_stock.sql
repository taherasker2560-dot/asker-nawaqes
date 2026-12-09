-- أجزا (2026-12-09): اللواصق من باقي الشاشات زي فارما فلاي (بعد 202612094000):
--   - «جرد المخزون» ← «طباعة لواصق»: «متأكد من ارسال الأصناف الظاهرة الى حقيبة اللواصق مع استخدام تواريخ الصلاحية المسجلة بالنظام؟»
--   - كارت الصنف ← «طباعة لواصق لكل كميات هذا الصنف» («لا يمكن طباعة ملصقات لكل كميات هذا الصنف» لو مالوش رصيد)
--     ph.labels_bag_add_stock: كل تاريخ صلاحية عليه رصيد = سطر في الحقيبة، والعدد = العلب (والأجزاء الفاضلة علبة).
--   - كارت الصنف ← [F7] «طباعة لواصق»: ph.labels_item بيجيب بيانات اللاصقة والصلاحيات اللي عليها رصيد (يختار منها).
-- الرجوع: drop function ph.labels_bag_add_stock(jsonb), ph.labels_item(bigint);

-- {"src": "جرد المخزون", "rows": [{"item_id": 5, "location_id": 2|null}]}   (المخزن فاضي = كل المخازن)
create function ph.labels_bag_add_stock(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r     jsonb;
  v_n   integer := 0;
  v_one integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  for r in select * from jsonb_array_elements(coalesce(p -> 'rows', '[]'::jsonb)) loop
    insert into ph.labels_bag (item_id, expiry, packs, price, vendor, src, created_by)
    select i.id, date_trunc('month', x.expiry)::date, least(9999, greatest(1, ceil(x.qty / greatest(i.pack_parts, 1))))::integer, i.public_price,
           (select coalesce(nullif(btrim(s.short), ''), s.name) from ph.suppliers s where s.id = i.supplier_id),
           nullif(left(btrim(coalesce(p ->> 'src', '')), 120), ''), auth.uid()
    from ph.items i
    join lateral (select bt.expiry, sum(sb.qty_units) as qty
                  from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                  where sb.item_id = i.id and (nullif(r ->> 'location_id', '') is null or sb.location_id = (r ->> 'location_id')::integer)
                  group by bt.expiry having sum(sb.qty_units) > 0
                  order by bt.expiry nulls last) x on true
    where i.id = nullif(r ->> 'item_id', '')::bigint and i.track_stock
    order by x.expiry nulls last;
    get diagnostics v_one = row_count;
    v_n := v_n + v_one;
  end loop;
  return jsonb_build_object('added', v_n, 'in_bag', (select count(*) from ph.labels_bag));
end $$;

-- بيانات لاصقة صنف واحد (زي سطر الحقيبة) + الصلاحيات اللي عليها رصيد في كل المخازن بعدد علبها
create function ph.labels_item(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return (select jsonb_build_object('item_id', i.id, 'name', i.name_en, 'price', i.public_price, 'parts', i.pack_parts,
            'vendor', (select coalesce(nullif(btrim(s.short), ''), s.name) from ph.suppliers s where s.id = i.supplier_id),
            'barcode', coalesce((select bc.barcode from ph.item_barcodes bc where bc.item_id = i.id
                                 order by (bc.barcode ~ '^[0-9]{8,14}$') desc, length(bc.barcode) desc, bc.barcode limit 1), i.id::text),
            'batches', coalesce((select jsonb_agg(jsonb_build_object('expiry', to_char(x.expiry, 'YYYY-MM'), 'packs',
                                   greatest(1, ceil(x.qty / greatest(i.pack_parts, 1)))) order by x.expiry nulls last)
                                 from (select bt.expiry, sum(sb.qty_units) as qty from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                                       where sb.item_id = i.id group by bt.expiry having sum(sb.qty_units) > 0) x), '[]'::jsonb))
          from ph.items i where i.id = p_item);
end $$;

revoke all on function ph.labels_bag_add_stock(jsonb), ph.labels_item(bigint) from public, anon;
grant execute on function ph.labels_bag_add_stock(jsonb), ph.labels_item(bigint) to authenticated;
