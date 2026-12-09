-- 202612094600_agza_item_card_costs — أجزا (2026-12-09): «بيانات الصنف» فيه خانات التكلفة زي فارما فلاي (ItemData):
--   «اخر سعر التكلفة» للعلبة = قانون التكلفة (آخر فاتورة شرا، زي عمود «تكلفة آخر شرا» في «تقرير الأصناف»)،
--   و«متوسط سعر التكلفة» للعلبة من سطور الشرا المرحّلة (نفس «متوسط التكلفة» في التقارير). لمين بيشوف التكاليف بس (زي [F9]).
-- الرجوع: drop function ph.item_costs(bigint);
create function ph.item_costs(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then (
    select jsonb_build_object(
      'last_cost', round(ph.law_unit_cost(i.id, ph.business_day()) * i.pack_parts, 2),
      'avg_cost', (select round(sum(l.cost_total) / nullif(sum(l.packs + l.bonus_packs), 0), 2)
                   from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
                   where l.item_id = i.id))
    from ph.items i where i.id = p_item) end
$$;
comment on function ph.item_costs(bigint) is '«اخر سعر التكلفة» (قانون التكلفة) و«متوسط سعر التكلفة» للعلبة في كارت الصنف';
revoke all on function ph.item_costs(bigint) from public, anon;
grant execute on function ph.item_costs(bigint) to authenticated;
