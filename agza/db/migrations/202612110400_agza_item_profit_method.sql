-- 202612110400_agza_item_profit_method — أجزا (2026-12-11): «حساب الارباح» لكل صنف في تاب «أخرى» بكارت الصنف زي فارما فلاي
--   (ItemData: Items.ProfitMethod وProfitValue): «حسب متوسط سعر التكلفة»، «حسب اخر سعر للشراء»، «قيمة نقدية ثابتة مع كل بيع»،
--   «نسبة مئوية من سعر البيع».
--   قانون التكلفة مابيتغيرش: ph.sale_line_costs (آخر فاتورة شرا) زي ما هي، وكل التقارير والشغل الأوتوماتيك بيفتحوا عليها.
--   «حساب الارباح» أساس تاني صاحب الصيدلية بيختاره: تكلفة البيعة بطريقة الصنف بتتسجل وقت البيع في جدول لوحده
--   (ph.sale_line_item_costs، زي فارما فلاي اللي بيسجل التكلفة مع البيعة)، و«تقرير أرباح المبيعات» بياخد basis = 'item'
--   لما يختاره (والتقرير بيقول الأساس). صنف مالوش طريقة، أو بيع اتنقل من فارما فلاي: على القانون.
--   فاضي = «حسب اخر سعر للشراء» = القانون. فارما فلاي الافتراضي عنده المتوسط، فالنقل بياخد بس القيمة الثابتة والنسبة
--   (اللي صاحب الصيدلية اختارهم بنفسه).
--   «ارباح الفاتورة» في البيع (ph.bill_costs) بيرجّع الطريقة والقيمة عشان الشباك يحسبها لما يختارها.
-- الرجوع: drop trigger sale_lines_item_cost on ph.sale_lines; drop function ph.sale_line_item_cost(); drop table ph.sale_line_item_costs;
--   alter table ph.items drop column profit_method, drop column profit_value; alter table stage.items drop column profit_method,
--   drop column profit_value; وph.bill_costs من 202612107300 وph.report_profit من 202612093400 وph.import_item_card من 202612110300.

alter table ph.items add column profit_method text check (profit_method in ('avg', 'fixed', 'pct')),
  add column profit_value numeric(12, 2);
alter table ph.items add constraint items_profit_value_check check (case profit_method
  when 'fixed' then coalesce(profit_value between 0 and 100000, false)
  when 'pct' then coalesce(profit_value between 0 and 100, false)
  else true end);
comment on column ph.items.profit_method is '«حساب الارباح» (فارما فلاي ProfitMethod): فاضي = قانون التكلفة (آخر شرا)، avg = متوسط سعر التكلفة، fixed = قيمة ثابتة في العلبة، pct = نسبة من سعر البيع';
comment on column ph.items.profit_value is 'القيمة الثابتة للعلبة (fixed) أو النسبة % (pct)';
alter table stage.items add column profit_method text, add column profit_value numeric;

create table ph.sale_line_item_costs (
  sale_line_id bigint primary key references ph.sale_lines (id),
  method       text not null check (method in ('avg', 'fixed', 'pct')),
  item_cost    numeric(14, 4) not null check (item_cost >= 0)
);
comment on table ph.sale_line_item_costs is 'تكلفة الوحدة لسطر البيع بـ«حساب الارباح» في كارت الصنف وقت البيع (أساس بيختاره صاحب الصيدلية؛ القانون في ph.sale_line_costs)';
alter table ph.sale_line_item_costs enable row level security;
revoke all on ph.sale_line_item_costs from public, anon, authenticated;

-- البيع الجديد: صنف ليه «حساب الارباح» بتتسجل تكلفته بطريقته (اللي اتدفع في الوحدة بعد خصم السطر)
create function ph.sale_line_item_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  it  record;
  v   numeric;
  v_u numeric := new.line_total / nullif(new.qty_units, 0);
