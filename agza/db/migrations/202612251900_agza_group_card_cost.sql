-- 202612251900_agza_group_card_cost — أجزا (2026-12-25): كارت المجموعة تكلفته مكوناته، مرة واحدة.
-- السبب: كارت له مكونات («بالقرص»، عرض، مجموعة) بيعه بيطلّع المكونات على سطور بتكلفتها. ولو الكارت نفسه كان بيتشرى بفاتورة زمان
--   (قبل ما يبقى له مكونات)، سطره كان بياخد كمان تكلفة آخر شرا بتاعته: التكلفة بتتحسب مرتين والربح يطلع أقل من الحقيقي.
--   ظهرت في إعادة عمليات فارما فلاي من الصفر على دفتر فاضي. والسيستم بيحسبها صح من الأول (Hub\day\BUILD_DAY.ps1).
--   1) علامة ثابتة وقت البيع: ph.group_sale_lines = سطر كارت نزلت معاه مكوناته، وph.group_return_lines = سطر مكوّن في مرتجع والكارت بتاعه.
--      العلامة مش من مكونات الكارت النهارده، فتغيير المكونات أو شيلها بعدين مابيغيّرش اللي اتباع. واللي اتباع قبل ما يبقى له مكونات مالوش علامة.
--   2) حارس على ph.sale_line_costs: السطر المعلّم تكلفته صفر، مهما كان اللي بيكتبها (بيع، أو إعادة حساب بعد تعديل أو مسح فاتورة شرا).
--   3) المرتجع: الكارت اللي رجع بمكوناته تكلفته عليهم، في كل تقرير فيه تكلفة. والمرتجع من فاتورة بيرجّع اللي البيعة اتكلفته بالظبط
--      (سطر اتباع من غير تكلفة كان بيرجع بتكلفة تشغيلته).
--   4) «ارباح الفاتورة» و«أقل نسبة ربح» وقت البيع: تكلفة الكارت = مجموع تكلفة مكوناته. و«حساب الارباح في كارت الصنف»: طريقة الكارت
--      بتتحسب على الكارت كله ومكوناته معاه بصفر، والكارت اللي مالوش طريقة على تكلفة مكوناته.
--   5) تقرير الضريبة: ضريبة مشتريات الكارت = ضريبة مكوناته.
--   6) المنقول من فارما فلاي (مالوش ربط) بيتعلّم مرة واحدة: سطر سعره صفر لصنف من مكونات الكارت في نفس التذكرة. وكل نقل جديد كمان.
--      اللي فات بيتعلّم في الملف اللي بعده (202612251910): الحارس شغال الأول، والبيع مابيستناش.
--   7) تغيير عدد وحدات الكارت نفسه: كمية المكوّن لوحدة الكارت بتتقسم زي سعره (كانت بتفضل زي ما هي، فالبيعة تخصم أضعاف)، والكمية بقت بـ8 كسور.
--      وتغيير عدد أجزاء علبة المكوّن: الأجزاء بتفضل بعددها زي فارما فلاي (كارت «بالقرص» بيفضل ياخد قرص واحد).
--   8) البيع اليومي: يوم فيه مرتجع ومفيهوش ولا بيعة كان بيقع من التقرير.
-- الرجوع: drop trigger sale_lines_group_mark on ph.sale_lines; drop trigger sale_return_lines_group_mark on ph.sale_return_lines;
--   drop trigger sale_line_costs_group on ph.sale_line_costs; والـview والدوال بـ«create or replace» من 202612070300 و202612110400 و202612200100
--   و202612240100 و202612250200 و202612070900 (ph.import_sale_rules) و202612250200 (ph.items_rescale_parts)؛ وبعدها
--   select ph.recost_sales(array(select distinct l.item_id from ph.group_sale_lines g join ph.sale_lines l on l.id = g.sale_line_id), '2000-01-01');
--   وdelete from ph.item_parts_exact where col = 'item_contents.qty_units'؛ وdrop للجدولين وباقي الدوال الجديدة. («حساب الارباح في كارت الصنف» لسطور المكونات اللي اتباعت بعدها مابيرجعش.)

create table ph.group_sale_lines (
  sale_line_id bigint primary key references ph.sale_lines (id)
);
comment on table ph.group_sale_lines is 'سطر بيع كارت نزلت معاه مكوناته: تكلفته عليهم، وتكلفته هو صفر (ph.sale_line_costs)';
create table ph.group_return_lines (
  card_line_id bigint not null references ph.sale_return_lines (id),   -- سطر الكارت اللي رجع
  line_id      bigint not null references ph.sale_return_lines (id),   -- سطر المكوّن
  primary key (card_line_id, line_id)
);
create index group_return_lines_line on ph.group_return_lines (line_id);
comment on table ph.group_return_lines is 'سطر مكوّن رجع مع كارته: تكلفة المرتجع على المكونات، والكارت صفر';
alter table ph.group_sale_lines enable row level security;
alter table ph.group_return_lines enable row level security;
create policy staff_read on ph.group_sale_lines for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.group_return_lines for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.group_sale_lines, ph.group_return_lines from public, anon, authenticated;
grant select on ph.group_sale_lines, ph.group_return_lines to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 1) العلامات: أول ما سطر المكوّن ينزل
-- كارت اتباع من كذا صلاحية (كذا سطر) ومكوناته مربوطة بأولهم: كلهم معلّمين
create function ph.sale_group_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into ph.group_sale_lines (sale_line_id)
  select k.id from ph.sale_lines p join ph.sale_lines k on k.sale_id = p.sale_id and k.item_id = p.item_id and k.content_of is null
  where p.id = new.content_of
  on conflict do nothing;
  if found then
    update ph.sale_line_costs c set law_cost = 0 from ph.sale_lines p join ph.sale_lines k on k.sale_id = p.sale_id and k.item_id = p.item_id and k.content_of is null
     where p.id = new.content_of and c.sale_line_id = k.id and c.law_cost <> 0;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select k.id, 0 from ph.sale_lines p join ph.sale_lines k on k.sale_id = p.sale_id and k.item_id = p.item_id and k.content_of is null
    where p.id = new.content_of and not exists (select 1 from ph.sale_line_costs c where c.sale_line_id = k.id);
  end if;
  return null;
end $$;
create trigger sale_lines_group_mark after insert on ph.sale_lines for each row when (new.content_of is not null) execute function ph.sale_group_mark();

