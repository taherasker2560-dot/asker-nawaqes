-- 202612250500_agza_no_expiry_items
-- المطلوب: صنف كارته «له تاريخ صلاحية: لا» وعنده تشغيلة قديمة بتاريخ (كان ليه تاريخ زمان) كان بيقف في «تبادل بضائع» (الداخل) و«ظبط الأرصدة» (زيادة)
--   برسالة «له تاريخ صلاحية، اكتبه»، والشاشة أصلًا مابتسألش عن صلاحيته. دلوقتي علامة الكارت هي اللي بتمشي، زي البيع والمرتجع والشرا.
--   وعمود «له تاريخ صلاحية» في تقرير الأصناف من علامة الكارت كمان.
-- الرجوع: ph.save_exchange_doc من 202612250200، وph.save_stock_adjust من أحدث ملف قبل ده ، وph.report_items (create or replace بنصها القديم).

CREATE OR REPLACE FUNCTION ph.save_exchange_doc(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_dir   text := p ->> 'direction';
  e       ph.exchanges;
  d       ph.exchange_docs;
  v_loc   ph.locations;
  l       jsonb;
  i       ph.items;
  r       record;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_qty   numeric;
  v_price numeric;
  v_line  numeric;
  v_sum   numeric := 0;
  v_over  numeric := 0;
  v_month text;
  v_have  numeric;
  v_left  numeric;
  v_batch bigint;
  v_cost  numeric;
  v_exp   date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into d from ph.exchange_docs x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', d.id, 'no', d.no, 'total', d.total, 'repeat', true); end if;
  end if;
  if v_dir is null or v_dir not in ('out', 'in') then raise exception 'نوع الحركة مش معروف'; end if;
  select * into e from ph.exchanges x where x.id = nullif(p ->> 'exchange_id', '')::bigint for update;
  if not found then raise exception 'اختار العملية'; end if;
  if e.settled then raise exception 'العملية دي اتقفلت (عمليات سابقة)'; end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف'; end if;
  select * into v_loc from ph.locations x where x.is_default_sale order by x.id limit 1;
  if not found then raise exception 'مفيش مخزن افتراضي'; end if;

  insert into ph.exchange_docs (no, exchange_id, direction, location_id, client_uuid)
  values (ph.next_doc_no(case v_dir when 'out' then 'XO' else 'XI' end, v_loc.branch_id, ph.business_day()), e.id, v_dir, v_loc.id, v_uuid)
  returning * into d;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = nullif(l ->> 'item_id', '')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    v_packs := round(coalesce(nullif(l ->> 'packs', '')::numeric, 0), 2);
    v_units := round(coalesce(nullif(l ->> 'units', '')::numeric, 0), 2);
    if i.pack_parts <= 1 and v_units > 0 then v_packs := v_packs + v_units; v_units := 0; end if;
    v_qty := v_packs * i.pack_parts + v_units;
    if v_packs < 0 or v_units < 0 or v_qty <= 0 or v_qty <> trunc(v_qty) then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    v_price := case when i.variable_price or i.public_price is null then nullif(l ->> 'price', '')::numeric else i.public_price end;
    if v_price is null or v_price < 0 then raise exception 'سطر %: «%» اكتب السعر', v_n, i.name_en; end if;
    v_month := nullif(l ->> 'expiry', '');
    if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'سطر %: تاريخ الصلاحية مش مظبوط', v_n; end if;
    v_line := ph.line_value(v_price, i.pack_parts, v_packs, v_units);
    v_exp := null;

    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id for update;
    if v_dir = 'out' then
      -- من الصلاحية اللي اتختارت بس، ومايعدّيش الموجود فيها
      select coalesce(sum(sb.qty_units), 0) into v_have
      from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
        and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month);
      if v_have < v_qty then
        raise exception 'سطر %: «%» الكمية أكتر من الموجود%', v_n, i.name_en,
          case when v_month is null then '' else ' بنفس تاريخ الصلاحية' end;
      end if;
      v_left := v_qty;
      for r in select sb.batch_id, sb.qty_units, b.unit_cost, b.expiry from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
                 and (v_month is null or to_char(b.expiry, 'YYYY-MM') = v_month)
               order by b.expiry nulls last, b.id loop
        exit when v_left <= 0;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (i.id, r.batch_id, v_loc.id, -least(v_left, r.qty_units), r.unit_cost, 'exchange', d.id);
        v_left := v_left - least(v_left, r.qty_units);
        v_exp := coalesce(v_exp, r.expiry);
      end loop;
    else
      if v_month is null and i.has_expiry is not false and exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then
        raise exception 'سطر %: «%» له تاريخ صلاحية، اكتبه', v_n, i.name_en;
      end if;
      select b.id, b.unit_cost, b.expiry into v_batch, v_cost, v_exp from ph.batches b
      where b.item_id = i.id and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month
      order by b.id desc limit 1;
      if not found then
        select b.unit_cost into v_cost from ph.batches b where b.item_id = i.id and b.unit_cost is not null order by b.id desc limit 1;
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (i.id, (v_month || '-28')::date, i.public_price, v_cost, 'unbatched') returning id, expiry into v_batch, v_exp;
      end if;
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (i.id, v_batch, v_loc.id, v_qty, v_cost, 'exchange', d.id);
    end if;

    insert into ph.exchange_lines (doc_id, line_no, item_id, packs, units, price, expiry, line_total)
    values (d.id, v_n, i.id, v_packs, v_units, v_price, case when v_month is not null then v_exp end, v_line);
    v_sum := v_sum + v_line;
    v_over := v_over + ph.line_over(v_price, i.pack_parts, v_packs, v_units);
  end loop;

  update ph.exchange_docs x set total = ph.round_total(v_sum, v_over) where x.id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'no', d.no, 'total', d.total, 'repeat', false);
