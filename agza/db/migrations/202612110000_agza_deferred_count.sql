-- 202612110000_agza_deferred_count — أجزا (2026-12-11): «جرد مؤجل» زي فارما فلاي (DefferedCountInventory + DefferedInventoryAdjustment
--   + شاشة PendingItemsWork «تعديلات للأصناف تحتاج لموافقة مشرف»):
--   1) ph.settings.deferred_count (مقفول من الأول): لما يتفتح، «جرد المخزون» بيفتح للصيدلي والكاشير كمان، وجردهم مابيغيّرش المخزون:
--      بيتسجل في ph.pending_counts لحد ما المالك أو المشرف يوافق عليه أو يمسحه. المالك والمشرف بيجردوا على طول زي الأول.
--   2) الصنف اللي عليه تعديل مستني: «يوجد لهذا الصنف بعض عمليات تعديل الرصيد لم يتم الموافقة عليها بعد» و«هل تود ازالة هذه
--      التعديلات للبدء من جديد؟» (ph.pending_count_clear)؛ ومحدش يحفظ جرد جديد عليه قبل ما يتشال.
--   3) الموافقة (ph.pending_count_approve) بتحط الكمية المعدودة + اللي اتحرك بعد الجرد (بيع أو شرا من وقتها)، مش الرقم القديم زي ما هو:
--      كده البيع اللي حصل بين الجرد والموافقة مابيضيعش. الجرد بالتواريخ لو الرصيد اتغير بعده بيترفض («امسحه واجرده تاني»).
--      الجرد اللي طلع مطابق مابيروحش للموافقة: بيتكتب «آخر جرد» بس.
--   ph.save_stock_count القديمة اسمها بقى ph.apply_stock_count (نفس الشغل، للمالك والمشرف)، وph.save_stock_count بتختار: على طول أو للموافقة.
-- الرجوع: drop function ph.save_stock_count(jsonb), ph.count_mode(), ph.require_count(), ph.count_access(), ph.pending_counts_list(),
--   ph.pending_count_approve(jsonb), ph.pending_count_delete(bigint[]), ph.pending_count_clear(bigint, integer);
--   alter function ph.apply_stock_count(jsonb) rename to save_stock_count; grant execute on function ph.save_stock_count(jsonb) to authenticated;
--   drop table ph.pending_counts; alter table ph.settings drop column deferred_count;
--   delete from ph.menu_rpcs where path in ('rpc/pending_counts_list', 'rpc/pending_count_approve', 'rpc/pending_count_delete', 'rpc/pending_count_clear');
--   وcount_names / count_sheet / count_months من 202612093800 و202612106200، وsave_settings من 202612109500.

alter table ph.settings add column deferred_count boolean not null default false;
comment on column ph.settings.deferred_count is '«جرد مؤجل» (فارما فلاي DefferedCountInventory): جرد غير المالك والمشرف بيستنى موافقة المشرف قبل ما يغيّر المخزون';

create table ph.pending_counts (
  id           bigint generated always as identity primary key,
  item_id      bigint not null references ph.items (id),
  location_id  smallint not null references ph.locations (id),
  units        numeric(14, 2) not null check (units >= 0),          -- «الكمية بعد» اللي اتعدّت
  units_before numeric(14, 2) not null,                             -- رصيد السيستم ساعة الجرد
  months       jsonb check (months is null or jsonb_typeof(months) = 'array'),   -- [{"month": "YYYY-MM" أو null, "units"}] من «جدول تعديل الكمية»
  scope        text not null check (char_length(scope) between 1 and 120),
  client_uuid  uuid,
  by_user      uuid default auth.uid(),
  counted_at   timestamptz not null default now(),
  unique (item_id, location_id)                                     -- تعديل واحد مستني للصنف في المخزن (زي فارما فلاي: «ازالة … للبدء من جديد»)
);
comment on table ph.pending_counts is 'تعديلات جرد مستنية موافقة المشرف (فارما فلاي DefferedInventoryAdjustment): بتتشال لما المشرف يوافق أو يمسح';
alter table ph.pending_counts enable row level security;
create policy staff_read on ph.pending_counts for select to authenticated using ((select ph.has_role(array['owner', 'manager'])));
revoke all on ph.pending_counts from public, anon, authenticated;
grant select on ph.pending_counts to authenticated;

