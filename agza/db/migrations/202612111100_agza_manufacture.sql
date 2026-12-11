-- 202612111100_agza_manufacture — أجزا (2026-12-11): «تنفيذ أمر تصنيـــــع» زي فارما فلاي (شاشة Manufact وجداول Manufact / ManufactItems)،
--   و«صنف (له رصيد) يصنع من المكونات التالية» و«مادة خام تستخدم لصناعة صنف» في تاب «مكونات» بكارت الصنف (Items.Manufactured / ContentItem).
--   • كارت الصنف: «يصنع من المكونات» = الصنف له رصيد، ووصفته (ph.item_recipes: المكوّن وكميته بالوحدات لكل عبوة من الصنف)
--     غير مكونات «صنف (ليس له رصيد)» اللي البيع بيطلّعها (ph.item_contents)، فالبيع مااتلمسش. الاتنين مايجتمعوش على صنف واحد.
--     «اجمالى تكلفة الاصناف» = المكونات بقانون التكلفة (آخر فاتورة شرا للمكوّن، ولو مالوش = آخر تكلفة معروفة).
--   • أمر التشغيل: «أمر تشغيل رقم» (لحد 25 حرف زي فارما فلاي، والجديد بيقترح الرقم اللي بعد آخر رقم)، «تاريخ التشغيل»، «ملاحظات التشغيل»،
--     وسطور: الصنف المصنّع، عدد العبوات، بيان السطر. الحفظ في عملية واحدة: المكونات بتطلع من المخزن الافتراضي بأقرب صلاحية
--     («صنف مستخدم كمكون فى عملية تصنيع»)، والصنف بيدخل على تشغيلة جديدة («امر تصنيع») تكلفتها = المكونات بقانون التكلفة.
--     لمستنا: صلاحية التشغيلة المصنّعة = أقرب صلاحية في المكونات اللي اتصرفت (المنتج مايعيشش أكتر من مكوناته)، والأمر بيبقى نقطة
--     في قانون التكلفة للصنف المصنّع (مالوش فاتورة شرا، فأمر التصنيع هو «الشرا» بتاعه)، و«المطلوب والموجود» قبل الحفظ.
--   • «تعديل امر تصنيع»: الحركة القديمة بترجع على نفس التشغيلات والجديدة بتتسجل، بنفس الوقت، والحركتين اسمهم «تعديل امر تصنيع».
--     الصنف المصنّع اللي اتباع منه مايترجعش أكتر من الموجود (نفس قفل الرصيد). أوامر فارما فلاي للعرض بس.
--   • الصلاحية: المالك والمدير (زي «تعديل المخزون»)، والوصفة لمين يقدر يعدّل الأصناف (change_item).
--   • النقل (ph.import_manufacture): العلامتين، ووصفة الصنف المصنّع من Ingredients، والأوامر وسطورها للعرض (حركتها جاية من تاريخ الأصناف).
-- الرجوع: drop trigger item_contents_manufactured on ph.item_contents; drop trigger items_manufactured on ph.items;
--   drop function ph.item_contents_not_manufactured(), ph.items_manufactured_check(), ph.component_cost(bigint),
--   ph.item_recipe(bigint), ph.item_recipe_set(jsonb), ph.manufacture_need(jsonb), ph.save_manufacture(jsonb), ph.manufacture_list(jsonb),
--   ph.manufacture_order(bigint), ph.import_manufacture(); alter table ph.item_cost_points drop column manufacture_id;
--   drop table ph.manufacture_edits, ph.manufacture_lines, ph.manufacture_orders, ph.item_recipes, stage.item_recipes,
--   stage.manufacture_lines, stage.manufacture_orders; alter table ph.items drop column manufactured, drop column raw_material (ونفسهم من stage.items)؛
--   رجّع قيد doc_type في ph.stock_moves من غير 'manufacture' وقيد source في ph.batches من غير 'manufacture'؛
--   delete from ph.menu_rpcs where keys = '{manufacture}' or path in ('rpc/item_recipe_set', 'rpc/item_recipe');
--   وph.move_kind من 202612106300، وph.move_edit_op وph.item_moves من 202612107200، وph.menu_gate من 202612110500.

alter table ph.items add column manufactured boolean not null default false,
  add column raw_material boolean not null default false;
comment on column ph.items.manufactured is '«صنف (له رصيد) يصنع من المكونات التالية»: بيدخل المخزن بأمر تصنيع من وصفته (ph.item_recipes)';
comment on column ph.items.raw_material is '«مادة خام تستخدم لصناعة صنف» (فارما فلاي Items.ContentItem)';
alter table stage.items add column manufactured boolean, add column raw_material boolean;

alter table ph.stock_moves drop constraint stock_moves_doc_type_check,
  add constraint stock_moves_doc_type_check
  check (doc_type in ('opening', 'purchase', 'purchase_return', 'sale', 'sale_return', 'transfer', 'count', 'adjust', 'exchange', 'manufacture'));
alter table ph.batches drop constraint batches_source_check,
  add constraint batches_source_check check (source in ('opening', 'purchase', 'unbatched', 'import', 'manufacture'));

