-- 202612192900_agza_rep_debts — «مديونيات عملاء هذا المندوب» (فارما فلاي: اعدادات الشركات ← مندوبين البيع): أرصدة عملاء الجملة لكل مندوب.
-- الرجوع: drop function ph.rep_debts(integer); delete from ph.menu_rpcs where path = 'rpc/rep_debts';

create function ph.rep_debts(p_rep integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'rep', e.name, 'area', c.area, 'phone', c.phone, 'balance', b.balance)
                                    order by e.name nulls last, c.name)
                   from ph.customers c join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
                   left join ph.employees e on e.id = c.sales_rep_id
                   where c.is_wholesale and b.balance <> 0 and (p_rep is null or c.sales_rep_id = p_rep)), '[]'::jsonb);
end $$;
revoke all on function ph.rep_debts(integer) from public, anon;
grant execute on function ph.rep_debts(integer) to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/rep_debts', '{wholesalecards}');