begin
  if coalesce((select s.import_mode from ph.settings s where s.id = 1), false) then return null; end if;
  select i.pass_through, i.profit_method, i.profit_value, greatest(i.pack_parts, 1) as parts into it from ph.items i where i.id = new.item_id;
  if it.profit_method is null or coalesce(it.pass_through, false) then return null; end if;
  if it.profit_method = 'fixed' then
    v := greatest(0, coalesce(v_u, new.unit_price) - it.profit_value / it.parts);
  elsif it.profit_method = 'pct' then
    v := coalesce(v_u, new.unit_price) * (1 - it.profit_value / 100);
  else
    select sum(l.cost_total) / nullif(sum((l.packs + l.bonus_packs) * it.parts), 0) into v
    from ph.purchase_invoice_lines l join ph.purchase_invoices x on x.id = l.invoice_id and x.status = 'posted'
    where l.item_id = new.item_id;
  end if;
  if v is not null then
    insert into ph.sale_line_item_costs (sale_line_id, method, item_cost) values (new.id, it.profit_method, round(greatest(v, 0), 4));
  end if;
  return null;
end $$;
create trigger sale_lines_item_cost after insert on ph.sale_lines for each row execute function ph.sale_line_item_cost();

-- «ارباح الفاتورة»: نفس 202612107300 + طريقة الصنف وقيمتها وعدد أجزاء العلبة
create or replace function ph.bill_costs(p jsonb) returns jsonb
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
              where l.item_id = i.id),
      'method', case when not i.pass_through then i.profit_method end, 'value', i.profit_value, 'parts', greatest(i.pack_parts, 1)) order by i.id)
    from ph.items i where i.id = any (v_ids)), '[]'::jsonb);
end $$;

