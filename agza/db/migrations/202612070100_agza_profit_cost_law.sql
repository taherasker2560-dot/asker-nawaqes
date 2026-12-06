-- 202612070100_agza_profit_cost_law — أجزا المرحلة 2 (2026-12-07): الربح بقانون التكلفة.
-- قانون المالك (2026-11-25): الربح وأي مقارنة بتتقاس على تكلفة آخر فاتورة شرا للصنف (PurchaseItems.CostPrice، تكلفة العلبة بعد
-- الخصم) المتأرخة يوم البيع أو قبله، مش تكلفة التشغيلة اللي الدفتر كان بيحسبها (بتوزّع البونص، وصفر للبيع من غير تشغيلة).
-- ويفضل عنده الاختيار يحسبها على أساس تاني لما هو يختار (p_basis = 'batch' = تكلفة التشغيلة في الدفتر)، والشاشة بتفتح على القانون.
--   1) ph.item_cost_points: تكلفة الوحدة من كل فاتورة شرا بتاريخها. من فارما فلاي بنفس قاعدة السيستم (Hub\day\BUILD_DAY.ps1):
--      فاتورة إجماليها موجب، CostPrice > 0، والسطر اللي اترجع كله للمورد (Returned) مش شرا، والتاريخ = inv_date إلا لو بعد وقت
--      الكتابة (ztime) فده غلط كتابة والوقت هو اللي بيتاخد. والفواتير الجديدة في أجزا بتضيف نقطها وقت الترحيل.
--   2) ph.sale_line_costs: تكلفة كل سطر بيع بالقانون (سطور البيع مقفولة، فالتكلفة في جدول جنبها). البيع الجديد بياخدها وقت الترحيل.
--      سطر مالوش شرا قبله = بيتحسب على تكلفة التشغيلة، وعددهم ظاهر (no_law_lines) زي ما القانون بيقول «قول».
--   3) كل ربح في البرنامج على القانون: البيع اليومي (واللوحة والملخص)، ربح الأصناف، أحسن العملاء، صافي الربح شهر بشهر،
--      وأكتر الأصناف ربح في 30 يوم. ودوال التقارير خدت p_basis ('law' أو 'batch') وبترجع الأساس اللي اتحسبت عليه.
-- بيتنده بعد النقل: ph.import_cost_points().
-- الرجوع: drop function ph.import_cost_points(); drop trigger sale_lines_law_cost on ph.sale_lines; drop trigger purchase_invoices_cost_points
--   on ph.purchase_invoices; drop function ph.sale_line_law_cost(), ph.purchase_cost_points(); الدوال والـviews من تعريفاتها اللي قبل كده
--   (202611131000_reports، 202611131800_speed_8years، 202611130900_app_screens) بعد drop للتوقيعات الجديدة؛ وبعدين
--   drop function ph.law_unit_cost(bigint, date); drop table ph.sale_line_costs, ph.item_cost_points, stage.cost_points;
--   alter table ph.sales_day_cost drop column batch_cost, drop column no_law_lines.

-- -----------------------------------------------------------------------------------------------------
create table stage.cost_points (
  item_code bigint not null,
  day       date not null,          -- تاريخ فاتورة الشرا (بعد تصحيح غلط الكتابة)
  seq       bigint not null,        -- رقم السطر في المصدر: بيرتّب فواتير نفس اليوم
  pack_cost numeric not null,       -- تكلفة العلبة بعد الخصم (CostPrice)
  primary key (item_code, day, seq)
);

create table ph.item_cost_points (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references ph.items (id),
  day         date not null,
  unit_cost   numeric(14, 4) not null check (unit_cost >= 0),   -- تكلفة الوحدة الصغيرة = تكلفة العلبة ÷ pack_parts
  purchase_id bigint references ph.purchase_invoices (id),     -- فاتورة أجزا (الجديدة)
  legacy_line bigint                                           -- سطر فارما فلاي (المنقولة)
);
create index item_cost_points_lookup on ph.item_cost_points (item_id, day desc, id desc);
comment on table ph.item_cost_points is 'قانون التكلفة: تكلفة الوحدة من كل فاتورة شرا بتاريخها. آخر نقطة يوم البيع أو قبله = تكلفة البيع';

create table ph.sale_line_costs (
  sale_line_id bigint primary key references ph.sale_lines (id),
  law_cost     numeric(14, 4) not null check (law_cost >= 0)
);
comment on table ph.sale_line_costs is 'تكلفة الوحدة لكل سطر بيع بقانون التكلفة (آخر شرا يوم البيع أو قبله). مش موجود = مالوش شرا قبله';

alter table ph.item_cost_points enable row level security;
alter table ph.sale_line_costs enable row level security;
create policy staff_read on ph.item_cost_points for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.sale_line_costs for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.item_cost_points, ph.sale_line_costs from public, anon, authenticated;
grant select on ph.item_cost_points, ph.sale_line_costs to authenticated;