-- 'direct' = المالك والمشرف (الجرد بيتعدل على طول)، 'deferred' = الصيدلي والكاشير والجرد المؤجل مفتوح، null = مايجردش
create function ph.count_mode() returns text
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager']) then 'direct'
              when ph.has_role(array['pharmacist', 'cashier']) and coalesce((select s.deferred_count from ph.settings s where s.id = 1), false) then 'deferred' end
$$;
revoke all on function ph.count_mode() from public, anon, authenticated;

create function ph.require_count() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if ph.count_mode() is null then
    raise exception 'مش مسموح: جرد المخزون للمالك والمدير (أو «جرد مؤجل» من «اعدادات فلاى»)' using errcode = '42501';
  end if;
end $$;
revoke all on function ph.require_count() from public, anon, authenticated;

-- الشاشات بتسأل: «جرد المخزون» يفتح لي؟ وكام تعديل مستني موافقة (للمالك والمشرف)
create function ph.count_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mode', ph.count_mode(),
           'deferred_on', coalesce((select s.deferred_count from ph.settings s where s.id = 1), false),
           'pending', case when ph.has_role(array['owner', 'manager']) then (select count(*) from ph.pending_counts) end)
$$;
revoke all on function ph.count_access() from public, anon;
grant execute on function ph.count_access() to authenticated;

-- ------------------------------------------------------------------------ شاشة الجرد للي بيجرد مؤجل كمان
create or replace function ph.count_names(p_since date, p_cats integer[], p_store integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_en) order by upper(i.name_en), i.id)
    from ph.items i
    where i.track_stock
      and exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units <> 0 and (p_store is null or sb.location_id = p_store))
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')), '[]'::jsonb);
end $$;

-- + "pending": على الصنف في المخزن تعديل مستني موافقة المشرف
create or replace function ph.count_sheet(p_since date, p_cats integer[], p_from text, p_to text, p_store integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price,
             'location_id', b.location_id, 'store', l.name, 'units', b.units, 'x', b.neg,
             'pending', exists (select 1 from ph.pending_counts pc where pc.item_id = i.id and pc.location_id = b.location_id),
             'last_counted', to_char(i.last_counted at time zone v_tz, 'YYYY/MM/DD HH24:MI')) order by upper(i.name_en), i.id, b.location_id)
    from ph.items i
    join (select sb.item_id, sb.location_id, sum(sb.qty_units) as units, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb
          where p_store is null or sb.location_id = p_store
          group by 1, 2 having bool_or(sb.qty_units <> 0)) b on b.item_id = i.id
    join ph.locations l on l.id = b.location_id
    where i.track_stock
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')
      and (nullif(p_from, '') is null or upper(i.name_en) >= upper(p_from))
      and (nullif(p_to, '') is null or upper(i.name_en) <= upper(p_to))), '[]'::jsonb);
end $$;

create or replace function ph.count_months(p_item bigint, p_store integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('month', x.m, 'units', x.u, 'neg', x.neg) order by x.m nulls first)
    from (select to_char(bt.expiry, 'YYYY-MM') as m, sum(sb.qty_units) as u, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where sb.item_id = p_item and sb.location_id = p_store
          group by 1
          having bool_or(sb.qty_units <> 0)) x), '[]'::jsonb);
end $$;

-- ------------------------------------------------------------------------ الحفظ: على طول أو للموافقة
alter function ph.save_stock_count(jsonb) rename to apply_stock_count;
revoke all on function ph.apply_stock_count(jsonb) from public, anon, authenticated;
comment on function ph.apply_stock_count(jsonb) is 'تعديل الجرد على المخزون (للمالك والمشرف): ph.save_stock_count على طول، وph.pending_count_approve بعد الموافقة';

