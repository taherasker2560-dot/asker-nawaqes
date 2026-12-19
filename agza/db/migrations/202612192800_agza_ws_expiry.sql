-- 202612192800_agza_ws_expiry — عمود الصلاحية على فاتورة الجملة المطبوعة (زي فارما فلاي): صلاحية التشغيلات اللي اتصرفت لكل صنف.
-- الرجوع: نفس الدالة من 202612121500_agza_wholesale_edit.

create or replace function ph.wholesale_get(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('sale_id', s.id, 'no', s.no, 'code', w.invoice_code, 'date', w.invoice_date, 'at', s.at,
    'customer_id', c.id, 'customer', c.name, 'customer_code', coalesce(c.legacy_id, c.id::text), 'address', c.address, 'city', c.city, 'area', c.area,
    'pricing_type', w.pricing_type, 'pay_method', w.pay_method, 'pay_name', m.name_ar, 'rep_id', w.sales_rep_id, 'rep', e.name,
    'location_id', s.location_id, 'location', l.name, 'tax_enabled', w.tax_enabled, 'tax_pct', w.tax_pct, 'tax', w.tax,
    'extra_disc_pct', w.extra_disc_pct, 'discount', s.discount, 'charge_pct', w.charge_pct, 'charge', w.charge, 'fixed_fee', w.fixed_fee,
    'subtotal', s.subtotal, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
    'replaced', w.replaced_at is not null, 'replaced_by', (select x.no from ph.sales x where x.id = w.replaced_by),
    'edit_of', (select x.no from ph.sales x where x.id = w.edit_of),
    'returned', exists (select 1 from ph.sale_returns r where r.sale_id = s.id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'item_id', x.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar,
                         'pack_parts', i.pack_parts, 'unit_name', i.unit_name, 'packs', x.packs, 'units', x.units, 'price', x.public_price,
                         'expiry', (select string_agg(distinct to_char(bt.expiry, 'MM/YY'), ' · ') from ph.sale_lines sl join ph.batches bt on bt.id = sl.batch_id
                                    where sl.sale_id = s.id and sl.item_id = x.item_id),
                         'disc', x.disc_pct, 'hand', exists (select 1 from ph.sale_lines sl where sl.sale_id = s.id and sl.item_id = x.item_id and sl.hand_disc), 'value', x.value, 'public_value', ph.line_value(x.public_price, i.pack_parts, x.packs, x.units)) order by x.n)
                       from ph.sale_wholesale_lines x join ph.items i on i.id = x.item_id where x.sale_id = s.id), '[]'::jsonb))
  from ph.sales s
  join ph.sale_wholesale w on w.sale_id = s.id
  join ph.customers c on c.id = w.customer_id
  left join ph.payment_methods m on m.code = w.pay_method
  left join ph.employees e on e.id = w.sales_rep_id
  left join ph.locations l on l.id = s.location_id
  where s.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