-- تكلفة الوحدة بالقانون لصنف في يوم (فاضي = مالوش شرا قبل اليوم ده)
create function ph.law_unit_cost(p_item bigint, p_day date) returns numeric
language sql stable set search_path = '' as $$
  select c.unit_cost from ph.item_cost_points c
  where c.item_id = p_item and c.day <= p_day order by c.day desc, c.id desc limit 1
$$;
revoke all on function ph.law_unit_cost(bigint, date) from public, anon;
grant execute on function ph.law_unit_cost(bigint, date) to authenticated;

-- البيع الجديد: تكلفة السطر بالقانون وقت الترحيل (وقت النقل بتتحسب كلها مرة واحدة في ph.import_cost_points)
create function ph.sale_line_law_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v numeric;
begin
  if coalesce((select s.import_mode from ph.settings s where s.id = 1), false) then return null; end if;
  v := ph.law_unit_cost(new.item_id, (select x.business_day from ph.sales x where x.id = new.sale_id));
  if v is not null then insert into ph.sale_line_costs (sale_line_id, law_cost) values (new.id, v); end if;
  return null;
end $$;
create trigger sale_lines_law_cost after insert on ph.sale_lines for each row execute function ph.sale_line_law_cost();

-- فاتورة شرا جديدة اترحّلت: تكلفة العلبة = تكلفة السطر ÷ العدد (البونص مش داخل، زي CostPrice).
-- اليوم = تاريخ الفاتورة، إلا لو بعد يوم الصيدلية اللي اترحّلت فيه (غلط كتابة، أو فاتورة اتدخلت بعد نص الليل وقبل 6 الصبح
-- بتاريخ بكره): يوم الترحيل هو اللي بيتاخد، عشان بيع نفس الليلة ياخدها
create function ph.purchase_cost_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'posted' and old.status is distinct from 'posted' then
    insert into ph.item_cost_points (item_id, day, unit_cost, purchase_id)
    select l.item_id, least(new.invoice_date, ph.business_day()), round(l.cost_total / (l.packs * greatest(i.pack_parts, 1)), 4), new.id
    from ph.purchase_invoice_lines l join ph.items i on i.id = l.item_id
    where l.invoice_id = new.id and l.cost_total > 0
    order by l.id;
  end if;
  return null;
end $$;
create trigger purchase_invoices_cost_points after update of status on ph.purchase_invoices
  for each row execute function ph.purchase_cost_points();

-- -----------------------------------------------------------------------------------------------------
-- النقل: نقط التكلفة من فارما فلاي، وتكلفة كل سطر بيع اتنقل
create function ph.import_cost_points() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.item_cost_points) or exists (select 1 from ph.sale_line_costs) then
    raise exception 'تكلفة آخر شرا اتنقلت قبل كده: بتتنقل مرة واحدة على دفتر لسه متنقل';
  end if;
  insert into ph.item_cost_points (item_id, day, unit_cost, legacy_line)
  select c.item_code, c.day, round(c.pack_cost / greatest(i.pack_parts, 1), 4), c.seq
  from stage.cost_points c join ph.items i on i.id = c.item_code
  where c.pack_cost > 0
  order by c.day, c.seq;
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select l.id, p.unit_cost
  from ph.sale_lines l join ph.sales s on s.id = l.sale_id
  cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = l.item_id and c.day <= s.business_day
                      order by c.day desc, c.id desc limit 1) p;
  delete from ph.sales_day_cost;   -- التكلفة المحفوظة لكل يوم تتحسب من جديد بالقانون
  select jsonb_build_object(
    'points', (select count(*) from ph.item_cost_points),
    'lines', (select count(*) from ph.sale_lines),
    'with_law_cost', (select count(*) from ph.sale_line_costs))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cost_law', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_cost_points() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- البيع اليومي: التكلفة بالقانون (والمحفوظ لكل يوم خلص فيه الاتنين، وعدد السطور اللي مالهاش شرا قبلها)
alter table ph.sales_day_cost add column batch_cost numeric not null default 0, add column no_law_lines bigint not null default 0;
delete from ph.sales_day_cost;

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
    select sum(round(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0), 2)) as law,
           sum(round(l.qty_units * coalesce(l.unit_cost, 0), 2)) as batch,
           count(*) filter (where lc.sale_line_id is null) as missing
    from ph.sales x join ph.sale_lines l on l.sale_id = x.id left join ph.sale_line_costs lc on lc.sale_line_id = l.id
    where x.status = 'posted' and x.business_day = n.business_day) c
  on conflict (business_day) do update set invoices = excluded.invoices, total = excluded.total, cost = excluded.cost,
    batch_cost = excluded.batch_cost, no_law_lines = excluded.no_law_lines, at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- نفس الأعمدة (التكلفة والربح دلوقتي بالقانون) + تكلفة التشغيلة وربحها + السطور اللي مالهاش شرا قبلها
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
  select sum(round(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0), 2)) as law,
         sum(round(l.qty_units * coalesce(l.unit_cost, 0), 2)) as batch,
         count(*) filter (where lc.sale_line_id is null) as missing
  from ph.sales x join ph.sale_lines l on l.sale_id = x.id left join ph.sale_line_costs lc on lc.sale_line_id = l.id
  where k.business_day is null and x.status = 'posted' and x.business_day = s.business_day) f on true
