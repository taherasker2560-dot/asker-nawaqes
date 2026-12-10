-- 202612107300_agza_bill_costs — أجزا (2026-12-10): «ارباح الفاتورة» من شاشة البيع زي فارما فلاي («ارباح اجمالى المبيعات المسجلة»
--   وشباك «ارباح مبيعات الصنف»: سعر البيع، التكلفة، الربحية، نسبة الربحية).
--   التكلفة على قانون التكلفة (آخر فاتورة شرا يوم البيع أو قبله، ph.law_unit_cost)، و«متوسط سعر التكلفة» (أساس فارما فلاي في الشباك ده،
--   زي «بيانات الصنف») بيرجع جنبها عشان الشاشة تبدّل له لما هو يختار. الاتنين لكل وحدة صغيرة (الجزء).
--   لمين بيشوف التكاليف بس (المالك والمدير والصيدلي زي ph.item_costs؛ والشاشة كمان بتشوف «الاطلاع على تكاليف الاصناف»)،
--   ومن قايمة المبيعات (ph.menu_gate).
-- الرجوع: drop function ph.bill_costs(jsonb); delete from ph.menu_rpcs where path = 'rpc/bill_costs';
create function ph.bill_costs(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_ids bigint[];
begin
  if not ph.has_role(array['owner', 'manager', 'pharmacist']) then return null; end if;
  if jsonb_typeof(p -> 'items') is distinct from 'array' then raise exception 'أصناف الفاتورة مش مبعوتة'; end if;
  if jsonb_array_length(p -> 'items') > 300 then raise exception 'أصناف كتير قوي في فاتورة واحدة'; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'items') x where jsonb_typeof(x) <> 'number') then
    raise exception 'كود الصنف أرقام بس';
  end if;
  select array_agg(distinct (x #>> '{}')::bigint) into v_ids from jsonb_array_elements(p -> 'items') x;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'item_id', i.id,
      'law', ph.law_unit_cost(i.id, ph.business_day()),
      'avg', (select round(sum(l.cost_total) / nullif(sum((l.packs + l.bonus_packs) * greatest(i.pack_parts, 1)), 0), 4)
              from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
              where l.item_id = i.id)) order by i.id)
    from ph.items i where i.id = any (v_ids)), '[]'::jsonb);
end $$;
comment on function ph.bill_costs(jsonb) is '«ارباح الفاتورة» في البيع: تكلفة الوحدة بقانون التكلفة (law) وبالمتوسط (avg) لأصناف الفاتورة';
revoke all on function ph.bill_costs(jsonb) from public, anon;
grant execute on function ph.bill_costs(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/bill_costs', '{sales}');
