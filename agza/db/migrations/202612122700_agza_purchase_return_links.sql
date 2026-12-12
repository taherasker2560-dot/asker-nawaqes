-- 202612122700_agza_purchase_return_links — أجزا (2026-12-12): المرتجع للمورد اللي اتنقل من فارما فلاي بيترّبط بفاتورة الشرا بتاعته،
-- و«تقرير المخزون» (F7) «حسب اخر فواتير» و«حسب المتوسط» مابيحسبش اللي رجع للمورد كأنه اتشرا.
-- ليه: المالك (2026-12-12) عن الأصناف اللي التقرير بيقول تكلفتها أعلى من سعر بيعها: «كانت جت بسعر تاني واتعملت مرتجع قبل اخر فاتوره»،
--   و«كنت بخش اعملها من على كارت الصنف احط لها سعر عشان انا كده كده مرجعها فمش فارق معايا، وما كنتش بغير سعر الجمهور».
--   فارما فلاي بيعلّم السطر اللي رجع (PurchaseItems.Returned = رقم فاتورة المرتجع «~»)، وقانون التكلفة بيسيبه (stage.cost_points)،
--   بس النقل ماكانش بياخد العلامة: المرتجعات المنقولة كلها من غير فاتورة (purchase_id فاضي)، والتقرير كان بياخد السطر اللي رجع كآخر شرا.
-- دلوقتي:
--   1) stage.purchase_lines.returned_legacy = رقم المرتجع اللي رجّع السطر (من فارما فلاي)، وph.import_return_links() بعد النقل بتكتب
--      purchase_returns.purchase_id للمرتجع المنقول، زي مرتجع «−» من شاشة الشرا في أجزا. فالربط بيبان كمان في شاشة الفاتورة (رقم المرتجع
--      والسطر اللي رجع)، والسطر اللي رجع مابيتعدلش والفاتورة مابتتمسحش، زي فارما فلاي.
--   2) ph.report_stock: من كل فاتورة بيتطرح اللي رجع منها لنفس الصنف (من المرتجعات المربوطة بيها، أجزا أو فارما فلاي)، والسطر اللي رجع
--      كله مابيدخلش في التغطية ولا في المتوسط («المرتجع مش شرا»: قانون التكلفة).
-- الرجوع: ph.report_stock زي 202612122600؛ drop function ph.import_return_links(); alter table stage.purchase_lines drop column returned_legacy؛
--   والروابط: update ph.purchase_returns set purchase_id = null where source = 'pharmafly' (والتريجر purchase_returns_locked واقف).

alter table stage.purchase_lines add column returned_legacy text;

create function ph.import_return_links() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  -- المرتجع المرحّل مقفول (purchase_returns_locked): الربط بس، والتريجر بيرجع شغال في آخرها
  alter table ph.purchase_returns disable trigger purchase_returns_locked;
  update ph.purchase_returns r set purchase_id = m.invoice_id
  from (select distinct on (l.returned_legacy) l.returned_legacy, i.id as invoice_id
        from stage.purchase_lines l
        join stage.purchases h on h.doc_key = l.doc_key and not h.is_return
        join ph.purchase_invoices i on i.legacy_no = h.legacy_no and i.source = 'pharmafly'
        where l.returned_legacy is not null
        order by l.returned_legacy, i.id) m
  where r.legacy_no = m.returned_legacy and r.source = 'pharmafly' and r.purchase_id is distinct from m.invoice_id;
  alter table ph.purchase_returns enable trigger purchase_returns_locked;
  return jsonb_build_object(
    'linked', (select count(*) from ph.purchase_returns where source = 'pharmafly' and purchase_id is not null),
    'returns', (select count(*) from ph.purchase_returns where source = 'pharmafly'));
end $$;

revoke all on function ph.import_return_links() from public, anon, authenticated;

