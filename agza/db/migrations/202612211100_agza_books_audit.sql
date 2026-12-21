-- 202612211100_agza_books_audit — أجزا (2026-12-21): إصلاحات مراجعة الكود في الدفتر (المشتريات والمخزون والصلاحيات).
-- المطلوب والسبب:
--   1) قانون التكلفة (آخر شرا بتاريخ يوم البيع أو قبله): فاتورة جديدة بتاريخ النهارده أو قبله كانت بتحط نقطة تكلفتها، والبيع اللي
--      اتسجل قبل ما تتكتب بيفضل على التكلفة القديمة. «تعديل الفاتورة» وحذفها بيحسبوه تاني، والحفظ الجديد لأ. وأمر التصنيع بتاريخ
--      النهارده كان فيه نفس النقص. دلوقتي الاتنين بينادوا ph.recost_sales.
--   2) «الوحدات بالعبوة» في كارت الصنف اتغيّرت والصنف عليه رصيد: كل الكميات متخزنة بالوحدة الصغيرة، فـ 5 علب بقت 5 شرايط والتكلفة
--      اتضربت. (الصنف الجديد بينزل بوحدة واحدة وبيتقسم بعدين، فده هيحصل لأي صنف جديد). دلوقتي الدفتر بيحوّل كميات الصنف وأسعار وحدته كلها
--      في نفس العملية: عدد العلب والقيمة والربح والمرتجع من فاتورة قديمة زي ما هم. الدفاتر المقفولة بتسمح بالتحويل ده بس، في العملية
--      اللي بتحوّل، وبسطر في ph.item_parts_changes مابيتكتبش غير من التريجر نفسه. وفيه علبة مفتوحة = نفس رفض الشاشة وفارما فلاي.
--   3) مرتجع المشتريات: الكمية بالعلبة برقمين بعد العلامة، فشريط من علبة 3 (0.33) كان بيطلّع 0.99 ويسيب 0.01 شريط في الرصيد للأبد.
--      دلوقتي 0.33 و0.67 و0.07 (من 14) = الأجزاء الصحيحة اللي بيقصدوها. و«بالقيمة» (كود 1) متعلّم في عرض الفاتورة المحفوظة
--      ("stockless")، عشان «إجمالى سعر الجمهور» يطلع زي شاشة الإدخال.
--   4) ph.open_shift وph.close_shift القديمتين: مفيش شاشة بتناديهم («تسليم الوردية» بقت ph.cash_handover)، وكان أي كاشير يقدر يكتب
--      بيهم فرق في الدرج. وph.store_catalog وph.store_place_order: الموقع على سيرفر تاني، وكانوا مفتوحين من غير دخول. الأربعة اتقفلوا.
--   5) حاجات مابيناديهاش حد اتشالت: ph.post_adjustment (بقت ph.save_stock_adjust)، ph.v_slow_movers، ph.my_open_shift.
-- الرجوع: ph.save_purchase من 202612109900، ph.save_manufacture من 202612111100، ph.forbid_change وph.forbid_posted_lines من 202612181500؛
--   drop trigger items_rescale_parts on ph.items; drop function ph.items_rescale_parts(), ph.item_rescaling(), ph.recost_sales(bigint[], date);
--   drop table ph.item_parts_changes; grant execute on function ph.open_shift(smallint, numeric), ph.close_shift(bigint, numeric) to authenticated;
--   grant execute on function ph.store_catalog(text, integer), ph.store_place_order(jsonb) to anon, authenticated;
--   ph.save_purchase_return وph.edit_purchase_return من 202612170200، ph.purchase_view من 202612109900، drop function ph.part_units(numeric, integer)؛
--   واللي في (5) من 04-stock وph.v_slow_movers من 09-reports وph.my_open_shift من 202611130900.