-- نفس شكل الطلب: {"client_uuid", "scope", "rows": [{"item_id", "location_id", "units", "months"?}]}
-- المالك والمشرف: ph.apply_stock_count (لو مفيش تعديل مستني على السطور). مؤجل: السطور بتتسجل في ph.pending_counts،
-- والمطابق للرصيد (من غير تواريخ) بيكتب «آخر جرد» بس. الرد: {"deferred": true, "pending", "same", "counted", "changed": 0, "nos": [], "repeat"}
create function ph.save_stock_count(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mode   text := ph.count_mode();
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_scope  text := left(coalesce(nullif(btrim(p ->> 'scope'), ''), 'جرد المخزون'), 120);
  r        jsonb;
  m        jsonb;
  i        ph.items;
  v_loc    ph.locations;
  v_seen   text[] := '{}';
  v_key    text;
  v_want   numeric;
  v_cur    numeric;
  v_month  text;
  v_mu     numeric;
  v_mtot   numeric;
  v_mseen  text[];
  v_n      integer := 0;
  v_pend   integer := 0;
  v_same   integer := 0;
begin
  if v_mode is null then perform ph.require_count(); end if;
  if coalesce(jsonb_array_length(p -> 'rows'), 0) = 0 then raise exception 'مفيش أصناف اتجردت'; end if;

  if v_mode = 'direct' then
    for r in select * from jsonb_array_elements(p -> 'rows') loop
      v_n := v_n + 1;
      if exists (select 1 from ph.pending_counts pc where pc.item_id = (r ->> 'item_id')::bigint and pc.location_id = (r ->> 'location_id')::smallint) then
        raise exception 'سطر %: «%» يوجد لهذا الصنف بعض عمليات تعديل الرصيد لم يتم الموافقة عليها بعد: وافق عليها أو امسحها من «تعديلات تحتاج موافقة المشرف»',
          v_n, (select x.name_en from ph.items x where x.id = (r ->> 'item_id')::bigint);
      end if;
    end loop;
    return ph.apply_stock_count(p);
  end if;

  -- مؤجل
  if v_uuid is not null and exists (select 1 from ph.pending_counts pc where pc.client_uuid = v_uuid) then
    return jsonb_build_object('deferred', true, 'pending', (select count(*) from ph.pending_counts pc where pc.client_uuid = v_uuid), 'same', 0,
             'counted', 0, 'changed', 0, 'nos', '[]'::jsonb, 'repeat', true);
  end if;
  for r in select * from jsonb_array_elements(p -> 'rows') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (r ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    select * into v_loc from ph.locations x where x.id = (r ->> 'location_id')::smallint;
    if not found then raise exception 'سطر %: المخزن مش موجود', v_n; end if;
    v_key := i.id || ':' || v_loc.id;
    if v_key = any (v_seen) then raise exception 'سطر %: «%» متكرر في نفس المخزن', v_n, i.name_en; end if;
    v_seen := v_seen || v_key;
    v_want := round((r ->> 'units')::numeric, 2);
    if v_want is null or v_want < 0 then raise exception 'سطر %: «%» اكتب الكمية بعد', v_n, i.name_en; end if;
    if exists (select 1 from ph.pending_counts pc where pc.item_id = i.id and pc.location_id = v_loc.id) then
      raise exception 'سطر %: «%» يوجد لهذا الصنف بعض عمليات تعديل الرصيد لم يتم الموافقة عليها بعد', v_n, i.name_en;
    end if;
    select coalesce(sum(sb.qty_units), 0) into v_cur from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id;

    if jsonb_typeof(r -> 'months') = 'array' and jsonb_array_length(r -> 'months') > 0 then
      v_mtot := 0;
      v_mseen := '{}';
      for m in select * from jsonb_array_elements(r -> 'months') loop
        v_month := nullif(m ->> 'month', '');
        if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then
          raise exception 'سطر %: «%» تاريخ الصلاحية مش مظبوط', v_n, i.name_en;
        end if;
        if coalesce(v_month, '-') = any (v_mseen) then
          raise exception 'سطر %: «%» التاريخ المدخل موجود، يجب اختيار تاريخ مختلف', v_n, i.name_en;
        end if;
        v_mseen := v_mseen || coalesce(v_month, '-');
        v_mu := round((m ->> 'units')::numeric, 2);
        if v_mu is null or v_mu < 0 then raise exception 'سطر %: «%» اكتب الكمية لكل تاريخ', v_n, i.name_en; end if;
        v_mtot := v_mtot + v_mu;
      end loop;
      if v_mtot <> v_want then
        raise exception 'سطر %: «%» مجموع التواريخ (%) غير «الكمية بعد» (%)', v_n, i.name_en, v_mtot, v_want;
      end if;
      insert into ph.pending_counts (item_id, location_id, units, units_before, months, scope, client_uuid)
      values (i.id, v_loc.id, v_want, v_cur,
              (select jsonb_agg(jsonb_build_object('month', nullif(x ->> 'month', ''), 'units', round((x ->> 'units')::numeric, 2))) from jsonb_array_elements(r -> 'months') x),
              v_scope, v_uuid);
      v_pend := v_pend + 1;
      continue;
    end if;

    if exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units < 0) then
      raise exception 'سطر %: «%» عليه تاريخ صلاحية رصيده سالب: اكتبه من «جدول تعديل الكمية» (F2)', v_n, i.name_en;
    end if;
    if v_want = v_cur then
      update ph.items set last_counted = now() where id = i.id;   -- مطابق: اتجرد ومفيش حاجة تتعدل
      v_same := v_same + 1;
      continue;
    end if;
    insert into ph.pending_counts (item_id, location_id, units, units_before, scope, client_uuid)
    values (i.id, v_loc.id, v_want, v_cur, v_scope, v_uuid);
    v_pend := v_pend + 1;
  end loop;
  return jsonb_build_object('deferred', true, 'pending', v_pend, 'same', v_same, 'counted', v_n, 'changed', 0, 'nos', '[]'::jsonb, 'repeat', false);
end $$;
revoke all on function ph.save_stock_count(jsonb) from public, anon;
grant execute on function ph.save_stock_count(jsonb) to authenticated;

-- ------------------------------------------------------------------------ «تعديلات للأصناف تحتاج لموافقة مشرف»
-- "apply" = الكمية اللي هتتحط لو اتوافق دلوقتي: المعدود + (الرصيد دلوقتي − الرصيد ساعة الجرد)، وماتنزلش تحت الصفر.
-- "stale" = جرد بالتواريخ والرصيد اتغير بعده (مايتوافقش عليه: يتمسح ويتجرد تاني)
create function ph.pending_counts_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'item_id', x.item_id, 'name', x.name_en, 'parts', x.pack_parts, 'price', x.public_price,
             'location_id', x.location_id, 'store', x.store, 'op', x.scope, 'units', x.units, 'before', x.units_before, 'now', x.cur,
             'months', x.months, 'stale', x.months is not null and x.cur <> x.units_before,
             'apply', case when x.months is null then greatest(0, x.units + x.cur - x.units_before) else x.units end,
             'by', x.by_name, 'at', to_char(x.counted_at at time zone v_tz, 'YYYY/MM/DD HH24:MI')) order by x.counted_at, x.id)
    from (select pc.*, i.name_en, i.pack_parts, i.public_price, l.name as store,
                 (select coalesce(sum(sb.qty_units), 0) from ph.stock_balances sb where sb.item_id = pc.item_id and sb.location_id = pc.location_id) as cur,
                 (select s.name from ph.staff s where s.user_id = pc.by_user) as by_name
          from ph.pending_counts pc join ph.items i on i.id = pc.item_id join ph.locations l on l.id = pc.location_id) x), '[]'::jsonb);
