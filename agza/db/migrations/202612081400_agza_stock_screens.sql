-- 202612081400_agza_stock_screens — أجزا (2026-12-08): «تحويل بضائع بين المخازن» (Shift+F12) و«جرد المخزون» (Ctrl+U) زي فارما فلاي.
--   التحويل: السطر = صنف + صلاحية من اللي عليه رصيد في المخزن المنقول منه + عبوة ووحدة + ملاحظة على الصنف (M). نفس التشغيلة بتتنقل
--   زي ما هي (والمنتهية كمان: دي اللي بتروح مخزن الهالك). «خيارات»: سطور فاتورة مشتريات برقمها، أو اللي صلاحيته أقل من تاريخ.
--   فارما فلاي: Transfers / TransferedItems، وفي كارت الصنف العملية 20 (خارج) و21 (داخل) بنفس الصلاحية.
--   الجرد: «لم يتم جردها منذ» ← الفئات ← من صنف لصنف ← سطر لكل صنف × مخزن ← «الكمية بعد» ← «تعديل الكمية». النقص بيطلع من الأقرب
--   صلاحية، والزيادة على آخر تشغيلة للصنف. الصنف اللي عليه صلاحية رصيدها سالب [X] مايتعدلش من هنا (Ctrl+B) زي فارما فلاي.
--   «آخر جرد» لكل صنف = Items.LastCounted في فارما فلاي (بيتنقل)، والجرد بيكتبه حتى لو الكمية طلعت زي ما هي.
-- الرجوع: drop function ph.transfer_item(text, integer), ph.transfer_from_invoice(text, integer), ph.transfer_expiring(integer, date),
--   ph.save_transfer(jsonb), ph.count_names(date, integer[]), ph.count_sheet(date, integer[], text, text), ph.count_negative(),
--   ph.save_stock_count(jsonb), ph.import_last_counted(); drop trigger transfer_lines_no on ph.transfer_lines; drop function ph.transfer_line_no();
--   alter table ph.items drop column last_counted; alter table stage.items drop column last_counted;
--   alter table ph.stock_counts drop column client_uuid; alter table ph.transfers drop column client_uuid;
--   alter table ph.transfer_lines drop constraint transfer_lines_pkey, drop column line_no, drop column expiry_month, drop column memo,
--     add primary key (transfer_id, item_id);

alter table ph.items add column last_counted timestamptz;
alter table stage.items add column last_counted timestamp;

-- التحويل: الحفظ مرة واحدة (لو الشاشة بعتت تاني مايتسجلش مرتين)، والصنف ممكن ييجي في كذا سطر بصلاحيات مختلفة
alter table ph.transfers add column client_uuid uuid unique;
alter table ph.transfer_lines disable trigger transfer_lines_locked;
alter table ph.transfer_lines
  add column line_no integer,
  add column expiry_month text check (expiry_month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  add column memo text check (char_length(memo) <= 200);
update ph.transfer_lines t set line_no = x.rn
from (select transfer_id, item_id, row_number() over (partition by transfer_id order by item_id) as rn from ph.transfer_lines) x
where x.transfer_id = t.transfer_id and x.item_id = t.item_id;
alter table ph.transfer_lines alter column line_no set not null;
alter table ph.transfer_lines drop constraint transfer_lines_pkey;
alter table ph.transfer_lines add primary key (transfer_id, line_no);
alter table ph.transfer_lines enable trigger transfer_lines_locked;
-- اللي بيضيف سطر من غير رقم (الطريقة القديمة: transfer_id, item_id, qty_units): الرقم اللي بعد آخر سطر في نفس التحويل
create function ph.transfer_line_no() returns trigger language plpgsql security definer set search_path = ph, pg_temp as $$
begin
  if new.line_no is null then
    select coalesce(max(x.line_no), 0) + 1 into new.line_no from ph.transfer_lines x where x.transfer_id = new.transfer_id;
  end if;
  return new;
end $$;
revoke all on function ph.transfer_line_no() from public, anon, authenticated;
create trigger transfer_lines_no before insert on ph.transfer_lines for each row execute function ph.transfer_line_no();

alter table ph.stock_counts add column client_uuid uuid;
create index on ph.stock_counts (client_uuid) where client_uuid is not null;

-- النقل (بعد ph.import_history): «آخر جرد» لكل صنف
create function ph.import_last_counted() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_n   integer;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i set last_counted = s.last_counted at time zone v_tz
  from stage.items s
  where s.code = i.id and s.last_counted > '2000-01-01' and i.last_counted is distinct from (s.last_counted at time zone v_tz);
  get diagnostics v_n = row_count;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('last_counted', v_n) where id = v_run;
  return jsonb_build_object('last_counted', v_n);
end $$;
revoke all on function ph.import_last_counted() from public, anon, authenticated;

-- ------------------------------------------------------------------ «تحويل بضائع من مخزن الى آخر»
-- الصنف بكوده أو باركوده، وصلاحياته اللي عليها رصيد في المخزن المنقول منه (الشهر 'YYYY-MM'، والمنتهية كمان)
create function ph.transfer_item(q text, p_from integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q) limit 1),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price, 'pack_parts', i.pack_parts,
    'active', i.active, 'track_stock', i.track_stock,
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('expiry', x.expiry, 'qty', x.qty) order by x.expiry nulls last)
      from (select to_char(bt.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
            from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
            where sb.item_id = i.id and sb.location_id = p_from and sb.qty_units > 0
            group by 1) x), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- «تحميل الأصناف من فاتورة مشتريات معلوم رقمها»: رقمها في فارما فلاي أو رقمنا أو رقم فاتورة المورد. have = الموجود في المخزن بنفس الصلاحية