-- -----------------------------------------------------------------------------------------------------
-- 1) قانون التكلفة بعد فاتورة جديدة
create function ph.recost_sales(p_items bigint[], p_from date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_items bigint[];
begin
  if p_from is null or coalesce(cardinality(p_items), 0) = 0 then return; end if;
  -- الصنف pass_through (كود 1): تكلفة بيعه سعره (ph.sale_line_law_cost)، مش من الفاتورة
  v_items := array(select distinct u.id from unnest(p_items) as u(id) join ph.items i on i.id = u.id where not i.pass_through);
  delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
   where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= p_from;
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select sl.id, x.unit_cost
  from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
  cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                      order by c.day desc, c.id desc limit 1) x
  where sl.item_id = any (v_items) and s.business_day >= p_from;
  delete from ph.sales_day_cost where business_day >= p_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
end $$;
comment on function ph.recost_sales(bigint[], date) is 'قانون التكلفة: تكلفة بيع الأصناف دي من اليوم ده تتحسب تاني من نقط التكلفة';
revoke all on function ph.recost_sales(bigint[], date) from public, anon, authenticated;

-- نفس 202612109900 + البيع اللي قبل الفاتورة في نفس اليوم (أو من تاريخها)
create or replace function ph.save_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v    jsonb;
  v_id bigint;
  v_from  date;
  v_items bigint[];
begin
  v := ph.save_purchase_core(ph.purchase_line_costs(p));
  v_id := (v ->> 'purchase_id')::bigint;
  if coalesce((v ->> 'repeat')::boolean, false) then   -- نفس الفاتورة اتبعتت قبل كده: اتكتب ساعتها
    return v || coalesce((select jsonb_build_object('vat_total', pv.vat_total, 'one_pct_value', pv.one_pct_value)
                          from ph.purchase_vat pv where pv.invoice_id = v_id), '{}'::jsonb)
             || coalesce((select jsonb_build_object('ref2', x.ref2, 'extra_discount', x.extra_discount, 'extra_charge', x.extra_charge, 'cost_mode', x.cost_mode)
                          from ph.purchase_extras x where x.invoice_id = v_id), '{}'::jsonb);
  end if;
  -- قانون التكلفة: البيع اللي اتسجل من يوم الفاتورة لحد دلوقتي (قبل ما تتكتب) بياخد تكلفتها. زي ما «تعديل الفاتورة» بيعمل بالظبط
  select min(c.day), array_agg(distinct c.item_id) into v_from, v_items from ph.item_cost_points c where c.purchase_id = v_id;
  perform ph.recost_sales(v_items, v_from);
  return v || ph.write_purchase_vat(v_id, p, null) || ph.write_purchase_extras(v_id, p, null);
end $$;

-- نفس 202612111100، وأمر التصنيع بتاريخ النهارده بيحسب بيع النهارده تاني
create or replace function ph.save_manufacture(p jsonb) returns jsonb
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
  perform ph.recost_sales(v_items, v_from);   -- وأمر النهارده كمان: الصنف ممكن يكون اتباع الصبح قبله

  update ph.manufacture_orders x set total_cost = round(v_sum, 2) where x.id = o.id returning * into o;
  return jsonb_build_object('id', o.id, 'no', o.no, 'total_cost', o.total_cost, 'lines', v_n, 'edited', v_id is not null, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 2) تغيير «الوحدات بالعبوة»
create table ph.item_parts_changes (
  id        bigint generated always as identity primary key,
  item_id   bigint not null references ph.items (id) deferrable initially immediate,   -- «تغيير كود الصنف» بينقله زي أي جدول
  old_parts integer not null,
  new_parts integer not null,
  at        timestamptz not null default now(),
  by_user   uuid default auth.uid(),
  xact      bigint not null default txid_current(),   -- العملية اللي بتحوّل: القفل بيتفتح ليها بس
  done_at   timestamptz                               -- خلص التحويل: القفل اتقفل تاني
);
comment on table ph.item_parts_changes is 'تغيير «الوحدات بالعبوة»: مين غيّر إيه وإمتى. مابيتكتبش غير من التريجر items_rescale_parts';
create index on ph.item_parts_changes (item_id);
create index item_parts_changes_open on ph.item_parts_changes (xact) where done_at is null;
alter table ph.item_parts_changes enable row level security;
revoke all on ph.item_parts_changes from public, anon, authenticated;
revoke all on sequence ph.item_parts_changes_id_seq from public, anon, authenticated;