-- المرتجع: من فاتورة = المكوّن مربوط بسطر الكارت في البيعة؛ ومن غير فاتورة = المكونات بتتكتب ورا الكارت على طول بقيمة صفر (ph.post_sale_return)
create function ph.return_group_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_card bigint;
begin
  if new.sale_line_id is not null then
    select r.id into v_card from ph.sale_lines k join ph.sale_return_lines r on r.return_id = new.return_id and r.sale_line_id = k.content_of
    where k.id = new.sale_line_id and k.content_of is not null order by r.id desc limit 1;
  elsif new.value = 0 and exists (select 1 from ph.item_contents ic where ic.item_id = new.item_id) then
    -- آخر سطر مش مكوّن قبله: لو كارت، والصنف ده من مكوناته، ولسه مانزلش معاه
    select r.id into v_card from (select x.id, x.item_id from ph.sale_return_lines x
                                  where x.return_id = new.return_id and x.id < new.id and not exists (select 1 from ph.group_return_lines g where g.line_id = x.id)
                                  order by x.id desc limit 1) r
    where exists (select 1 from ph.item_contents ic where ic.master_item_id = r.item_id and ic.item_id = new.item_id and ic.item_id <> r.item_id)
      and not exists (select 1 from ph.group_return_lines g join ph.sale_return_lines y on y.id = g.line_id where g.card_line_id = r.id and y.item_id = new.item_id);
  end if;
  if v_card is not null then insert into ph.group_return_lines (card_line_id, line_id) values (v_card, new.id) on conflict do nothing; end if;
  return null;
end $$;
create trigger sale_return_lines_group_mark after insert on ph.sale_return_lines for each row execute function ph.return_group_mark();

-- 2) الحارس: السطر المعلّم تكلفته صفر. وصفّه مابيتمسحش (إعادة الحساب بتمسح وتكتب من جديد: لو مالوش شرا كان هيرجع لتكلفة تشغيلته)
create function ph.sale_cost_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from ph.group_sale_lines g where g.sale_line_id = case when tg_op = 'DELETE' then old.sale_line_id else new.sale_line_id end) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then return null; end if;
  if tg_op = 'INSERT' and exists (select 1 from ph.sale_line_costs c where c.sale_line_id = new.sale_line_id) then return null; end if;
  new.law_cost := 0;
  return new;
end $$;
create trigger sale_line_costs_group before insert or update or delete on ph.sale_line_costs for each row execute function ph.sale_cost_group();

-- -----------------------------------------------------------------------------------------------------
-- كمية المكوّن لوحدة من الكارت بـ8 كسور (كانت 4: مكوّن واحد لكارت 30 وحدة = 0.0333، فبيع 10 كروت كان بيسيب 0.01 في الرصيد)
alter table ph.item_contents alter column qty_units type numeric(16,8);
-- علبة المكوّن اتغيّر عدد أجزائها: العلب الكاملة بتفضل علب، والأجزاء بتفضل بعددها، زي فارما فلاي (بيكتب «عبوات» و«أجزاء» لوحدهم).
-- كارت «بالقرص» بياخد قرص واحد: العلبة كانت متسجّلة 2 وبقت 20، يفضل ياخد واحد (كان بيبقى 10 = نص علبة برضه).
-- وعلبة من غير أجزاء (1) مافيهاش «جزء»: الكمية بتفضل نفس نصيبها من العلبة، وبترجع زي ما كانت لما الأجزاء ترجع
create function ph.recipe_boxes(p_boxes numeric, p_old numeric, p_new numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when p_old <= 1 or p_new <= 1 or p_old = p_new then p_boxes
              else floor(round(p_boxes * p_old, 8) / p_old) + mod(round(p_boxes * p_old, 8), p_old) / p_new end
$$;
-- تغيير وحدات الكارت أو المكوّن. اللي بيتحفظ من غير تقريب: علب المكوّن في علبة الكارت (معنى واحد للناحيتين)
-- الكمية = علب المكوّن × وحدات علبته ÷ وحدات علبة الكارت
create function ph.content_qty_rescale(p_k text, p_qty numeric, p_part_old numeric, p_card_old numeric, p_part_new numeric, p_card_new numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_exact numeric; v_new numeric;
begin
  -- المحفوظ من غير تقريب لازم يكون بتاع الكمية دي بالتقسيم ده (بفرق تقريب 4 كسور القديم): كارت اتشالت مكوناته ورجعت كان بياخد القديم
  select x.exact into v_exact from ph.item_parts_exact x where x.col = 'item_contents.qty_units' and x.k = p_k and x.written = p_qty
     and abs(x.exact * p_part_old / p_card_old - p_qty) <= 0.00005;
  if v_exact is null then
    -- وحدات المكوّن في علبة الكارت: الفرق اللي سببه تقريب الـ8 كسور بس بيتشال (0.03333333 لكارت 30 = 1، مش 0.9999999)
    v_new := p_qty * p_card_old;
    if abs(v_new - round(v_new, 4)) <= p_card_old * 0.000000005 then v_new := round(v_new, 4); end if;
    v_exact := v_new / p_part_old;
  end if;
  -- «عبوات» و«أجزاء» لعلبة الكارت كلها، زي ما فارما فلاي بيكتبهم (الكارت المتقسّم كمان). كارت 10 وحدات كل وحدة بتاخد قرص من علبة 2 = 5 علب:
  -- الكمية لوحدها مابتقولش هي 5 علب ولا 10 أقراص، فبتفضل 5 علب، وشاشة الصنف بتقول الكارت بقى ياخد كام
  v_exact := ph.recipe_boxes(v_exact, p_part_old, p_part_new);
  v_new := round(v_exact * p_part_new / p_card_new, 8);
  if v_new <= 0 then v_new := 0.00000001; end if;
  if abs(v_exact * p_part_new / p_card_new - v_new) < 0.000000000001 then
    delete from ph.item_parts_exact x where x.col = 'item_contents.qty_units' and x.k = p_k;
  else
    insert into ph.item_parts_exact as x (col, k, written, exact) values ('item_contents.qty_units', p_k, v_new, v_exact)
    on conflict (col, k) do update set written = excluded.written, exact = excluded.exact;
  end if;
  return v_new;
end $$;
-- المحفوظ قبل كده كان «علب المكوّن في وحدة الكارت»
update ph.item_parts_exact e set exact = e.exact * m.pack_parts from ph.items m
 where e.col = 'item_contents.qty_units' and m.pack_parts > 1 and split_part(e.k, ':', 1) = m.id::text;
-- والكميات اللي اتحفظت بـ4 كسور لكارت متقسّم (0.0333 لكارت 30 وحدة): ترجع لكسورها كلها
update ph.item_contents x set qty_units = round(round(x.qty_units * m.pack_parts, 2) / m.pack_parts, 8) from ph.items m
 where m.id = x.master_item_id and m.pack_parts > 1 and round(x.qty_units * m.pack_parts, 2) > 0
   and abs(x.qty_units * m.pack_parts - round(x.qty_units * m.pack_parts, 2)) <= m.pack_parts * 0.00005;

-- -----------------------------------------------------------------------------------------------------
-- 3) تكلفة الكارت من مكوناته، لشاشة البيع
-- الصنف ده كارت بيتباع بمكوناته (مكوّن واحد على الأقل غير الكارت نفسه وليه رصيد: زي ph.post_sale)
create function ph.is_group_card(p_item bigint) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from ph.item_contents ic join ph.items ci on ci.id = ic.item_id
                 where ic.master_item_id = p_item and ic.item_id <> p_item and ci.track_stock)
