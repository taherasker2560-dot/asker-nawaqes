-- أجزا (2026-12-09): «تقرير الأصناف» و«تقرير حركة الأصناف» بأعمدة فارما فلاي (من استعلاماتهم في البرنامج):
--   ph.report_items(): كل الأصناف الشغالة (حتى اللي رصيدها صفر) بالخصم والخصم الإضافي و«القيمة المضافة» والتصنيفين وعدد الأجزاء
--     و«الرصيد» (عبوات:أجزاء، كل المخازن) و«متوسط التكلفة» و«له تاريخ صلاحية» والباركود. «نسبة المكسب» بقانون التكلفة (تكلفة آخر شرا)
--     مش متوسط التكلفة زي فارما فلاي، وعمود «تكلفة آخر شرا» جنبها. السطر لسه array عشان الأصناف كتير:
--     [كود، اسم، تفصيلى، سعر، مورد، خصم، إضافى، ضريبة؟، رئيسى، تصنيف، أجزاء، رصيد بالوحدة، متوسط، آخر شرا، مكسب، له تاريخ؟، باركود]
--   ph.move_kind: نوع «exchange» = «حركة التبادل» (تبادل البضائع).
--   ph.report_moves: نوع التبادل، و«الرصيد الجديد للمخزن» (رصيد الصنف في مخزن الحركة بعدها) و«اسم البائع» (اللي عمل الحركة).
--   «تعديلات الأرصدة السالبة» مالهاش مقابل: الدفتر مابيعملش تعديل لوحده لما الرصيد يبقى بالسالب، الشرا بيزوّد على السالب على طول.
-- الرجوع: نسخ report_items / move_kind / report_moves من 202612072500_agza_report_screens.

create or replace function ph.report_items() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb; v_day date := ph.business_day();
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  with bal as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb group by sb.item_id),
  avg_c as (
    select l.item_id, round(sum(l.cost_total) / nullif(sum(l.packs + l.bonus_packs), 0), 2) as cost
    from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    group by l.item_id
  ),
  xp as (select b.item_id, bool_or(b.expiry is not null) as has from ph.batches b group by b.item_id),
  bc as (select ib.item_id, string_agg(ib.barcode, ', ' order by ib.barcode) as codes from ph.item_barcodes ib group by ib.item_id),
  r as (
    select i.*, s.name as supplier, mc.name as main_cat, c.name_ar as cat, coalesce(bal.units, 0) as units, avg_c.cost as avg_cost,
           round(ph.law_unit_cost(i.id, v_day) * i.pack_parts, 2) as last_cost, xp.has, bc.codes
    from ph.items i
    left join ph.suppliers s on s.id = i.supplier_id
    left join ph.main_categories mc on mc.id = i.main_category_id
    left join ph.categories c on c.id = i.category_id
    left join bal on bal.item_id = i.id
    left join avg_c on avg_c.item_id = i.id
    left join xp on xp.item_id = i.id
    left join bc on bc.item_id = i.id
    where i.active
  )
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_array(
           r.id, r.name_en, r.name_ar, r.public_price, r.supplier, r.buy_discount, r.buy_extra_discount, r.vat_rate > 0, r.main_cat, r.cat,
           r.pack_parts, r.units, r.avg_cost, r.last_cost,
           case when r.public_price > 0 and r.last_cost is not null then round((r.public_price - r.last_cost) / r.public_price * 100, 2) end,
           r.has, r.codes) order by r.id), '[]'::jsonb))
  into v_res
  from r;
  return v_res;
end $$;

