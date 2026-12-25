-- 202612260100_agza_service_card_contents — أجزا (2026-12-26): كارت «بالقرص» متعلّم «صنف خدمة» في فارما فلاي مابينقصش العلبة.
-- السبب: فارما فلاي من ساعة العلامة دي مابيكتبش سطر المكوّن ومابينقصش رصيده، والنقل كان بيجيب مكونات الكارت برضه، فكل قرص بيتباع في
--   أجزا كان بينقص من العلبة. (اتلقت في أول تجربة إعادة أيام شغل)
-- stage.item_contents.service: العلامة من pf_raw (import/pharmafly-to-stage.sql). ph.import_sale_rules: المكونات بتدخل كلها عشان التذاكر
--   القديمة اللي اتباعت بمكوّنها تتعلّم (ph.group_lines_import)، وبعدها مكونات كروت الخدمة بتتشال، فالبيع الجديد زي فارما فلاي.
-- الدفتر المنقول قبل كده بيفضل زي ما هو لحد أول «حدّث الداتا».
-- الرجوع: ph.import_sale_rules من 202612251900؛ alter table stage.item_contents drop column service;
alter table stage.item_contents add column service boolean not null default false;
comment on column stage.item_contents.service is 'الكارت متعلّم «صنف خدمة» في فارما فلاي (ServiceItem): مكوناته للتذاكر القديمة بس';

create or replace function ph.import_sale_rules() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.item_contents) then raise exception 'قواعد البيع اتنقلت قبل كده'; end if;
  update ph.items i set variable_price = true from stage.items s where s.code = i.id and s.variable_price and not i.variable_price;
  insert into ph.item_contents (master_item_id, item_id, qty_units)
  select c.master_code, c.item_code, round(c.qty_units, 8)
  from stage.item_contents c
  where c.qty_units > 0 and c.master_code <> c.item_code
    and c.master_code in (select id from ph.items) and c.item_code in (select id from ph.items);
  perform ph.group_lines_import();   -- كروت اتباعت بمكوناتها: تكلفتها عليهم (بعد ph.import_cost_points)
  -- كارت خدمة: مكوناته كانت للتذاكر القديمة بس، والبيع منه دلوقتي مابينقصش حاجة (زي فارما فلاي)
  delete from ph.item_contents c using stage.item_contents s where s.master_code = c.master_item_id and s.item_code = c.item_id and s.service;
  -- فارما فلاي سامح بالبيع من غير رصيد: لو التاريخ فيه كده، الدفتر يسمح بيه زيه
  update ph.settings set allow_negative_stock = true
   where id = 1 and not allow_negative_stock
     and exists (select 1 from ph.import_issues where run_id = v_run and kind = 'sold_without_stock');
  select jsonb_build_object(
    'variable_price', (select count(*) from ph.items where variable_price),
    'contents', (select count(*) from ph.item_contents),
    'allow_negative_stock', (select allow_negative_stock from ph.settings where id = 1))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('sale_rules', v_out) where id = v_run;
  return v_out;
end $$;