$$;
-- آخر شرا، والكارت = مجموع آخر شرا لمكوناته (مكوّن مالوش شرا = التكلفة مش معروفة، مش صفر)
create function ph.sell_unit_cost(p_item bigint, p_day date) returns numeric
language sql stable set search_path = '' as $$
  select case when ph.is_group_card(p_item) then (
           select case when count(*) = count(c.u) then sum(ic.qty_units * c.u) end
           from ph.item_contents ic join ph.items ci on ci.id = ic.item_id and ci.track_stock
           cross join lateral (select ph.law_unit_cost(ic.item_id, p_day) as u) c
           where ic.master_item_id = p_item and ic.item_id <> p_item)
         else ph.law_unit_cost(p_item, p_day) end
$$;
-- متوسط تكلفة الوحدة من كل المشتريات، والكارت = مجموع متوسط مكوناته
create function ph.avg_unit_cost(p_item bigint) returns numeric
language sql stable set search_path = '' as $$
  select case when count(*) = count(a.u) then sum(z.q * a.u) end
  from (select p_item as item, 1::numeric as q where not ph.is_group_card(p_item)
        union all
        select ic.item_id, ic.qty_units from ph.item_contents ic join ph.items ci on ci.id = ic.item_id and ci.track_stock
        where ph.is_group_card(p_item) and ic.master_item_id = p_item and ic.item_id <> p_item) z
  cross join lateral (select sum(l.cost_total) / nullif(sum((l.packs + l.bonus_packs) * greatest(i.pack_parts, 1)), 0) as u
                      from ph.items i join ph.purchase_invoice_lines l on l.item_id = i.id
                      join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
                      where i.id = z.item) a
$$;

-- -----------------------------------------------------------------------------------------------------
-- 4) اللي فات والمنقول: بيتعلّم مرة واحدة (بعد ما المكونات تتنقل)
create function ph.group_lines_import() returns bigint
language plpgsql set search_path = '' as $$
declare v_n bigint; v_days date[];
begin
  insert into ph.group_sale_lines (sale_line_id)
  select l.id
  from (select distinct ic.master_item_id as id from ph.item_contents ic where ic.item_id <> ic.master_item_id) m
  join ph.sale_lines l on l.item_id = m.id and l.content_of is null
  join ph.sales s on s.id = l.sale_id and s.source = 'pharmafly'
  where exists (select 1 from ph.item_contents ic join ph.sale_lines k on k.sale_id = l.sale_id and k.item_id = ic.item_id and k.unit_price = 0
                where ic.master_item_id = m.id and ic.item_id <> m.id)
  union
  select k.id from ph.sale_lines c join ph.sale_lines p on p.id = c.content_of
  join ph.sale_lines k on k.sale_id = p.sale_id and k.item_id = p.item_id and k.content_of is null
  where c.content_of is not null
  on conflict do nothing;
  -- قيمة سطر المكوّن في مرتجع منقول صفر، أو كسور تقريب التذكرة لو كان آخر سطر.
  -- كارتين في مرتجع واحد بنفس المكوّن (أو نفس الكارت على سطرين): كل كارت بسطر مكوّنه، بالترتيب
  insert into ph.group_return_lines (card_line_id, line_id)
  with c as (
    select l.id, l.return_id, ic.item_id, row_number() over w as rk, count(*) over (partition by l.return_id, ic.item_id) as n
    from (select distinct ic.master_item_id as id from ph.item_contents ic where ic.item_id <> ic.master_item_id) m
    join ph.sale_return_lines l on l.item_id = m.id and l.sale_line_id is null
    join ph.item_contents ic on ic.master_item_id = m.id and ic.item_id <> m.id
    window w as (partition by l.return_id, ic.item_id order by l.id)),
  k as (
    select k.id, k.return_id, k.item_id, row_number() over w as rk, count(*) over (partition by k.return_id, k.item_id) as n
    from (select distinct c.return_id, c.item_id from c) x
    join ph.sale_return_lines k on k.return_id = x.return_id and k.item_id = x.item_id and k.sale_line_id is null
    join ph.items ci on ci.id = k.item_id
    where k.value = 0 or (k.value < 1 and k.value * 2 < k.qty_units * coalesce(ci.public_price, 0) / greatest(ci.pack_parts, 1))
    window w as (partition by k.return_id, k.item_id order by k.id))
  select c.id, k.id from c join k on k.return_id = c.return_id and k.item_id = c.item_id and (c.rk = least(k.rk, c.n) or (c.rk > k.n and k.rk = k.n))
  union
  select max(l.id), k.id from ph.sale_return_lines k join ph.sale_lines sl on sl.id = k.sale_line_id and sl.content_of is not null
  join ph.sale_return_lines l on l.return_id = k.return_id and l.sale_line_id = sl.content_of group by k.id
  on conflict do nothing;
  with up as (
    update ph.sale_line_costs c set law_cost = 0 from ph.group_sale_lines g where c.sale_line_id = g.sale_line_id and c.law_cost <> 0 returning c.sale_line_id),
  ad as (
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select g.sale_line_id, 0 from ph.group_sale_lines g join ph.sale_lines l on l.id = g.sale_line_id
    where (coalesce(l.unit_cost, 0) <> 0 or exists (select 1 from ph.item_cost_points p where p.item_id = l.item_id))
      and not exists (select 1 from ph.sale_line_costs c where c.sale_line_id = g.sale_line_id) returning sale_line_id)
  select count(*), array_agg(distinct s.business_day) into v_n, v_days
  from (select up.sale_line_id from up union all select ad.sale_line_id from ad) u join ph.sale_lines l on l.id = u.sale_line_id join ph.sales s on s.id = l.sale_id;
  delete from ph.sales_day_cost d where d.business_day = any (v_days);
  return v_n;
