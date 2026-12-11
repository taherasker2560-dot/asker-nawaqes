-- 202612110900_agza_expiry_risk — أجزا (2026-12-11): «تقرير اصناف احتمال إنتهاء صلاحيتها» زي فارما فلاي (تقارير، exe 0x124228). قراية بس.
--   فارما فلاي بيسأل «ادخل السنة؟» وأعمدته: الكود، الاسم، السعر، الرصيد، «اقرب تاريخ صلاحية»، «المتوقع بيعه»، «المطلوب تصريفه»،
--   و«لا توجد نتائج بهذا التقرير». الأصناف اللي ليها صلاحية ورصيد. إزاي بيحسب «المتوقع بيعه» من السنة مش باين في الـexe، فده تصميمنا:
--   * السنة = الأصناف اللي أقرب صلاحية عليها رصيد (من النهارده) قبل نهاية السنة دي.
--   * «المتوقع بيعه» لحد أقرب صلاحية = متوسط بيع اليوم في آخر 90 يوم (ناقص المرتجع) × الأيام لحد الصلاحية.
--   * «المطلوب تصريفه» = رصيد أقرب صلاحية نفسها (مش الرصيد كله) ناقص المتوقع بيعه: اللي هيفضل لما الصلاحية تخلص.
--   * من الأول: اللي عليه «مطلوب تصريفه» بس، و«كل الأصناف» بيعرض الكل. وجنبه قيمته بسعر البيع (لمستنا: الأهم فوق).
--   المخازن: كلها ماعدا «منتهى الصلاحية» (damaged)، والصلاحية اللي عدّت مش هنا (دي في «تقرير انتهاء الصلاحية»).
-- الرجوع: drop function ph.report_expiry_risk(jsonb); delete from ph.menu_rpcs where path = 'rpc/report_expiry_risk'.

create function ph.report_expiry_risk(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := ph.business_day();
  v_year  integer;
  v_all   boolean;
  v_days  constant integer := 90;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  begin
    v_year := coalesce(nullif(p ->> 'year', '')::integer, extract(year from v_today)::integer);
    v_all := coalesce((p ->> 'all')::boolean, false);
  exception when others then raise exception 'ادخل السنة (أرقام)';
  end;
  if v_year < extract(year from v_today) or v_year > extract(year from v_today) + 10 then
    raise exception 'السنة من % لـ %', extract(year from v_today)::integer, extract(year from v_today)::integer + 10;
  end if;
  with b as (
    select sb.item_id, bt.expiry, sum(sb.qty_units) as units
    from ph.stock_balances sb
    join ph.batches bt on bt.id = sb.batch_id
    join ph.items i on i.id = sb.item_id
    join ph.locations l on l.id = sb.location_id
    where i.has_expiry and l.kind <> 'damaged' and bt.expiry >= v_today
    group by 1, 2 having sum(sb.qty_units) > 0
  ),
  near as (
    select distinct on (b.item_id) b.item_id, b.expiry, b.units from b order by b.item_id, b.expiry
  ),
  f as (
    select n.item_id, n.expiry, n.units, (select sum(x.units) from b x where x.item_id = n.item_id) as total
    from near n where n.expiry <= make_date(v_year, 12, 31)
  ),
  sold as (
    select x.item_id, sum(x.units) as units from (
      select l.item_id, l.qty_units as units from ph.sales s join ph.sale_lines l on l.sale_id = s.id
      where s.status = 'posted' and s.business_day > v_today - v_days and s.business_day <= v_today and l.item_id in (select item_id from f)
      union all
      select rl.item_id, -rl.qty_units from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id
      where r.business_day > v_today - v_days and r.business_day <= v_today and rl.item_id in (select item_id from f)
    ) x group by 1
  ),
  c as (
    select i.id, i.name_en, i.public_price, i.pack_parts, f.expiry, f.units, f.total,
           greatest(0, coalesce(so.units, 0)) * (f.expiry - v_today) / v_days as expected
    from f join ph.items i on i.id = f.item_id left join sold so on so.item_id = f.item_id
  )
  select jsonb_build_object('year', v_year, 'today', v_today, 'days', v_days, 'all', v_all, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', c.id, 'name', c.name_en, 'price', c.public_price, 'balance', round(c.total / c.pack_parts, 2), 'expiry', c.expiry,
           'near', round(c.units / c.pack_parts, 2), 'expected', round(c.expected / c.pack_parts, 1),
           'to_sell', round(greatest(0, c.units - c.expected) / c.pack_parts, 1),
           'value', round(greatest(0, c.units - c.expected) / c.pack_parts * coalesce(c.public_price, 0), 2))
           order by c.expiry, c.name_en, c.id), '[]'::jsonb))
  into v_res
  from c where v_all or c.units > c.expected;
  return v_res;
end $$;
revoke all on function ph.report_expiry_risk(jsonb) from public, anon;
grant execute on function ph.report_expiry_risk(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/report_expiry_risk', '{rep-expiryrisk}');