create or replace function ph.report_stock(p_method text, p_store integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb; v_loc integer; v_name text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_method not in ('card', 'average', 'invoices') then raise exception 'طريقة الحساب مش معروفة: %', p_method; end if;
  if p_store is null then
    select l.id, l.name into v_loc, v_name from ph.locations l where l.is_default_sale order by l.id limit 1;
    if v_loc is null then raise exception 'مفيش مخزن افتراضى: اختاره من «بيانات المخازن»'; end if;
  else
    select l.id, l.name into v_loc, v_name from ph.locations l where l.id = p_store;
    if v_loc is null then raise exception 'المخزن مش موجود'; end if;
  end if;

  with o as (   -- رصيد المخزن ده بس
    select sb.item_id, sum(sb.qty_units) as units,
           sum(case when b.unit_cost > 0 then sb.qty_units * b.unit_cost else 0 end) as batch_cost,
           sum(case when b.unit_cost > 0 then 0 else sb.qty_units end) as no_cost_units,
           sum(sb.qty_units * coalesce(it.public_price, b.public_price, 0)) as pub_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id join ph.items it on it.id = sb.item_id
    where sb.location_id = v_loc
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  back as (   -- اللي رجع للمورد من كل فاتورة (المرتجع المربوط بيها)، بالوحدات لكل صنف
    select r.purchase_id as invoice_id, b.item_id, sum(abs(rl.qty_units)) as units
    from ph.purchase_returns r
    join ph.purchase_return_lines rl on rl.return_id = r.id
    join ph.batches b on b.id = rl.batch_id
    join o on o.item_id = b.item_id
    where p_method <> 'card' and r.status = 'posted' and r.purchase_id is not null
    group by r.purchase_id, b.item_id
  ),
  pl as (   -- سطور الشرا، وكام وحدة من الصنف في نفس الفاتورة لحد السطر ده
    select l.id, l.item_id, l.invoice_id, v.invoice_date, l.cost_total, (l.packs + l.bonus_packs) * i.pack_parts as units,
           sum((l.packs + l.bonus_packs) * i.pack_parts) over (partition by l.invoice_id, l.item_id order by l.id) as upto_inv
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    join ph.items i on i.id = l.item_id
    join o on o.item_id = l.item_id
    where p_method <> 'card'
  ),
  kept as (   -- اللي فضل من كل سطر بعد المرتجع (بيتطرح من أول سطر للصنف في الفاتورة): السطر اللي رجع كله مش شرا
    select pl.id, pl.item_id, pl.invoice_date, pl.units, pl.cost_total,
           pl.units - least(pl.units, greatest(coalesce(bk.units, 0) - (pl.upto_inv - pl.units), 0)) as left_units
    from pl left join back bk on bk.invoice_id = pl.invoice_id and bk.item_id = pl.item_id
  ),
  buys as (   -- سطور الشرا من الأحدث، وكام وحدة اتغطت قبل السطر ده
    select k.item_id, k.cost_total * k.left_units / k.units as cost_total, k.left_units as units,
           sum(k.left_units) over (partition by k.item_id order by k.invoice_date desc, k.id desc) as upto
    from kept k
    where k.left_units > 0
  ),
  avg_c as (select item_id, sum(cost_total) / nullif(sum(units), 0) as unit_cost from buys where p_method = 'average' group by item_id),
  cover as (   -- الكمية الموجودة في المخزن بتتقيّم من آخر فاتورة لورا لحد ما تتغطى
    select b.item_id,
           sum(b.cost_total / nullif(b.units, 0) * least(b.units, o.units - (b.upto - b.units))) as value,
           sum(least(b.units, o.units - (b.upto - b.units))) as covered
    from buys b join o on o.item_id = b.item_id
    where p_method = 'invoices' and b.upto - b.units < o.units
    group by b.item_id
  ),
  r as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.supplier_id, i.category_id, o.units, o.pub_units,
           case p_method
             when 'card' then o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0)
             when 'average' then coalesce(a.unit_cost * o.units, o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0))
             else coalesce(c.value, 0) + (o.units - coalesce(c.covered, 0))
                    * coalesce(ph.law_unit_cost(i.id, ph.business_day()), o.batch_cost / nullif(o.units - o.no_cost_units, 0), 0)
           end as cost
    from o join ph.items i on i.id = o.item_id
    left join avg_c a on a.item_id = o.item_id
    left join cover c on c.item_id = o.item_id
    where i.track_stock
  )
  select jsonb_build_object('method', p_method, 'store_id', v_loc, 'store', v_name, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', r.id, 'name', r.name_en, 'price', r.public_price,
           'packs', trunc(r.units / r.pack_parts), 'units', r.units - trunc(r.units / r.pack_parts) * r.pack_parts,
           'value', round(r.pub_units / r.pack_parts, 2), 'cost', round(r.cost, 2),
           'profit', round(r.pub_units / r.pack_parts - r.cost, 2),
           'margin', case when r.pub_units > 0 then round((r.pub_units / r.pack_parts - r.cost) / (r.pub_units / r.pack_parts) * 100, 2) end,
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص'),
           'last_supplier', (select su.name from ph.purchase_invoice_lines pl
                             join ph.purchase_invoices pv on pv.id = pl.invoice_id and pv.status = 'posted'
                             join ph.suppliers su on su.id = pv.supplier_id
                             where pl.item_id = r.id order by pv.invoice_date desc, pl.id desc limit 1),
           'store', v_name) order by r.name_en), '[]'::jsonb))
  into v_res
  from r left join ph.suppliers s on s.id = r.supplier_id left join ph.categories c on c.id = r.category_id;
  return v_res;
end $$;

revoke all on function ph.report_stock(text, integer) from public, anon;
grant execute on function ph.report_stock(text, integer) to authenticated;
