-- 202612181500_agza_item_zero_recode — أجزا (2026-12-18): زرارين ناقصين في كارت الصنف (تاب «خيارات») زي فارما فلاي، للمالك والمدير بس.
--   1) «تصفير الكميات»: «متأكد من تصفير الكمية الموجودة بالمخزن لهذا الصنف» ← الصنف بيبقى صفر في كل المخازن، كل تواريخ الصلاحية
--      (السالبة كمان)، في عملية واحدة. نفس تصفير «تعديل المخزون» (ph.save_stock_adjust 'zero'): مستند «تعديل المخزون» لكل مخزن بالسبب
--      «برنامج الأصناف - تصفير الكميات»، وبعده الصنف يبان في النواقص تاني (202612095900). مفيش رصيد = مفيش حاجة بتتكتب.
--      ph.item_store_qty = الكمية في كل مخزن عشان تتعرض تحت السؤال (مفيش حاجة مستخبية).
--   2) «تغيير كود هذا الصنف»: فارما فلاي بيغيّر Items.Id وكل جدول بيشاور عليه. هنا ph.change_item_code بيعمل كده في عملية واحدة:
--      كل عمود عليه ربط (foreign key) بـ ph.items بيتجاب من الكتالوج نفسه (ph.item_ref_columns)، فأي جدول جديد بيتنقل لوحده،
--      والربط ده بقى «يتأجل لآخر العملية» (deferrable initially immediate: من برّه زي ما هو بالظبط) عشان الكود يتغيّر في الصنف وفي
--      اللي بيشاور عليه مع بعض. الدفاتر والمستندات المرحّلة مقفولة: القفل بيسمح بتغيير عمود الصنف بس، من الكود القديم للجديد بس،
--      ولو فيه سطر في ph.item_code_changes اتكتب في نفس العملية (txid) ولسه مخلصش. السطر ده مابيتكتبش غير من ph.change_item_code
--      (العميل مالوش كتابة في الجدول خالص)، فمفيش طريق تاني يفتح القفل.
--      وكمان: استخدامات الأدوية (ph.item_usages، من غير ربط)، ملاحظات النقل (ph.import_issues)، تذاكر البيع المحفوظة، طلبات الموقع
--      المفتوحة، وعدّاد الكود الجديد.
--      الكود القديم بيفضل محجوز للصنف ده (صوره في store/img وفواتير مفتوحة على أجهزة تانية متسجلة بيه) لحد التحديث الليلي:
--      ph.item_codes_after_rebuild بيرجّع الاستخدامات لكود فارما فلاي ويقفل السجل (التحديث بيبني الأصناف بأكواد فارما فلاي من جديد).
--      كود 1 «أصناف متنوعة» مايتغيرش.
-- الرجوع: drop trigger items_keep_id on ph.items; drop trigger items_code_free on ph.items;
--   drop function ph.item_store_qty(bigint), ph.item_zero_all(bigint, uuid), ph.change_item_code(bigint, bigint), ph.item_code_now(bigint[]),
--     ph.item_codes_after_rebuild(), ph.item_code_taken(bigint, bigint), ph.items_keep_id(), ph.items_code_free();
--   forbid_change من 01-core، forbid_posted_header من 202612109500، forbid_posted_lines من 202612106700؛
--   drop function ph.item_recode_allows(regclass, jsonb, jsonb), ph.item_code_reserved(bigint); drop view ph.item_ref_columns;
--   drop table ph.item_code_changes; delete from ph.menu_rpcs where path in ('rpc/item_zero_all', 'rpc/change_item_code', 'rpc/item_store_qty');
--   (الربط deferrable مابيضرّش لو فضل؛ يرجع بـ alter table … alter constraint … not deferrable)

