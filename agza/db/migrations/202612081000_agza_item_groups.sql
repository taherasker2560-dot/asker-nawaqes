-- 202612081000_agza_item_groups — أجزا (2026-12-08): شاشات قايمة «الأصناف» اللي بتقرا وتسجّل بيانات بس، زي فارما فلاي:
--   «التصنيف الأساسي» و«التصنيف الفرعي» (برقم كل واحد ID، والمحذوف في «العمليات المحذوفة»)، و«حساب معدل استهلاك صنف» (Ctrl+J)،
--   و«بيانات المخازن». مفيش حركة مخزون هنا. النقل: MainCategories و Categories وخصم/إضافى/ضريبة كارت الصنف.
--   سعر التكلفة في شاشة الاستهلاك وقيمة المخزون بقانون التكلفة (آخر فاتورة شرا)، ومن غير شرا من الكارت والشاشة بتقول.
-- الرجوع: drop function ph.import_item_groups(), ph.cat_list(text), ph.cat_save(text, integer, text), ph.cat_active(text, integer, boolean),
--   ph.cat_items(integer), ph.cat_move(integer, integer), ph.item_consumption(bigint), ph.store_list(), ph.store_save(integer, text),
--   ph.store_delete(integer), ph.store_default(integer), ph.store_expired(integer, boolean), ph.store_value();
--   alter table ph.items drop column main_category_id, drop column buy_discount, drop column buy_extra_discount, drop column buy_tax;
--   alter table ph.categories drop column no, drop column active; drop table ph.main_categories, stage.main_categories, stage.categories;
--   alter table stage.items drop column main_category_code, drop column buy_discount, drop column buy_extra_discount, drop column buy_tax;

create table stage.main_categories (code integer, name text, active boolean);
create table stage.categories (code integer, name text, active boolean);
alter table stage.items add column main_category_code integer, add column buy_discount numeric, add column buy_extra_discount numeric,
  add column buy_tax numeric;

create table ph.main_categories (
  id     smallint generated always as identity primary key,
  no     integer not null unique,                                  -- الرقم اللي بيظهر (ID في فارما فلاي)
  name   text not null check (char_length(btrim(name)) between 2 and 80),
  active boolean not null default true
);
alter table ph.main_categories enable row level security;
create policy staff_read on ph.main_categories for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.main_categories from public, anon, authenticated;
grant select on ph.main_categories to authenticated;

alter table ph.categories add column no integer unique, add column active boolean not null default true;
alter table ph.items
  add column main_category_id smallint references ph.main_categories (id),
  add column buy_discount numeric(6, 2) not null default 0,          -- «نسبة الخصم» في كارت الصنف
  add column buy_extra_discount numeric(6, 2) not null default 0,    -- «إضافى»
  add column buy_tax numeric(12, 2) not null default 0;             -- «الضريبة» (قيمة في العلبة)

-- النقل (بعد ph.import_history): الأنواع والفئات بأرقامها، وكل صنف تحت نوعه، وخصم كارت الصنف
create function ph.import_item_groups() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;

  insert into ph.main_categories (no, name, active)
  select distinct on (s.code) s.code, left(btrim(s.name), 80), coalesce(s.active, true)
  from stage.main_categories s where s.code > 0 and char_length(btrim(coalesce(s.name, ''))) >= 2
  order by s.code
  on conflict (no) do update set name = excluded.name, active = excluded.active;

  -- الفئات اللي الأصناف عملتها في النقل (بالاسم) بتاخد رقمها، والفئة اللي مفيهاش أصناف بتتضاف
  with src as (
    select distinct on (k) k, code, name, active
    from (select 'pf_' || substr(md5(btrim(s.name)), 1, 12) as k, s.code, left(btrim(s.name), 80) as name, coalesce(s.active, true) as active
          from stage.categories s where s.code > 0 and char_length(btrim(coalesce(s.name, ''))) >= 2) y
    order by k, code
  ), upd as (
    update ph.categories c set no = src.code, active = src.active from src where c.code = src.k returning c.code
  )
  insert into ph.categories (code, name_ar, no, active)
  select src.k, src.name, src.code, src.active from src where src.k not in (select code from upd);

  update ph.categories c set no = m.top + m.rn
  from (select id, row_number() over (order by id) as rn, (select coalesce(max(no), 0) from ph.categories) as top
        from ph.categories where no is null) m
  where c.id = m.id;

  update ph.items i set
    main_category_id = m.id,
    buy_discount = case when s.buy_discount between 0 and 100 then round(s.buy_discount, 2) else 0 end,
    buy_extra_discount = case when s.buy_extra_discount between 0 and 100 then round(s.buy_extra_discount, 2) else 0 end,
    buy_tax = case when s.buy_tax > 0 and s.buy_tax < 1e9 then round(s.buy_tax, 2) else 0 end
  from stage.items s left join ph.main_categories m on m.no = s.main_category_code
  where s.code = i.id;

  select jsonb_build_object('main', (select count(*) from ph.main_categories), 'sub', (select count(*) from ph.categories),
                            'items_main', (select count(*) from ph.items where main_category_id is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_groups', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_groups() from public, anon, authenticated;

-- ------------------------------------------------------------------ التصنيف الأساسي ('main') والفرعي ('sub')
create function ph.cat_list(p_kind text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if p_kind = 'main' then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'no', c.no, 'name', c.name, 'active', c.active,
             'items', coalesce(n.n, 0)) order by c.no), '[]'::jsonb) into v
    from ph.main_categories c
    left join (select main_category_id as k, count(*) as n from ph.items group by 1) n on n.k = c.id;
  elsif p_kind = 'sub' then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'no', c.no, 'name', c.name_ar, 'active', c.active,
             'items', coalesce(n.n, 0)) order by c.no nulls last, c.id), '[]'::jsonb) into v
    from ph.categories c
    left join (select category_id as k, count(*) as n from ph.items group by 1) n on n.k = c.id;
  else
    raise exception 'نوع التصنيف مش معروف';
  end if;
  return v;