end $function$
;

CREATE OR REPLACE FUNCTION ph.save_stock_adjust(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      if v_month is null and i.has_expiry is not false and exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then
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
      -- فارما فلاي بعد التصفير: الصنف يبان في «نواقص كل الشركات» وملاحظة الطلب القديمة تتمسح (ReOrderVisible=1، reorderstatus='').
      -- الصنف اللي في «النواقص العامة» بيفضل فيها: مفيش صنف بيطلع من النواقص لوحده
      update ph.items set reorder_visible = true, reorder_note = null, updated_at = now()
      where id = i.id and not reorder_general and (not reorder_visible or reorder_note is not null);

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
end $function$
;

CREATE OR REPLACE FUNCTION ph.report_items()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; v_day date := ph.business_day();
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  with bal as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb group by sb.item_id),
  avg_c as (
    select l.item_id, round(sum(l.cost_total) / nullif(sum(l.packs + l.bonus_packs), 0), 2) as cost
    from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    group by l.item_id
  ),
  xp as (select b.item_id, bool_or(b.expiry is not null) as has from ph.batches b group by b.item_id),
  bc as (select ib.item_id, string_agg(ib.barcode, ', ' order by ib.barcode) as codes from ph.item_barcodes ib group by ib.item_id),
  r as (
    select i.*, s.name as supplier, mc.name as main_cat, c.name_ar as cat, coalesce(bal.units, 0) as units, avg_c.cost as avg_cost,
           round(ph.law_unit_cost(i.id, v_day) * i.pack_parts, 2) as last_cost, xp.has, bc.codes
    from ph.items i
    left join ph.suppliers s on s.id = i.supplier_id
    left join ph.main_categories mc on mc.id = i.main_category_id
    left join ph.categories c on c.id = i.category_id
    left join bal on bal.item_id = i.id
    left join avg_c on avg_c.item_id = i.id
    left join xp on xp.item_id = i.id
    left join bc on bc.item_id = i.id
    where i.active
  )
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_array(
           r.id, r.name_en, r.name_ar, r.public_price, r.supplier, r.buy_discount, r.buy_extra_discount, r.vat_rate > 0, r.main_cat, r.cat,
           r.pack_parts, r.units, r.avg_cost, r.last_cost,
           case when r.public_price > 0 and r.last_cost is not null then round((r.public_price - r.last_cost) / r.public_price * 100, 2) end,
           coalesce(r.has_expiry, r.has), r.codes) order by r.id), '[]'::jsonb))
  into v_res
  from r;
  return v_res;
end $function$
;
