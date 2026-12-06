-- 202612070300_agza_profit_misc — أجزا المرحلة 2 (2026-12-07): «أصناف متنوعة» ربحها صفر، وعدد «مالوش شرا قبله» بقى مظبوط.
-- اتلقى وأنا بقارن ربح الدفتر بصفحة «اليوم» في السيستم (Hub\day\BUILD_DAY.ps1، قانون التكلفة):
--   1) صنف «أصناف متنوعة» (فارما فلاي صنف 1) = حاجة اتشرت للعميل بنفس المبلغ، وصفحة «اليوم» بتشيله من الربح. الدفتر كان بيحسبه
--      بتكلفة صفر، فيوم فيه مبلغ كبير عليه كان ربحه بيطلع أضعاف الحقيقة. دلوقتي الصنف ده (ph.items.pass_through) تكلفته = سعره
--      في الأساسين (القانون وتكلفة التشغيلة)، فربحه صفر، والبيع نفسه زي ما هو.
--   2) «مالوش شرا قبله» (no_law_lines) كان بيعد كمان كروت «بالقرص / بالقطعة» اللي عمرها ما اتشرت بفاتورة: تكلفتها الحقيقية
--      على سطر العلبة الأصلية اللي بسعر صفر في نفس الفاتورة (اتأكدت: كل فاتورة فيها كارت من دول فيها السطر ده بتكلفته). دلوقتي
--      بيتعد بس السطر اللي صنفه ليه شرا (أو تكلفة تشغيلة) واتباع قبل أول شرا ليه، يعني اللي اتحسب فعلًا على تكلفة بديلة.
-- مايغيرش أي جدول مقفول. البيع الجديد بياخد التكلفة دي وقت الترحيل، والنقل بيعلّم الصنف من stage.items.pass_through.
-- الرجوع: الدوال والـviews من 202612070100_agza_profit_cost_law، وبعدين
--   alter table ph.items drop column pass_through; alter table stage.items drop column pass_through.

alter table ph.items add column pass_through boolean not null default false;
comment on column ph.items.pass_through is 'صنف بيتشري للعميل بنفس المبلغ (زي «أصناف متنوعة»): تكلفته = سعره، فربحه صفر';
alter table stage.items add column pass_through boolean not null default false;

-- البيع الجديد: صنف pass_through تكلفته سعره، وغيره آخر شرا يوم البيع أو قبله
create or replace function ph.sale_line_law_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v numeric;
begin
  if coalesce((select s.import_mode from ph.settings s where s.id = 1), false) then return null; end if;
  if coalesce((select i.pass_through from ph.items i where i.id = new.item_id), false) then
    v := new.unit_price;
  else
    v := ph.law_unit_cost(new.item_id, (select x.business_day from ph.sales x where x.id = new.sale_id));
  end if;
  if v is not null then insert into ph.sale_line_costs (sale_line_id, law_cost) values (new.id, v); end if;
  return null;
end $$;

-- النقل: نفس اللي قبل + الأصناف اللي بتتشري بنفس المبلغ
create or replace function ph.import_cost_points() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.item_cost_points) or exists (select 1 from ph.sale_line_costs) then
    raise exception 'تكلفة آخر شرا اتنقلت قبل كده: بتتنقل مرة واحدة على دفتر لسه متنقل';
  end if;
  update ph.items i set pass_through = true from stage.items s where s.code = i.id and s.pass_through and not i.pass_through;
  insert into ph.item_cost_points (item_id, day, unit_cost, legacy_line)
  select c.item_code, c.day, round(c.pack_cost / greatest(i.pack_parts, 1), 4), c.seq
  from stage.cost_points c join ph.items i on i.id = c.item_code
  where c.pack_cost > 0
  order by c.day, c.seq;
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select l.id, p.unit_cost
  from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.items i on i.id = l.item_id
  cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = l.item_id and c.day <= s.business_day
                      order by c.day desc, c.id desc limit 1) p
  where not i.pass_through;
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select l.id, l.unit_price from ph.sale_lines l join ph.items i on i.id = l.item_id where i.pass_through;
  delete from ph.sales_day_cost;   -- التكلفة المحفوظة لكل يوم تتحسب من جديد بالقانون
  select jsonb_build_object(
    'points', (select count(*) from ph.item_cost_points),
    'lines', (select count(*) from ph.sale_lines),
    'with_law_cost', (select count(*) from ph.sale_line_costs),
    'pass_through_lines', (select count(*) from ph.sale_lines l join ph.items i on i.id = l.item_id where i.pass_through))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cost_law', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_cost_points() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- البيع اليومي: سطر pass_through تكلفته = قيمته في الأساسين، و«مالوش شرا قبله» = صنف ليه شرا أو تكلفة تشغيلة واتباع قبل أول شرا