-- الوصفة: المكوّن وكميته بالوحدات الصغيرة لكل عبوة واحدة من الصنف المصنّع
create table ph.item_recipes (
  master_item_id bigint not null references ph.items (id) on delete cascade,
  item_id        bigint not null references ph.items (id),
  qty_units      numeric(14, 4) not null check (qty_units > 0 and qty_units <= 100000),
  primary key (master_item_id, item_id),
  check (master_item_id <> item_id)
);
comment on table ph.item_recipes is 'وصفة الصنف المصنّع («صنف (له رصيد) يصنع من المكونات التالية»): كمية كل مكوّن بالوحدات لكل عبوة';
create index item_recipes_item on ph.item_recipes (item_id);
alter table ph.item_recipes enable row level security;
create policy staff_read on ph.item_recipes for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.item_recipes from public, anon, authenticated;
grant select on ph.item_recipes to authenticated;
create table stage.item_recipes (master_code bigint not null, item_code bigint not null, qty_units numeric not null);

create table ph.manufacture_orders (
  id           bigint generated always as identity primary key,
  no           text not null check (no = btrim(no) and char_length(no) between 1 and 25),   -- «أمر تشغيل رقم»
  run_day      date not null,                                                            -- «تاريخ التشغيل»
  memo         text check (char_length(memo) <= 2000),                                   -- «ملاحظات التشغيل»
  at           timestamptz not null default now(),
  business_day date not null default ph.business_day(),
  location_id  smallint references ph.locations (id),
  total_cost   numeric(14, 2),
  client_uuid  uuid unique,
  source       text not null default 'ph' check (source in ('ph', 'pharmafly')),
  pf_code      bigint unique,
  by_user      uuid default auth.uid(),
  edited_at    timestamptz,
  edited_by    uuid
);
-- الرقم مايتكررش في أوامر أجزا (أوامر فارما فلاي بأرقامها زي ما هي، حتى لو اتكررت هناك)
create unique index manufacture_orders_no on ph.manufacture_orders (lower(no)) where source = 'ph';
create index manufacture_orders_day on ph.manufacture_orders (run_day desc, id desc);
create table ph.manufacture_lines (
  order_id  bigint not null references ph.manufacture_orders (id) on delete cascade,
  line_no   integer not null,
  item_id   bigint not null references ph.items (id),
  packs     numeric(12, 0) not null check (packs > 0),
  price     numeric(12, 2),                                   -- سعر البيع وقت الأمر
  memo      text check (char_length(memo) <= 1000),           -- بيان السطر
  unit_cost numeric(14, 4),                                   -- تكلفة الوحدة المصنّعة (المكونات بقانون التكلفة)
  batch_id  bigint references ph.batches (id),
  primary key (order_id, line_no)
);
create index manufacture_lines_item on ph.manufacture_lines (item_id);
create table ph.manufacture_edits (
  id       bigint generated always as identity primary key,
  order_id bigint not null references ph.manufacture_orders (id) on delete cascade,
  at       timestamptz not null default now(),
  by_user  uuid default auth.uid(),
  before   jsonb
);
create index manufacture_edits_order on ph.manufacture_edits (order_id, at);
alter table ph.manufacture_orders enable row level security;
alter table ph.manufacture_lines enable row level security;
alter table ph.manufacture_edits enable row level security;
revoke all on ph.manufacture_orders, ph.manufacture_lines, ph.manufacture_edits from public, anon, authenticated;
create table stage.manufacture_orders (code bigint primary key, no text, run_day timestamp, memo text);
create table stage.manufacture_lines (order_code bigint not null, line_no integer not null, item_code bigint, price numeric, packs numeric, memo text);

-- قانون التكلفة: الصنف المصنّع مالوش فاتورة شرا، فأمر التصنيع بيبقى نقطته
alter table ph.item_cost_points add column manufacture_id bigint references ph.manufacture_orders (id);
create index item_cost_points_manufacture on ph.item_cost_points (manufacture_id) where manufacture_id is not null;

-- الصنف اللي بيتصنع (له رصيد) مايبقاش له مكونات بتتخصم مع البيع
create function ph.item_contents_not_manufactured() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from ph.items i where i.id = new.master_item_id and i.manufactured) then
    raise exception 'الصنف ده بيتصنع من مكونات (له رصيد): شيل علامة «صنف (له رصيد) يصنع من المكونات التالية» الأول';
  end if;
  return new;
end $$;
create trigger item_contents_manufactured before insert on ph.item_contents for each row execute function ph.item_contents_not_manufactured();
-- ونفس القفل من ناحية الكارت (أي تعديل للصنف، مش الوصفة بس): المصنّع له رصيد، ومايتعلّمش وعليه مكونات بتتخصم مع البيع
create function ph.items_manufactured_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.manufactured and not old.manufactured and exists (select 1 from ph.item_contents c where c.master_item_id = new.id) then
    raise exception 'الصنف ده له مكونات بتتخصم مع كل عملية بيع (مالوش رصيد): شيلها الأول';
  end if;
  if new.manufactured and not new.track_stock then
    raise exception 'الصنف اللي بيتصنع لازم له رصيد: شيل علامة «صنف (له رصيد) يصنع من المكونات التالية» الأول';
  end if;
  return new;
end $$;
revoke all on function ph.items_manufactured_check() from public, anon, authenticated;
create trigger items_manufactured before update of manufactured, track_stock on ph.items for each row execute function ph.items_manufactured_check();

-- تكلفة وحدة المكوّن بالقانون: آخر فاتورة شرا لحد النهارده، ولو مالوش = آخر تكلفة معروفة على تشغيلاته
create function ph.component_cost(p_item bigint) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(ph.law_unit_cost(p_item, ph.business_day()),
                  (select b.unit_cost from ph.batches b where b.item_id = p_item and b.unit_cost is not null order by b.id desc limit 1))
$$;
revoke all on function ph.component_cost(bigint) from public, anon;
grant execute on function ph.component_cost(bigint) to authenticated;

