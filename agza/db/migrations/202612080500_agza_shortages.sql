-- 202612080500_agza_shortages — أجزا (2026-12-08): «تقرير النواقص» (Ctrl+F3) = «النواقص العامة» بنفس قاعدة فارما فلاي. قراية بس.
-- الصنف المعلَّم «نواقص عامة» بيظهر لما: الموجود <= 0، أو أقل من الحد الأدنى، أو أقل من المتوسط.
--   الموجود = العلب (كل المخازن) · المتوسط = مبيعات آخر 30 يوم بالعلبة (يوم آخر بيعة + 29 قبله، المرتجع بيتطرح) مقرّب
--   المطلوب = أكبر من (1 ، نص المبيعات مقرّب - الموجود). للمالك والمدير والصيدلى.
-- الرجوع: drop function ph.report_shortages(), ph.import_item_flags(); alter table ph.items drop column reorder_general, drop column min_stock;
--   alter table stage.items drop column reorder_general, drop column min_stock;

alter table stage.items add column reorder_general boolean not null default false, add column min_stock numeric not null default 0;
alter table ph.items add column reorder_general boolean not null default false, add column min_stock numeric(12, 2) not null default 0;
create index items_reorder_general on ph.items (id) where reorder_general;

-- النقل (بعد ph.import_history): علامة «نواقص عامة» وحد الطلب من كارت الصنف
create function ph.import_item_flags() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i set reorder_general = s.reorder_general, min_stock = greatest(0, round(s.min_stock, 2))
  from stage.items s where s.code = i.id and (s.reorder_general or s.min_stock > 0);
  select jsonb_build_object('reorder_general', (select count(*) from ph.items where reorder_general),
                            'min_stock', (select count(*) from ph.items where min_stock > 0)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_flags', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_flags() from public, anon, authenticated;

create function ph.report_shortages() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_day  date;
  v_from timestamptz;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  v_day := (coalesce((select max(at) from ph.sales where status = 'posted'), now()) at time zone v_tz)::date;
  v_from := (v_day - 29)::timestamp at time zone v_tz;
  with f as (
    select id, name_en, public_price, pack_parts, min_stock, supplier_id from ph.items where reorder_general
  ),
  have as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id group by 1
  ),
  sold as (
    select x.item_id, sum(x.units) as units from (
      select l.item_id, l.qty_units as units from ph.sales s join ph.sale_lines l on l.sale_id = s.id
      where s.business_day >= v_day - 31 and s.status = 'posted' and s.at >= v_from and l.item_id in (select id from f)
      union all
      select rl.item_id, -rl.qty_units from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id
      where r.business_day >= v_day - 31 and r.at >= v_from and rl.item_id in (select id from f)
    ) x group by 1
  ),
  c as (
    select f.id, f.name_en, f.public_price, f.min_stock, f.supplier_id,
           round(coalesce(h.units, 0) / f.pack_parts, 1) as have,
           coalesce(so.units, 0) / f.pack_parts as sold
    from f left join have h on h.item_id = f.id left join sold so on so.item_id = f.id
  )
  select jsonb_build_object('day', v_day, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', c.id, 'name', c.name_en, 'need', round(greatest(1, round(c.sold / 2) - c.have), 1), 'price', c.public_price,
           'have', c.have, 'avg', round(c.sold), 'min', c.min_stock, 'supplier', s.name)
           order by round(c.sold) desc, c.name_en), '[]'::jsonb))
  into v_res
  from c left join ph.suppliers s on s.id = c.supplier_id
  where c.have <= 0 or c.have < c.min_stock or c.have < round(c.sold);
  return v_res;
end $$;
revoke all on function ph.report_shortages() from public, anon;
grant execute on function ph.report_shortages() to authenticated;