end $$;

-- «حفظ»: {"ids": [...], "client_uuid"} ← التعديلات دي بتتحط على المخزون (مستند جرد لكل مخزن) وبتتشال من القايمة
create function ph.pending_count_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_ids   bigint[];
  v_rows  jsonb := '[]';
  v_scope text;
  x       record;
  v_cur   numeric;
  v_n     integer := 0;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null and exists (select 1 from ph.stock_counts c where c.client_uuid = v_uuid) then
    return jsonb_build_object('nos', (select jsonb_agg(c.no order by c.id) from ph.stock_counts c where c.client_uuid = v_uuid), 'approved', 0, 'repeat', true);
  end if;
  select coalesce(array_agg(distinct e::bigint), '{}') into v_ids from jsonb_array_elements_text(coalesce(p -> 'ids', '[]'::jsonb)) e;
  if cardinality(v_ids) = 0 then raise exception 'لم يتم اختيار اى صنف'; end if;
  for x in select pc.*, i.name_en from ph.pending_counts pc join ph.items i on i.id = pc.item_id
           where pc.id = any (v_ids) order by pc.counted_at, pc.id for update of pc loop
    v_n := v_n + 1;
    perform 1 from ph.stock_balances sb where sb.item_id = x.item_id and sb.location_id = x.location_id for update;
    select coalesce(sum(sb.qty_units), 0) into v_cur from ph.stock_balances sb where sb.item_id = x.item_id and sb.location_id = x.location_id;
    if x.months is not null then
      if v_cur <> x.units_before then
        raise exception '«%» رصيده اتغير من وقت الجرد (كان % وبقى %): التعديل بالتواريخ مايتوافقش عليه، امسحه واجرده تاني', x.name_en, x.units_before, v_cur;
      end if;
      v_rows := v_rows || jsonb_build_object('item_id', x.item_id, 'location_id', x.location_id, 'units', x.units, 'months', x.months);
    else
      v_rows := v_rows || jsonb_build_object('item_id', x.item_id, 'location_id', x.location_id, 'units', greatest(0, x.units + v_cur - x.units_before));
    end if;
    v_scope := coalesce(v_scope, x.scope);
  end loop;
  if v_n = 0 then raise exception 'التعديلات المختارة مش موجودة: حد وافق عليها أو مسحها'; end if;
  if v_n < cardinality(v_ids) then raise exception 'فيه تعديلات من المختارة اتشالت من شوية: اقفل القايمة وافتحها تاني'; end if;
  v_res := ph.apply_stock_count(jsonb_build_object('client_uuid', v_uuid, 'scope', left('موافقة المشرف: ' || v_scope, 120), 'rows', v_rows));
  delete from ph.pending_counts pc where pc.id = any (v_ids);
  return v_res || jsonb_build_object('approved', v_n);