end $$;
revoke all on function ph.sale_group_mark(), ph.return_group_mark(), ph.sale_cost_group(), ph.is_group_card(bigint), ph.sell_unit_cost(bigint, date),
  ph.avg_unit_cost(bigint), ph.group_lines_import(), ph.content_qty_rescale(text, numeric, numeric, numeric, numeric, numeric), ph.recipe_boxes(numeric, numeric, numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION ph.import_sale_rules()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 5) شاشة البيع: «ارباح الفاتورة» و«أقل نسبة ربح» على الخصم، وطريقة الربح في كارت الصنف
CREATE OR REPLACE FUNCTION ph.bill_costs(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'law', round(ph.sell_unit_cost(i.id, ph.business_day()), 4),   -- الكارت: مكوناته
      'avg', round(ph.avg_unit_cost(i.id), 4),
      'method', case when not i.pass_through then i.profit_method end, 'value', i.profit_value, 'parts', greatest(i.pack_parts, 1)) order by i.id)
    from ph.items i where i.id = any (v_ids)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION ph.discount_ok(p_item bigint, p_pct numeric, p_price numeric DEFAULT NULL::numeric)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select coalesce(p_price, i.public_price) * (1 - coalesce(p_pct, 0) / 100) / i.pack_parts >= c.cost * (1 + s.min_profit_percent / 100) - 0.0005
    from ph.items i cross join ph.settings s
    cross join lateral (select ph.sell_unit_cost(i.id, ph.business_day()) as cost) c
    where i.id = p_item and s.id = 1 and s.min_profit_percent is not null and c.cost > 0 and coalesce(p_price, i.public_price) > 0), true)
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$function$;

CREATE OR REPLACE FUNCTION ph.sale_line_item_cost()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  it  record;
  v   numeric;
  v_u numeric := new.line_total / nullif(new.qty_units, 0);
begin
  if coalesce((select s.import_mode from ph.settings s where s.id = 1), false) then return null; end if;
  -- مكوّن نازل مع كارت: طريقة ربح الكارت (لو له) حسبت الكارت كله فمكوناته بصفر، وإلا على آخر شرا (سعر المكوّن صفر، فطريقته هو مالهاش معنى)
  if new.content_of is not null then
    insert into ph.sale_line_item_costs (sale_line_id, method, item_cost)
    select new.id, c.method, 0 from ph.sale_line_item_costs c where c.sale_line_id = new.content_of;
    return null;
  end if;
  select i.pass_through, i.profit_method, i.profit_value, greatest(i.pack_parts, 1) as parts into it from ph.items i where i.id = new.item_id;
  if it.profit_method is null or coalesce(it.pass_through, false) then return null; end if;
  if it.profit_method = 'fixed' then
    v := greatest(0, coalesce(v_u, new.unit_price) - it.profit_value / it.parts);
  elsif it.profit_method = 'pct' then
    v := coalesce(v_u, new.unit_price) * (1 - it.profit_value / 100);
  else
    v := ph.avg_unit_cost(new.item_id);
  end if;
  if v is not null then
    insert into ph.sale_line_item_costs (sale_line_id, method, item_cost) values (new.id, it.profit_method, round(greatest(v, 0), 4));
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION ph.items_rescale_parts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_o     numeric := old.pack_parts;
  v_n     numeric := new.pack_parts;
  v_on  numeric;
  v_box numeric;   -- الموجود بالعلبة من غير تقريب، من دفتر الحركة
  v_log bigint;
  v_mv  bigint;
  v_id  text;
  v_col text;
  r     record;
  q     record;