-- تاب «مكونات» في الكارت: الوصفة و«اجمالى تكلفة الاصناف» (لعبوة واحدة). التكلفة للمالك والمدير والصيدلي بس
create function ph.item_recipe(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  i       ph.items;
  v_cost  boolean;
  v_lines jsonb;
  v_total numeric;
  v_none  integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  v_cost := ph.has_role(array['owner', 'manager', 'pharmacist']);
  select * into i from ph.items x where x.id = p_item;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id', c.id, 'name', c.name_en, 'parts', c.pack_parts, 'qty_units', r.qty_units,
           'raw_material', c.raw_material, 'unit_cost', case when v_cost then round(u.cost, 4) end,
           'cost', case when v_cost then round(r.qty_units * u.cost, 2) end) order by c.name_en, c.id), '[]'::jsonb),
         sum(r.qty_units * u.cost), count(*) filter (where u.cost is null)
    into v_lines, v_total, v_none
  from ph.item_recipes r
  join ph.items c on c.id = r.item_id
  cross join lateral (select ph.component_cost(c.id) as cost) u
  where r.master_item_id = p_item;
  return jsonb_build_object('item_id', i.id, 'manufactured', i.manufactured, 'raw_material', i.raw_material, 'lines', v_lines,
                            'total_cost', case when v_cost then round(coalesce(v_total, 0), 2) end, 'no_cost', v_none);
end $$;
comment on function ph.item_recipe(bigint) is 'وصفة الصنف المصنّع و«اجمالى تكلفة الاصناف» لعبوة (بقانون التكلفة)';

-- {"item_id": 80, "manufactured": true, "lines": [{"item_id": 500, "qty_units": 2}]}: العلامة والوصفة كلها مرة واحدة
create function ph.item_recipe_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id    bigint := nullif(p ->> 'item_id', '')::bigint;
  v_on    boolean := coalesce((p ->> 'manufactured')::boolean, true);
  v_lines jsonb := coalesce(p -> 'lines', '[]'::jsonb);
  i       ph.items;
  c       ph.items;
  x       record;
  v_name  text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_id is null then raise exception 'الصنف ده مش موجود'; end if;
  select * into i from ph.items y where y.id = v_id for update;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  if jsonb_typeof(v_lines) <> 'array' then raise exception 'المكونات مش مظبوطة'; end if;
  if jsonb_array_length(v_lines) > 50 then raise exception 'المكونات كتير: 50 مكوّن بالكتير'; end if;
  if not v_on and jsonb_array_length(v_lines) > 0 then
    raise exception 'علّم «صنف (له رصيد) يصنع من المكونات التالية» الأول';
  end if;
  if v_on then
    if exists (select 1 from ph.item_contents ic where ic.master_item_id = v_id) then
      raise exception 'الصنف ده له مكونات بتتخصم مع كل عملية بيع (مالوش رصيد): شيلها الأول';
    end if;
    if not i.track_stock then raise exception 'الصنف ده مالوش رصيد في المخزن: الصنف اللي بيتصنع لازم يبقى له رصيد'; end if;
  end if;
  for x in
    select nullif(e ->> 'item_id', '')::bigint as item_id, e ->> 'qty_units' as q, t.ord
      from jsonb_array_elements(v_lines) with ordinality t (e, ord)
  loop
    if x.item_id is null then raise exception 'المكوّن رقم % مش موجود', x.ord; end if;
    select * into c from ph.items y where y.id = x.item_id;
    if not found then raise exception 'المكوّن رقم % مش موجود', x.ord; end if;
    if c.id = v_id then raise exception 'الصنف مايبقاش مكوّن لنفسه'; end if;
    if (select count(*) from jsonb_array_elements(v_lines) e where nullif(e ->> 'item_id', '')::bigint = c.id) > 1 then
      raise exception 'فيه مكوّن متكرر: «%»', c.name_en;
    end if;
    if x.q is null or x.q !~ '^[0-9]{1,6}(\.[0-9]{1,4})?$' or x.q::numeric <= 0 or x.q::numeric > 100000 then
      raise exception 'كمية «%» مش مظبوطة', c.name_en;
    end if;
    if not c.track_stock then raise exception '«%» مالوش رصيد في المخزن: مايبقاش مكوّن لصنف بيتصنع', c.name_en; end if;
    if exists (select 1 from ph.item_recipes r where r.master_item_id = c.id and r.item_id = v_id) then
      raise exception '«%» بيتصنع من الصنف ده: مايبقاش مكوّن ليه', c.name_en;
    end if;
  end loop;
  update ph.items y set manufactured = v_on where y.id = v_id and y.manufactured <> v_on;
  delete from ph.item_recipes r where r.master_item_id = v_id;
  insert into ph.item_recipes (master_item_id, item_id, qty_units)
  select v_id, (e ->> 'item_id')::bigint, (e ->> 'qty_units')::numeric from jsonb_array_elements(v_lines) e;
  return ph.item_recipe(v_id);
end $$;
comment on function ph.item_recipe_set(jsonb) is 'كارت الصنف: «صنف (له رصيد) يصنع من المكونات التالية» ووصفته كلها مرة واحدة';