create function ph.item_rescaling() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ph.item_parts_changes c where c.xact = txid_current() and c.done_at is null)
$$;
revoke all on function ph.item_rescaling() from public, anon;
grant execute on function ph.item_rescaling() to authenticated;   -- التريجرات بتناديها بصلاحية اللي بيعدّل

-- الدفاتر: زي 202612181500، وزيادة تحويل الوحدات بس
create or replace function ph.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and ph.item_recode_allows(tg_relid::regclass, to_jsonb(old), to_jsonb(new)) then return new; end if;
  if tg_op = 'UPDATE' and ph.item_rescaling() then return new; end if;
  raise exception 'الدفتر % مابيتعدلش ولا بيتمسح: اعمل مستند عكسي (مرتجع أو تسوية)', tg_table_name using errcode = '55000';
end $$;

create or replace function ph.forbid_posted_lines() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_id     bigint := (to_jsonb(coalesce(new, old)) ->> tg_argv[1])::bigint;
  v_status text;
begin
  if ph.importing() then return coalesce(new, old); end if;   -- النقل بيكتب المستند مرحّل من الأول
  if (tg_argv[0] = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = v_id::text)
     or (tg_argv[0] = 'purchase_returns' and current_setting('ph.editing_return', true) = v_id::text) then
    return coalesce(new, old);                                 -- «تعديل» / «حذف» للمستند ده بس
  end if;
  if tg_op = 'UPDATE' and ph.item_recode_allows(tg_relid::regclass, to_jsonb(old), to_jsonb(new)) then return new; end if;
  if tg_op = 'UPDATE' and ph.item_rescaling() then return new; end if;
  execute format('select status from ph.%I where id = $1', tg_argv[0]) into v_status using v_id;
  if v_status in ('posted', 'deleted') then
    raise exception 'سطور مستند مرحّل مابتتعدلش (%)', tg_table_name using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

create function ph.items_rescale_parts() returns trigger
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
    for r in select b.location_id, b.batch_id, b.qty_units - coalesce((select sum(m.qty_units) from ph.stock_moves m
                      where m.item_id = new.id and m.batch_id = b.batch_id and m.location_id = b.location_id), 0) as d
             from ph.stock_balances b where b.item_id = new.id loop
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
revoke all on function ph.items_rescale_parts() from public, anon, authenticated;
create trigger items_rescale_parts after update of pack_parts on ph.items for each row
  when (old.pack_parts is distinct from new.pack_parts) execute function ph.items_rescale_parts();

-- -----------------------------------------------------------------------------------------------------
-- 3) مرتجع المشتريات بالأجزاء
create function ph.part_units(p_packs numeric, p_parts integer) returns numeric
language sql immutable set search_path = '' as $$
  -- رقمين بعد العلامة = أقرب جزء صحيح لو الفرق من التقريب بس (نص قرش العلبة × أجزائها)
  select case when p_parts > 1 and abs(p_packs * p_parts - round(p_packs * p_parts)) <= p_parts * 0.005 then round(p_packs * p_parts) else p_packs * p_parts end
$$;
comment on function ph.part_units(numeric, integer) is 'كمية بالعلبة (رقمين بعد العلامة) بالأجزاء: 0.33 من علبة 3 = جزء واحد مش 0.99';
revoke all on function ph.part_units(numeric, integer) from public, anon, authenticated;