begin
  if ph.importing() then return null; end if;
  perform 1 from ph.stock_balances b where b.item_id = new.id for update;
  select coalesce(sum(b.qty_units), 0) into v_on from ph.stock_balances b where b.item_id = new.id;
  select coalesce(sum(coalesce(e.exact, m.qty_units / v_o)), 0) into v_box
  from ph.stock_moves m join ph.stock_balances b on b.item_id = m.item_id and b.batch_id = m.batch_id and b.location_id = m.location_id and b.qty_units <> 0
  left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
  where m.item_id = new.id;
  -- الموجود علب كاملة: بالمكتوب، أو من غير تقريب (3 تشغيلات فيهم شريط من علبة 3 = علبة، ومكتوبين على 2: 0.67 + 0.67 + 0.66)
  v_box := case when mod(v_on, v_o) = 0 then v_on / v_o when abs(v_box - round(v_box)) < 0.0001 then round(v_box)
                when abs(v_box * v_o - v_on) < 0.1 then v_box else v_on / v_o end;
  if v_o > 1 and v_box <> round(v_box) then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف';
  end if;
  insert into ph.item_parts_changes (item_id, old_parts, new_parts) values (new.id, old.pack_parts, new.pack_parts) returning id into v_log;

  begin
    -- التشغيلة اللي خلصت (رصيدها صفر) وحركتها بالكسور مش صفر: آخر حركة هي اللي كمّلتها، فبتشيل الباقي بالظبط، ومعاها سطر فاتورتها
    for r in select g.location_id, g.batch_id, g.d, g.last, z.doc_type, z.doc_id, z.qty_units as q
             from (select m.location_id, m.batch_id, sum(coalesce(e.exact, m.qty_units / v_o)) as d, max(m.id) as last
                   from ph.stock_moves m left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
                   where m.item_id = new.id group by 1, 2) g
             join ph.stock_moves z on z.id = g.last
             where abs(g.d) > 0.000001 and not exists (select 1 from ph.stock_balances b where b.item_id = new.id and b.batch_id = g.batch_id
                                                       and b.location_id = g.location_id and b.qty_units <> 0) loop
      insert into ph.item_parts_exact as x (col, k, written, exact) values ('stock_moves.qty_units', r.last::text, r.q, r.q / v_o - r.d)
      on conflict (col, k) do update set exact = case when x.written = excluded.written then x.exact - r.d else excluded.exact end, written = excluded.written;
      v_id := null;
      if r.doc_type = 'sale' then
        v_col := 'sale_lines.qty_units';
        select l.id::text into v_id from ph.sale_lines l where l.sale_id = r.doc_id and l.batch_id = r.batch_id and l.qty_units = -r.q order by l.id desc limit 1;
      elsif r.doc_type = 'purchase_return' then
        v_col := 'purchase_return_lines.qty_units';
        select l.return_id || ':' || l.batch_id into v_id from ph.purchase_return_lines l where l.return_id = r.doc_id and l.batch_id = r.batch_id and l.qty_units = -r.q limit 1;
      end if;
      if v_id is not null then
        insert into ph.item_parts_exact (col, k, written, exact)
        select v_col, v_id, -r.q, -x.exact from ph.item_parts_exact x where x.col = 'stock_moves.qty_units' and x.k = r.last::text
        on conflict (col, k) do update set written = excluded.written, exact = excluded.exact;
      end if;
    end loop;
    -- الرصيد من دفتر الحركة من غير تقريب، ومجموع التشغيلات = الموجود (كسر القرش من التقريب على أكبر تشغيلة)
    update ph.stock_balances x set qty_units = round((x.qty_units - g.w) / v_o * v_n + g.e * v_n, 2)
    from (select m.location_id, m.batch_id, sum(m.qty_units) as w, sum(coalesce(e.exact, m.qty_units / v_o)) as e
          from ph.stock_moves m left join ph.item_parts_exact e on e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
          where m.item_id = new.id group by 1, 2) g
    where x.item_id = new.id and x.batch_id = g.batch_id and x.location_id = g.location_id and x.qty_units <> 0;
    update ph.stock_balances x set qty_units = x.qty_units + g.d
    from (select round(v_box * v_n, 2) - sum(b.qty_units) as d, count(*) as n from ph.stock_balances b where b.item_id = new.id and b.qty_units <> 0) g
    where x.ctid = (select b.ctid from ph.stock_balances b where b.item_id = new.id and b.qty_units <> 0 order by b.qty_units desc, b.batch_id desc limit 1)
      and g.d <> 0 and abs(g.d) <= 0.01 * g.n;
    -- الكمية بالوحدة الصغيرة × (الجديد ÷ القديم)، وسعر وتكلفة الوحدة × (القديم ÷ الجديد)
    update ph.batches x set unit_cost = ph.parts_rescale('batches.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id and x.unit_cost is not null;
    update ph.stock_moves x set qty_units = ph.parts_rescale('stock_moves.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2), unit_cost = ph.parts_rescale('stock_moves.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id;
    update ph.item_cost_points x set unit_cost = ph.parts_rescale('item_cost_points.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true) where x.item_id = new.id;
    update ph.sale_line_costs x set law_cost = ph.parts_rescale('sale_line_costs.law_cost', (x.sale_line_id)::text, x.law_cost, v_o, v_n, 4, true) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_line_item_costs x set item_cost = ph.parts_rescale('sale_line_item_costs.item_cost', (x.sale_line_id)::text, x.item_cost, v_o, v_n, 4, true) from ph.sale_lines sl where sl.id = x.sale_line_id and sl.item_id = new.id;
    update ph.sale_lines x set qty_units = ph.parts_rescale('sale_lines.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2), unit_price = ph.parts_rescale('sale_lines.unit_price', (x.id)::text, x.unit_price, v_o, v_n, 4, true), unit_cost = ph.parts_rescale('sale_lines.unit_cost', (x.id)::text, x.unit_cost, v_o, v_n, 4, true)
     where x.item_id = new.id;
    update ph.sale_return_lines x set qty_units = ph.parts_rescale('sale_return_lines.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    -- سطر رجع على كذا مرة: مجموع المرتجع بعد التقريب مايعدّيش اللي اتباع (12.33 اتباعوا، و 6.17 + 6.17 رجعوا)
    for r in select x.sale_line_id, sum(x.qty_units) - sl.qty_units as d from ph.sale_return_lines x join ph.sale_lines sl on sl.id = x.sale_line_id
             where x.item_id = new.id group by x.sale_line_id, sl.qty_units having sum(x.qty_units) > sl.qty_units loop
      for q in select x.id, x.qty_units, (select m.id from ph.stock_moves m where m.doc_type = 'sale_return' and m.doc_id = x.return_id and m.item_id = x.item_id
                                            and m.batch_id = x.batch_id and m.qty_units = x.qty_units order by m.id desc limit 1) as mv
               from ph.sale_return_lines x where x.sale_line_id = r.sale_line_id and x.qty_units > r.d order by x.qty_units desc, x.id desc limit 1 loop
        insert into ph.item_parts_exact (col, k, written, exact)
        select e.col, e.k, q.qty_units - r.d, q.qty_units / v_n
        from (values ('sale_return_lines.qty_units', q.id::text), ('stock_moves.qty_units', q.mv::text)) e (col, k) where e.k is not null
        on conflict (col, k) do update set written = excluded.written;
        update ph.sale_return_lines x set qty_units = x.qty_units - r.d where x.id = q.id;
        update ph.stock_moves m set qty_units = m.qty_units - r.d where m.id = q.mv;
      end loop;
    end loop;
    update ph.purchase_return_lines x set qty_units = ph.parts_rescale('purchase_return_lines.qty_units', (x.return_id || ':' || x.batch_id)::text, x.qty_units, v_o, v_n, 2) from ph.batches b where b.id = x.batch_id and b.item_id = new.id;
    update ph.controlled_register x set qty_units = ph.parts_rescale('controlled_register.qty_units', (x.id)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.transfer_lines x set qty_units = ph.parts_rescale('transfer_lines.qty_units', (x.transfer_id || ':' || x.line_no)::text, x.qty_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.stock_count_lines x set counted_units = ph.parts_rescale('stock_count_lines.counted_units', (x.count_id || ':' || x.batch_id)::text, x.counted_units, v_o, v_n, 2), system_units = ph.parts_rescale('stock_count_lines.system_units', (x.count_id || ':' || x.batch_id)::text, x.system_units, v_o, v_n, 2) where x.item_id = new.id;
    update ph.pending_counts x set units = ph.parts_rescale('pending_counts.units', (x.id)::text, x.units, v_o, v_n, 2), units_before = ph.parts_rescale('pending_counts.units_before', (x.id)::text, x.units_before, v_o, v_n, 2),
           months = (select jsonb_agg(m.v || jsonb_build_object('units', ph.parts_rescale('pending_counts.months', x.id || ':' || m.i, (m.v ->> 'units')::numeric, v_o, v_n, 2)) order by m.i)
                     from jsonb_array_elements(x.months) with ordinality m (v, i))
     where x.item_id = new.id;
    update ph.item_stock_rules x set min_units = ph.parts_rescale('item_stock_rules.min_units', (x.item_id)::text, x.min_units, v_o, v_n, 2), max_units = ph.parts_rescale('item_stock_rules.max_units', (x.item_id)::text, x.max_units, v_o, v_n, 2) where x.item_id = new.id;
    -- مكونات الكروت: الصنف ده مكوّن، أو هو الكارت نفسه (العلبة كلها فيها نفس المكونات)
    update ph.item_contents x set qty_units = ph.content_qty_rescale(x.master_item_id || ':' || x.item_id, x.qty_units,
        case when ci.id = new.id then v_o else greatest(ci.pack_parts, 1) end, case when mi.id = new.id then v_o else greatest(mi.pack_parts, 1) end,
        greatest(ci.pack_parts, 1), greatest(mi.pack_parts, 1))
      from ph.items ci, ph.items mi where ci.id = x.item_id and mi.id = x.master_item_id and new.id in (x.item_id, x.master_item_id);
    -- ووصفة التصنيع بنفس القاعدة
    if v_o > 1 and v_n > 1 then
      delete from ph.item_parts_exact e using ph.item_recipes x where x.item_id = new.id and e.col = 'item_recipes.qty_units' and e.k = x.master_item_id || ':' || x.item_id;
      update ph.item_recipes x set qty_units = round(ph.recipe_boxes(x.qty_units / v_o, v_o, v_n) * v_n, 4) where x.item_id = new.id;
    else
      delete from ph.item_parts_exact e using ph.item_recipes x where x.item_id = new.id and e.col = 'item_recipes.qty_units' and e.k = x.master_item_id || ':' || x.item_id
         and round(e.exact * v_o, 4) <> x.qty_units;
      update ph.item_recipes x set qty_units = ph.parts_rescale('item_recipes.qty_units', (x.master_item_id || ':' || x.item_id)::text, x.qty_units, v_o, v_n, 4) where x.item_id = new.id;
    end if;
    -- العلب مكتوبة لوحدها هنا، و«أجزاء» جنبها
    update ph.quote_lines x set units = ph.parts_rescale('quote_lines.units', (x.quote_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'quote_lines.units' and e.k = x.quote_id || ':' || x.line_no and e.written = 0));
    update ph.reservation_lines x set units = ph.parts_rescale('reservation_lines.units', (x.reservation_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'reservation_lines.units' and e.k = x.reservation_id || ':' || x.line_no and e.written = 0));
    update ph.exchange_lines x set units = ph.parts_rescale('exchange_lines.units', (x.doc_id || ':' || x.line_no)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'exchange_lines.units' and e.k = x.doc_id || ':' || x.line_no and e.written = 0));
    update ph.sale_wholesale_lines x set units = ph.parts_rescale('sale_wholesale_lines.units', (x.sale_id || ':' || x.n)::text, x.units, v_o, v_n, 2) where x.item_id = new.id
       and (x.units <> 0 or exists (select 1 from ph.item_parts_exact e where e.col = 'sale_wholesale_lines.units' and e.k = x.sale_id || ':' || x.n and e.written = 0));
    -- من 3 لـ 2 مثلًا فيه كسور بتتقرّب: الرصيد هو الأصل، والفرق على حركة من نفس التشغيلة (مش بيع) عشان الرصيد يفضل = دفتر الحركة
    -- (والتشغيلة اللي خلصت ومالهاش سطر رصيد: حركتها لازم تفضل صفر، زي ما كانت)
    for r in select m.location_id, m.batch_id, coalesce(b.qty_units, 0) - m.u as d
             from (select x.location_id, x.batch_id, sum(x.qty_units) as u from ph.stock_moves x where x.item_id = new.id group by 1, 2) m
             left join ph.stock_balances b on b.item_id = new.id and b.batch_id = m.batch_id and b.location_id = m.location_id loop
      continue when r.d = 0;
      select x.id into v_mv from ph.stock_moves x where x.item_id = new.id and x.batch_id = r.batch_id and x.location_id = r.location_id
      order by (x.doc_type in ('sale', 'sale_return')), x.id desc limit 1;
      -- الكمية من غير تقريب للحركة دي بتفضل زي ما هي، والمكتوب بس اللي اتغيّر
      insert into ph.item_parts_exact (col, k, written, exact)
      select 'stock_moves.qty_units', m.id::text, m.qty_units + r.d, m.qty_units / v_n from ph.stock_moves m where m.id = v_mv
      on conflict (col, k) do update set written = excluded.written;
      update ph.stock_moves m set qty_units = m.qty_units + r.d where m.id = v_mv;
    end loop;
  exception when check_violation then
    raise exception 'لا يمكنك تغيير عدد الاجزاء بالعبوة: فيه حركات قديمة بأجزاء مابتتقسمش على العدد الجديد';
  end;

  update ph.item_parts_changes set done_at = now() where id = v_log;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION ph.import_cost_points()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  alter table ph.sale_line_costs disable trigger sale_line_costs_group;   -- لسه مفيش سطر معلّم (المكونات بتتنقل بعدها)، والحارس بيبطّأ 800 ألف سطر
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select l.id, p.unit_cost
  from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.items i on i.id = l.item_id
  cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = l.item_id and c.day <= s.business_day
                      order by c.day desc, c.id desc limit 1) p
  where not i.pass_through;
  insert into ph.sale_line_costs (sale_line_id, law_cost)
  select l.id, l.unit_price from ph.sale_lines l join ph.items i on i.id = l.item_id where i.pass_through;
  alter table ph.sale_line_costs enable trigger sale_line_costs_group;
  delete from ph.sales_day_cost;   -- التكلفة المحفوظة لكل يوم تتحسب من جديد بالقانون
  select jsonb_build_object(
    'points', (select count(*) from ph.item_cost_points),
    'lines', (select count(*) from ph.sale_lines),
    'with_law_cost', (select count(*) from ph.sale_line_costs),
    'pass_through_lines', (select count(*) from ph.sale_lines l join ph.items i on i.id = l.item_id where i.pass_through))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cost_law', v_out) where id = v_run;
  return v_out;
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 6) التقارير (آخر حاجة في الملف: قفل الـview لحظة بس): المرتجع بيرجّع تكلفة البيع بالظبط، والكارت تكلفته على مكوناته
create or replace view ph.v_sales_daily with (security_invoker = true) as
with s as (
  select x.business_day, count(*) as invoices, sum(x.total) as total, sum(x.paid) as paid, sum(x.on_credit) as on_credit
  from ph.sales x where x.status = 'posted' group by x.business_day
  union all   -- يوم فيه مرتجع بس، من غير ولا بيعة
  select r.business_day, 0, 0, 0, 0 from ph.sale_returns r
  where not exists (select 1 from ph.sales x where x.business_day = r.business_day and x.status = 'posted') group by r.business_day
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
                  else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, 0)
                                                 when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) then 0
                 else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end) as law,
         sum(case when ri.pass_through then rl.value else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(sl.unit_cost, 0)
                  when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) and x.source <> 'pharmafly' then 0 else coalesce(b.unit_cost, 0) end, 2) end) as batch
  from ph.sale_returns x join ph.sale_return_lines rl on rl.return_id = x.id join ph.items ri on ri.id = rl.item_id
  join ph.batches b on b.id = rl.batch_id left join ph.sale_lines sl on sl.id = rl.sale_line_id
  left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
  where x.business_day = s.business_day) rc on true;