-- «المطلوب والموجود» قبل الحفظ: {"lines": [{"item_id", "packs"}], "id": أمر بيتعدّل (مكوناته بترجع للموجود)}
create function ph.manufacture_need(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_loc  smallint := (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1);
  v_id   bigint := nullif(p ->> 'id', '')::bigint;
  v_rows jsonb;
  v_need jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if jsonb_typeof(p -> 'lines') is distinct from 'array' then raise exception 'مفيش أصناف'; end if;
  with l as (
    select (e ->> 'item_id')::bigint as item_id, coalesce(nullif(e ->> 'packs', '')::numeric, 0) as packs, t.ord
    from jsonb_array_elements(p -> 'lines') with ordinality t (e, ord)
    where nullif(e ->> 'item_id', '') is not null
  ),
  made as (
    select l.ord, i.id, i.name_en, i.pack_parts, i.public_price, l.packs, i.manufactured,
           (select count(*) from ph.item_recipes r where r.master_item_id = i.id) as n,
           (select sum(r.qty_units * ph.component_cost(r.item_id)) from ph.item_recipes r where r.master_item_id = i.id) as pack_cost
    from l join ph.items i on i.id = l.item_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('item_id', m.id, 'name', m.name_en, 'parts', m.pack_parts, 'price', m.public_price, 'packs', m.packs,
           'manufactured', m.manufactured, 'parts_count', m.n, 'pack_cost', round(m.pack_cost, 2), 'cost', round(m.pack_cost * m.packs, 2)) order by m.ord), '[]'::jsonb)
    into v_rows from made m;
  with l as (
    select (e ->> 'item_id')::bigint as item_id, coalesce(nullif(e ->> 'packs', '')::numeric, 0) as packs
    from jsonb_array_elements(p -> 'lines') e where nullif(e ->> 'item_id', '') is not null
  ),
  need as (
    select r.item_id, sum(round(l.packs * r.qty_units, 2)) as units
    from l join ph.items i on i.id = l.item_id and i.manufactured
    join ph.item_recipes r on r.master_item_id = i.id
    group by r.item_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('item_id', c.id, 'name', c.name_en, 'parts', c.pack_parts, 'raw_material', c.raw_material,
           'need', n.units, 'have', h.units, 'short', h.units < n.units, 'unit_cost', round(u.cost, 4), 'cost', round(n.units * u.cost, 2))
           order by (h.units < n.units) desc, c.name_en), '[]'::jsonb)
    into v_need
  from need n
  join ph.items c on c.id = n.item_id
  cross join lateral (select ph.component_cost(c.id) as cost) u
  cross join lateral (
    select coalesce((select sum(sb.qty_units) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
                     where sb.item_id = c.id and sb.location_id = v_loc and sb.qty_units > 0
                       and (b.expiry is null or b.expiry >= current_date)), 0)
         - coalesce((select sum(m.qty_units) from ph.stock_moves m
                     where v_id is not null and m.doc_type = 'manufacture' and m.doc_id = v_id and m.item_id = c.id), 0) as units) h;
  return jsonb_build_object('lines', v_rows, 'parts', v_need,
    'total_cost', (select round(sum((x ->> 'cost')::numeric), 2) from jsonb_array_elements(v_rows) x),
    'short', (select count(*) from jsonb_array_elements(v_need) x where (x ->> 'short')::boolean),
    'allow_negative', coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false));
end $$;

