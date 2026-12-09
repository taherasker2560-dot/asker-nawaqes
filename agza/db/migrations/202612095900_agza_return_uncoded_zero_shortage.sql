-- 202612095900_agza_return_uncoded_zero_shortage — أجزا (2026-12-09)، فجوتين من مراجعة فارما فلاي (AGZA_GAPS_PF.md):
--   101) «لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين»: ph.post_sale_return بيرفض «/» في المرتجع لغير المالك والمدير
--        (المشرف في أجزا، زي ph.menu_gate). نفس 202612095800 + ده.
--   207) بعد «تصفير» في «تعديل المخزون» فارما فلاي بيعمل ReOrderVisible=1 وreorderstatus='' للصنف: ph.save_stock_adjust
--        بيخلّي الصنف في «نواقص كل الشركات» ويمسح ملاحظة الطلب. اللي في «النواقص العامة» مابيتلمسش (فارما فلاي بيشيله منها،
--        وعندنا مفيش صنف بيطلع من النواقص لوحده). نفس 202612093900 + ده.
-- الرجوع: post_sale_return من 202612095800، save_stock_adjust من 202612093900.

create or replace function ph.post_sale_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_ret    ph.sale_returns;
  s        ph.sales;
  l        jsonb;
  sl       ph.sale_lines;
  cl       ph.sale_lines;
  it       ph.items;
  ci       ph.items;
  c        record;
  v_loc    ph.locations;
  v_cust   ph.customers;
  v_done   numeric;
  v_qty    numeric;
  v_cq     numeric;
  v_need   numeric;
  v_pack   numeric;
  v_value  numeric;
  v_slash  boolean;
  v_batch  bigint;
  v_cost   numeric;
  v_total  numeric := 0;
  v_refund text;
  v_acc    smallint;
  v_shift  ph.shifts;
  v_note   text := nullif(left(btrim(coalesce(p ->> 'note', '')), 300), '');   -- «مذكرة» (M) زي xMemo في فارما فلاي
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.sale_returns where client_uuid = v_uuid;
  if found then return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'repeat', true); end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;

  if (p ->> 'sale_id') is not null then
    -- ------------------------------------------------ من فاتورة بيع
    select * into strict s from ph.sales where id = (p ->> 'sale_id')::bigint;
    if s.status <> 'posted' then raise exception 'الفاتورة دي مش مرحّلة'; end if;
    v_refund := coalesce(p ->> 'refund', case when s.on_credit > 0 then 'credit' else 'cash' end);
    if v_refund = 'credit' and s.customer_id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid, note)
    values (ph.next_doc_no('SR', s.branch_id), s.id, s.location_id, s.customer_id, v_refund, v_uuid, v_note) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into strict sl from ph.sale_lines where id = (l ->> 'sale_line_id')::bigint and sale_id = s.id;
      if sl.content_of is not null then raise exception 'رجّع الكارت نفسه: المحتوى بيرجع معاه'; end if;
      v_qty := (l ->> 'qty_units')::numeric;
      select coalesce(sum(rl.qty_units), 0) into v_done from ph.sale_return_lines rl where rl.sale_line_id = sl.id;
      if v_qty <= 0 or v_done + v_qty > sl.qty_units then
        raise exception 'مايتنفعش ترجّع % (اتباع % ورجع قبل كده %)', v_qty, sl.qty_units, v_done;
      end if;
      -- القيمة بنفس سعر البيع بعد نصيبها من خصم الفاتورة («الزيادة» مابترجعش)
      v_value := round(sl.line_total * v_qty / sl.qty_units * (1 - greatest(s.discount, 0) / nullif(s.subtotal, 0)), 2);
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, sl.id, sl.item_id, sl.batch_id, v_qty, v_value);
      if not sl.no_stock and (select i.track_stock from ph.items i where i.id = sl.item_id) then
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (sl.item_id, sl.batch_id, s.location_id, v_qty, sl.unit_cost, 'sale_return', v_ret.id);
      end if;
      -- محتوى الكارت «بالقرص» بيرجع بنفس النسبة
      for cl in select * from ph.sale_lines x where x.content_of = sl.id order by x.id loop
        v_cq := round(cl.qty_units * v_qty / sl.qty_units, 2);
        continue when v_cq <= 0;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, cl.id, cl.item_id, cl.batch_id, v_cq, 0);
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (cl.item_id, cl.batch_id, s.location_id, v_cq, cl.unit_cost, 'sale_return', v_ret.id);
      end loop;
      v_total := v_total + v_value;
    end loop;
  else
    -- ------------------------------------------------ لوحده من غير فاتورة أصلية
    if (p ->> 'location_id') is not null then
      select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
    else
      select * into v_loc from ph.locations where is_default_sale order by id limit 1;
    end if;
    if v_loc.id is null then raise exception 'مفيش مكان بيع'; end if;
    if (p ->> 'customer_id') is not null then
      select * into strict v_cust from ph.customers where id = (p ->> 'customer_id')::bigint;
    end if;
    v_refund := coalesce(p ->> 'refund', 'cash');
    if v_refund = 'credit' and v_cust.id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid, note)
    values (ph.next_doc_no('SR', v_loc.branch_id), null, v_loc.id, v_cust.id, v_refund, v_uuid, v_note) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into it from ph.items where id = (l ->> 'item_id')::bigint;
      if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
      if coalesce((l ->> 'units')::numeric, 0) > 0 and not it.sell_by_unit then
        raise exception '% مابيتباعش بالـ%', it.name_en, it.unit_name;
      end if;
      v_need := coalesce((l ->> 'packs')::numeric, 0) * it.pack_parts + coalesce((l ->> 'units')::numeric, 0);
      if v_need <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
      v_slash := coalesce((l ->> 'no_stock')::boolean, false);
      if v_slash and not it.pass_through then
        raise exception '«/» (مبيعات غير مكودة) بيتسجل على «أصناف متنوعة» بس، مش على %', it.name_en;
      end if;
      -- فارما فلاي: المرتجع غير المكود للمشرف بس (المالك والمدير)
      if v_slash and not ph.has_role(array['owner', 'manager']) then
        raise exception 'لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين';
      end if;
      if (l ->> 'price') is not null then
        if not (it.variable_price or it.pass_through) then raise exception 'سعر % ثابت: مايتغيّرش من الشاشة', it.name_en; end if;
        v_pack := (l ->> 'price')::numeric;
        if v_pack < 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      else
        v_pack := it.public_price;
      end if;
      if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', it.name_en; end if;
      v_value := ph.line_value(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);

      if v_slash or not it.track_stock then
        v_batch := ph.no_stock_batch(it.id);
      else
        -- الصلاحية المختارة، أو آخر تشغيلة للصنف، أو «من غير صلاحية»
        v_batch := (l ->> 'batch_id')::bigint;
        if v_batch is not null and not exists (select 1 from ph.batches b where b.id = v_batch and b.item_id = it.id) then
          raise exception 'الصلاحية دي مش بتاعة الصنف ده';
        end if;
        -- الصلاحية المطبوعة على العلبة (الشاشة بتسألها mm/yyyy زي فارما فلاي): تشغيلة الشهر ده، ولو مفيش بتتعمل بالتاريخ ده
        if v_batch is null and nullif(btrim(l ->> 'expiry'), '') is not null then
          if btrim(l ->> 'expiry') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then
            raise exception 'صلاحية غلط في %: اكتبها mm/yyyy', it.name_en;
          end if;
          select b.id into v_batch from ph.batches b
          where b.item_id = it.id and to_char(b.expiry, 'YYYY-MM') = btrim(l ->> 'expiry') order by b.id desc limit 1;
          if v_batch is null then
            insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
            values (it.id, (btrim(l ->> 'expiry') || '-28')::date, nullif(it.public_price, 0),
                    (select b.unit_cost from ph.batches b where b.item_id = it.id and b.unit_cost is not null order by b.id desc limit 1), 'unbatched')
            returning id into v_batch;
          end if;
        end if;
        v_batch := coalesce(v_batch, (select b.id from ph.batches b where b.item_id = it.id order by b.id desc limit 1), ph.no_stock_batch(it.id));
        select b.unit_cost into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (it.id, v_batch, v_loc.id, v_need, v_cost, 'sale_return', v_ret.id);
      end if;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, null, it.id, v_batch, v_need, v_value);

      -- محتوى الكارت «بالقرص» بيرجع للصنف الأصلي
      for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
        select * into ci from ph.items where id = c.item_id;
        v_cq := round(v_need * c.qty_units, 2);
        continue when v_cq <= 0 or not ci.track_stock;
        v_batch := coalesce((select b.id from ph.batches b where b.item_id = ci.id order by b.id desc limit 1), ph.no_stock_batch(ci.id));
        select b.unit_cost into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, null, ci.id, v_batch, v_cq, 0);
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (ci.id, v_batch, v_loc.id, v_cq, v_cost, 'sale_return', v_ret.id);
      end loop;
      v_total := v_total + v_value;
    end loop;
  end if;

  if v_refund = 'cash' then
    -- الفلوس بتطلع من درج الوردية المفتوحة دلوقتي (لو اتبعتت)، وإلا خزنة الكاش
    if (p ->> 'shift_id') is not null then
      select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint and status = 'open';
    end if;
    v_acc := coalesce(v_shift.account_id, (select pm.account_id from ph.payment_methods pm where pm.code = 'cash'));
    if v_total <> 0 then
      insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id) values (v_acc, -v_total, 'sale_return', v_ret.id, v_shift.id);
    end if;
  elsif v_total <> 0 then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('customer', v_ret.customer_id, -v_total, 'sale_return', v_ret.id);
  end if;
  -- الإجمالي بيتكتب مرة واحدة هنا (الجدول مالوش تريجر قفل على الرأس، والتعديل من برا ممنوع بالصلاحيات)
  update ph.sale_returns set total = v_total where id = v_ret.id;
  return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_total, 'repeat', false);
end $$;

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
end $$;