-- «تقرير أرباح المبيعات»: نفس 202612093400 + basis: 'law' (القانون، الافتراضي) أو 'item' («حساب الارباح» في كارت الصنف)
create or replace function ph.report_profit(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_basis text := coalesce(nullif(p ->> 'basis', ''), 'law');
  v_item  boolean;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_by not in ('ticket', 'item', 'item_sum') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  if v_basis not in ('law', 'item') then raise exception 'أساس التكلفة لازم يبقى law (آخر شرا: القانون) أو item (حساب الارباح في كارت الصنف)'; end if;
  v_item := v_basis = 'item';
  select * into r from ph.report_range(p);

  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           case when i.pass_through then sl.line_total
                else round(sl.qty_units * coalesce(case when v_item then ic.item_cost end, lc.law_cost, sl.unit_cost, 0), 2) end as cost,
           sl.id as lid,
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' else 'نقدية' end as type, s.customer_id
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    left join ph.sale_line_item_costs ic on ic.sale_line_id = sl.id
    where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -rl.value,
           -case when i.pass_through then rl.value
                 else round(rl.qty_units * case when rl.sale_line_id is not null
                                                then coalesce(case when v_item then sic.item_cost end, slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end,
           rl.id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end, x.customer_id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    left join ph.sale_line_item_costs sic on sic.sale_line_id = rl.sale_line_id
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  d as (   -- خصم الفاتورة بينزل من ربحها
    select l.kind, l.id, l.no, l.at, sum(l.value) - coalesce(max(s.discount), 0) as value, sum(l.cost) as cost,
           coalesce(max(s.discount), 0) as discount
    from l left join ph.sales s on l.kind = 'sale' and s.id = l.id
    group by l.kind, l.id, l.no, l.at
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'basis', v_basis,
    'discount', (select coalesce(sum(d.discount), 0) from d),
    'rows', coalesce(
      case v_by
        when 'ticket' then (
          select jsonb_agg(jsonb_build_object(
                   'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                   'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                   'total', d.value, 'cost', d.cost, 'profit', d.value - d.cost) order by d.at, d.id)
          from d)
        when 'item' then (   -- زي فارما فلاي: بند الفاتورة في السطر
          select jsonb_agg(jsonb_build_object(
                   'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', l.type, 'customer', c.name,
                   'day', (l.at at time zone v_tz)::date, 'code', i.id, 'name', i.name_en,
                   'price', round(l.value / nullif(l.qty, 0) * i.pack_parts, 2), 'unit_cost', round(l.cost / nullif(l.qty, 0) * i.pack_parts, 2),
                   'packs', trunc(l.qty / i.pack_parts), 'units', l.qty - trunc(l.qty / i.pack_parts) * i.pack_parts,
                   'total', l.value, 'cost', l.cost, 'profit', l.value - l.cost,
                   'main_category', mc.name, 'category', ct.name_ar, 'supplier', su.name) order by l.at desc, l.id desc, l.lid)
          from l
          join ph.items i on i.id = l.item_id
          left join ph.customers c on c.id = l.customer_id
          left join ph.main_categories mc on mc.id = i.main_category_id
          left join ph.categories ct on ct.id = i.category_id
          left join ph.suppliers su on su.id = i.supplier_id)
        else (
          select jsonb_agg(to_jsonb(g) order by g.profit desc, g.code)
          from (select i.id as code, i.name_en as name, round(sum(l.qty) / i.pack_parts, 2) as packs, sum(l.value) as total,
                       sum(l.cost) as cost, sum(l.value) - sum(l.cost) as profit
                from l join ph.items i on i.id = l.item_id group by i.id, i.name_en, i.pack_parts) g)
      end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- نقل فارما فلاي: نفس 202612110300 + «حساب الارباح» (القيمة الثابتة والنسبة اللي في حدودها بس؛ المتوسط وآخر سعر للشراء = القانون)
create or replace function ph.import_item_card() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i
  set rack = case when s.rack between 1 and 100000 then s.rack end,
      drawer = case when s.drawer between 1 and 100000 then s.drawer end,
      max_stock = least(100000, greatest(0, round(coalesce(s.max_stock, 0), 2))),
      order_size = least(100000, greatest(0, round(coalesce(s.order_size, 0), 2))),
      expiry_alert_months = case when s.expiry_alert_months between 1 and 60 then s.expiry_alert_months end,
      sale_blocked = s.sale_blocked,
      -- الاسم القديم لو مختلف عن الحالي بس (فارما فلاي ساعات بيكتبه زي الاسم)
      name_old = case when char_length(btrim(coalesce(s.name_old, ''))) between 2 and 250
                       and lower(btrim(s.name_old)) <> lower(i.name_en) then btrim(s.name_old) end
  from stage.items s
  where s.code = i.id
    and (coalesce(s.rack, 0) <> 0 or coalesce(s.drawer, 0) <> 0 or coalesce(s.max_stock, 0) <> 0 or coalesce(s.order_size, 0) <> 0
         or coalesce(s.expiry_alert_months, 0) <> 0 or s.sale_blocked or btrim(coalesce(s.name_old, '')) <> '');
  -- «تطبيق تاريخ للصلاحية» (Items.expiry) لكل الأصناف
  update ph.items i set has_expiry = s.has_expiry
  from stage.items s
  where s.code = i.id and s.has_expiry is not null and i.has_expiry is distinct from s.has_expiry;
  -- «ملاحظات» (Items.xMemo)
  update ph.items i set notes = left(btrim(s.notes), 4000)
  from stage.items s
  where s.code = i.id and btrim(coalesce(s.notes, '')) <> '' and i.notes is distinct from left(btrim(s.notes), 4000);
  -- «حساب الارباح» (Items.ProfitMethod/ProfitValue)
  update ph.items i set profit_method = s.profit_method, profit_value = round(s.profit_value, 2)
  from stage.items s
  where s.code = i.id and i.profit_method is null
    and ((s.profit_method = 'fixed' and s.profit_value between 0 and 100000) or (s.profit_method = 'pct' and s.profit_value between 0 and 100));
  select jsonb_build_object('rack', (select count(*) from ph.items where rack is not null or drawer is not null),
                            'no_expiry', (select count(*) from ph.items where has_expiry = false),
                            'max_stock', (select count(*) from ph.items where max_stock > 0),
                            'order_size', (select count(*) from ph.items where order_size > 0),
                            'expiry_alert', (select count(*) from ph.items where expiry_alert_months is not null),
                            'sale_blocked', (select count(*) from ph.items where sale_blocked),
                            'name_old', (select count(*) from ph.items where name_old is not null),
                            'notes', (select count(*) from ph.items where notes is not null),
                            'profit_method', (select count(*) from ph.items where profit_method is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_card() from public, anon, authenticated;