-- «حفظ» أمر التشغيل: {"client_uuid", "id" (للتعديل), "no", "day", "memo", "lines": [{"item_id", "packs", "memo"}]}
create function ph.save_manufacture(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id    bigint := nullif(p ->> 'id', '')::bigint;
  v_no    text := btrim(coalesce(p ->> 'no', ''));
  v_memo  text := nullif(btrim(coalesce(p ->> 'memo', '')), '');
  v_now   timestamptz := clock_timestamp();   -- كل حركات الحفظ ده بنفس الوقت (والتعديل بوقته هو)
  v_day   date;
  o       ph.manufacture_orders;
  v_loc   ph.locations;
  l       jsonb;
  it      ph.items;
  r       record;
  b       record;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_cost  numeric;
  v_lcost numeric;
  v_sum   numeric := 0;
  v_exp   date;
  v_batch bigint;
  v_lmemo text;
  v_items bigint[] := '{}';
  v_oday  date;
  v_from  date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null and v_id is null then
    select * into o from ph.manufacture_orders x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', o.id, 'no', o.no, 'total_cost', o.total_cost, 'repeat', true); end if;
  end if;
  begin
    v_day := coalesce(nullif(p ->> 'day', '')::date, ph.business_day());
  exception when others then
    raise exception 'تاريخ التشغيل مش مظبوط';
  end;
  if v_day > ph.business_day() then raise exception 'تاريخ التشغيل بعد النهارده'; end if;
  if v_day < date '2000-01-01' then raise exception 'تاريخ التشغيل مش مظبوط'; end if;
  if v_no = '' then raise exception 'اكتب رقم أمر التشغيل'; end if;
  if char_length(v_no) > 25 then raise exception 'رقم أمر التشغيل لحد 25 حرف'; end if;
  if char_length(v_memo) > 2000 then raise exception 'ملاحظات التشغيل لحد 2000 حرف'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'مفيش أصناف'; end if;
  if jsonb_array_length(p -> 'lines') > 100 then raise exception 'الأصناف كتير: 100 صنف بالكتير'; end if;
  select * into v_loc from ph.locations x where x.is_default_sale order by x.id limit 1;
  if not found then raise exception 'مفيش مخزن افتراضي'; end if;
  if exists (select 1 from ph.manufacture_orders x where lower(x.no) = lower(v_no) and x.id is distinct from v_id) then
    raise exception 'رقم أمر التشغيل ده متسجل قبل كده';
  end if;

  if v_id is null then
    insert into ph.manufacture_orders (no, run_day, memo, location_id, client_uuid) values (v_no, v_day, v_memo, v_loc.id, v_uuid)
    returning * into o;
  else
    select * into o from ph.manufacture_orders x where x.id = v_id for update;
    if not found then raise exception 'أمر التشغيل ده مش موجود'; end if;
    if o.source <> 'ph' then raise exception 'أمر التشغيل ده من فارما فلاي: للعرض بس'; end if;
    insert into ph.manufacture_edits (order_id, at, before)
    values (o.id, v_now, jsonb_build_object('no', o.no, 'day', o.run_day, 'memo', o.memo, 'total_cost', o.total_cost,
              'lines', (select coalesce(jsonb_agg(jsonb_build_object('item_id', x.item_id, 'packs', x.packs, 'memo', x.memo) order by x.line_no), '[]'::jsonb)
                        from ph.manufacture_lines x where x.order_id = o.id)));
    -- الحركة القديمة بترجع على نفس التشغيلات (المكونات الأول)
    for r in
      select m.item_id, m.batch_id, m.location_id, sum(m.qty_units) as q, max(m.unit_cost) as c
      from ph.stock_moves m where m.doc_type = 'manufacture' and m.doc_id = o.id
      group by 1, 2, 3 having sum(m.qty_units) <> 0
      order by sum(m.qty_units) < 0 desc, 1, 2
    loop
      insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_now, r.item_id, r.batch_id, r.location_id, -r.q, r.c, 'manufacture', o.id);
    end loop;
    select min(c.day), coalesce(array_agg(distinct c.item_id), '{}') into v_oday, v_items
    from ph.item_cost_points c where c.manufacture_id = o.id;
    delete from ph.item_cost_points c where c.manufacture_id = o.id;
    delete from ph.manufacture_lines x where x.order_id = o.id;
    update ph.manufacture_orders x set no = v_no, run_day = v_day, memo = v_memo, edited_at = v_now, edited_by = auth.uid()
    where x.id = o.id returning * into o;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into it from ph.items x where x.id = nullif(l ->> 'item_id', '')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not it.manufactured then
      raise exception 'سطر %: «%» مش صنف بيتصنع (علّم «صنف (له رصيد) يصنع من المكونات التالية» في كارت الصنف)', v_n, it.name_en;
    end if;
    if not exists (select 1 from ph.item_recipes x where x.master_item_id = it.id) then
      raise exception 'سطر %: «%» مالوش مكونات (كارت الصنف ← مكونات)', v_n, it.name_en;
    end if;
    v_packs := case when coalesce(l ->> 'packs', '') ~ '^[0-9]{1,6}$' then (l ->> 'packs')::numeric end;
    if v_packs is null or v_packs <= 0 then raise exception 'سطر %: «%» الكمية عدد عبوات صحيح', v_n, it.name_en; end if;
    v_lmemo := nullif(btrim(coalesce(l ->> 'memo', '')), '');
    if char_length(v_lmemo) > 1000 then raise exception 'سطر %: البيان لحد 1000 حرف', v_n; end if;

    -- المكونات بتطلع بأقرب صلاحية، وتكلفتها بقانون التكلفة
    v_lcost := 0;
    v_exp := null;
    for r in select x.item_id, x.qty_units from ph.item_recipes x where x.master_item_id = it.id order by x.item_id loop
      v_units := round(v_packs * r.qty_units, 2);
      continue when v_units <= 0;
      for b in select * from ph.pick_batches(r.item_id, v_loc.id, v_units) loop
        insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_now, r.item_id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'manufacture', o.id);
        v_exp := least(v_exp, (select bt.expiry from ph.batches bt where bt.id = b.batch_id));
      end loop;
      v_lcost := v_lcost + v_units * coalesce(ph.component_cost(r.item_id), 0);
    end loop;

    -- الصنف المصنّع: تشغيلة جديدة بتكلفة المكونات وأقرب صلاحية فيها
    v_cost := round(v_lcost / (v_packs * greatest(it.pack_parts, 1)), 4);
    insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
    values (it.id, case when it.has_expiry is distinct from false then v_exp end, nullif(it.public_price, 0), v_cost, 'manufacture')
    returning id into v_batch;
    insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    values (v_now, it.id, v_batch, v_loc.id, v_packs * greatest(it.pack_parts, 1), v_cost, 'manufacture', o.id);
    insert into ph.manufacture_lines (order_id, line_no, item_id, packs, price, memo, unit_cost, batch_id)
    values (o.id, v_n, it.id, v_packs, it.public_price, v_lmemo, v_cost, v_batch);
    insert into ph.item_cost_points (item_id, day, unit_cost, manufacture_id) values (it.id, least(v_day, ph.business_day()), v_cost, o.id);
    v_items := array_append(v_items, it.id);
    v_sum := v_sum + v_lcost;
  end loop;

  -- قانون التكلفة: بيع الصنف المصنّع من يوم التشغيل (أو من اليوم القديم لو اتعدّل) بيتحسب تاني
  v_from := least(coalesce(v_oday, v_day), v_day);
  if v_from < ph.business_day() or v_id is not null then
    v_items := array(select distinct u from unnest(v_items) u);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from;
    delete from ph.sales_day_cost where business_day >= v_from;
  end if;

  update ph.manufacture_orders x set total_cost = round(v_sum, 2) where x.id = o.id returning * into o;
  return jsonb_build_object('id', o.id, 'no', o.no, 'total_cost', o.total_cost, 'lines', v_n, 'edited', v_id is not null, 'repeat', false);