-- نفس 202612170200 + ph.part_units
create or replace function ph.save_purchase_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_ret   ph.purchase_returns;
  v_sup   ph.suppliers;
  v_loc   ph.locations;
  v_doc   text := nullif(btrim(coalesce(p ->> 'credit_note_no', '')), '');
  v_date  date := coalesce((p ->> 'return_date')::date, ph.business_day());
  l       jsonb;
  it      ph.items;
  bt      ph.batches;
  v_nb    bigint;
  r       record;
  v_packs numeric;
  v_bonus numeric;
  v_d1    numeric;
  v_d2    numeric;
  v_price numeric;
  v_value numeric;
  v_acc   jsonb := '{}';
  v_key   text[];
  v_have  numeric;
  v_exp   boolean := true;
  v_sum   numeric := 0;
  v_net   numeric;
  v_no    text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.purchase_returns where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'repeat', true);
  end if;

  select * into v_sup from ph.suppliers where id = (p ->> 'supplier_id')::integer;
  if not found then raise exception 'اختار المورد'; end if;
  if (p ->> 'location_id') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
  end if;
  if v_loc.id is null then raise exception 'اختار المخزن'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم الاشعار طويل: أقصاه 60 حرف'; end if;
  if v_date > current_date then raise exception 'تاريخ الاشعار (%) بعد النهارده', v_date; end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;

  -- السطور: نفس الصلاحية في أكتر من سطر بتتجمع (المرتجع في الدفتر سطر لكل تشغيلة)
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if (it.pass_through or not it.track_stock) and (l ->> 'batch_id') is null then
      -- «بالقيمة» (2026-12-17): مالوش صلاحية ولا رصيد؛ السطر على تشغيلة الصنف «من غير مخزون» (ph.no_stock_batch) وقيمته بس.
      -- (سطره القديم اللي على تشغيلة بجد بيفضل زي الأول)
      v_nb := ph.no_stock_batch(it.id);
      select * into bt from ph.batches where id = v_nb;
    else
      select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
      if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
    end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 or v_packs <> round(v_packs, 2) then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;
    v_price := coalesce(nullif((l ->> 'price')::numeric, 0), it.public_price);
    if v_price is null or v_price < 0 then raise exception '% مالوش سعر بيع', it.name_en; end if;
    v_value := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    v_key := array[bt.id::text];
    v_acc := jsonb_set(v_acc, v_key, jsonb_build_object(
      'q', coalesce((v_acc #>> (v_key || 'q'::text))::numeric, 0) + ph.part_units(v_packs + v_bonus, it.pack_parts),
      'v', coalesce((v_acc #>> (v_key || 'v'::text))::numeric, 0) + v_value,
      'name', it.name_en, 'parts', it.pack_parts, 'x', bt.expiry, 'free', (it.pass_through or not it.track_stock) and bt.source = 'unbatched'));
    v_sum := v_sum + v_value;
  end loop;

  -- مايرجعش أكتر من الموجود في الصلاحية دي في المخزن ده
  for r in select e.key::bigint as batch_id, (e.value ->> 'q')::numeric as q, e.value ->> 'name' as name,
                  (e.value ->> 'parts')::numeric as parts, (e.value ->> 'x')::date as x,
                  coalesce((e.value ->> 'free')::boolean, false) as free
           from jsonb_each(v_acc) e loop
    select coalesce(max(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = v_loc.id;
    if r.q > v_have and not r.free then   -- «بالقيمة»: مالوش رصيد يتقاس عليه
      raise exception 'المرتجع من % (صلاحية %) أكتر من الموجود في %: الموجود % علبة', r.name,
        coalesce(to_char(r.x, 'MM/YYYY'), 'من غير'), v_loc.name, round(v_have / greatest(r.parts, 1), 2);
    end if;
    if r.x is null or r.x >= current_date then v_exp := false; end if;
  end loop;

  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum);
  if v_net < 0 then raise exception 'إجمالي المرتجع بالسالب'; end if;
  insert into ph.purchase_returns (supplier_id, location_id, reason, credit_note_no, source, client_uuid, return_date, header_adjust)
  values (v_sup.id, v_loc.id, case when v_exp then 'expiry' else 'other' end, v_doc, 'ph', v_uuid, v_date, v_net - v_sum)
  returning * into v_ret;
  insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
  select v_ret.id, e.key::bigint, (e.value ->> 'q')::numeric, (e.value ->> 'v')::numeric from jsonb_each(v_acc) e;
  v_no := ph.book_purchase_return(v_ret.id);
  return jsonb_build_object('return_id', v_ret.id, 'no', v_no, 'total', v_net, 'lines_total', v_sum, 'repeat', false);
end $$;

create or replace function ph.edit_purchase_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      bigint := (p ->> 'return_id')::bigint;
  v_uuid    uuid := (p ->> 'client_uuid')::uuid;
  v_doc     text := nullif(btrim(coalesce(p ->> 'credit_note_no', '')), '');
  x         ph.purchase_returns;
  e         ph.purchase_return_edits;
  v_sup     ph.suppliers;
  v_loc     ph.locations;
  l         jsonb;
  it        ph.items;
  bt        ph.batches;
  r         record;
  v_block   text;
  v_settled boolean;
  v_before  jsonb;
  v_date    date;
  v_day     date;
  v_lday    date;
  v_packs   numeric;
  v_bonus   numeric;
  v_d1      numeric;
  v_d2      numeric;
  v_price   numeric;
  v_value   numeric;
  v_acc     jsonb := '{}';
  v_key     text[];
  v_have    numeric;
  v_exp     boolean := true;
  v_sum     numeric := 0;
  v_net     numeric;
  v_changes jsonb := '[]'::jsonb;
  v_lines   boolean := false;
  v_nb      bigint;
  v_s1      numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into e from ph.purchase_return_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('return_id', e.return_id, 'no', (select y.no from ph.purchase_returns y where y.id = e.return_id),
                              'total', e.new_total, 'old_total', e.old_total, 'changes', jsonb_array_length(e.changes), 'repeat', true);
  end if;

  select * into x from ph.purchase_returns where id = v_id for update;
  v_block := ph.purchase_return_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  v_before := ph.purchase_return_edit_load(v_id);
  v_settled := exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = v_id);
  select coalesce(min(m.business_day), ph.business_day(x.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = v_id;
  select * into v_loc from ph.locations where id = x.location_id;

  -- الرأس
  select * into v_sup from ph.suppliers where id = coalesce((p ->> 'supplier_id')::integer, x.supplier_id);
  if not found then raise exception 'اختار المورد'; end if;
  if v_sup.id <> x.supplier_id then
    if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
    if v_settled then raise exception 'الاشعار ده اتقفل في «سداد»: موردُه مايتغيرش'; end if;
  end if;
  if char_length(v_doc) > 60 then raise exception 'رقم الاشعار طويل: أقصاه 60 حرف'; end if;
  v_date := coalesce((p ->> 'return_date')::date, x.return_date, v_day);
  if v_date > current_date then raise exception 'تاريخ الاشعار (%) بعد النهارده', v_date; end if;
  if (p ->> 'location_id') is not null and (p ->> 'location_id')::smallint is distinct from x.location_id then
    raise exception 'مخزن الاشعار مايتغيرش في التعديل: امسح الاشعار واعمله من المخزن الصح';
  end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي: لو عايز تلغيه كله استعمل «حذف الاشعار»'; end if;

  -- السطور: نفس الصلاحية في أكتر من سطر بتتجمع (زي الحفظ)
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if (it.pass_through or not it.track_stock) and (l ->> 'batch_id') is null then
      -- «بالقيمة» (2026-12-17): مالوش صلاحية ولا رصيد؛ السطر على تشغيلة الصنف «من غير مخزون» (ph.no_stock_batch) وقيمته بس.
      -- (سطره القديم اللي على تشغيلة بجد بيفضل زي الأول)
      v_nb := ph.no_stock_batch(it.id);
      select * into bt from ph.batches where id = v_nb;
    else
      select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
      if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
    end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 or v_packs <> round(v_packs, 2) then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;
    v_price := coalesce(nullif((l ->> 'price')::numeric, 0), it.public_price);
    if v_price is null or v_price < 0 then raise exception '% مالوش سعر بيع', it.name_en; end if;
    v_value := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    v_key := array[bt.id::text];
    v_acc := jsonb_set(v_acc, v_key, jsonb_build_object(
      'q', coalesce((v_acc #>> (v_key || 'q'::text))::numeric, 0) + ph.part_units(v_packs + v_bonus, it.pack_parts),
      'v', coalesce((v_acc #>> (v_key || 'v'::text))::numeric, 0) + v_value,
      'item', it.id, 'name', it.name_en, 'parts', it.pack_parts, 'x', bt.expiry, 'cost', bt.unit_cost));
    v_sum := v_sum + v_value;
  end loop;

  perform set_config('ph.editing_return', v_id::text, true);

  -- كل صلاحية: القديم والجديد. الزيادة بتطلع من المخزون (لو موجودة)، والنقص بيرجع، بيوم حركة الاشعار الأصلية
  for r in
    select coalesce(n.batch_id, o.batch_id) as batch_id, coalesce(o.q, 0) as q0, coalesce(n.q, 0) as q1, o.v as v0, n.v as v1,
           coalesce(n.item, b.item_id) as item_id, coalesce(n.name, i.name_en) as name, coalesce(n.parts, i.pack_parts) as parts,
           b.expiry as x, b.unit_cost as cost, (i.pass_through or not i.track_stock) and b.source = 'unbatched' as free,
           coalesce((select -sum(m.qty_units) from ph.stock_moves m
                     where m.doc_type = 'purchase_return' and m.doc_id = v_id and m.batch_id = b.id), 0) as m0
    from (select e2.key::bigint as batch_id, (e2.value ->> 'q')::numeric as q, (e2.value ->> 'v')::numeric as v,
                 (e2.value ->> 'item')::bigint as item, e2.value ->> 'name' as name, (e2.value ->> 'parts')::numeric as parts
          from jsonb_each(v_acc) e2) n
    full join (select rl.batch_id, rl.qty_units as q, coalesce(rl.value, 0) as v from ph.purchase_return_lines rl where rl.return_id = v_id) o
      on o.batch_id = n.batch_id
    join ph.batches b on b.id = coalesce(n.batch_id, o.batch_id)
    join ph.items i on i.id = b.item_id
  loop
    -- المخزون بالفرق عن اللي طلع فعلاً بالاشعار ده من التشغيلة دي (m0)؛ والسطر «بالقيمة» (2026-12-17) مابيطلّعش حاجة
    v_s1 := case when r.free and r.m0 = 0 then 0 else r.q1 end;
    if v_s1 > r.m0 then
      select coalesce(sum(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = x.location_id;
      if v_s1 - r.m0 > v_have then
        raise exception 'المرتجع من % (صلاحية %) أكتر من الموجود في %: الموجود % علبة', r.name,
          coalesce(to_char(r.x, 'MM/YYYY'), 'من غير'), v_loc.name, trim_scale(round((v_have + r.m0) / greatest(r.parts, 1), 2));
      end if;
    end if;
    if v_s1 <> r.m0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, r.item_id, r.batch_id, x.location_id, r.m0 - v_s1, r.cost, 'purchase_return', v_id);
    end if;
    if r.q1 > 0 and (r.x is null or r.x >= current_date) then v_exp := false; end if;
    if r.q0 = 0 then
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x, 'after', jsonb_build_object('units', r.q1, 'value', r.v1));
      v_lines := true;
    elsif r.q1 = 0 then
      v_changes := v_changes || jsonb_build_object('kind', 'delete', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x, 'before', jsonb_build_object('units', r.q0, 'value', r.v0));
      v_lines := true;
    elsif r.q1 <> r.q0 or r.v1 <> r.v0 then
      v_changes := v_changes || jsonb_build_object('kind', 'edit', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x,
        'before', jsonb_build_object('units', r.q0, 'value', r.v0), 'after', jsonb_build_object('units', r.q1, 'value', r.v1));
      v_lines := true;
    end if;
  end loop;
  if v_lines then
    delete from ph.purchase_return_lines where return_id = v_id;
    insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
    select v_id, e2.key::bigint, (e2.value ->> 'q')::numeric, (e2.value ->> 'v')::numeric from jsonb_each(v_acc) e2;
  end if;

  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum + x.header_adjust);
  if v_net < 0 then raise exception 'إجمالي المرتجع بالسالب'; end if;
  if v_doc is distinct from x.credit_note_no then
    v_changes := v_changes || jsonb_build_object('kind', 'doc', 'before', x.credit_note_no, 'after', v_doc);
  end if;
  if v_date is distinct from x.return_date then
    v_changes := v_changes || jsonb_build_object('kind', 'date', 'before', x.return_date, 'after', v_date);
  end if;
  if v_sup.id <> x.supplier_id then
    v_changes := v_changes || jsonb_build_object('kind', 'supplier', 'before', (select s.name from ph.suppliers s where s.id = x.supplier_id), 'after', v_sup.name);
  end if;
  if v_net <> x.total then
    v_changes := v_changes || jsonb_build_object('kind', 'total', 'before', x.total, 'after', v_net);
  end if;
  if jsonb_array_length(v_changes) = 0 then
    perform set_config('ph.editing_return', '', true);
    return jsonb_build_object('return_id', v_id, 'no', x.no, 'total', x.total, 'old_total', x.total, 'changes', 0, 'unchanged', true, 'repeat', false);
  end if;

  update ph.purchase_returns
     set supplier_id = v_sup.id, credit_note_no = v_doc, return_date = v_date, header_adjust = v_net - v_sum, total = v_net,
         reason = case when v_lines then (case when v_exp then 'expiry' else 'other' end) else reason end
   where id = v_id;

  -- حساب المورد: الاشعار بيقلّل اللي علينا، فالفرق بالسالب (والمورد اللي اتغيّر: بيطلع من حساب الأول ويدخل حساب الجديد)
  if v_sup.id <> x.supplier_id then
    if x.total <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', x.supplier_id, x.total, 'purchase_return', v_id, 'تعديل مرتجع مشتريات: المورد اتغيّر');
    end if;
    if v_net <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_sup.id, -v_net, 'purchase_return', v_id, 'تعديل مرتجع مشتريات');
    end if;
  elsif v_net <> x.total then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_sup.id, x.total - v_net, 'purchase_return', v_id, 'تعديل مرتجع مشتريات');
  end if;

  insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, x.total, v_net, v_changes, v_before);
  perform set_config('ph.editing_return', '', true);
  return jsonb_build_object('return_id', v_id, 'no', x.no, 'code', v_doc, 'total', v_net, 'old_total', x.total,
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'repeat', false);
end $$;

-- نفس 202612109900 + "stockless"
create or replace function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v    jsonb := ph.purchase_view_core(p_kind, p_id);
  v_pv ph.purchase_vat;
  x    ph.purchase_extras;
begin
  if v is null or p_kind <> 'purchase' then return v; end if;
  select * into v_pv from ph.purchase_vat pv where pv.invoice_id = p_id;
  select * into x from ph.purchase_extras e where e.invoice_id = p_id;
  return v || jsonb_build_object(
    'vat_total', coalesce(v_pv.vat_total, 0), 'one_pct_value', coalesce(v_pv.one_pct_value, 0),
    'total_taxless', (v ->> 'total')::numeric - coalesce(v_pv.vat_total, 0) + coalesce(v_pv.one_pct_value, 0),
    'ref2', x.ref2, 'extra_discount', coalesce(x.extra_discount, 0), 'extra_charge', coalesce(x.extra_charge, 0),
    'cost_mode', coalesce(x.cost_mode, false),
    'lines', coalesce((
      select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'patch', pp.patch_no, 'parts', greatest(it.pack_parts, 1), 'unit_name', it.unit_name,
                                              'stockless', coalesce(it.pass_through or not it.track_stock, false))
                           || ph.packs_split(k.packs, greatest(it.pack_parts, 1)) order by t.o)
      from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
      left join (select l.id, l.packs, row_number() over (order by l.id) as o from ph.purchase_invoice_lines l where l.invoice_id = p_id) k on k.o = t.o
      left join ph.items it on it.id = (t.x ->> 'code')::bigint
      left join ph.purchase_line_vat lv on lv.line_id = k.id
      left join ph.purchase_line_patch pp on pp.line_id = k.id), '[]'::jsonb));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 4) صلاحيات مابقاش ليها لازمة
revoke execute on function ph.open_shift(smallint, numeric), ph.close_shift(bigint, numeric) from public, anon, authenticated;
revoke execute on function ph.store_catalog(text, integer), ph.store_place_order(jsonb) from public, anon, authenticated;

-- 5) حاجات مابيناديهاش حد
drop function ph.post_adjustment(jsonb);
drop function ph.my_open_shift();
drop view ph.v_slow_movers;