-- ------------------------------------------------------------------ أعمدة الصنف من الكتالوج
-- كل عمود بيشاور على ph.items(id)، وكل عمود بيشاور على عمود من دول في جدول تاني (زي stock_moves → batches(id, item_id))
create view ph.item_ref_columns as
with direct as (
  select k.oid as con, k.conrelid::regclass as tbl, a.attname::text as col, k.condeferrable as is_deferrable
  from pg_catalog.pg_constraint k
  cross join lateral unnest(k.conkey, k.confkey) as u (src, dst)
  join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.src
  join pg_catalog.pg_attribute b on b.attrelid = k.confrelid and b.attnum = u.dst
  where k.contype = 'f' and k.confrelid = 'ph.items'::regclass and b.attname = 'id'
)
select con, tbl, col, is_deferrable from direct
union
select k.oid, k.conrelid::regclass, a.attname::text, k.condeferrable
from pg_catalog.pg_constraint k
cross join lateral unnest(k.conkey, k.confkey) as u (src, dst)
join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.src
join pg_catalog.pg_attribute b on b.attrelid = k.confrelid and b.attnum = u.dst
join direct d on d.tbl = k.confrelid::regclass and d.col = b.attname::text
where k.contype = 'f';
comment on view ph.item_ref_columns is 'الأعمدة اللي فيها كود صنف بربط (من الكتالوج): «تغيير كود هذا الصنف» بينقلها كلها';
revoke all on ph.item_ref_columns from public, anon, authenticated;

-- الربط ده يقدر يتأجل لآخر العملية (من برّه مفيش فرق: initially immediate)
do $$
declare r record;
begin
  for r in select distinct k.conrelid::regclass as tbl, k.conname from pg_catalog.pg_constraint k
           where k.oid in (select con from ph.item_ref_columns) and not k.condeferrable and k.conparentid = 0 loop
    execute format('alter table %s alter constraint %I deferrable initially immediate', r.tbl, r.conname);
  end loop;
end $$;

-- ------------------------------------------------------------------ سجل تغيير الأكواد
create table ph.item_code_changes (
  id          bigint generated always as identity primary key,
  old_id      bigint not null,
  new_id      bigint not null check (new_id <> old_id),
  name_en     text,
  at          timestamptz not null default now(),
  by_user     uuid default auth.uid(),
  moved       jsonb,                                   -- كام سطر اتنقل في كل جدول
  xact        bigint not null default txid_current(),  -- العملية اللي غيّرت: القفل بيتفتح ليها بس
  done_at     timestamptz,                             -- خلص النقل: القفل اتقفل تاني
  reverted_at timestamptz                              -- التحديث الليلي رجّع أكواد فارما فلاي
);
comment on table ph.item_code_changes is '«تغيير كود هذا الصنف»: مين غيّر إيه لإيه وإمتى. مابيتكتبش غير من ph.change_item_code';
create index item_code_changes_old on ph.item_code_changes (old_id);
create index item_code_changes_new on ph.item_code_changes (new_id);
create index item_code_changes_xact on ph.item_code_changes (xact) where done_at is null;
alter table ph.item_code_changes enable row level security;
-- الصور بتتبع الكود الجديد على كل جهاز (media.js)، فكل اللي بيدخل البرنامج بيقرا
create policy staff_read on ph.item_code_changes for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.item_code_changes from public, anon, authenticated;
grant select on ph.item_code_changes to authenticated;
revoke all on sequence ph.item_code_changes_id_seq from public, anon, authenticated;