end $$;
comment on function ph.save_manufacture(jsonb) is '«تنفيذ أمر تصنيع»: المكونات بتطلع والصنف بيدخل بتكلفتها (جديد أو «تعديل امر تصنيع»)';

-- «بحث»: الأوامر (الأحدث فوق) والرقم المقترح للجديد. {"q": رقم أو ملاحظة، "from", "to"}
create function ph.manufacture_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_from date := nullif(p ->> 'from', '')::date;
  v_to   date := nullif(p ->> 'to', '')::date;
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object(
    'today', ph.business_day(),
    'next_no', (select (coalesce(max(o.no::bigint), 0) + 1)::text from ph.manufacture_orders o where o.no ~ '^[0-9]{1,15}$'),
    'rows', coalesce((
      select jsonb_agg(x.j order by x.run_day desc, x.id desc) from (
        select o.id, o.run_day, jsonb_build_object('id', o.id, 'no', o.no, 'day', o.run_day, 'memo', o.memo, 'total_cost', o.total_cost,
                 'source', o.source, 'edited', o.edited_at is not null, 'user', st.name,
                 'lines', (select count(*) from ph.manufacture_lines l where l.order_id = o.id),
                 'items', (select string_agg(i.name_en, '، ' order by l.line_no) from ph.manufacture_lines l join ph.items i on i.id = l.item_id where l.order_id = o.id)) as j
        from ph.manufacture_orders o
        left join ph.staff st on st.user_id = o.by_user
        where (v_from is null or o.run_day >= v_from) and (v_to is null or o.run_day <= v_to)
          and (v_q is null or o.no ilike '%' || v_q || '%' or o.memo ilike '%' || v_q || '%'
               or exists (select 1 from ph.manufacture_lines l join ph.items i on i.id = l.item_id where l.order_id = o.id and i.name_en ilike '%' || v_q || '%'))
        order by o.run_day desc, o.id desc limit 300) x), '[]'::jsonb));
end $$;

-- أمر واحد بسطوره، والمكونات اللي اتصرفت فعلًا (صافي حركته)
create function ph.manufacture_order(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  o    ph.manufacture_orders;
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into o from ph.manufacture_orders x where x.id = p_id;
  if not found then raise exception 'أمر التشغيل ده مش موجود'; end if;
  return jsonb_build_object('id', o.id, 'no', o.no, 'day', o.run_day, 'memo', o.memo, 'total_cost', o.total_cost, 'source', o.source,
    'at', to_char(o.at at time zone v_tz, 'YYYY-MM-DD HH24:MI'), 'user', (select st.name from ph.staff st where st.user_id = o.by_user limit 1),
    'edited_at', to_char(o.edited_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'), 'edits', (select count(*) from ph.manufacture_edits e where e.order_id = o.id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('line_no', l.line_no, 'item_id', l.item_id, 'name', i.name_en, 'parts', i.pack_parts,
               'packs', l.packs, 'price', l.price, 'memo', l.memo, 'unit_cost', l.unit_cost,
               'cost', round(l.unit_cost * l.packs * greatest(i.pack_parts, 1), 2), 'expiry', b.expiry) order by l.line_no)
             from ph.manufacture_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
             where l.order_id = o.id), '[]'::jsonb),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name', i.name_en, 'parts', i.pack_parts, 'units', -x.q, 'cost', round(-x.c, 2))
               order by i.name_en)
             from (select m.item_id, sum(m.qty_units) as q, sum(m.qty_units * coalesce(m.unit_cost, 0)) as c
                   from ph.stock_moves m where m.doc_type = 'manufacture' and m.doc_id = o.id group by 1 having sum(m.qty_units) < 0) x
             join ph.items i on i.id = x.item_id), '[]'::jsonb));
end $$;

-- النقل من فارما فلاي: العلامتين، والوصفة، والأوامر للعرض (حركتها في المخزن جاية من تاريخ الأصناف: عمليات 33 و34 و39)
create function ph.import_manufacture() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run    bigint := (select max(id) from ph.import_runs);
  v_orders integer;
  v_lines  integer;
  v_skip   integer;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i set manufactured = true
  from stage.items s
  where s.code = i.id and coalesce(s.manufactured, false) and not i.manufactured and i.track_stock
    and not exists (select 1 from ph.item_contents c where c.master_item_id = i.id);
  update ph.items i set raw_material = true from stage.items s where s.code = i.id and coalesce(s.raw_material, false) and not i.raw_material;
  insert into ph.item_recipes (master_item_id, item_id, qty_units)
  select s.master_code, s.item_code, round(s.qty_units, 4)
  from stage.item_recipes s
  join ph.items m on m.id = s.master_code and m.manufactured
  join ph.items c on c.id = s.item_code and c.track_stock
  where s.master_code <> s.item_code and s.qty_units > 0 and s.qty_units <= 100000
  on conflict do nothing;

  with ins as (
    insert into ph.manufacture_orders (no, run_day, memo, at, business_day, source, pf_code, by_user)
    select left(coalesce(nullif(btrim(s.no), ''), 'PF-' || s.code), 25), coalesce(s.run_day::date, date '2000-01-01'), left(nullif(btrim(s.memo), ''), 2000),
           coalesce(s.run_day at time zone coalesce((select t.time_zone from ph.settings t where t.id = 1), 'Africa/Cairo'), now()),
           coalesce(s.run_day::date, date '2000-01-01'), 'pharmafly', s.code, null
    from stage.manufacture_orders s
    where not exists (select 1 from ph.manufacture_orders o where o.pf_code = s.code)
    returning 1)
  select count(*) into v_orders from ins;
  with ins as (
    insert into ph.manufacture_lines (order_id, line_no, item_id, packs, price, memo)
    select o.id, s.line_no, s.item_code, round(s.packs), round(s.price, 2), left(nullif(btrim(s.memo), ''), 1000)
    from stage.manufacture_lines s
    join ph.manufacture_orders o on o.pf_code = s.order_code
    join ph.items i on i.id = s.item_code
    where round(s.packs) > 0 and not exists (select 1 from ph.manufacture_lines x where x.order_id = o.id and x.line_no = s.line_no)
    on conflict do nothing
    returning 1)
  select count(*) into v_lines from ins;
  select count(*) into v_skip from stage.manufacture_lines s
  where not exists (select 1 from ph.items i where i.id = s.item_code) or coalesce(round(s.packs), 0) <= 0;
  return jsonb_build_object('manufactured', (select count(*) from ph.items where manufactured),
                            'raw_material', (select count(*) from ph.items where raw_material),
                            'recipes', (select count(*) from ph.item_recipes),
                            'orders', v_orders, 'lines', v_lines, 'lines_skipped', v_skip);