create or replace function ph.move_kind(p_doc text, p_reason text, p_legacy text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_doc in ('sale', 'sale_return') then 'sales'
    when p_doc in ('purchase', 'purchase_return') then 'purchases'
    when p_doc = 'exchange' then 'exchange'
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;

create or replace function ph.report_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_kinds text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'kinds') x), '{}');
  v_item  bigint := nullif(p ->> 'item_id', '')::bigint;
  v_res   jsonb;
  v_n     bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into r from ph.report_range(p);
  if not (v_kinds && '{sales,purchases,counts,adjust,waste,transfers,exchange,other}'::text[]) then raise exception 'علّم على نوع حركة واحد على الأقل'; end if;

  select count(*) into v_n
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
   where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to and (v_item is null or m.item_id = v_item)
     and ph.move_kind(m.doc_type, a.reason, a.legacy_no) = any (v_kinds);
  if v_n > 20000 then raise exception 'الفترة دي فيها % حركة: صغّر الفترة أو شيل «حركة المبيعات»', v_n; end if;
  -- لكل صنف ليه حركة من الأنواع المطلوبة: كل حركاته من أول الفترة (بفهرس الصنف) في سلسلة واحدة، فالرصيد بعد كل حركة =
  -- رصيده دلوقتي ناقص اللي حصل بعدها (للصنف كله، وللمخزن بتاع الحركة لوحده)
  with picked as materialized (
    select x.item_id, coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = x.item_id), 0) as now_units
    from (select distinct s.item_id
          from ph.stock_moves s left join ph.stock_adjustments a on s.doc_type = 'adjust' and a.id = s.doc_id
          where s.business_day between r.d_from - 1 and r.d_to + 1 and s.at >= r.t_from and s.at < r.t_to
            and (v_item is null or s.item_id = v_item) and ph.move_kind(s.doc_type, a.reason, a.legacy_no) = any (v_kinds)) x
  ),
  loc_now as materialized (
    select sb.item_id, sb.location_id, sum(sb.qty_units) as units
    from ph.stock_balances sb where sb.item_id in (select picked.item_id from picked)
    group by sb.item_id, sb.location_id
  ),
  chain as materialized (
    select c.*, p.now_units - (sum(c.qty_units) over (partition by c.item_id order by c.at desc, c.id desc
                                                      rows between unbounded preceding and current row) - c.qty_units) as balance,
           coalesce(ln.units, 0) - (sum(c.qty_units) over (partition by c.item_id, c.location_id order by c.at desc, c.id desc
                                                          rows between unbounded preceding and current row) - c.qty_units) as loc_balance
    from picked p
    cross join lateral (select s.id, s.at, s.business_day, s.item_id, s.batch_id, s.location_id, s.qty_units, s.doc_type, s.doc_id, s.by_user
                        from ph.stock_moves s where s.item_id = p.item_id and s.at >= r.t_from) c
    left join loc_now ln on ln.item_id = c.item_id and ln.location_id = c.location_id
  ),
  m as (
    select c.*, ph.move_kind(c.doc_type, a.reason, a.legacy_no) as kind
    from chain c left join ph.stock_adjustments a on c.doc_type = 'adjust' and a.id = c.doc_id
    where c.business_day between r.d_from - 1 and r.d_to + 1 and c.at < r.t_to
      and ph.move_kind(c.doc_type, a.reason, a.legacy_no) = any (v_kinds)
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'packs', trunc(m.qty_units / i.pack_parts), 'units', m.qty_units - trunc(m.qty_units / i.pack_parts) * i.pack_parts,
           'price', coalesce(b.public_price, i.public_price),
           'total', round(m.qty_units / i.pack_parts * coalesce(b.public_price, i.public_price, 0), 2), 'expiry', b.expiry,
           'op', case m.kind
                   when 'sales' then case m.doc_type when 'sale' then 'مبيعات' else 'مرتجع مبيعات' end
                   when 'purchases' then case m.doc_type when 'purchase' then 'مشتريات' else 'مرتجع مشتريات' end
                   when 'exchange' then 'تبادل بضائع - ' || case when m.qty_units > 0 then 'استلام' else 'صرف' end
                   when 'counts' then 'جرد المخزون' when 'transfers' then 'تحويل بين المخازن' when 'waste' then 'خصم تحت بند هادر'
                   when 'adjust' then 'تعديل المخزون - ' || case when m.qty_units > 0 then 'زيادة' else 'نقصان' end
                   else 'متنوعات' end,
           'balance_packs', trunc(m.balance / i.pack_parts),
           'balance_units', m.balance - trunc(m.balance / i.pack_parts) * i.pack_parts,
           'store_packs', trunc(m.loc_balance / i.pack_parts),
           'store_units', m.loc_balance - trunc(m.loc_balance / i.pack_parts) * i.pack_parts,
           'party', case when m.doc_type = 'sale' then (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'sale_return' then (select c.name from ph.sale_returns s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase' then (select u.name from ph.purchase_invoices s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase_return' then (select u.name from ph.purchase_returns s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'exchange' then (select e.name from ph.exchange_docs d join ph.exchanges e on e.id = d.exchange_id where d.id = m.doc_id)
                    end,
           'seller', st.name,
           'store', lo.name) order by m.at desc, m.id desc), '[]'::jsonb))
  into v_res
  from m
  join ph.items i on i.id = m.item_id
  join ph.locations lo on lo.id = m.location_id
  left join ph.batches b on b.id = m.batch_id
  left join ph.staff st on st.user_id = m.by_user;
  return v_res;
end $$;