-- القفل: تغيير كود الصنف في الصف ده بس، من القديم للجديد، وفي العملية اللي بتغيّر الكود وهي لسه شغالة
create function ph.item_recode_allows(p_rel regclass, p_old jsonb, p_new jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  x      record;
  v_cols text[];
  c      text;
  v_key  text;
  v_ok   boolean;
begin
  if p_old is null or p_new is null then return false; end if;
  for x in select k.old_id, k.new_id from ph.item_code_changes k where k.xact = txid_current() and k.done_at is null loop
    -- أعمدة الجدول بتتحسب مرة في العملية (الصنف ممكن يكون له آلاف الحركات)
    -- (القيمة بتبدأ برقم العملية: قيمة متسابة من برّه العملية دي مابتتقريش)
    v_key := 'ph.recode_cols_' || p_rel::oid::text;
    if coalesce(split_part(current_setting(v_key, true), '|', 1), '') <> txid_current()::text then
      perform set_config(v_key, txid_current()::text || '|'
        || (select coalesce(array_agg(distinct r.col), '{}')::text from ph.item_ref_columns r where r.tbl = p_rel), true);
    end if;
    v_cols := split_part(current_setting(v_key), '|', 2)::text[];
    if cardinality(v_cols) = 0 then return false; end if;
    if (p_new - v_cols) is distinct from (p_old - v_cols) then return false; end if;   -- أي خانة تانية اتغيرت = لأ
    v_ok := false;
    foreach c in array v_cols loop
      continue when (p_new -> c) is not distinct from (p_old -> c);
      if (p_old ->> c)::bigint is distinct from x.old_id or (p_new ->> c)::bigint is distinct from x.new_id then v_ok := null; exit; end if;
      v_ok := true;
    end loop;
    if v_ok then return true; end if;
  end loop;
  return false;
end $$;
revoke all on function ph.item_recode_allows(regclass, jsonb, jsonb) from public, anon;
grant execute on function ph.item_recode_allows(regclass, jsonb, jsonb) to authenticated;   -- التريجرات بتناديها بصلاحية اللي بيعدّل

-- الدفاتر: زي 01-core، وزيادة تغيير كود الصنف بس
create or replace function ph.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and ph.item_recode_allows(tg_relid::regclass, to_jsonb(old), to_jsonb(new)) then return new; end if;
  raise exception 'الدفتر % مابيتعدلش ولا بيتمسح: اعمل مستند عكسي (مرتجع أو تسوية)', tg_table_name using errcode = '55000';
end $$;

-- رأس المستند: زي 202612109500، وزيادة تغيير كود الصنف بس
create or replace function ph.forbid_posted_header() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('posted', 'deleted') then
    if tg_op = 'UPDATE' and ph.item_recode_allows(tg_relid::regclass, to_jsonb(old), to_jsonb(new)) then return new; end if;
    if tg_op = 'UPDATE' and old.status = 'posted' and new.status in ('posted', 'deleted')
       and ((tg_table_name = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = old.id::text)
         or (tg_table_name = 'purchase_returns' and current_setting('ph.editing_return', true) = old.id::text)) then
      return new;
    end if;
    if tg_op = 'UPDATE' and tg_table_name = 'sales' and old.status = 'posted' and current_setting('ph.editing_delivery', true) = old.id::text
       and to_jsonb(old) ->> 'open_kind' = 'delivery' and to_jsonb(old) ->> 'delivered_at' is null
       and (to_jsonb(new) - array['customer_id', 'delivery_boy_id', 'delivered_at']) = (to_jsonb(old) - array['customer_id', 'delivery_boy_id', 'delivered_at']) then
      return new;
    end if;
    if old.status = 'deleted' then
      raise exception 'المستند % اتمسح: مابيتعدلش', coalesce(old.no, old.id::text) using errcode = '55000';
    end if;
    raise exception 'المستند % اترحّل: مابيتعدلش. اعمل مستند عكسي', coalesce(old.no, old.id::text) using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

-- سطور المستند: زي 202612106700، وزيادة تغيير كود الصنف بس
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
  execute format('select status from ph.%I where id = $1', tg_argv[0]) into v_status using v_id;
  if v_status in ('posted', 'deleted') then
    raise exception 'سطور مستند مرحّل مابتتعدلش (%)', tg_table_name using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

-- كود الصنف نفسه: مايتغيرش من الشاشة ولا من أي طريق تاني غير ph.change_item_code
create function ph.items_keep_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id is distinct from old.id and not exists (
       select 1 from ph.item_code_changes k
       where k.xact = txid_current() and k.done_at is null and k.old_id = old.id and k.new_id = new.id) then
    raise exception 'كود الصنف مايتغيرش من هنا: من كارت الصنف ← خيارات ← «تغيير كود هذا الصنف»' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger items_keep_id before update of id on ph.items for each row execute function ph.items_keep_id();
revoke all on function ph.items_keep_id() from public, anon, authenticated;

-- كود قديم لصنف اتغيّر كوده: محجوز لحد التحديث الليلي (صوره وفواتير مفتوحة على أجهزة تانية متسجلة بيه)
create function ph.item_code_reserved(p_code bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ph.item_code_changes c where c.old_id = p_code and c.done_at is not null and c.reverted_at is null)
     and not exists (select 1 from ph.items i where i.id = p_code)
$$;
revoke all on function ph.item_code_reserved(bigint) from public, anon;
grant execute on function ph.item_code_reserved(bigint) to authenticated;

-- صنف جديد من البرنامج (الكارت أو «استيراد أصناف من إكسيل») بكود محجوز: «لا يمكن استخدام هذا الكود».
-- النقل والتحديث الليلي مش من البرنامج (مفيش مستخدم داخل): بيرجّعوا أكواد فارما فلاي زي ما هي
create function ph.items_code_free() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not ph.importing() and ph.item_code_reserved(new.id) then
    raise exception 'لا يمكن استخدام هذا الكود' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger items_code_free before insert on ph.items for each row execute function ph.items_code_free();

-- الكود الجديد ينفع؟ (مش صنف تاني، مش باركود صنف تاني، ومش كود قديم محجوز لصنف تاني)
create function ph.item_code_taken(p_code bigint, p_item bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_k bigint := p_item;
begin
  if exists (select 1 from ph.items i where i.id = p_code) then return true; end if;
  if exists (select 1 from ph.item_barcodes b where b.barcode = p_code::text and b.item_id is distinct from p_item) then return true; end if;
  if not ph.item_code_reserved(p_code) then return false; end if;
  -- كان كود الصنف ده نفسه قبل كده (رجوع لكوده القديم): مسموح
  for v_step in 1..50 loop
    select c.old_id into v_k from ph.item_code_changes c
    where c.new_id = v_k and c.done_at is not null and c.reverted_at is null order by c.id desc limit 1;
    exit when v_k is null;
    if v_k = p_code then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function ph.item_code_taken(bigint, bigint) from public, anon, authenticated;

-- ------------------------------------------------------------------ «تغيير كود هذا الصنف»
create function ph.change_item_code(p_item bigint, p_new bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it      ph.items;
  r       record;
  v_id    bigint;
  v_n     bigint;
  v_moved jsonb := '{}'::jsonb;
  v_bad   text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_item is null or p_new is null or p_new < 1 or p_new > 999999999 then raise exception 'كود الصنف المدخل غير صالح'; end if;
  select * into it from ph.items where id = p_item for update;
  if not found then raise exception 'الصنف مش موجود'; end if;
  if it.pass_through or it.id = 1 then raise exception '«أصناف متنوعة» كودها مايتغيرش'; end if;
  if p_new = p_item then raise exception 'ده نفس كود الصنف'; end if;
  if ph.item_code_taken(p_new, p_item) then raise exception 'لا يمكن استخدام هذا الكود'; end if;
  select string_agg(distinct tbl::text || '.' || col, '، ') into v_bad from ph.item_ref_columns where not is_deferrable;
  if v_bad is not null then raise exception 'تغيير الكود مقفول: ربط بالأصناف مش متجهز (%)', v_bad; end if;

  insert into ph.item_code_changes (old_id, new_id, name_en) values (p_item, p_new, it.name_en) returning id into v_id;
  set constraints all deferred;
  update ph.items set id = p_new where id = p_item;
  for r in select distinct tbl, col from ph.item_ref_columns order by 1, 2 loop
    execute format('update %s set %I = $1 where %I = $2', r.tbl, r.col, r.col) using p_new, p_item;
    get diagnostics v_n = row_count;
    if v_n > 0 then v_moved := v_moved || jsonb_build_object(r.tbl::text || '.' || r.col, v_n); end if;
  end loop;

  -- من غير ربط: استخدامات الأدوية (الجملة اللي موجودة على الكودين بتتجمع)
  insert into ph.item_usages as u (item_id, body, uses, first_at, last_at, created_by)
  select p_new, x.body, x.uses, x.first_at, x.last_at, x.created_by from ph.item_usages x where x.item_id = p_item
  on conflict (item_id, body) do update set uses = u.uses + excluded.uses, first_at = least(u.first_at, excluded.first_at),
    last_at = greatest(u.last_at, excluded.last_at);
  delete from ph.item_usages where item_id = p_item;
  get diagnostics v_n = row_count;
  if v_n > 0 then v_moved := v_moved || jsonb_build_object('ph.item_usages.item_id', v_n); end if;
  -- ملاحظات النقل على الصنف (مالهاش ربط)
  update ph.import_issues set item_id = p_new where item_id = p_item;
  get diagnostics v_n = row_count;
  if v_n > 0 then v_moved := v_moved || jsonb_build_object('ph.import_issues.item_id', v_n); end if;
  -- تذاكر البيع المحفوظة اللي لسه ماترجعتش (سطورها {id: كود الصنف})
  update ph.held_sales h set bill = jsonb_set(h.bill, '{lines}', (
      select jsonb_agg(case when e.l ->> 'id' = p_item::text
                            then jsonb_set(e.l, '{id}', case when jsonb_typeof(e.l -> 'id') = 'string' then to_jsonb(p_new::text) else to_jsonb(p_new) end)
                            else e.l end order by e.n)
      from jsonb_array_elements(h.bill -> 'lines') with ordinality as e (l, n)))
  where h.taken_at is null and exists (select 1 from jsonb_array_elements(h.bill -> 'lines') as f (l) where f.l ->> 'id' = p_item::text);
  get diagnostics v_n = row_count;
  if v_n > 0 then v_moved := v_moved || jsonb_build_object('ph.held_sales.bill', v_n); end if;
  -- طلبات الموقع اللي لسه مااتباعتش (سطورها {item_id})
  update ph.online_orders o set items = (
      select jsonb_agg(case when e.l ->> 'item_id' = p_item::text then jsonb_set(e.l, '{item_id}', to_jsonb(p_new)) else e.l end order by e.n)
      from jsonb_array_elements(o.items) with ordinality as e (l, n))
  where o.sale_id is null and o.status in ('new', 'confirmed', 'out')
    and exists (select 1 from jsonb_array_elements(o.items) as f (l) where f.l ->> 'item_id' = p_item::text);
  get diagnostics v_n = row_count;
  if v_n > 0 then v_moved := v_moved || jsonb_build_object('ph.online_orders.items', v_n); end if;
  -- الكود اللي جاي للصنف الجديد مايخبطش في الكود ده (زي ph.items_keep_next_code)
  if p_new >= (select case when s.is_called then s.last_value + 1 else s.last_value end from ph.items_id_seq s) then
    perform setval('ph.items_id_seq', p_new);
  end if;

  set constraints all immediate;   -- الربط كله بيتفحص هنا: لو فيه حاجة ناقصة العملية كلها بترجع
  update ph.item_code_changes set done_at = now(), moved = v_moved where id = v_id;
  return jsonb_build_object('old', p_item, 'new', p_new, 'name', it.name_en, 'moved', v_moved);
end $$;
comment on function ph.change_item_code(bigint, bigint) is '«تغيير كود هذا الصنف» زي فارما فلاي: الصنف وكل اللي بيشاور عليه للكود الجديد في عملية واحدة (المالك والمدير)';

-- فواتير مفتوحة على الأجهزة (localStorage) بكود اتغيّر: الكود الحالي ([{old, new}])
create function ph.item_code_now(p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_id  bigint;
  v_k   bigint;
begin
  if not ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier']) then return v_out; end if;
  foreach v_id in array coalesce(p_ids[1:300], '{}') loop
    continue when v_id is null or exists (select 1 from ph.items x where x.id = v_id);
    v_k := v_id;
    for v_step in 1..50 loop
      select c.new_id into v_k from ph.item_code_changes c
      where c.old_id = v_k and c.done_at is not null and c.reverted_at is null order by c.id desc limit 1;
      exit when v_k is null or exists (select 1 from ph.items x where x.id = v_k);
    end loop;
    if v_k is not null and exists (select 1 from ph.items x where x.id = v_k) then
      v_out := v_out || jsonb_build_array(jsonb_build_object('old', v_id, 'new', v_k));
    end if;
  end loop;
  return v_out;
end $$;

-- التحديث الليلي (refresh-books.ps1 بعد النقل): الأصناف رجعت بأكواد فارما فلاي، فالاستخدامات (اتنقلت مع اليوزرات) ترجع للكود القديم،
-- والسجل يتقفل (الكود القديم مابقاش محجوز، والصور مابقتش بتتبع)
create function ph.item_codes_after_rebuild() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c   record;
  v_n integer := 0;
  v_u bigint := 0;
  k   bigint;
begin
  for c in select * from ph.item_code_changes where done_at is not null and reverted_at is null order by id desc loop
    insert into ph.item_usages as u (item_id, body, uses, first_at, last_at, created_by)
    select c.old_id, x.body, x.uses, x.first_at, x.last_at, x.created_by from ph.item_usages x where x.item_id = c.new_id
    on conflict (item_id, body) do update set uses = u.uses + excluded.uses, first_at = least(u.first_at, excluded.first_at),
      last_at = greatest(u.last_at, excluded.last_at);
    delete from ph.item_usages where item_id = c.new_id;
    get diagnostics k = row_count;
    v_u := v_u + k; v_n := v_n + 1;
  end loop;
  update ph.item_code_changes set reverted_at = now() where reverted_at is null;
  return jsonb_build_object('changes', v_n, 'usages', v_u);
end $$;
revoke all on function ph.item_codes_after_rebuild() from public, anon, authenticated;

-- ------------------------------------------------------------------ «تصفير الكميات»
-- الكمية في كل مخزن فيه رصيد (موجب أو سالب) للسؤال: [{location_id, store, units, minus}]
create function ph.item_store_qty(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('location_id', l.id, 'store', l.name, 'units', x.units, 'minus', x.minus) order by l.id)
    from (select sb.location_id, sum(sb.qty_units) as units, sum(least(sb.qty_units, 0)) as minus
          from ph.stock_balances sb where sb.item_id = p_item and sb.qty_units <> 0 group by 1) x
    join ph.locations l on l.id = x.location_id), '[]'::jsonb);
end $$;

create function ph.item_zero_all(p_item bigint, p_client_uuid uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it       ph.items;
  l        record;
  r        record;
  v_doc    ph.stock_adjustments;
  v_first  boolean := true;
  v_rows   integer := 0;
  v_stores jsonb := '[]'::jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_client_uuid is not null then
    select * into v_doc from ph.stock_adjustments where client_uuid = p_client_uuid;
    if found then return jsonb_build_object('rows', 0, 'stores', '[]'::jsonb, 'no', v_doc.no, 'repeat', true); end if;
  end if;
  select * into it from ph.items where id = p_item;
  if not found then raise exception 'الصنف مش موجود'; end if;
  -- رصيد الصنف في كل المخازن متقفل لحد آخر العملية (البيع اللي جاي في نفس اللحظة بيستنى)
  perform 1 from ph.stock_balances sb where sb.item_id = it.id for update;

  for l in select sb.location_id, sum(sb.qty_units) as units from ph.stock_balances sb
           where sb.item_id = it.id and sb.qty_units <> 0 group by 1 order by 1 loop
    insert into ph.stock_adjustments (no, location_id, reason, note, client_uuid)
    values (ph.next_doc_no('ADJ', (select x.branch_id from ph.locations x where x.id = l.location_id)), l.location_id, 'other',
            'برنامج الأصناف - تصفير الكميات', case when v_first then p_client_uuid end)
    returning * into v_doc;
    v_first := false;
    -- كل تاريخ صلاحية بيرجع صفر بالظبط (السالب بيتزوّد والموجب بيطلع)، زي «تصفير» تعديل المخزون
    for r in select sb.batch_id, sb.qty_units, b.unit_cost from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
             where sb.item_id = it.id and sb.location_id = l.location_id and sb.qty_units <> 0 order by sb.qty_units desc loop
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (it.id, r.batch_id, l.location_id, -r.qty_units, r.unit_cost, 'adjust', v_doc.id);
      v_rows := v_rows + 1;
    end loop;
    v_stores := v_stores || jsonb_build_array(jsonb_build_object('store', (select x.name from ph.locations x where x.id = l.location_id),
                                                                 'units', l.units, 'no', v_doc.no));
  end loop;
  if v_rows = 0 then return jsonb_build_object('rows', 0, 'stores', '[]'::jsonb, 'repeat', false); end if;
  -- زي التصفير في «تعديل المخزون» (202612095900): الصنف يبان في «نواقص كل الشركات» وملاحظة الطلب القديمة تتمسح
  update ph.items set reorder_visible = true, reorder_note = null, updated_at = now()
  where id = it.id and not reorder_general and (not reorder_visible or reorder_note is not null);
  return jsonb_build_object('rows', v_rows, 'stores', v_stores, 'repeat', false);
end $$;

revoke all on function ph.item_store_qty(bigint), ph.item_zero_all(bigint, uuid), ph.change_item_code(bigint, bigint), ph.item_code_now(bigint[])
  from public, anon;
grant execute on function ph.item_store_qty(bigint), ph.item_zero_all(bigint, uuid), ph.change_item_code(bigint, bigint), ph.item_code_now(bigint[])
  to authenticated;
insert into ph.menu_rpcs (path, keys) values
  ('rpc/item_zero_all', '{items}'), ('rpc/item_store_qty', '{items}'), ('rpc/change_item_code', '{items}');
