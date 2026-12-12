-- 202612122400_agza_transfer_drop_shortage — أجزا (2026-12-12): «تحويل بضائع بين المخازن» بيشيل الصنف من النواقص زي فارما فلاي.
--   فارما فلاي: كل سطر في شاشة التحويل عليه RemoveFromReorder (exe 0x114A08)، ومفتاح R «الغاء حذف الصنف من تقرير النواقص»،
--   والحفظ بيعمل للأصناف دي «Update Items Set ReorderVisible=0, ReOrderDifficult=0, ReorderStatus=Null, VendorIDBag=Null» (exe 0x115F54).
--   هنا: السطر عليه drop_shortage؛ الحفظ بيشيل الصنف المعلّم من «نواقص كل الشركات» و«النواقص العامة» والشنطة وبيمسح ملاحظة الطلب.
--   الشاشة بتعلّم السطور لوحدها لما المنقول اليه مخزن الهالك (منتهي ومارجعش، فمالوش لازمة يرجع النواقص)، وR على السطر بتشيل العلامة
--   أو ترجّعها: اختياري زي فارما فلاي. الشيل للمالك بس زي «شيل صنف من النواقص» (ph.shortage_remove)، والتحويل مابيرجّعش الصنف للنواقص:
--   بيرجع بإيد المالك. الرد فيه dropped = عدد الأصناف اللي كانت في النواقص واتشالت.
-- الرجوع: save_transfer من 202612081400، transfer_view من 202612094200؛ alter table ph.transfer_lines drop column drop_shortage;

alter table ph.transfer_lines add column drop_shortage boolean not null default false;
comment on column ph.transfer_lines.drop_shortage is 'الصنف اتشال من النواقص مع التحويل ده (فارما فلاي RemoveFromReorder)';

-- {"client_uuid", "from": 2, "to": 1, "note": "…", "lines": [{"item_id": 5, "expiry": "2028-07"|null, "units": 6, "memo": "…", "drop": true}]}
-- زي 202612081400 + drop
create or replace function ph.save_transfer(p jsonb) returns jsonb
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
  v_drop  boolean;
  v_owner boolean := ph.has_role(array['owner']);
  v_out   integer := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is not null then
    select * into t from ph.transfers x where x.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('no', t.no, 'lines', (select count(*) from ph.transfer_lines x where x.transfer_id = t.id), 'repeat', true, 'dropped', 0);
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
    if jsonb_typeof(l -> 'drop') not in ('boolean', 'null') then raise exception 'سطر %: علامة النواقص يا اه يا لا', v_n; end if;
    v_drop := coalesce((l ->> 'drop')::boolean, false);
    if v_drop and not v_owner then
      raise exception 'سطر %: شيل صنف من النواقص للمالك بس', v_n using errcode = '42501';
    end if;

    insert into ph.transfer_lines (transfer_id, line_no, item_id, qty_units, expiry_month, memo, drop_shortage)
    values (t.id, v_n, i.id, v_units, v_month, nullif(left(btrim(coalesce(l ->> 'memo', '')), 200), ''), v_drop);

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

    -- زي فارما فلاي: من «نواقص كل الشركات» و«النواقص العامة» والشنطة، وملاحظة الطلب بتتمسح (الصنف اللي في سطرين بيتعد مرة)
    if v_drop then
      update ph.items x set reorder_visible = false, reorder_general = false, bag_id = null, reorder_note = null, updated_at = now()
      where x.id = i.id and (x.reorder_visible or x.reorder_general or x.bag_id is not null or x.reorder_note is not null);
      if found then v_out := v_out + 1; end if;
    end if;
  end loop;

  update ph.transfers set status = 'posted', posted_at = now(), no = ph.next_doc_no('TR', v_from.branch_id)
  where id = t.id returning no into t.no;
  return jsonb_build_object('no', t.no, 'lines', v_n, 'repeat', false, 'dropped', v_out);
end $$;

-- زي 202612094200 + drop على السطر (ورقة «طباعة» بتقول الصنف اتشال من النواقص)
create or replace function ph.transfer_view(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t ph.transfers;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into t from ph.transfers x where x.id = p_id and x.status = 'posted';
  if not found then raise exception 'التحويل ده مش موجود'; end if;
  return jsonb_build_object(
    'id', t.id, 'no', t.no, 'at', coalesce(t.posted_at, t.created_at), 'from', t.from_location, 'to', t.to_location,
    'from_name', (select l.name from ph.locations l where l.id = t.from_location),
    'to_name', (select l.name from ph.locations l where l.id = t.to_location), 'note', t.note,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', tl.item_id, 'name', i.name_en, 'price', i.public_price, 'parts', i.pack_parts,
               'expiry', tl.expiry_month, 'units', tl.qty_units, 'memo', tl.memo, 'drop', tl.drop_shortage) order by tl.line_no)
      from ph.transfer_lines tl join ph.items i on i.id = tl.item_id
      where tl.transfer_id = t.id), '[]'::jsonb));
end $$;
