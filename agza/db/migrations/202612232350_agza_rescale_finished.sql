-- 202612232350_agza_rescale_finished — أجزا (2026-12-23)، من تجربة كارت الصنف: تغيير «الوحدات بالعبوة» من 3 لـ 2 (أو أي عدد مابيتقسمش)
--   كان بيساوي الكسور للتشغيلات اللي ليها سطر رصيد بس. التشغيلة اللي خلصت ومالهاش سطر رصيد (المنقولة من فارما فلاي) كانت حركتها
--   بتسيب كسور، و«الرصيد = دفتر الحركة» في الفحص الذاتي يقع. دلوقتي كل تشغيلة ليها حركة بتتساوى على رصيدها، واللي مالهاش رصيد = صفر.
--   (الجديد بس: الحركات اللي اتسجلت قبل كده مابتتلمسش هنا.)
-- الرجوع: ph.items_rescale_parts من 202612211100.

create or replace function ph.items_rescale_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_o     numeric := old.pack_parts;
  v_n     numeric := new.pack_parts;
  v_on  numeric;
  v_log bigint;
  r     record;
begin
  if ph.importing() then return null; end if;
  perform 1 from ph.stock_balances b where b.item_id = new.id for update;
  select coalesce(sum(b.qty_units), 0) into v_on from ph.stock_balances b where b.item_id = new.id;
  if v_o > 1 and mod(v_on, v_o) <> 0 then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف';
  end if;
  insert into ph.item_parts_changes (item_id, old_parts, new_parts) values (new.id, old.pack_parts, new.pack_parts) returning id into v_log;

  begin
    -- الكمية بالوحدة الصغيرة × (الجديد ÷ القديم)، وسعر وتكلفة الوحدة × (القديم ÷ الجديد)
    update ph.batches x set unit_cost = round(x.unit_cost * v_o / v_n, 4) where x.item_id = new.id and x.unit_cost is not null;
    update ph.stock_balances x set qty_units = round(x.qty_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.stock_moves x set qty_units = round(x.qty_units * v_n / v_o, 2), unit_cost = round(x.unit_cost * v_o / v_n, 4) where x.item_id = new.id;
    update ph.item_cost_points x set unit_cost = round(x.unit_cost * v_o / v_n, 4) where x.item_id = new.id;
    update ph.sale_line_costs x set law_cost = round(x.law_cost * v_o / v_n, 4) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_line_item_costs x set item_cost = round(x.item_cost * v_o / v_n, 4) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_lines x set qty_units = round(x.qty_units * v_n / v_o, 2), unit_price = round(x.unit_price * v_o / v_n, 4), unit_cost = round(x.unit_cost * v_o / v_n, 4)
     where x.item_id = new.id;
    update ph.sale_return_lines x set qty_units = round(x.qty_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.purchase_return_lines x set qty_units = round(x.qty_units * v_n / v_o, 2) from ph.batches b where b.id = x.batch_id and b.item_id = new.id;
    update ph.controlled_register x set qty_units = round(x.qty_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.transfer_lines x set qty_units = round(x.qty_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.stock_count_lines x set counted_units = round(x.counted_units * v_n / v_o, 2), system_units = round(x.system_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.pending_counts x set units = round(x.units * v_n / v_o, 2), units_before = round(x.units_before * v_n / v_o, 2),
           months = (select jsonb_agg(m.v || jsonb_build_object('units', round((m.v ->> 'units')::numeric * v_n / v_o, 2)) order by m.i)
                     from jsonb_array_elements(x.months) with ordinality m (v, i))
     where x.item_id = new.id;
    update ph.item_stock_rules x set min_units = round(x.min_units * v_n / v_o, 2), max_units = round(x.max_units * v_n / v_o, 2) where x.item_id = new.id;
    update ph.item_contents x set qty_units = round(x.qty_units * v_n / v_o, 4) where x.item_id = new.id;
    update ph.item_recipes x set qty_units = round(x.qty_units * v_n / v_o, 4) where x.item_id = new.id;
    -- العلب مكتوبة لوحدها هنا، و«أجزاء» جنبها
    update ph.quote_lines x set units = round(x.units * v_n / v_o, 2) where x.item_id = new.id and x.units <> 0;
    update ph.reservation_lines x set units = round(x.units * v_n / v_o, 2) where x.item_id = new.id and x.units <> 0;
    update ph.exchange_lines x set units = round(x.units * v_n / v_o, 2) where x.item_id = new.id and x.units <> 0;
    update ph.sale_wholesale_lines x set units = round(x.units * v_n / v_o, 2) where x.item_id = new.id and x.units <> 0;
    -- من 3 لـ 2 مثلًا فيه كسور بتتقرّب: الرصيد هو الأصل، والفرق على حركة من نفس التشغيلة (مش بيع) عشان الرصيد يفضل = دفتر الحركة
    -- (والتشغيلة اللي خلصت ومالهاش سطر رصيد: حركتها لازم تفضل صفر، زي ما كانت)
    for r in select m.location_id, m.batch_id, coalesce(b.qty_units, 0) - m.u as d
             from (select x.location_id, x.batch_id, sum(x.qty_units) as u from ph.stock_moves x where x.item_id = new.id group by 1, 2) m
             left join ph.stock_balances b on b.item_id = new.id and b.batch_id = m.batch_id and b.location_id = m.location_id loop
      continue when r.d = 0;
      update ph.stock_moves m set qty_units = m.qty_units + r.d
       where m.id = (select x.id from ph.stock_moves x where x.item_id = new.id and x.batch_id = r.batch_id and x.location_id = r.location_id
                     order by (x.doc_type in ('sale', 'sale_return')), x.id desc limit 1);
    end loop;
  exception when check_violation then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة: فيه حركات قديمة بأجزاء مابتتقسمش على العدد الجديد';
  end;

  update ph.item_parts_changes set done_at = now() where id = v_log;
  return null;
end $$;