end $$;

-- «حذف» ← «متأكد من حذف هذه العملية؟»: التعديلات بتتشال من غير ما المخزون يتغير
create function ph.pending_count_delete(p_ids bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'لم يتم اختيار اى صنف'; end if;
  delete from ph.pending_counts pc where pc.id = any (p_ids);
  get diagnostics v_n = row_count;
  return jsonb_build_object('deleted', v_n, 'left', (select count(*) from ph.pending_counts));
end $$;

-- من شاشة الجرد: «هل تود ازالة هذه التعديلات للبدء من جديد؟» ← نعم
create function ph.pending_count_clear(p_item bigint, p_store integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_count();
  delete from ph.pending_counts pc where pc.item_id = p_item and pc.location_id = p_store;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/pending_counts_list', '{adjust}'), ('rpc/pending_count_approve', '{adjust}'), ('rpc/pending_count_delete', '{adjust}'),
  ('rpc/pending_count_clear', '{stockcount}');

revoke all on function ph.pending_counts_list() from public, anon;
grant execute on function ph.pending_counts_list() to authenticated;
revoke all on function ph.pending_count_approve(jsonb) from public, anon;
grant execute on function ph.pending_count_approve(jsonb) to authenticated;
revoke all on function ph.pending_count_delete(bigint[]) from public, anon;
grant execute on function ph.pending_count_delete(bigint[]) to authenticated;
revoke all on function ph.pending_count_clear(bigint, integer) from public, anon;
grant execute on function ph.pending_count_clear(bigint, integer) to authenticated;

-- + deferred_count. الباقي زي 202612109500
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric;
begin
  perform ph.require_role(array['owner']);
  if char_length(btrim(coalesce(p ->> 'pharmacy_name', ''))) < 2 then raise exception 'اكتب اسم المنشأة'; end if;
  if coalesce((p ->> 'day_starts_at')::integer, 6) not between 0 and 12 then raise exception 'بداية اليوم من 0 لـ 12 الصبح'; end if;
  select coalesce(array_agg(btrim(d) order by n), '{}') into v_dirs
  from jsonb_array_elements_text(coalesce(p -> 'backup_dirs', '[]'::jsonb)) with ordinality x (d, n) where btrim(d) <> '';
  if cardinality(v_dirs) not between 1 and 3 then raise exception 'مكان النسخ الاحتياطية: من مكان لـ 3'; end if;
  if exists (select 1 from unnest(v_dirs) d where d !~ '^[A-Za-z]:\\' or d ~ '[<>"|?*]' or char_length(d) > 200) then
    raise exception 'مكان النسخ لازم يبقى فولدر على الجهاز، زي D:\AgzaBackups';
  end if;
  select coalesce(array_agg(left(btrim(coalesce(x.l, '')), 60) order by x.n), '{}') into v_lines
  from jsonb_array_elements_text(coalesce(p -> 'receipt_lines', '[]'::jsonb)) with ordinality x (l, n) where x.n <= 5;
  if coalesce(p ->> 'receipt_order', 'sale') not in ('sale', 'abc', 'abc_grouped') then raise exception 'ترتيب الأصناف في الإيصال مش معروف'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) < 0 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) < 0 then
    raise exception 'نسبة الخصم مابتبقاش بالسالب';
  end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) > 100 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) > 100 then
    raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%';
  end if;
  v_keep := round(coalesce(nullif(p ->> 'drawer_keep', '')::numeric, 0), 2);
  if p ? 'drawer_keep' and (v_keep < 0 or v_keep >= 1000000) then raise exception 'المبلغ الذى سيبقى بالخزينة: من صفر لأقل من مليون'; end if;
  update ph.settings set
    pharmacy_name = left(btrim(p ->> 'pharmacy_name'), 120),
    name_en = nullif(left(btrim(coalesce(p ->> 'name_en', '')), 120), ''),
    address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    city = nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''),
    tel = nullif(left(btrim(coalesce(p ->> 'tel', '')), 40), ''),
    tel2 = nullif(left(btrim(coalesce(p ->> 'tel2', '')), 40), ''),
    cashier_name = coalesce(nullif(left(btrim(coalesce(p ->> 'cashier_name', '')), 40), ''), 'POS'),
    day_starts_at = coalesce((p ->> 'day_starts_at')::smallint, day_starts_at),
    backup_dirs = v_dirs,
    backup_every_hours = least(greatest(coalesce((p ->> 'backup_every_hours')::integer, 0), 0), 24),
    backup_keep = least(greatest(coalesce((p ->> 'backup_keep')::integer, 8), 1), 60),
    receipt_lines = case when p ? 'receipt_lines' then v_lines else receipt_lines end,
    receipt_after_cash = coalesce((p ->> 'receipt_after_cash')::boolean, receipt_after_cash),
    receipt_after_credit = coalesce((p ->> 'receipt_after_credit')::boolean, receipt_after_credit),
    receipt_copies = least(greatest(coalesce((p ->> 'receipt_copies')::integer, receipt_copies), 1), 5),
    receipt_order = coalesce(p ->> 'receipt_order', receipt_order),
    max_discount = case when p ? 'max_discount' then nullif(round(coalesce(nullif(p ->> 'max_discount', '')::numeric, 0), 2), 0) else max_discount end,
    hd_max_discount = case when p ? 'hd_max_discount' then nullif(round(coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0), 2), 0) else hd_max_discount end,
    drawer_keep = case when p ? 'drawer_keep' then v_keep else drawer_keep end,
    backup_on_exit = coalesce((p ->> 'backup_on_exit')::boolean, backup_on_exit),
    backup_idle_minutes = case when p ? 'backup_idle_minutes' then least(greatest(coalesce(nullif(p ->> 'backup_idle_minutes', '')::integer, 0), 0), 600) else backup_idle_minutes end,
    use_cash_customers = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers),
    -- «لازم يتختار» من غير «استخدام العملاء النقدى» مالوش معنى: بيتقفل معاه
    cash_customer_must = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers) and coalesce((p ->> 'cash_customer_must')::boolean, cash_customer_must),
    deferred_count = coalesce((p ->> 'deferred_count')::boolean, deferred_count),
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;
