-- 202612072300_agza_quick_items — أجزا المرحلة 3 (2026-12-07): «أعدادات الأصناف سريعة البيع» و«*» في شاشة البيع، زي فارما فلاي:
--   6 صفحات ليها أسامي، وكل صفحة 6 × 6 خانة، والخانة فيها صنف باسم زرار (grid_col = 0 أول عمود من الشمال).
--   النقل من فارما فلاي: HandItemsCats (أسامي الصفحات) و HandyItems (الصفحة = Division من 0، والخانة GridRow / GridCol).
--   القراية لكل اللي بيبيع، والتعديل للمالك والمدير.
-- الرجوع: drop function ph.quick_grid(), ph.quick_set(integer, integer, integer, text, text), ph.quick_page_name(integer, text),
--   ph.import_quick_items(); drop table ph.quick_items, ph.quick_pages, stage.quick_items, stage.quick_pages;

create table ph.quick_pages (
  page smallint primary key check (page between 1 and 6),
  name text not null check (char_length(btrim(name)) between 1 and 40)
);
insert into ph.quick_pages (page, name) select g, 'صفحة ' || g from generate_series(1, 6) g;

create table ph.quick_items (
  page     smallint not null references ph.quick_pages (page),
  grid_row smallint not null check (grid_row between 0 and 5),
  grid_col smallint not null check (grid_col between 0 and 5),
  item_id  bigint not null references ph.items (id),
  label    text check (char_length(label) <= 60),           -- اسم الزرار (فاضي = اسم الصنف)
  primary key (page, grid_row, grid_col)
);

create table stage.quick_pages (page integer, name text);
create table stage.quick_items (page integer, grid_row integer, grid_col integer, item_code bigint, label text);

alter table ph.quick_pages enable row level security;
alter table ph.quick_items enable row level security;
create policy staff_read on ph.quick_pages for select to authenticated using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.quick_items for select to authenticated using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.quick_pages, ph.quick_items from public, anon, authenticated;
grant select on ph.quick_pages, ph.quick_items to authenticated;

create function ph.quick_grid() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pages', (select jsonb_agg(jsonb_build_object('page', p.page, 'name', p.name) order by p.page) from ph.quick_pages p),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('page', q.page, 'row', q.grid_row, 'col', q.grid_col, 'item_id', q.item_id,
                                          'label', coalesce(q.label, i.name_en), 'name_en', i.name_en, 'price', i.public_price, 'active', i.active)
                       order by q.page, q.grid_row, q.grid_col)
      from ph.quick_items q join ph.items i on i.id = q.item_id), '[]'::jsonb))
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- p_item = كود الصنف أو باركوده؛ فاضي = «مسح» الخانة. الاسم الفاضي = اسم الصنف
create function ph.quick_set(p_page integer, p_row integer, p_col integer, p_item text default null, p_label text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_q    text := btrim(coalesce(p_item, ''));
  v_item bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_page is null or p_row is null or p_col is null or p_page not between 1 and 6 or p_row not between 0 and 5 or p_col not between 0 and 5 then
    raise exception 'الخانة مش مظبوطة';
  end if;
  if v_q = '' then
    delete from ph.quick_items where page = p_page and grid_row = p_row and grid_col = p_col;
    return ph.quick_grid();
  end if;
  select b.item_id into v_item from ph.item_barcodes b where b.barcode = v_q;
  if v_item is null and v_q ~ '^[0-9]{1,15}$' then select i.id into v_item from ph.items i where i.id = v_q::bigint; end if;
  if v_item is null then raise exception 'مفيش صنف بالكود %', v_q; end if;
  insert into ph.quick_items (page, grid_row, grid_col, item_id, label)
  values (p_page, p_row, p_col, v_item, nullif(left(btrim(coalesce(p_label, '')), 60), ''))
  on conflict (page, grid_row, grid_col) do update set item_id = excluded.item_id, label = excluded.label;
  return ph.quick_grid();
end $$;

create function ph.quick_page_name(p_page integer, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if btrim(coalesce(p_name, '')) = '' then raise exception 'اكتب اسم الفئة'; end if;
  update ph.quick_pages set name = left(btrim(p_name), 40) where page = p_page;
  if not found then raise exception 'الصفحة مش موجودة'; end if;
  return ph.quick_grid();
end $$;

-- النقل (بعد ph.import_history): من stage.quick_pages / stage.quick_items. خانة صنفها مش في الدفتر أو بره الشبكة بتتساب وبتتعد
create function ph.import_quick_items() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_in  integer;
  v_all integer := (select count(*) from stage.quick_items);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.quick_pages p set name = left(btrim(s.name), 40) from stage.quick_pages s where s.page = p.page and btrim(coalesce(s.name, '')) <> '';
  delete from ph.quick_items;
  insert into ph.quick_items (page, grid_row, grid_col, item_id, label)
  select distinct on (s.page, s.grid_row, s.grid_col) s.page, s.grid_row, s.grid_col, i.id, nullif(left(btrim(coalesce(s.label, '')), 60), '')
  from stage.quick_items s
  join ph.items i on i.id = s.item_code
  where s.page between 1 and 6 and s.grid_row between 0 and 5 and s.grid_col between 0 and 5
  order by s.page, s.grid_row, s.grid_col, i.id;
  get diagnostics v_in = row_count;
  v_out := jsonb_build_object('quick', v_in, 'skipped', v_all - v_in);
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('quick_items', v_out) where id = v_run;
  return v_out;
end $$;

revoke all on function ph.import_quick_items() from public, anon, authenticated;
revoke all on function ph.quick_grid(), ph.quick_set(integer, integer, integer, text, text), ph.quick_page_name(integer, text) from public, anon;
grant execute on function ph.quick_grid(), ph.quick_set(integer, integer, integer, text, text), ph.quick_page_name(integer, text) to authenticated;