cross join lateral (
  select coalesce(k.cost, f.law) as cost, coalesce(k.batch_cost, f.batch) as batch, coalesce(k.no_law_lines, f.missing) as missing) c
left join lateral (
  select sum(x.total) as returns from ph.sale_returns x where x.business_day = s.business_day) r on true
left join lateral (
  select sum(round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                       else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2)) as law,
         sum(round(rl.qty_units * coalesce(sl.unit_cost, b.unit_cost, 0), 2)) as batch
  from ph.sale_returns x join ph.sale_return_lines rl on rl.return_id = x.id
  join ph.batches b on b.id = rl.batch_id left join ph.sale_lines sl on sl.id = rl.sale_line_id
  left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
  where x.business_day = s.business_day) rc on true;

-- أكتر الأصناف ربح في 30 يوم: بالقانون
create or replace view ph.v_top_items_30d with (security_invoker = true) as
select l.item_id, i.name_en, i.name_ar, sum(l.qty_units) as units, round(sum(l.qty_units) / i.pack_parts, 1) as packs,
       sum(l.line_total) as value, round(sum(l.line_total) - sum(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0)), 2) as profit
from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.items i on i.id = l.item_id
left join ph.sale_line_costs lc on lc.sale_line_id = l.id
where s.status = 'posted' and s.business_day > ph.business_day() - 30
group by l.item_id, i.name_en, i.name_ar, i.pack_parts;

-- -----------------------------------------------------------------------------------------------------
-- التقارير: p_basis = 'law' (القانون، الافتراضي) أو 'batch' (تكلفة التشغيلة في الدفتر)
create function ph.check_cost_basis(p_basis text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if p_basis is null or p_basis not in ('law', 'batch') then
    raise exception 'أساس التكلفة لازم يبقى law (آخر شرا: القانون) أو batch (تكلفة التشغيلة)';
  end if;
  return p_basis;
end $$;

drop function ph.rep_sales_summary(date, date);
drop function ph.rep_sales_block(date, date);
create function ph.rep_sales_block(p_from date, p_to date, p_basis text default 'law') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'basis', ph.check_cost_basis(p_basis),
    'net_sales', coalesce(sum(d.net_sales), 0),
    'cost', coalesce(sum(case when p_basis = 'batch' then d.net_cost_batch else d.net_cost end), 0),
    'profit', coalesce(sum(case when p_basis = 'batch' then d.gross_profit_batch else d.gross_profit end), 0),
    'invoices', coalesce(sum(d.invoices), 0), 'returns', coalesce(sum(d.returns), 0), 'on_credit', coalesce(sum(d.on_credit), 0),
    'days', count(*) filter (where d.invoices > 0),
    'no_law_lines', coalesce(sum(d.no_law_lines), 0))
  from ph.v_sales_daily d where d.business_day between p_from and p_to
$$;
revoke all on function ph.rep_sales_block(date, date, text) from public, anon, authenticated;

create function ph.rep_sales_summary(p_from date, p_to date, p_basis text default 'law') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n integer := p_to - p_from + 1;
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return jsonb_build_object(
    'basis', p_basis,
    'cur',  ph.rep_sales_block(p_from, p_to, p_basis),
    'prev', ph.rep_sales_block(p_from - n, p_from - 1, p_basis),
    'ly',   ph.rep_sales_block((p_from - interval '1 year')::date, (p_to - interval '1 year')::date, p_basis));
end $$;