create or replace function ph.warm_sales_cache() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']); end if;
  with d as (
    select x.business_day, count(*) as invoices, sum(x.total) as total
    from ph.sales x where x.status = 'posted' and x.business_day < ph.business_day() group by 1
  ), need as (
    select d.* from d left join ph.sales_day_cost k on k.business_day = d.business_day
    where k.business_day is null or k.invoices <> d.invoices or k.total <> d.total
  )
  insert into ph.sales_day_cost as k (business_day, invoices, total, cost, batch_cost, no_law_lines)
  select n.business_day, n.invoices, n.total, coalesce(c.law, 0), coalesce(c.batch, 0), coalesce(c.missing, 0)
  from need n
  cross join lateral (
    select sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0), 2) end) as law,
           sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(l.unit_cost, 0), 2) end) as batch,
           count(*) filter (where lc.sale_line_id is null and (coalesce(l.unit_cost, 0) > 0 or eb.b)) as missing
    from ph.sales x join ph.sale_lines l on l.sale_id = x.id join ph.items i on i.id = l.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = l.id
    left join lateral (select true as b from ph.item_cost_points p where p.item_id = l.item_id limit 1) eb on lc.sale_line_id is null
    where x.status = 'posted' and x.business_day = n.business_day) c
  on conflict (business_day) do update set invoices = excluded.invoices, total = excluded.total, cost = excluded.cost,
    batch_cost = excluded.batch_cost, no_law_lines = excluded.no_law_lines, at = now();
  get diagnostics n = row_count;
  return n;
end $$;
delete from ph.sales_day_cost;   -- الأيام المحفوظة تتحسب تاني بالقاعدة دي

create or replace view ph.v_sales_daily with (security_invoker = true) as
with s as (
  select x.business_day, count(*) as invoices, sum(x.total) as total, sum(x.paid) as paid, sum(x.on_credit) as on_credit
  from ph.sales x where x.status = 'posted' group by x.business_day
)
select s.business_day, s.invoices, s.total, s.paid, s.on_credit,
       coalesce(r.returns, 0)                                                        as returns,
       s.total - coalesce(r.returns, 0)                                              as net_sales,
       coalesce(c.cost, 0) - coalesce(rc.law, 0)                                     as net_cost,
       (s.total - coalesce(r.returns, 0)) - (coalesce(c.cost, 0) - coalesce(rc.law, 0)) as gross_profit,
       coalesce(c.batch, 0) - coalesce(rc.batch, 0)                                  as net_cost_batch,
       (s.total - coalesce(r.returns, 0)) - (coalesce(c.batch, 0) - coalesce(rc.batch, 0)) as gross_profit_batch,
       coalesce(c.missing, 0)                                                        as no_law_lines
from s
left join ph.sales_day_cost k on k.business_day = s.business_day and k.invoices = s.invoices and k.total = s.total
-- اليوم المحفوظ مابيتحسبش (الشرط k فاضي بيقفل الحساب)، والنهارده وأي يوم اتغير بيتحسب من سطوره
left join lateral (
  select sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0), 2) end) as law,
         sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(l.unit_cost, 0), 2) end) as batch,
         count(*) filter (where lc.sale_line_id is null and (coalesce(l.unit_cost, 0) > 0 or eb.b)) as missing
  from ph.sales x join ph.sale_lines l on l.sale_id = x.id join ph.items i on i.id = l.item_id
  left join ph.sale_line_costs lc on lc.sale_line_id = l.id
  left join lateral (select true as b from ph.item_cost_points p where p.item_id = l.item_id limit 1) eb on lc.sale_line_id is null
  where k.business_day is null and x.status = 'posted' and x.business_day = s.business_day) f on true
cross join lateral (
  select coalesce(k.cost, f.law) as cost, coalesce(k.batch_cost, f.batch) as batch, coalesce(k.no_law_lines, f.missing) as missing) c
left join lateral (
  select sum(x.total) as returns from ph.sale_returns x where x.business_day = s.business_day) r on true
left join lateral (
  select sum(case when ri.pass_through then rl.value
                  else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                 else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end) as law,
         sum(case when ri.pass_through then rl.value else round(rl.qty_units * coalesce(sl.unit_cost, b.unit_cost, 0), 2) end) as batch
  from ph.sale_returns x join ph.sale_return_lines rl on rl.return_id = x.id join ph.items ri on ri.id = rl.item_id
  join ph.batches b on b.id = rl.batch_id left join ph.sale_lines sl on sl.id = rl.sale_line_id
  left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
  where x.business_day = s.business_day) rc on true;