create function ph.transfer_from_invoice(p_no text, p_from integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := btrim(coalesce(p_no, ''));
  v   ph.purchase_invoices;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_q = '' then raise exception 'اكتب رقم الفاتورة'; end if;
  select * into v from ph.purchase_invoices pi
  where pi.status = 'posted' and (pi.legacy_no = v_q or upper(pi.no) = upper(v_q))
  order by pi.id desc limit 1;
  if not found then
    select * into v from ph.purchase_invoices pi where pi.status = 'posted' and pi.supplier_doc_no = v_q order by pi.id desc limit 1;
  end if;
  if not found then raise exception 'مفيش فاتورة مشتريات بالرقم ده'; end if;
  return jsonb_build_object(
    'no', coalesce(v.legacy_no, v.no), 'supplier', (select s.name from ph.suppliers s where s.id = v.supplier_id),
    'location_id', v.location_id, 'location', (select l.name from ph.locations l where l.id = v.location_id),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name_en', x.name_en, 'price', x.price, 'pack_parts', x.pack_parts,
               'expiry', x.expiry, 'units', x.units,
               'have', (select coalesce(sum(sb.qty_units), 0) from ph.stock_balances sb join ph.batches bb on bb.id = sb.batch_id
                        where sb.item_id = x.item_id and sb.location_id = p_from and sb.qty_units > 0
                          and to_char(bb.expiry, 'YYYY-MM') is not distinct from x.expiry)) order by x.first_line)
      from (select i.id as item_id, i.name_en, i.public_price as price, i.pack_parts, to_char(coalesce(b.expiry, l.expiry), 'YYYY-MM') as expiry,
                   round(sum((l.packs + l.bonus_packs) * i.pack_parts), 2) as units, min(l.id) as first_line
            from ph.purchase_invoice_lines l
            join ph.items i on i.id = l.item_id
            left join ph.batches b on b.id = l.batch_id
            where l.invoice_id = v.id and i.track_stock
            group by 1, 2, 3, 4, 5) x), '[]'::jsonb));
end $$;

-- «تحميل الأصناف التى يقل تاريخ صلاحيتها عن تاريخ معين»: كل اللي عليه رصيد في المخزن وصلاحيته قبل التاريخ
create function ph.transfer_expiring(p_from integer, p_before date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_before is null then raise exception 'اختار التاريخ'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name_en', i.name_en, 'price', i.public_price, 'pack_parts', i.pack_parts,
             'expiry', x.expiry, 'units', x.qty, 'have', x.qty) order by upper(i.name_en), x.expiry)
    from (select sb.item_id, to_char(b.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
          from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
          where sb.location_id = p_from and sb.qty_units > 0 and b.expiry < p_before
          group by 1, 2) x
    join ph.items i on i.id = x.item_id
    where i.track_stock), '[]'::jsonb);
end $$;