end $$;

-- p_id فاضي = «اضافة»، وإلا «تعديل» الاسم
create function ph.cat_save(p_kind text, p_id integer, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 80);
  v_id   integer := p_id;
  v_no   integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_kind not in ('main', 'sub') then raise exception 'نوع التصنيف مش معروف'; end if;
  if char_length(v_name) < 2 then raise exception 'اكتب اسم التصنيف'; end if;
  if p_kind = 'main' then
    if exists (select 1 from ph.main_categories c where c.active and lower(c.name) = lower(v_name) and c.id is distinct from p_id) then
      raise exception 'الاسم ده متسجل قبل كده';
    end if;
    if p_id is null then
      select coalesce(max(no), 0) + 1 into v_no from ph.main_categories;
      insert into ph.main_categories (no, name) values (v_no, v_name) returning id into v_id;
    else
      update ph.main_categories set name = v_name where id = p_id;
      if not found then raise exception 'التصنيف مش موجود'; end if;
    end if;
  else
    if exists (select 1 from ph.categories c where c.active and lower(c.name_ar) = lower(v_name) and c.id is distinct from p_id) then
      raise exception 'الاسم ده متسجل قبل كده';
    end if;
    if p_id is null then
      select coalesce(max(no), 0) + 1 into v_no from ph.categories;
      insert into ph.categories (code, name_ar, no) values ('ag_' || v_no, v_name, v_no) returning id into v_id;
    else
      update ph.categories set name_ar = v_name where id = p_id;
      if not found then raise exception 'التصنيف مش موجود'; end if;
    end if;
  end if;
  return jsonb_build_object('id', v_id, 'list', ph.cat_list(p_kind));
end $$;

-- «حذف» (p_active = false) بينقله لـ «العمليات المحذوفة»، و«استرجاع» بيرجعه. اللي تحته أصناف مايتحذفش
create function ph.cat_active(p_kind text, p_id integer, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_n  integer;
  v_no integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_kind = 'main' then
    select no into v_no from ph.main_categories where id = p_id;
    if not found then raise exception 'التصنيف مش موجود'; end if;
    if not p_active then
      if v_no = 1 then raise exception '«غير مخصص» مايتحذفش'; end if;
      select count(*) into v_n from ph.items where main_category_id = p_id;
      if v_n > 0 then raise exception 'فيه % صنف تحت التصنيف ده', v_n; end if;
    end if;
    update ph.main_categories set active = p_active where id = p_id;
  elsif p_kind = 'sub' then
    if not exists (select 1 from ph.categories where id = p_id) then raise exception 'التصنيف مش موجود'; end if;
    if not p_active then
      select count(*) into v_n from ph.items where category_id = p_id;
      if v_n > 0 then raise exception 'فيه % صنف تحت الفئة دي، حوّلهم لفئة تانية الأول', v_n; end if;
    end if;
    update ph.categories set active = p_active where id = p_id;
  else
    raise exception 'نوع التصنيف مش معروف';
  end if;
  return ph.cat_list(p_kind);
end $$;

-- «اصناف هذه الفئة»: السعر والمورد والرصيد وقيمته بيع وتكلفة (التكلفة للمالك والمدير والصيدلي)
create function ph.cat_items(p_id integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cost boolean;
  v_day  date := ph.business_day();
  v      jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  v_cost := ph.has_role(array['owner', 'manager', 'pharmacist']);
  with it as (
    select id, name_en, public_price, pack_parts, supplier_id from ph.items where category_id = p_id
  ), have as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join it on it.id = b.item_id group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'code', it.id, 'name', it.name_en, 'price', it.public_price, 'supplier', s.name, 'pack_parts', it.pack_parts,
           'units', coalesce(h.units, 0),
           'sales', round(greatest(coalesce(h.units, 0), 0) / it.pack_parts * coalesce(it.public_price, 0), 2),
           'cost', case when v_cost then round(greatest(coalesce(h.units, 0), 0) * coalesce(c.unit_cost, 0), 2) end)
           order by lower(it.name_en), it.id), '[]'::jsonb)
  into v
  from it
  left join have h on h.item_id = it.id
  left join ph.suppliers s on s.id = it.supplier_id
  left join lateral (select p.unit_cost from ph.item_cost_points p where p.item_id = it.id and p.day <= v_day
                     order by p.day desc, p.id desc limit 1) c on h.units > 0;
  return v;