CREATE OR REPLACE FUNCTION ph.rep_item_profit(p_from date, p_to date, p_limit integer DEFAULT 500, p_basis text DEFAULT 'law'::text)
 RETURNS TABLE(item_id bigint, name_en text, name_ar text, category text, pack_parts integer, units numeric, sales numeric, cost numeric, profit numeric, margin_pct numeric, invoices bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                    else round(rl.qty_units * case when p_basis = 'batch' and rl.sale_line_id is not null then coalesce(sl.unit_cost, 0)
                                                   when p_basis = 'batch' and (sr.source = 'pharmafly' or not exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id)) then coalesce(b.unit_cost, 0)
                                                   when p_basis = 'batch' then 0
                                                   when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, 0)
                                                   when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) then 0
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
end $function$;

CREATE OR REPLACE FUNCTION ph.report_profit(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -(rl.value - rl.fee),
           -case when i.pass_through then coalesce(ph.part_value(rl.qty_units, dn.q, sl.line_total, nullif(sl.qty_units, 0)), rl.value - rl.fee)
                 else ph.part_value(rl.qty_units, dn.q, case when rl.sale_line_id is not null
                                                then coalesce(case when v_item then sic.item_cost end, slc.law_cost, sl.unit_cost, 0)
                                                when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) then 0
                 else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end) end,
           rl.id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end, x.customer_id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    left join ph.sale_line_item_costs sic on sic.sale_line_id = rl.sale_line_id
    cross join lateral (select coalesce(sum(z.qty_units), 0) as q from ph.sale_return_lines z where z.sale_line_id = rl.sale_line_id and z.id < rl.id) dn   -- اللي رجع من السطر ده قبل كده
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  d as (   -- خصم الفاتورة بينزل من ربحها، والخصم اللي على المرتجع (من غير فاتورة) بيرجع له: العميل خد أقل من قيمة الأصناف
    select g.kind, g.id, g.no, g.at, g.value - x.disc as value, g.cost, x.disc as discount
    from (select l.kind, l.id, l.no, l.at, sum(l.value) as value, sum(l.cost) as cost from l group by l.kind, l.id, l.no, l.at) g
    cross join lateral (select case when g.kind = 'sale' then (select s.discount from ph.sales s where s.id = g.id)
                                    else (select sr.total - sr.vat - (select sum(y.value) from ph.sale_return_lines y where y.return_id = sr.id)
                                          from ph.sale_returns sr where sr.id = g.id) end as disc) x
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
end $function$;

CREATE OR REPLACE FUNCTION ph.customer_lines(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_cust   bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_open   boolean := coalesce((p ->> 'unsettled')::boolean, false);
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cost   boolean := ph.has_role(array['owner', 'manager']);
  r        record;
  v_res    jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if not exists (select 1 from ph.customers c where c.id = v_cust) then raise exception 'اختار العميل'; end if;
  select * into r from ph.report_range(p);
  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           -- نصيب السطر من خصم الفاتورة، بالتراكم: مجموع الأنصبة = الخصم بالقرش
           coalesce(round(s.discount * sum(sl.line_total) over (partition by s.id order by sl.id) / nullif(s.subtotal, 0), 2)
                    - round(s.discount * (sum(sl.line_total) over (partition by s.id order by sl.id) - sl.line_total) / nullif(s.subtotal, 0), 2), 0) as disc,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost, sl.id as lid
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.customer_id = v_cust and s.status = 'posted'
      and case when v_open then s.on_credit > 0 and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
               else s.at >= r.t_from and s.at < r.t_to end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -(rl.value - rl.fee),
           -- والمرتجع اللي عليه خصم (من غير فاتورة): العميل خد أقل من قيمة الأصناف، ونصيب السطر من الفرق ده بالسالب
           coalesce(round((x.total - x.vat - sum(rl.value) over (partition by x.id)) * sum(rl.value) over (partition by x.id order by rl.id) / nullif(sum(rl.value) over (partition by x.id), 0), 2)
                    - round((x.total - x.vat - sum(rl.value) over (partition by x.id)) * (sum(rl.value) over (partition by x.id order by rl.id) - rl.value) / nullif(sum(rl.value) over (partition by x.id), 0), 2), 0),
           -case when i.pass_through then coalesce(ph.part_value(rl.qty_units, dn.q, sl.line_total, nullif(sl.qty_units, 0)), rl.value - rl.fee)
                 else ph.part_value(rl.qty_units, dn.q, case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, 0)
                                                when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) then 0
                 else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end) end,
           rl.id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    cross join lateral (select coalesce(sum(z.qty_units), 0) as q from ph.sale_return_lines z where z.sale_line_id = rl.sale_line_id and z.id < rl.id) dn   -- اللي رجع من السطر ده قبل كده
    where x.customer_id = v_cust
      and case when v_open then x.refund = 'credit' and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale_return' and z.doc_id = x.id)
               else x.at >= r.t_from and x.at < r.t_to end
  ),
  t as (select * from l order by l.at desc, l.id desc, l.lid limit 5000)
  select jsonb_build_object('from', case when v_open then null else r.d_from end, 'to', case when v_open then null else r.d_to end,
    'n', (select count(*) from l), 'cost', v_cost,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
              'kind', case t.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'no', t.no,
              'day', (t.at at time zone v_tz)::date, 'time', to_char(t.at at time zone v_tz, 'HH24:MI'),
              'item_id', i.id, 'code', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'qty', t.qty,
              'packs', trunc(t.qty / i.pack_parts), 'units', t.qty - trunc(t.qty / i.pack_parts) * i.pack_parts,
              'price', round(t.value / nullif(t.qty, 0) * i.pack_parts, 2), 'total', t.value,
              'discount', t.disc, 'cost', case when v_cost then t.cost end, 'profit', case when v_cost then t.value - t.disc - t.cost end)
              order by t.at desc, t.id desc, t.lid)
            from t join ph.items i on i.id = t.item_id), '[]'::jsonb))
  into v_res;
  return v_res;