end $$;
revoke all on function ph.import_manufacture() from public, anon, authenticated;

revoke all on function ph.item_contents_not_manufactured() from public, anon, authenticated;
revoke all on function ph.item_recipe(bigint), ph.item_recipe_set(jsonb), ph.manufacture_need(jsonb), ph.save_manufacture(jsonb),
  ph.manufacture_list(jsonb), ph.manufacture_order(bigint) from public, anon;
grant execute on function ph.item_recipe(bigint), ph.item_recipe_set(jsonb), ph.manufacture_need(jsonb), ph.save_manufacture(jsonb),
  ph.manufacture_list(jsonb), ph.manufacture_order(bigint) to authenticated;

-- القوايم: الوصفة من «الأصناف» (وبصلاحية «يمكنه تعديل الاصناف»)، والأمر من «تنفيذ أمر تصنيع»
insert into ph.menu_rpcs (path, keys) values
  ('rpc/item_recipe', '{items}'), ('rpc/item_recipe_set', '{items}'),
  ('rpc/manufacture_need', '{manufacture}'), ('rpc/save_manufacture', '{manufacture}'),
  ('rpc/manufacture_list', '{manufacture}'), ('rpc/manufacture_order', '{manufacture}');

create or replace function ph.menu_gate() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_path   text := ltrim(coalesce(current_setting('request.path', true), ''), '/');
  v_method text := coalesce(current_setting('request.method', true), 'GET');
  v_keys   text[];
  v_menus  text[];
  v_role   text;
  v_perms  jsonb;
  v_perm   text;
begin
  if v_path = '' or (v_path not like 'rpc/%' and v_method in ('GET', 'HEAD')) then return; end if;
  select s.menus, s.role, s.perms into v_menus, v_role, v_perms from ph.staff s where s.user_id = auth.uid() and s.active;
  v_perm := case
    when v_path in ('items', 'item_barcodes', 'item_contents', 'rpc/item_contents_set', 'rpc/item_recipe_set',
                    'rpc/item_pic_add', 'rpc/item_pic_delete', 'rpc/item_pic_main',
                    'rpc/item_serial_add', 'rpc/item_serial_delete') then 'change_item'
    when v_path in ('rpc/save_exchange', 'rpc/delete_exchange', 'rpc/save_exchange_doc', 'rpc/finish_exchange') then 'exchange'
    when v_path = 'rpc/account_moves_last' then 'show_money_moves'
    when v_path = 'rpc/report_money' then 'show_account_moves'
  end;
  if v_perm is not null and v_role is distinct from 'owner' and v_perms ->> v_perm = 'false' then
    raise exception '%', case v_perm
      when 'change_item' then 'صلاحياتك كمستخدم لا تمكنك من اجراء اى تعديلات على الاصناف'
      when 'exchange' then 'غير مسموح لك اجراء تبادل'
      else 'ليس لديك الصلاحية لاتمام العملية' end using errcode = '42501';
  end if;
  select m.keys into v_keys from ph.menu_rpcs m where m.path = v_path;
  if v_keys is null then return; end if;
  if v_menus is null or v_role in ('owner', 'manager') then return; end if;   -- المالك والمشرف بيدخلوا كل القوايم
  if not (v_keys && v_menus) then
    raise exception 'مش مسموح: الشاشة دي مش من القوايم بتاعتك' using errcode = '42501';
  end if;
end $$;
revoke all on function ph.menu_gate() from public, anon, authenticated;