end $$;

-- «تحويل الأصناف بهذه الفئة الى فئة اخرى»
create function ph.cat_move(p_from integer, p_to integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_from is not distinct from p_to then raise exception 'اختار فئة تانية'; end if;
  if not exists (select 1 from ph.categories where id = p_from) then raise exception 'التصنيف مش موجود'; end if;
  if not exists (select 1 from ph.categories where id = p_to and active) then raise exception 'الفئة المنقول ليها مش موجودة'; end if;
  update ph.items set category_id = p_to where category_id = p_from;
  get diagnostics v_n = row_count;
  return jsonb_build_object('moved', v_n, 'list', ph.cat_list('sub'));
end $$;

-- ------------------------------------------------------------------ «حساب معدل استهلاك صنف» (Ctrl+J)
-- الاستهلاك = المبيعات ناقص المرتجع بالشهر الميلادي (الشهر ده والخمسة اللي قبله)، والموجود من كل المخازن
create function ph.item_consumption(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_first  date := date_trunc('month', (now() at time zone v_tz))::date;
  v_from   timestamptz := (v_first - interval '5 months') at time zone v_tz;
  i        ph.items;
  v_cost   numeric;
  v_basis  text;
  v_months jsonb;
  v_units  numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into i from ph.items where id = p_item;
  if not found then raise exception 'مفيش صنف بالكود ده'; end if;

  if ph.has_role(array['owner', 'manager', 'pharmacist']) then
    v_cost := ph.law_unit_cost(i.id, ph.business_day());
    if v_cost is not null then
      v_cost := round(v_cost * i.pack_parts, 2);
      v_basis := 'law';
    elsif i.public_price is not null then
      v_cost := round((i.public_price - i.buy_tax) * (1 - i.buy_discount / 100) * (1 - i.buy_extra_discount / 100) + i.buy_tax, 2);
      v_basis := 'card';
    end if;
  end if;

  with x as (
    select s.at, l.qty_units as units from ph.sale_lines l join ph.sales s on s.id = l.sale_id
    where l.item_id = i.id and s.status = 'posted' and s.at >= v_from
    union all
    select r.at, -rl.qty_units from ph.sale_return_lines rl join ph.sale_returns r on r.id = rl.return_id
    where rl.item_id = i.id and r.at >= v_from
  ), m as (
    select date_trunc('month', (x.at at time zone v_tz))::date as month, sum(x.units) as units from x group by 1
  )
  select jsonb_agg(coalesce(m.units, 0) order by g.k) into v_months
  from generate_series(0, 5) g (k)
  left join m on m.month = (v_first - make_interval(months => g.k))::date;

  select coalesce(sum(b.qty_units), 0) into v_units from ph.stock_balances b where b.item_id = i.id;

  return jsonb_build_object('id', i.id, 'name', i.name_en, 'name_ar', i.name_ar,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'price', i.public_price, 'discount', i.buy_discount, 'extra', i.buy_extra_discount, 'tax', i.buy_tax,
    'cost', v_cost, 'cost_basis', v_basis, 'pack_parts', i.pack_parts, 'units', v_units, 'months', v_months, 'month', v_first);
end $$;

-- ------------------------------------------------------------------ «بيانات المخازن»
create function ph.store_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id, 'no', case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end,
           'name', l.name, 'expired', l.kind = 'damaged', 'default', l.is_default_sale)
           order by case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, l.id), '[]'::jsonb)
  into v from ph.locations l;
  return v;