end $function$;

CREATE OR REPLACE FUNCTION ph.report_vat(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r     record;
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_all boolean := coalesce((p ->> 'all')::boolean, false);
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into r from ph.report_range(p);
  with g as (
    -- سطر لكل صنف في كل فاتورة: التشغيلات بتتجمع، ومحتوى الكارت «بالقرص» (سطر بسعر صفر) مش داخل
    select s.id, coalesce(s.legacy_no, s.no) as no, s.at, l.item_id, sum(l.qty_units) as qty, sum(l.line_total) as value,
           max(v.vat_pct) as pct, coalesce(sum(v.vat), 0) as sales_vat,
           sum(l.qty_units * coalesce(c.law_cost, l.unit_cost, 0)) as cost,
           -- ضريبة مشتريات مكونات الكارت (تكلفته عليهم)
           coalesce(sum((select sum(k.qty_units * coalesce(kc.law_cost, k.unit_cost, 0) * kt.pct / 100)
                         from ph.sale_lines k join ph.items ki on ki.id = k.item_id
                         join ph.vat_types kt on kt.id = ki.vat_id and kt.active and kt.on_purchases
                         left join ph.sale_line_costs kc on kc.sale_line_id = k.id
                         where k.content_of = l.id)), 0) as parts_vat
    from ph.sales s
    join ph.sale_lines l on l.sale_id = s.id and l.content_of is null
    left join ph.sale_line_vat v on v.line_id = l.id
    left join ph.sale_line_costs c on c.sale_line_id = l.id
    where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    group by s.id, l.item_id
    union all
    -- المرتجع بالسالب (زي تذاكر المرتجع في فارما فلاي)، والتكلفة = تكلفة البيعة اللي رجع منها (ومن غير فاتورة: بالقانون يوم المرتجع)
    select x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -sum(rl.qty_units), -sum(rl.value - rl.fee),
           max(v.vat_pct), -coalesce(sum(v.vat), 0),
           -sum(rl.qty_units * case when rl.sale_line_id is not null then coalesce(sc.law_cost, sl.unit_cost, 0)
                                    when exists (select 1 from ph.group_return_lines gl where gl.card_line_id = rl.id) then 0
                 else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end),
           -coalesce(sum((select sum(k.qty_units * case when k.sale_line_id is not null then coalesce(kc.law_cost, ks.unit_cost, 0)
                                                        else coalesce(ph.law_unit_cost(k.item_id, x.business_day), kb.unit_cost, 0) end * kt.pct / 100)
                          from ph.group_return_lines gl join ph.sale_return_lines k on k.id = gl.line_id join ph.items ki on ki.id = k.item_id
                          join ph.vat_types kt on kt.id = ki.vat_id and kt.active and kt.on_purchases
                          left join ph.batches kb on kb.id = k.batch_id left join ph.sale_lines ks on ks.id = k.sale_line_id
                          left join ph.sale_line_costs kc on kc.sale_line_id = k.sale_line_id
                          where gl.card_line_id = rl.id and k.value = 0   -- سطر مكوّن خد كسور التقريب: ضريبته على سطره هو
                            and not exists (select 1 from ph.group_return_lines o where o.line_id = gl.line_id and o.card_line_id < gl.card_line_id))), 0)
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    left join ph.sale_return_line_vat v on v.line_id = rl.id
    left join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs sc on sc.sale_line_id = rl.sale_line_id
    where (rl.value <> 0 or (sl.id is not null and sl.content_of is null))   -- الصنف اللي اتباع بخصم 100% راجع هو كمان، ومحتوى الكارت لأ
      and x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
    group by x.id, rl.item_id
  ),
  t as (
    select g.*, i.name_en, i.pack_parts, round(g.cost * coalesce(vt.pct, 0) / 100 + g.parts_vat, 2) as purchase_vat
    from g
    join ph.items i on i.id = g.item_id
    left join ph.vat_types vt on vt.id = i.vat_id and vt.active and vt.on_purchases
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'all', v_all, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'no', t.no, 'day', (t.at at time zone v_tz)::date, 'time', to_char(t.at at time zone v_tz, 'HH24:MI'),
           'code', t.item_id, 'name', t.name_en,
           'packs', trunc(t.qty / t.pack_parts), 'units', t.qty - trunc(t.qty / t.pack_parts) * t.pack_parts,
           'price', case when t.qty <> 0 then round(t.value / t.qty * t.pack_parts, 2) end, 'total', t.value,
           'pct', coalesce(t.pct, 0), 'purchase_vat', t.purchase_vat, 'sales_vat', t.sales_vat, 'diff', t.sales_vat - t.purchase_vat)
         order by t.at, t.id, t.name_en), '[]'::jsonb))
  into v_res
  from t
  where v_all or t.sales_vat <> 0 or t.purchase_vat <> 0;
  return v_res;
end $function$;