-- {"client_uuid", "from": 2, "to": 1, "note": "…", "lines": [{"item_id": 5, "expiry": "2028-07"|null, "units": 6, "memo": "…"}]}
-- expiry فاضي = التشغيلات اللي مالهاش تاريخ. الكل بيتحفظ مرة واحدة، وسطر غلط يلغي الحفظ كله
create function ph.save_transfer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_from  ph.locations;
  v_to    ph.locations;
  t       ph.transfers;
  l       jsonb;
  i       ph.items;
  r       record;
  v_n     integer := 0;
  v_units numeric;
  v_month text;
  v_have  numeric;
  v_left  numeric;
  v_take  numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is not null then
    select * into t from ph.transfers x where x.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('no', t.no, 'lines', (select count(*) from ph.transfer_lines x where x.transfer_id = t.id), 'repeat', true);
    end if;
  end if;
  select * into v_from from ph.locations x where x.id = (p ->> 'from')::smallint;
  if not found then raise exception 'اختار المخزن المنقول منه'; end if;
  select * into v_to from ph.locations x where x.id = (p ->> 'to')::smallint;
  if not found then raise exception 'اختار المخزن المنقول اليه'; end if;
  if v_from.id = v_to.id then raise exception 'المخزن المنقول اليه لازم يبقى غير المنقول منه'; end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش سطور'; end if;

  insert into ph.transfers (from_location, to_location, note, client_uuid)
  values (v_from.id, v_to.id, nullif(left(btrim(coalesce(p ->> 'note', '')), 300), ''), v_uuid)
  returning * into t;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    v_units := round(coalesce((l ->> 'units')::numeric, 0), 2);
    if v_units <= 0 then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    v_month := nullif(l ->> 'expiry', '');
    if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'سطر %: تاريخ الصلاحية مش مظبوط', v_n; end if;

    insert into ph.transfer_lines (transfer_id, line_no, item_id, qty_units, expiry_month, memo)
    values (t.id, v_n, i.id, v_units, v_month, nullif(left(btrim(coalesce(l ->> 'memo', '')), 200), ''));

    -- رصيد الصنف في المخزن المنقول منه متقفل لحد آخر العملية
    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_from.id for update;
    select coalesce(sum(sb.qty_units), 0) into v_have
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
    where sb.item_id = i.id and sb.location_id = v_from.id and sb.qty_units > 0
      and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month;
    if v_have < v_units then
      raise exception 'سطر %: «%» الكمية أكتر من الموجود في % بنفس تاريخ الصلاحية', v_n, i.name_en, v_from.name;
    end if;
    v_left := v_units;
    for r in select sb.batch_id, sb.qty_units, b.unit_cost
             from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
             where sb.item_id = i.id and sb.location_id = v_from.id and sb.qty_units > 0
               and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month
             order by b.expiry nulls last, b.id loop
      exit when v_left <= 0;
      v_take := least(v_left, r.qty_units);
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (i.id, r.batch_id, v_from.id, -v_take, r.unit_cost, 'transfer', t.id),
             (i.id, r.batch_id, v_to.id, v_take, r.unit_cost, 'transfer', t.id);
      v_left := v_left - v_take;
    end loop;
  end loop;

  update ph.transfers set status = 'posted', posted_at = now(), no = ph.next_doc_no('TR', v_from.branch_id)
  where id = t.id returning no into t.no;
  return jsonb_build_object('no', t.no, 'lines', v_n, 'repeat', false);
end $$;

-- ------------------------------------------------------------------ «جرد المخزون» (Ctrl+U)
-- الأصناف اللي ليها رصيد (أو كان ليها) في مخزن، في الفئات المختارة (فاضي = الكل)، وماتجردتش من التاريخ (فاضي = الكل).
-- الترتيب بالاسم: نفس ترتيب «من صنف لصنف»
create function ph.count_names(p_since date, p_cats integer[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_en) order by upper(i.name_en), i.id)
    from ph.items i
    where i.track_stock
      and exists (select 1 from ph.stock_balances sb where sb.item_id = i.id)
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')), '[]'::jsonb);
end $$;

-- «نتيجة البحث لجرد المخزون»: سطر لكل صنف × مخزن. x = عليه صلاحية رصيدها سالب (مايتعدلش من هنا)
create function ph.count_sheet(p_since date, p_cats integer[], p_from text, p_to text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price,
             'location_id', b.location_id, 'store', l.name, 'units', b.units, 'x', b.neg) order by upper(i.name_en), i.id, b.location_id)
    from ph.items i
    join (select sb.item_id, sb.location_id, sum(sb.qty_units) as units, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb group by 1, 2) b on b.item_id = i.id
    join ph.locations l on l.id = b.location_id
    where i.track_stock
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')
      and (nullif(p_from, '') is null or upper(i.name_en) >= upper(p_from))
      and (nullif(p_to, '') is null or upper(i.name_en) <= upper(p_to))), '[]'::jsonb);
end $$;