end $$;

create function ph.store_save(p_id integer, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := left(btrim(coalesce(p_name, '')), 80);
  v_id     integer := p_id;
  v_branch smallint;
  v_no     integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 then raise exception 'اكتب اسم المخزن'; end if;
  if exists (select 1 from ph.locations l where lower(l.name) = lower(v_name) and l.id is distinct from p_id) then
    raise exception 'فيه مخزن بنفس الاسم';
  end if;
  if p_id is null then
    select branch_id into v_branch from ph.locations order by is_default_sale desc, id limit 1;
    select coalesce(max(case when legacy_id ~ '^[0-9]{1,9}$' then legacy_id::integer else id end), 0) + 1 into v_no from ph.locations;
    insert into ph.locations (branch_id, name, kind, legacy_id)
    values (coalesce(v_branch, (select min(id) from ph.branches)), v_name, 'main', v_no::text) returning id into v_id;
  else
    update ph.locations set name = v_name where id = p_id;
    if not found then raise exception 'المخزن مش موجود'; end if;
  end if;
  return jsonb_build_object('id', v_id, 'list', ph.store_list());
end $$;

create function ph.store_delete(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l ph.locations;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into l from ph.locations where id = p_id;
  if not found then raise exception 'المخزن مش موجود'; end if;
  if l.is_default_sale then raise exception 'ده المخزن الافتراضى، مايتحذفش'; end if;
  begin
    delete from ph.locations where id = p_id;
  exception when foreign_key_violation then
    raise exception 'المخزن ده عليه حركة، مايتحذفش';
  end;
  return ph.store_list();
end $$;

create function ph.store_default(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l ph.locations;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into l from ph.locations where id = p_id;
  if not found then raise exception 'المخزن مش موجود'; end if;
  if l.kind = 'damaged' then raise exception 'مخزن منتهى الصلاحية مايبقاش افتراضى'; end if;
  update ph.locations set is_default_sale = (id = p_id) where is_default_sale or id = p_id;
  return ph.store_list();
end $$;

-- «هذا المخزن للأصناف منتهية الصلاحية»: رصيده مايتحسبش في الموجود للبيع. p_on = false بيرجعه مخزن عادى
create function ph.store_expired(p_id integer, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l ph.locations;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into l from ph.locations where id = p_id;
  if not found then raise exception 'المخزن مش موجود'; end if;
  if p_on and l.is_default_sale then raise exception 'المخزن الافتراضى مايبقاش منتهى الصلاحية'; end if;
  update ph.locations set kind = case when p_on then 'damaged' else 'main' end, counts_as_stock = not p_on where id = p_id;
  return ph.store_list();
end $$;

-- «تقرير قيمة المخزون»: لكل مخزن الموجود بس (الرصيد السالب مايطرحش)، بسعر البيع وبقانون التكلفة (من غير شرا: تكلفة التشغيلة)
create function ph.store_value() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := ph.business_day();
  v     jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  with b as (
    select sb.location_id, sb.item_id, sum(sb.qty_units) as units,
           sum(sb.qty_units * coalesce(bt.public_price, 0)) as pub_units,
           sum(sb.qty_units * coalesce(bt.unit_cost, 0)) as batch_cost
    from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
    where sb.qty_units <> 0
    group by 1, 2
    having sum(sb.qty_units) > 0
  ), r as (
    select b.location_id, count(*) as items,
           sum(greatest(case when b.pub_units > 0 then b.pub_units else b.units * coalesce(i.public_price, 0) end, 0) / i.pack_parts) as sales,
           sum(greatest(coalesce(b.units * c.unit_cost, b.batch_cost), 0)) as cost
    from b join ph.items i on i.id = b.item_id
    left join lateral (select p.unit_cost from ph.item_cost_points p where p.item_id = b.item_id and p.day <= v_day
                       order by p.day desc, p.id desc limit 1) c on true
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'no', case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, 'name', l.name,
           'expired', l.kind = 'damaged', 'items', r.items, 'sales', round(r.sales, 2), 'cost', round(r.cost, 2))
           order by case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, l.id), '[]'::jsonb)
  into v
  from r join ph.locations l on l.id = r.location_id;
  return v;
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.cat_list(text)', 'ph.cat_save(text, integer, text)', 'ph.cat_active(text, integer, boolean)',
    'ph.cat_items(integer)', 'ph.cat_move(integer, integer)', 'ph.item_consumption(bigint)', 'ph.store_list()',
    'ph.store_save(integer, text)', 'ph.store_delete(integer)', 'ph.store_default(integer)', 'ph.store_expired(integer, boolean)',
    'ph.store_value()']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