-- «تقرير حركة الأصناف» و«كارت الصنف»: أمر التصنيع = «حركة التصنيع» («امر تصنيع» / «صنف مستخدم كمكون فى عملية تصنيع»)
create or replace function ph.move_kind(p_doc text, p_reason text, p_legacy text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_doc in ('sale', 'sale_return') then 'sales'
    when p_doc in ('purchase', 'purchase_return') then 'purchases'
    when p_doc = 'exchange' then 'exchange'
    when p_doc = 'manufacture' then 'manufacture'
    -- (case بسيطة من غير FROM: الدالة تفضل بتتحط جوه الاستعلام، وبتتنادى على كل حركة)
    when p_legacy ~ '^IC[0-9]{1,6}:' then case substring(p_legacy from '^IC([0-9]{1,6}):')::integer
      when 5 then 'adjust' when 6 then 'adjust' when 10 then 'adjust'
      when 11 then 'counts'
      when 40 then 'waste'
      when 20 then 'transfers' when 21 then 'transfers'
      when 16 then 'exchange' when 17 then 'exchange'
      when 3 then 'purchases' when 4 then 'purchases' when 7 then 'purchases' when 9 then 'purchases' when 12 then 'purchases' when 13 then 'purchases' when 14 then 'purchases' when 15 then 'purchases' when 23 then 'purchases' when 24 then 'purchases' when 25 then 'purchases' when 26 then 'purchases' when 41 then 'purchases'
      when 28 then 'sales' when 31 then 'sales' when 32 then 'sales'
      when 18 then 'negative' when 42 then 'negative' when 43 then 'negative' when 44 then 'negative'
      when 33 then 'manufacture' when 34 then 'manufacture' when 39 then 'manufacture'
      else 'other' end
    -- سطر تذكرة بيع مااتنقلتش فاتورة (زي تذكرة إجماليها صفر): فارما فلاي بيعدّها في المبيعات (posItems)، مش في تعديل المخزون
    when p_legacy ~ '^T[0-9]+$' then 'sales'
    when p_reason = 'negative' then 'negative'
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;

-- «تعديل امر تصنيع»: الحركتين (الراجعة والجديدة) في نفس لحظة التعديل
create or replace function ph.move_edit_op(p_doc text, p_doc_id bigint, p_batch bigint, p_at timestamptz, p_qty numeric) returns text
language sql stable set search_path = '' as $$
  select case
    when p_doc = 'purchase' and exists (select 1 from ph.purchase_edits e where e.purchase_id = p_doc_id and e.at = p_at) then
      'تعديل فاتورة مشتريات - ' || case
        when not exists (select 1 from ph.stock_moves s where s.doc_type = 'purchase' and s.doc_id = p_doc_id and s.batch_id = p_batch and s.at < p_at)
          then 'اضافة صنف جديد'
        when p_qty < 0
         and not exists (select 1 from ph.stock_moves s where s.doc_type = 'purchase' and s.doc_id = p_doc_id and s.batch_id = p_batch and s.at > p_at)
         and not exists (select 1 from ph.purchase_invoice_lines l where l.invoice_id = p_doc_id and l.batch_id = p_batch)
          then 'حذف الصنف'
        else 'تعديل الصنف' end
    when p_doc = 'purchase_return' and exists (select 1 from ph.purchase_return_edits e where e.return_id = p_doc_id and e.at = p_at) then
      'تعديل مرتجع مشتريات'
    when p_doc = 'manufacture' and exists (select 1 from ph.manufacture_edits e where e.order_id = p_doc_id and e.at = p_at) then
      'تعديل امر تصنيع'
  end
$$;

-- حركة الصنف في الكارت: رقم أمر التشغيل
create or replace function ph.item_moves(p_item bigint, p_limit integer default 300) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (
    select m.id, m.at, m.business_day, m.doc_type, m.doc_id, m.location_id, m.qty_units, m.by_user,
           coalesce(ph.move_edit_op(m.doc_type, m.doc_id, m.batch_id, m.at, m.qty_units), ph.move_op(m.doc_type, a.reason, a.legacy_no, m.qty_units)) as op,
           sum(m.qty_units) over (order by m.at, m.id) as bal,
           sum(m.qty_units) over (partition by m.location_id order by m.at, m.id) as loc_bal
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
    where m.item_id = p_item
  ),
  l as (
    select * from m order by at desc, id desc limit least(greatest(coalesce(p_limit, 300), 1), 2000)
  ),
  z as (
    select coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo') as tz
  )
  select case when ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier']) then coalesce(jsonb_agg(jsonb_build_object(
           'at', to_char(l.at at time zone z.tz, 'YYYY-MM-DD HH24:MI'), 'day', l.business_day, 'type', l.doc_type, 'op', l.op,
           'qty', l.qty_units, 'balance', l.bal, 'store_balance', l.loc_bal, 'store', loc.name,
           'no', d.no, 'party', d.party, 'user', st.name)
           order by l.at desc, l.id desc), '[]'::jsonb) end
  from l
  cross join z
  left join ph.locations loc on loc.id = l.location_id
  left join ph.staff st on st.user_id = l.by_user
  left join lateral (
    select coalesce(s.legacy_no, s.no) as no, c.name as party from ph.sales s left join ph.customers c on c.id = s.customer_id
    where l.doc_type = 'sale' and s.id = l.doc_id
    union all
    select coalesce(r.legacy_no, r.no), c.name from ph.sale_returns r left join ph.customers c on c.id = r.customer_id
    where l.doc_type = 'sale_return' and r.id = l.doc_id
    union all
    select coalesce(pi.legacy_no, pi.no), su.name from ph.purchase_invoices pi join ph.suppliers su on su.id = pi.supplier_id
    where l.doc_type = 'purchase' and pi.id = l.doc_id
    union all
    select pr.no, su.name from ph.purchase_returns pr join ph.suppliers su on su.id = pr.supplier_id
    where l.doc_type = 'purchase_return' and pr.id = l.doc_id
    union all
    select t.no, null from ph.transfers t where l.doc_type = 'transfer' and t.id = l.doc_id
    union all
    select k.no, null from ph.stock_counts k where l.doc_type = 'count' and k.id = l.doc_id
    union all
    select o.no, null from ph.manufacture_orders o where l.doc_type = 'manufacture' and o.id = l.doc_id
    limit 1
  ) d on true
$$;