-- «طباعة قائمة بالأصناف ذات الأرصدة السالبة»: الصنف × المخزن اللي رصيده سالب أو عليه صلاحية رصيدها سالب
create function ph.count_negative() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'store', l.name, 'units', b.units,
             'neg', b.neg_list) order by upper(i.name_en), i.id, l.id)
    from (select sb.item_id, sb.location_id, sum(sb.qty_units) as units,
                 string_agg(case when sb.qty_units < 0 then coalesce(to_char(bt.expiry, 'MM/YYYY'), '—') || ': ' || sb.qty_units end, '، '
                            order by bt.expiry nulls last) as neg_list
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          group by 1, 2
          having bool_or(sb.qty_units < 0)) b
    join ph.items i on i.id = b.item_id
    join ph.locations l on l.id = b.location_id
    where i.track_stock), '[]'::jsonb);
end $$;

-- «تعديل الكمية»: {"client_uuid", "rows": [{"item_id", "location_id", "units"}]} units = «الكمية بعد» بالوحدات.
-- مستند جرد لكل مخزن فيه فرق (CNT-…)، والنقص من الأقرب صلاحية والزيادة على آخر تشغيلة. «آخر جرد» بيتكتب لكل الأصناف اللي اتجردت
create function ph.save_stock_count(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid    uuid := nullif(p ->> 'client_uuid', '')::uuid;
  r         jsonb;
  i         ph.items;
  v_loc     ph.locations;
  v_docs    jsonb := '{}';
  v_seen    text[] := '{}';
  v_key     text;
  v_cid     bigint;
  v_want    numeric;
  v_cur     numeric;
  v_diff    numeric;
  v_left    numeric;
  v_take    numeric;
  v_batch   bigint;
  v_bqty    numeric;
  b         record;
  v_n       integer := 0;
  v_changed integer := 0;
  v_nos     jsonb := '[]';
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null and exists (select 1 from ph.stock_counts c where c.client_uuid = v_uuid) then
    return jsonb_build_object('nos', (select jsonb_agg(c.no order by c.id) from ph.stock_counts c where c.client_uuid = v_uuid), 'repeat', true);
  end if;
  if coalesce(jsonb_array_length(p -> 'rows'), 0) = 0 then raise exception 'مفيش أصناف اتجردت'; end if;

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

    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id for update;
    if exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units < 0) then
      raise exception 'سطر %: «%» عليه تاريخ صلاحية رصيده سالب: اعمله تعديل كمية من «تعديل المخزون» (Ctrl+B)', v_n, i.name_en;
    end if;
    select coalesce(sum(sb.qty_units), 0) into v_cur from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id;
    update ph.items set last_counted = now() where id = i.id;
    v_diff := v_want - v_cur;
    continue when v_diff = 0;
    v_changed := v_changed + 1;

    v_cid := (v_docs ->> v_loc.id::text)::bigint;
    if v_cid is null then
      insert into ph.stock_counts (location_id, scope, client_uuid)
      values (v_loc.id, left(coalesce(nullif(btrim(p ->> 'scope'), ''), 'جرد المخزون'), 120), v_uuid) returning id into v_cid;
      v_docs := v_docs || jsonb_build_object(v_loc.id::text, v_cid);
    end if;

    if v_diff < 0 then
      v_left := -v_diff;
      for b in select sb.batch_id, sb.qty_units from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
               order by bt.expiry nulls last, bt.id loop
        exit when v_left <= 0;
        v_take := least(v_left, b.qty_units);
        insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, b.batch_id, b.qty_units - v_take);
        v_left := v_left - v_take;
      end loop;
    else
      -- آخر تشغيلة للصنف في المخزن، أو آخر تشغيلة ليه، أو تشغيلة «من غير فاتورة» بآخر تكلفة معروفة
      select sb.batch_id, sb.qty_units into v_batch, v_bqty from ph.stock_balances sb
      where sb.item_id = i.id and sb.location_id = v_loc.id order by sb.batch_id desc limit 1;
      if not found then
        v_bqty := 0;
        select bt.id into v_batch from ph.batches bt where bt.item_id = i.id order by bt.id desc limit 1;
        if not found then
          insert into ph.batches (item_id, public_price, source) values (i.id, i.public_price, 'unbatched') returning id into v_batch;
        end if;
      end if;
      insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, v_batch, v_bqty + v_diff);
    end if;
  end loop;

  for v_cid in select (e.value)::bigint from jsonb_each_text(v_docs) e order by 1 loop
    v_nos := v_nos || to_jsonb(ph.post_stock_count(v_cid));
  end loop;
  return jsonb_build_object('nos', v_nos, 'counted', v_n, 'changed', v_changed, 'repeat', false);
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.transfer_item(text, integer)', 'ph.transfer_from_invoice(text, integer)', 'ph.transfer_expiring(integer, date)',
    'ph.save_transfer(jsonb)', 'ph.count_names(date, integer[])', 'ph.count_sheet(date, integer[], text, text)', 'ph.count_negative()',
    'ph.save_stock_count(jsonb)']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