drop function ph.rep_sales_monthly(integer);
create function ph.rep_sales_monthly(p_months integer default 24, p_basis text default 'law')
returns table (month date, net_sales numeric, cost numeric, profit numeric, invoices bigint, returns numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  select date_trunc('month', d.business_day)::date, sum(d.net_sales),
         sum(case when p_basis = 'batch' then d.net_cost_batch else d.net_cost end),
         sum(case when p_basis = 'batch' then d.gross_profit_batch else d.gross_profit end), sum(d.invoices)::bigint, sum(d.returns)
  from ph.v_sales_daily d
  where d.business_day >= (date_trunc('month', ph.business_day()) - make_interval(months => least(greatest(p_months, 1), 120) - 1))::date
  group by 1 order by 1;
end $$;

drop function ph.rep_item_profit(date, date, integer);
create function ph.rep_item_profit(p_from date, p_to date, p_limit integer default 500, p_basis text default 'law')
returns table (item_id bigint, name_en text, name_ar text, category text, pack_parts integer, units numeric, sales numeric,
               cost numeric, profit numeric, margin_pct numeric, invoices bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  with s as (
    select l.item_id, sum(l.qty_units) as u, sum(l.line_total) as v,
           sum(round(l.qty_units * case when p_basis = 'batch' then coalesce(l.unit_cost, 0)
                                        else coalesce(lc.law_cost, l.unit_cost, 0) end, 2)) as c,
           count(distinct l.sale_id) as n
    from ph.sale_lines l join ph.sales x on x.id = l.sale_id left join ph.sale_line_costs lc on lc.sale_line_id = l.id
    where x.status = 'posted' and x.business_day between p_from and p_to group by 1
  ), r as (
    select rl.item_id, sum(rl.qty_units) as u, sum(rl.value) as v,
           sum(round(rl.qty_units * case when p_basis = 'batch' then coalesce(sl.unit_cost, b.unit_cost, 0)
                                         when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                         else coalesce(ph.law_unit_cost(rl.item_id, sr.business_day), b.unit_cost, 0) end, 2)) as c
    from ph.sale_return_lines rl join ph.sale_returns sr on sr.id = rl.return_id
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

drop function ph.rep_top_customers(date, date, integer);
create function ph.rep_top_customers(p_from date, p_to date, p_limit integer default 50, p_basis text default 'law')
returns table (customer_id bigint, name text, phone text, invoices bigint, visits bigint, sales numeric, profit numeric,
               avg_basket numeric, last_visit date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  select c.id, c.name, c.phone, count(*), count(distinct x.business_day), sum(x.total),
         sum(x.total) - coalesce(sum((select sum(round(l.qty_units * case when p_basis = 'batch' then coalesce(l.unit_cost, 0)
                                                                         else coalesce(lc.law_cost, l.unit_cost, 0) end, 2))
                                      from ph.sale_lines l left join ph.sale_line_costs lc on lc.sale_line_id = l.id
                                      where l.sale_id = x.id)), 0),
         round(sum(x.total) / count(*), 2), max(x.business_day)
  from ph.sales x join ph.customers c on c.id = x.customer_id
  where x.status = 'posted' and x.business_day between p_from and p_to
  group by c.id, c.name, c.phone
  order by 6 desc
  limit least(greatest(coalesce(p_limit, 50), 1), 500);
end $$;

drop function ph.rep_pnl_monthly(integer);
create function ph.rep_pnl_monthly(p_months integer default 12, p_basis text default 'law')
returns table (month date, net_sales numeric, cost numeric, gross_profit numeric, expenses numeric, net_profit numeric, net_margin_pct numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_from date := (date_trunc('month', ph.business_day()) - make_interval(months => least(greatest(p_months, 1), 60) - 1))::date;
begin
  perform ph.require_role(array['owner', 'manager']);
  perform ph.check_cost_basis(p_basis);
  return query
  with s as (select date_trunc('month', d.business_day)::date as m, sum(d.net_sales) as ns,
                    sum(case when p_basis = 'batch' then d.net_cost_batch else d.net_cost end) as c,
                    sum(case when p_basis = 'batch' then d.gross_profit_batch else d.gross_profit end) as gp
             from ph.v_sales_daily d where d.business_day >= v_from group by 1),
  e as (select date_trunc('month', x.business_day)::date as m, sum(x.amount) as ex from ph.expenses x where x.business_day >= v_from group by 1),
  months as (select generate_series(v_from, date_trunc('month', ph.business_day())::date, interval '1 month')::date as m)
  select mo.m, coalesce(s.ns, 0), coalesce(s.c, 0), coalesce(s.gp, 0), coalesce(e.ex, 0), coalesce(s.gp, 0) - coalesce(e.ex, 0),
         round(100 * (coalesce(s.gp, 0) - coalesce(e.ex, 0)) / nullif(s.ns, 0), 1)
  from months mo left join s on s.m = mo.m left join e on e.m = mo.m order by 1;
end $$;

revoke all on function ph.rep_sales_summary(date, date, text), ph.rep_sales_monthly(integer, text),
  ph.rep_item_profit(date, date, integer, text), ph.rep_top_customers(date, date, integer, text), ph.rep_pnl_monthly(integer, text),
  ph.check_cost_basis(text)
  from public, anon;
grant execute on function ph.rep_sales_summary(date, date, text), ph.rep_sales_monthly(integer, text),
  ph.rep_item_profit(date, date, integer, text), ph.rep_top_customers(date, date, integer, text), ph.rep_pnl_monthly(integer, text),
  ph.check_cost_basis(text)
  to authenticated;
