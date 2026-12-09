-- 202612095400_agza_stock_print — أجزا (2026-12-09): «طباعة محتويات المخزون» زي فارما فلاي (ReportStockPrintW). قراية بس.
-- قايمة الأصناف بسعر البيع للطباعة (صنفين في السطر)، مرتبة بالاسم، والمكرر بنفس الاسم والسعر سطر واحد زي فارما فلاي (Group By Name, SalesPrice).
-- اختيارات فارما فلاي: «طباعة الأصناف التى لها أرصدة بالمخزون فقط» (رصيد في أي مخزن، بالسالب كمان)، «لفئة معينة من الأصناف»
-- (تصنيف الصنف)، «لمورد معين» (مورد الكارت). «طباعة خصم الجملة» و«خصم الموزع» مش هنا: الدفتر مالوش الخصمين دول (فاضيين في كل
-- أصناف فارما فلاي كمان). الأصناف الشغالة بس (فارما فلاي بيطبع المأرشف كمان).
-- للمالك والمدير والصيدلي (الاسم والسعر بس).
-- الرجوع: drop function ph.report_stock_print(jsonb); delete from ph.menu_rpcs where path = 'rpc/report_stock_print';

create function ph.report_stock_print(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_only boolean := coalesce((p ->> 'only_stock')::boolean, false);
  v_cats integer[] := (select array_agg(x::integer) from jsonb_array_elements_text(p -> 'cats') x);
  v_sups integer[] := (select array_agg(x::integer) from jsonb_array_elements_text(p -> 'suppliers') x);
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if jsonb_typeof(p -> 'cats') = 'array' and v_cats is null then raise exception 'اختار فئة واحدة على الأقل'; end if;
  if jsonb_typeof(p -> 'suppliers') = 'array' and v_sups is null then raise exception 'اختار مورد واحد على الأقل'; end if;
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_array(x.name_en, x.price) order by x.name_en, x.price), '[]'::jsonb))
  into v_res
  from (
    select distinct i.name_en, coalesce(i.public_price, 0) as price
    from ph.items i
    where i.active
      and (v_cats is null or i.category_id = any (v_cats))
      and (v_sups is null or i.supplier_id = any (v_sups))
      and (not v_only or exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units <> 0))
  ) x;
  return v_res;
end $$;
revoke all on function ph.report_stock_print(jsonb) from public, anon;
grant execute on function ph.report_stock_print(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/report_stock_print', '{rep-stockprint}');
