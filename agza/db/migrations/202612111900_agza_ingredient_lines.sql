-- 202612111900_agza_ingredient_lines — أجزا (2026-12-11): «بدايل الصنف» (Alt+B) من المواد الفعالة اللي في السيستم كمان.
--   «بدائل الأصناف» اللي جاية من فارما فلاي فيها حوالي 100 اسم علمي على 400 صنف بس، فصنف زي «ابيمول» مالوش بدايل في أجزا وهو ليه 7 في
--   السيستم (جدول ar_store_generic: الشكل + المواد الفعالة بتركيزها لكل صنف؛ Store\generic\generic.txt على اللاب = نفس السطور).
--   السطور دي بتتنقل كمان كـ «اسم علمي» لكل مجموعة: نفس الشكل + نفس المواد بتركيزها = مجموعة واحدة (زي السيستم بالظبط)، لأصناف
--   مالهاش اسم علمي من فارما فلاي بس: اللي كتبه فارما فلاي (أو اللي اتكتب باليد في «بدائل الأصناف») ماتتلمسش ومابيتخلطش.
--   سطر السيستم اللي مش متأكد منه بيتنقل «sure = false»: والشاشة بتقول عليه «اتأكد» زي السيستم.
-- الرجوع: delete from ph.sci_names where source = 'asker'; drop function ph.import_ingredient_lines(); drop table stage.ingredient_lines;
--   alter table ph.item_sci drop column sure; alter table ph.sci_names drop column source; وبعدها ph.pos_subs ترجع من 202612091200.

alter table ph.sci_names add column source text not null default 'pharmafly' check (source in ('pharmafly', 'asker'));
alter table ph.item_sci add column sure boolean not null default true;

create table stage.ingredient_lines (item_code bigint, form text, ingredients text, sure boolean);

-- نفس الدالة بتاعة 202612091200، و«متأكد» بقى: التركيز هو هو + سطر السيستم متأكد منه في الصنفين
create or replace function ph.pos_subs(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select x.sci_id, x.concentration, x.sure from ph.item_sci x where x.item_id = p_item
  ), cand as (
    select x.item_id,
           count(*) as n,
           bool_and(m.sci_id is not null) as all_mine,
           bool_and(m.sci_id is not null and m.concentration is not distinct from x.concentration)
             and bool_and(x.sure) and (select coalesce(bool_and(y.sure), true) from mine y) as same_conc
    from ph.item_sci x
    left join mine m on m.sci_id = x.sci_id
    where x.item_id <> p_item and x.item_id in (select y.item_id from ph.item_sci y where y.sci_id in (select sci_id from mine))
    group by x.item_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price,
                            'pack_parts', i.pack_parts, 'onhand', o.units, 'sure', c.same_conc)
                            order by c.same_conc desc, o.units desc, i.id), '[]'::jsonb)
  from cand c
  join ph.items i on i.id = c.item_id and i.active
  join ph.v_onhand o on o.item_id = i.id and o.units > 0
  where c.all_mine and c.n = (select count(*) from mine)
    and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- النقل (بعد ph.import_sci_names): stage.ingredient_lines = سطور السيستم (الصنف، الشكل، المواد الفعالة، متأكد ولا لأ)؛ سطر فاضي أو «?» أو «-» بيتساب،
-- وصنف مش في الدفتر بيتساب، وصنف عنده اسم علمي من فارما فلاي بيتساب. النقل مرتين مابيكررش (بيمسح اللي نقله هو قبل كده)
create function ph.import_ingredient_lines() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run   bigint := (select max(id) from ph.import_runs);
  v_all   integer := (select count(distinct item_code) from stage.ingredient_lines where item_code > 0);
  v_blank integer := (select count(distinct item_code) from stage.ingredient_lines where item_code > 0 and btrim(coalesce(ingredients, '')) in ('', '?', '-'));
  v_items integer;
  v_names integer;
  v_sure  integer;
  v_nobk  integer;
  v_has   integer;
  v_out   jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  delete from ph.sci_names where source = 'asker';
  with l as (
    select distinct on (x.item_code) x.item_code, lower(btrim(x.form)) as form,
           lower(btrim(regexp_replace(x.ingredients, '\s+', ' ', 'g'))) as ing, coalesce(x.sure, false) as sure
    from stage.ingredient_lines x
    where x.item_code > 0 and btrim(coalesce(x.ingredients, '')) not in ('', '?', '-')
    order by x.item_code, x.ctid desc
  ), ok as (
    select l.* from l
    where exists (select 1 from ph.items i where i.id = l.item_code)
      and not exists (select 1 from ph.item_sci s join ph.sci_names n on n.id = s.sci_id where s.item_id = l.item_code and n.source = 'pharmafly')
  ), g as (
    select distinct ok.form, ok.ing,
           left(ok.ing || ' · ' || coalesce(nullif(f.ar, ''), ok.form), 200) as name
    from ok
    left join (values ('tab', 'أقراص'), ('tab_mr', 'أقراص ممتدة المفعول'), ('cap', 'كبسول'), ('eff', 'فوار'), ('sach', 'أكياس'), ('syrup', 'شراب'),
                      ('susp', 'معلق'), ('oral_drops', 'نقط بالفم'), ('eye', 'للعين'), ('ear', 'للودن'), ('nasal', 'للأنف'), ('cream', 'كريم'),
                      ('oint', 'مرهم'), ('gel', 'جل'), ('lotion', 'لوشن'), ('spray_skin', 'سبراي'), ('inhaler', 'بخاخ صدر'), ('inj', 'حقن'),
                      ('supp', 'لبوس'), ('vaginal', 'مهبلي'), ('patch', 'لزقة'), ('mouth', 'للفم'), ('other', '')) f (form, ar) on f.form = ok.form
  ), ins as (
    insert into ph.sci_names (name, source) select distinct g.name, 'asker' from g returning id, name
  )
  insert into ph.item_sci (sci_id, item_id, concentration, sure)
  select ins.id, ok.item_code, null, ok.sure
  from ok join g on g.form = ok.form and g.ing = ok.ing join ins on ins.name = g.name;
  get diagnostics v_items = row_count;
  select count(*) into v_names from ph.sci_names where source = 'asker';
  select count(*) into v_sure from ph.item_sci x join ph.sci_names n on n.id = x.sci_id where n.source = 'asker' and x.sure;
  v_nobk := (select count(distinct x.item_code) from stage.ingredient_lines x
             where x.item_code > 0 and btrim(coalesce(x.ingredients, '')) not in ('', '?', '-') and not exists (select 1 from ph.items i where i.id = x.item_code));
  v_has := (select count(distinct x.item_code) from stage.ingredient_lines x
            where x.item_code > 0 and btrim(coalesce(x.ingredients, '')) not in ('', '?', '-')
              and exists (select 1 from ph.item_sci s join ph.sci_names n on n.id = s.sci_id where s.item_id = x.item_code and n.source = 'pharmafly'));
  v_out := jsonb_build_object('names', v_names, 'items', v_items, 'sure', v_sure, 'unsure', v_items - v_sure, 'blank', v_blank, 'not_in_books', v_nobk,
                              'has_pharmafly_names', v_has, 'lines', v_all);
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('ingredient_lines', v_out) where id = v_run;
  return v_out;
end $$;

revoke all on function ph.import_ingredient_lines() from public, anon, authenticated;