-- أكتر الأصناف ربح في 30 يوم: «أصناف متنوعة» ربحها صفر
create or replace view ph.v_top_items_30d with (security_invoker = true) as
select l.item_id, i.name_en, i.name_ar, sum(l.qty_units) as units, round(sum(l.qty_units) / i.pack_parts, 1) as packs,
       sum(l.line_total) as value,
       round(sum(l.line_total) - sum(case when i.pass_through then l.line_total else l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0) end), 2) as profit
from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.items i on i.id = l.item_id
left join ph.sale_line_costs lc on lc.sale_line_id = l.id
where s.status = 'posted' and s.business_day > ph.business_day() - 30
group by l.item_id, i.name_en, i.name_ar, i.pack_parts;

-- -----------------------------------------------------------------------------------------------------
create or replace function ph.rep_item_profit(p_from date, p_to date, p_limit integer default 500, p_basis text default 'law')
returns table (item_id bigint, name_en text, name_ar text, category text, pack_parts integer, units numeric, sales numeric,
               cost numeric, profit numeric, margin_pct numeric, invoices bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  with s as (
    select l.item_id, sum(l.qty_units) as u, sum(l.line_total) as v,
           sum(case when li.pass_through then l.line_total
                    else round(l.qty_units * case when p_basis = 'batch' then coalesce(l.unit_cost, 0)
                                                  else coalesce(lc.law_cost, l.unit_cost, 0) end, 2) end) as c,
           count(distinct l.sale_id) as n
    from ph.sale_lines l join ph.sales x on x.id = l.sale_id join ph.items li on li.id = l.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = l.id
    where x.status = 'posted' and x.business_day between p_from and p_to group by 1
  ), r as (
    select rl.item_id, sum(rl.qty_units) as u, sum(rl.value) as v,
           sum(case when ri.pass_through then rl.value
                    else round(rl.qty_units * case when p_basis = 'batch' then coalesce(sl.unit_cost, b.unit_cost, 0)
                                                   when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                   else coalesce(ph.law_unit_cost(rl.item_id, sr.business_day), b.unit_cost, 0) end, 2) end) as c
    from ph.sale_return_lines rl join ph.sale_returns sr on sr.id = rl.return_id join ph.items ri on ri.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    where sr.business_day between p_from and p_to group by 1
  )
  select i.id, i.name_en, i.name_ar, c.name_ar, i.pack_parts,
         s.u - coalesce(r.u, 0), s.v - coalesce(r.v, 0), s.c - coalesce(r.c, 0),
         (s.v - coalesce(r.v, 0)) - (s.c - coalesce(r.c, 0)),
         round(100 * ((s.v - coalesce(r.v, 0)) - (s.c - coalesce(r.c, 0))) / nullif(s.v - coalesce(r.v, 0), 0), 1),
         s.n
  from s join ph.items i on i.id = s.item_id left join ph.categories c on c.id = i.category_id left join r on r.item_id = s.item_id
  order by 9 desc
  limit least(greatest(coalesce(p_limit, 500), 1), 5000);
end $$;

create or replace function ph.rep_top_customers(p_from date, p_to date, p_limit integer default 50, p_basis text default 'law')
returns table (customer_id bigint, name text, phone text, invoices bigint, visits bigint, sales numeric, profit numeric,
               avg_basket numeric, last_visit date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  select c.id, c.name, c.phone, count(*), count(distinct x.business_day), sum(x.total),
         sum(x.total) - coalesce(sum((select sum(case when li.pass_through then l.line_total
                                                      else round(l.qty_units * case when p_basis = 'batch' then coalesce(l.unit_cost, 0)
                                                                                    else coalesce(lc.law_cost, l.unit_cost, 0) end, 2) end)
                                      from ph.sale_lines l join ph.items li on li.id = l.item_id
                                      left join ph.sale_line_costs lc on lc.sale_line_id = l.id
                                      where l.sale_id = x.id)), 0),
         round(sum(x.total) / count(*), 2), max(x.business_day)
  from ph.sales x join ph.customers c on c.id = x.customer_id
  where x.status = 'posted' and x.business_day between p_from and p_to
  group by c.id, c.name, c.phone
  order by 6 desc
  limit least(greatest(coalesce(p_limit, 50), 1), 500);
end $$;
