-- أجزا (2026-12-09): «تعديل المخزون» (Ctrl+B): «المخزن» + زرار اختيار زي فارما فلاي (frmStockAdjustment cmdSelectStore / lblStore،
--   و«المخزن الافتراضى - …»). ph.adjust_item بياخد p_store (فاضي = المخزن الافتراضي) والرصيد والصلاحيات من المخزن ده،
--   و ph.save_stock_adjust بياخد location_id في الطلب (فاضي = الافتراضي).
-- الرجوع: drop function ph.adjust_item(text, integer); ph.adjust_item(text) زي 202612092100 (بصلاحيات authenticated بس)،
--   و ph.save_stock_adjust زي 202612072100.

drop function ph.adjust_item(text);

-- نفس 202612092100 + المخزن المختار
create function ph.adjust_item(q text, p_store integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select coalesce((select l.id from ph.locations l where l.id = p_store),
                    (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1)) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price, 'pack_parts', i.pack_parts,
    'active', i.active, 'track_stock', i.track_stock,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = (select id from loc)), 0),
    'has_expiry', case when exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = i.id) then false end,
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('expiry', x.expiry, 'qty', x.qty) order by x.expiry nulls last)
      from (select to_char(bt.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
            from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
            where sb.item_id = i.id and sb.location_id = (select id from loc)
            group by 1 having sum(sb.qty_units) <> 0) x), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager'])
$$;

-- نفس 202612072100 + location_id في الطلب
-- {"client_uuid": …, "location_id": 2|null, "lines": [{"item_id": 5, "op": "add"|"deduct"|"zero"|"waste", "units": 3, "expiry": "2028-07"|null}]}
create or replace function ph.save_stock_adjust(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_loc   ph.locations;
  v_main  ph.stock_adjustments;
  v_waste ph.stock_adjustments;
  v_doc   ph.stock_adjustments;
  l       jsonb;
  i       ph.items;
  r       record;
  v_op    text;
  v_units numeric;
  v_month text;
  v_left  numeric;
  v_have  numeric;
  v_batch bigint;
  v_cost  numeric;
  v_n     integer := 0;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into v_main from ph.stock_adjustments where client_uuid = v_uuid;
    if found then return jsonb_build_object('no', v_main.no, 'lines', 0, 'repeat', true); end if;
  end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش سطور'; end if;
  if nullif(p ->> 'location_id', '') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::integer;
    if not found then raise exception 'المخزن ده مش موجود'; end if;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
    if not found then raise exception 'مفيش مخزن افتراضي'; end if;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    v_op := l ->> 'op';
    if v_op is null or v_op not in ('add', 'deduct', 'zero', 'waste') then raise exception 'سطر %: العملية مش معروفة', v_n; end if;
    select * into i from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    v_units := coalesce((l ->> 'units')::numeric, 0);
    v_month := nullif(l ->> 'expiry', '');
    if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'سطر %: تاريخ الصلاحية مش مظبوط', v_n; end if;
    if v_op <> 'zero' and (v_units <= 0 or v_units <> trunc(v_units)) then raise exception 'سطر %: اكتب الكمية', v_n; end if;

    -- المستند: الهالك لوحده (سبب «تالف»)، والباقي مستند «تعديل المخزون»
    if v_op = 'waste' then
      if v_waste.id is null then
        insert into ph.stock_adjustments (no, location_id, reason, note, client_uuid)
        values (ph.next_doc_no('ADJ', v_loc.branch_id), v_loc.id, 'damaged', 'خصم تحت بند هادر',
                case when v_main.id is null then v_uuid end)
        returning * into v_waste;
      end if;
      v_doc := v_waste;
    else
      if v_main.id is null then
        insert into ph.stock_adjustments (no, location_id, reason, note, client_uuid)
        values (ph.next_doc_no('ADJ', v_loc.branch_id), v_loc.id, 'other', 'تعديل المخزون',
                case when v_waste.id is null then v_uuid end)
        returning * into v_main;
      end if;
      v_doc := v_main;
    end if;

    -- رصيد الصنف في المخزن متقفل لحد آخر العملية
    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id for update;

    if v_op = 'add' then
      if v_month is null and exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then
        raise exception 'سطر %: «%» له تاريخ صلاحية، اكتبه', v_n, i.name_en;
      end if;
      select b.id, b.unit_cost into v_batch, v_cost from ph.batches b
      where b.item_id = i.id and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month
      order by b.id desc limit 1;
      if not found then
        select b.unit_cost into v_cost from ph.batches b where b.item_id = i.id and b.unit_cost is not null order by b.id desc limit 1;
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (i.id, (v_month || '-28')::date, i.public_price, v_cost, 'unbatched') returning id into v_batch;
      end if;
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (i.id, v_batch, v_loc.id, v_units, v_cost, 'adjust', v_doc.id);

    elsif v_op = 'zero' then
      for r in select sb.batch_id, sb.qty_units, b.unit_cost from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units <> 0
               order by sb.qty_units desc loop       -- الموجب الأول: المجموع مايعدّيش تحت الصفر في النص
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (i.id, r.batch_id, v_loc.id, -r.qty_units, r.unit_cost, 'adjust', v_doc.id);
      end loop;

    else      -- خصم وهالك: من الصلاحية المختارة بس
      select coalesce(sum(sb.qty_units), 0) into v_have
      from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
        and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month);
      if v_have < v_units then
        raise exception 'سطر %: «%» الكمية أكتر من الموجود%', v_n, i.name_en,
          case when v_month is null then '' else ' بنفس تاريخ الصلاحية' end;
      end if;
      v_left := v_units;
      for r in select sb.batch_id, sb.qty_units, b.unit_cost from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
                 and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month)
               order by b.expiry nulls last, b.id loop
        exit when v_left <= 0;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (i.id, r.batch_id, v_loc.id, -least(v_left, r.qty_units), r.unit_cost, 'adjust', v_doc.id);
        v_left := v_left - least(v_left, r.qty_units);
      end loop;
    end if;
  end loop;

  return jsonb_build_object('no', coalesce(v_main.no, v_waste.no), 'waste_no', case when v_main.id is not null then v_waste.no end,
                            'lines', v_n, 'repeat', false, 'store', v_loc.name);
end $$;

revoke all on function ph.adjust_item(text, integer) from public, anon;
grant execute on function ph.adjust_item(text, integer) to authenticated;
