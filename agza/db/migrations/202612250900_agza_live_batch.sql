-- 202612250900_agza_live_batch
-- «آخر تشغيلة للصنف» كانت بتتعرف برقمها. المنقول من فارما فلاي أرقامه مش بترتيب الشرا، فآخر رقم ممكن يبقى تشغيلة صلاحيتها خلصت من سنين
-- أو بتكلفة قديمة. الرصيد الكلي كان صح، بس الرصيد بالصلاحية غلط، والفحص الذاتي يقول «بيع منتهي». دلوقتي في مكان واحد:
--   ph.live_batch(صنف، مخزن) = آخر تشغيلة اتحركت في المخزن ده وصلاحيتها سارية (أو من غير صلاحية)، وبعدها في أي مخزن. ولو كلها خلصت:
--   تشغيلة «من غير فاتورة» من غير تاريخ وبآخر تكلفة معروفة للصنف.
-- بتستعملها:
--   pick_batches      البيع لما الرصيد الصالح يخلص (فارما فلاي بيكمّل بالسالب، وعمره ما نزّل بالسالب على صلاحية منتهية). المنتهي بيفضل زي ما هو.
--   post_sale_return  مرتجع من غير صلاحية، ومحتوى الكارت «بالقرص».
--   apply_stock_count زيادة الجرد من غير صلاحية، لو المخزن اللي بيتجرد فاضي من الصنف (وإلا على اللي على الرف فيه، السارية الأول).
-- وصلاحية جديدة على الدفتر (مرتجع، تسوية، تبادل، جرد) بتاخد تكلفة آخر شرا (ph.component_cost)، مش تكلفة آخر رقم.
-- وبيع أو مرتجع من تشغيلة مالهاش تكلفة مكتوبة بياخد آخر تكلفة معروفة للصنف، مش فاضي (pick_batches وtake_batch وpost_sale_return).
-- ph.no_stock_batch (سطر «/») بقت من غير تاريخ دايمًا: كانت ممكن تاخد تشغيلة اتعملت من مرتجع بصلاحية وخلصت.
-- الرجوع: pick_batches من 04-stock.sql، no_stock_batch وtake_batch من 202612070900، والباقي من آخر ملف قبل ده فيه كل واحدة.

create or replace function ph.no_stock_batch(p_item bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select b.id into v from ph.batches b where b.item_id = p_item and b.source = 'unbatched' and b.expiry is null order by b.id limit 1;
  if v is null then
    insert into ph.batches (item_id, public_price, source)
    values (p_item, (select i.public_price from ph.items i where i.id = p_item), 'unbatched')
    returning id into v;
  end if;
  return v;
end $$;

create function ph.live_batch(p_item bigint, p_location smallint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select m.batch_id into v
  from ph.stock_moves m join ph.batches b on b.id = m.batch_id
  where m.item_id = p_item and m.location_id = p_location and (b.expiry is null or b.expiry >= current_date)
  order by m.at desc, m.id desc limit 1;
  if v is null then
    select m.batch_id into v
    from ph.stock_moves m join ph.batches b on b.id = m.batch_id
    where m.item_id = p_item and (b.expiry is null or b.expiry >= current_date)
    order by m.at desc, m.id desc limit 1;
  end if;
  if v is null then
    select b.id into v from ph.batches b
    where b.item_id = p_item and (b.expiry is null or b.expiry >= current_date) order by b.id desc limit 1;
  end if;
  v := coalesce(v, ph.no_stock_batch(p_item));
  -- «من غير فاتورة» من غير تكلفة ومفيهاش رصيد: الناقص عليها كان بيتعدّ في قيمة المخزون بصفر (لو فيها رصيد بتفضل زي ما هي)
  update ph.batches b set unit_cost = ph.component_cost(p_item)
  where b.id = v and b.source = 'unbatched' and b.expiry is null and b.unit_cost is null and ph.component_cost(p_item) is not null
    and not exists (select 1 from ph.stock_balances sb where sb.batch_id = v and sb.qty_units > 0);
  return v;
end $$;
revoke all on function ph.live_batch(bigint, smallint) from public;

create or replace function ph.pick_batches(p_item bigint, p_location smallint, p_units numeric)
returns table (batch_id bigint, qty_units numeric, public_price numeric, unit_cost numeric)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  r      record;
  v_left numeric := p_units;
  v_take numeric;
  v_allow boolean;
  v_id    bigint;
  v_batch ph.batches;
begin
  for r in
    select sb.batch_id as b_id, sb.qty_units as avail, bt.public_price as b_price, bt.unit_cost as b_cost
    from ph.stock_balances sb
    join ph.batches bt on bt.id = sb.batch_id
    where sb.item_id = p_item and sb.location_id = p_location and sb.qty_units > 0
      and (bt.expiry is null or bt.expiry >= current_date)
    order by bt.expiry nulls last, bt.id
    for update of sb
  loop
    exit when v_left <= 0;
    v_take := least(v_left, r.avail);
    batch_id := r.b_id; qty_units := v_take; public_price := r.b_price; unit_cost := coalesce(r.b_cost, ph.component_cost(p_item));
    return next;
    v_left := v_left - v_take;
  end loop;

  if v_left > 0 then
    select s.allow_negative_stock into v_allow from ph.settings s where s.id = 1;
    if not coalesce(v_allow, false) then
      raise exception 'الرصيد مايكفيش: % (ناقص % وحدة)', (select i.name_en from ph.items i where i.id = p_item), v_left
        using errcode = '23514';
    end if;
    -- مسموح بالسالب: الباقي على آخر تشغيلة سارية اتحركت، أو تشغيلة «من غير فاتورة» لحد ما الفاتورة تتدخل
    v_id := ph.live_batch(p_item, p_location);
    select * into v_batch from ph.batches b where b.id = v_id;
    batch_id := v_batch.id; qty_units := v_left; public_price := v_batch.public_price; unit_cost := coalesce(v_batch.unit_cost, ph.component_cost(p_item));
    return next;
  end if;
end $$;
revoke all on function ph.pick_batches(bigint, smallint, numeric) from public;

create or replace function ph.take_batch(p_item bigint, p_location smallint, p_batch bigint, p_units numeric)
returns table(batch_id bigint, qty_units numeric, public_price numeric, unit_cost numeric)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_b    ph.batches;
  v_have numeric;
begin
  select * into v_b from ph.batches b where b.id = p_batch and b.item_id = p_item;
  if not found then raise exception 'الصلاحية دي مش بتاعة الصنف ده'; end if;
  if v_b.expiry is not null and v_b.expiry < current_date then
    raise exception 'الصلاحية دي منتهية (%): مابتتباعش', to_char(v_b.expiry, 'MM/YYYY');
  end if;
  select sb.qty_units into v_have from ph.stock_balances sb
   where sb.item_id = p_item and sb.location_id = p_location and sb.batch_id = p_batch for update;
  if coalesce(v_have, 0) < p_units and not coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false) then
    raise exception 'الرصيد مايكفيش: % من الصلاحية دي (فيها %)', (select i.name_en from ph.items i where i.id = p_item), coalesce(v_have, 0)
      using errcode = '23514';
  end if;
  batch_id := v_b.id; qty_units := p_units; public_price := v_b.public_price; unit_cost := coalesce(v_b.unit_cost, ph.component_cost(p_item));
  return next;
end $$;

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
  v_disc   numeric;   -- «الخصم» على المرتجع (شباك «مبيعات / مرتجعات» في فارما فلاي)
  v_vpct   numeric;   -- «ضريبة القيمة المضافة» اللي بترجع مع السطر
  v_vline  numeric;
  v_vat    numeric := 0;
  v_rl     bigint;
  v_crl    bigint;
  v_mv     bigint;
  -- فاتورة الجملة: السطر بيرجع بنصيبه من «الاضافة» و«ضريبة المبيعات» كمان (الدمغة على الفاتورة كلها مابترجعش في المرتجع العادي)
  v_wf     numeric := 1;
  -- «تعديل» فاتورة جملة (ph.wholesale_edit بس، جوه نفس العملية): الفاتورة كلها بترجع بإجماليها بالظبط، وآخر سطر بياخد الكسور
  v_full   boolean := coalesce(current_setting('ph.full_reversal', true), '') = 'on';
  v_n      integer := 0;
  v_cnt    integer;
  -- المرتجع بالقرش: كل سطر بيتحسب تراكمي (اللي رجع قبل كده + اللي راجع دلوقتي − اللي اتدفع فيه قبل كده)، ولما الفاتورة تكمل رجوع آخر سطر
  -- بياخد كسور التقريب: مجموع المرتجعات = اللي اتدفع في الفاتورة بالظبط
  v_up     numeric := 0;   -- قروش «تقريب الإجمالي» اللي بترجع مع آخر مرتجع
  v_net    numeric;   -- بضاعة الفاتورة بعد خصمها: نصيب السطر = قيمته × v_net ÷ مجموع السطور
  v_goods  numeric;   -- البضاعة من قيمة السطر، والباقي (v_value − v_goods) نصيبه من «الاضافة» و«ضريبة المبيعات» (والدمغة في التعديل)
  v_dval   numeric;
  v_dgoods numeric;
  v_dvat   numeric;
  v_last   boolean := false;   -- المرتجع ده بيكمّل الفاتورة كلها
  v_vlast  bigint;             -- آخر سطر عليه ضريبة، لو المرتجع بيكمّل كل السطور اللي عليها ضريبة
  v_sg     numeric := 0;
  v_tol    numeric := 0;
  v_diff   numeric;
  v_rem    record;
  v_out    numeric;   -- «المدفوع للعميل» في «مرتجعات آجلة»: فلوس بتطلع من الدرج وحسابه بينزل بيها (سند رد فلوس RF)
  v_rpay   jsonb;
begin
  -- «السماح للكاشير بعمل مرتجع» (فارما فلاي NoReturnForNonAdmin): مقفول = المالك والمدير والصيدلي بس زي الأول
  perform ph.require_role(case when (select cfg.cashier_returns from ph.settings cfg where cfg.id = 1)
                               then array['owner', 'manager', 'pharmacist', 'cashier'] else array['owner', 'manager', 'pharmacist'] end);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.sale_returns where client_uuid = v_uuid;
  if found then return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'vat', v_ret.vat, 'repeat', true); end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;
  if nullif(btrim(coalesce(p ->> 'discount', '')), '') is not null and btrim(p ->> 'discount') !~ '^-?[0-9]+(\.[0-9]+)?$' then
    raise exception 'الخصم أرقام بس';
  end if;
  v_disc := round(coalesce(nullif(btrim(coalesce(p ->> 'discount', '')), '')::numeric, 0), 2);
  -- بالسالب كان هيبقى «زيادة» على اللي بيرجع للعميل: مش مسموح
  if v_disc < 0 then raise exception 'الخصم على المرتجع مايبقاش بالسالب'; end if;
  if nullif(btrim(coalesce(p ->> 'paid_out', '')), '') is not null and btrim(p ->> 'paid_out') !~ '^-?[0-9]+(\.[0-9]+)?$' then
    raise exception 'المدفوع للعميل أرقام بس';
  end if;
  v_out := round(coalesce(nullif(btrim(coalesce(p ->> 'paid_out', '')), '')::numeric, 0), 2);
  if v_out < 0 then raise exception 'المدفوع للعميل مايبقاش بالسالب'; end if;

  if (p ->> 'sale_id') is not null then
    -- ------------------------------------------------ من فاتورة بيع
    select * into strict s from ph.sales where id = (p ->> 'sale_id')::bigint for update;   -- مرتجعين في نفس اللحظة: التاني يستنى ويشوف اللي رجع
    v_wf := coalesce((select (1 + w.charge_pct / 100) * (1 + w.tax_pct / 100) from ph.sale_wholesale w where w.sale_id = s.id), 1);
    v_cnt := jsonb_array_length(p -> 'lines');
    v_net := s.subtotal - greatest(s.discount, 0);
    -- «تقريب اجمالى الفاتورة» اترفع كام قرش على العميل (متسجل زيادة أقل من خطوة التقريب): بيرجعله مع آخر مرتجع. «الزيادة» اللي اتكتبت بالإيد مابترجعش
    if v_wf = 1 and s.discount < 0 and -s.discount < coalesce((select x.total_round from ph.settings x where x.id = 1), 0) then v_up := -s.discount; end if;
    with x as (
      select x.id, q.o, x.line_total as lt,
             x.qty_units > coalesce((select sum(rl.qty_units) from ph.sale_return_lines rl where rl.sale_line_id = x.id), 0) + coalesce(q.qty, 0) as more,
             exists (select 1 from ph.sale_line_vat v join ph.sale_lines y on y.id = v.line_id
                     where y.sale_id = s.id and y.item_id = x.item_id and y.content_of is null) as taxed
      from ph.sale_lines x
      left join (select (e.v ->> 'sale_line_id')::bigint as id, sum((e.v ->> 'qty_units')::numeric) as qty, max(e.o) as o
                 from jsonb_array_elements(p -> 'lines') with ordinality e(v, o) group by 1) q on q.id = x.id
      where x.sale_id = s.id and x.content_of is null)
    -- v_cnt = السطر اللي بياخد الكسور: آخر سطر راجع وله تمن (السطر المجاني مابيقدرش يشيل كسر بالسالب)
    select not bool_or(x.more), 0.01 * (1 + count(*)),
           case when not bool_or(x.more and x.taxed) then (select y.id from x y where y.taxed and y.o is not null order by (y.lt > 0) desc, y.o desc limit 1) end,
           coalesce(max(x.o) filter (where x.lt > 0), v_cnt)
    into v_last, v_tol, v_vlast, v_cnt from x;
    -- اللي رجع قبل كده من الفاتورة: القيمة، والبضاعة منها، والضريبة
    select coalesce(sum(rl.value), 0) as val, coalesce(sum(rl.value - rl.fee), 0) as goods, coalesce(sum(v.vat), 0) as vat into v_rem
    from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id left join ph.sale_return_line_vat v on v.line_id = rl.id
    where r.sale_id = s.id;
    if s.status <> 'posted' then raise exception 'الفاتورة دي مش مرحّلة'; end if;
    -- بيعة لسه عليها باقي ماتحصّلش (جزء من الثمن / للكاشير / توصيل لسه ماتسلّمش): المرتجع النقدي كان بيطلّع من الدرج فلوس مادخلتش،
    -- والباقي يفضل يتحصّل كامل. المرتجع منها بعد ما الباقي يتحصّل
    if s.open_kind is not null and s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0) > 0 then
      raise exception 'الفاتورة % لسه عليها % ماتحصّلتش: حصّل الباقي الأول وبعدين اعمل المرتجع', s.no,
        to_char(s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0), 'FM999999990.00');
    end if;
    -- المرتجع من فاتورة بياخد نصيبه من خصمها لوحده (تحت)
    if v_disc <> 0 then raise exception 'المرتجع من فاتورة بياخد خصمها لوحده: مايتكتبلوش خصم'; end if;
    v_refund := coalesce(p ->> 'refund', case when s.on_credit > 0 then 'credit' else 'cash' end);
    if v_refund = 'credit' and s.customer_id is null then raise exception 'مرتجع على الحساب محتاج عميل'; end if;

    insert into ph.sale_returns (no, sale_id, location_id, customer_id, refund, client_uuid, note)
    values (ph.next_doc_no('SR', s.branch_id), s.id, s.location_id, s.customer_id, v_refund, v_uuid, v_note) returning * into v_ret;

    for l in select * from jsonb_array_elements(p -> 'lines') loop
      select * into strict sl from ph.sale_lines where id = (l ->> 'sale_line_id')::bigint and sale_id = s.id;
      if sl.content_of is not null then raise exception 'رجّع الكارت نفسه: المحتوى بيرجع معاه'; end if;
      v_qty := (l ->> 'qty_units')::numeric;
      select coalesce(sum(rl.qty_units), 0), coalesce(sum(rl.value), 0), coalesce(sum(rl.value - rl.fee), 0), coalesce(sum(v.vat), 0)
      into v_done, v_dval, v_dgoods, v_dvat
      from ph.sale_return_lines rl left join ph.sale_return_line_vat v on v.line_id = rl.id where rl.sale_line_id = sl.id;
      if v_qty <= 0 or v_done + v_qty > sl.qty_units then
        raise exception 'مايتنفعش ترجّع % (اتباع % ورجع قبل كده %)', v_qty, sl.qty_units, v_done;
      end if;
      -- القيمة بنفس سعر البيع بعد نصيبها من خصم الفاتورة («الزيادة» مابترجعش)
      v_n := v_n + 1;
      v_value := case when v_full and v_n = v_cnt then s.total - v_total
                      when v_full then coalesce(round(sl.line_total * v_qty / sl.qty_units * s.total / nullif(s.subtotal, 0), 2), 0)
                      else greatest(coalesce(round(sl.line_total * (v_done + v_qty) * v_net * v_wf / (sl.qty_units * nullif(s.subtotal, 0)), 2), 0) - v_dval, 0) end;
      v_goods := greatest(coalesce(round(sl.line_total * (v_done + v_qty) * v_net / (sl.qty_units * nullif(s.subtotal, 0)), 2), 0) - v_dgoods, 0);
      if v_last and v_n = v_cnt then   -- آخر سطر له تمن في آخر مرتجع: كسور التقريب
        if not v_full then
          v_diff := (s.total - s.vat - coalesce((select w.fixed_fee from ph.sale_wholesale w where w.sale_id = s.id), s.fee) + least(s.discount, 0)) - (v_rem.val + v_total + v_value);
          if abs(v_diff) <= v_tol then v_value := greatest(v_value + v_diff, 0) + v_up; end if;
        end if;
        v_diff := v_net - (v_rem.goods + v_sg + v_goods);
        if abs(v_diff) <= v_tol then v_goods := greatest(v_goods + v_diff, 0); end if;
      end if;
      v_goods := case when v_wf = 1 and not v_full then v_value else least(v_goods, v_value) end;
      v_sg := v_sg + v_goods;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value, fee)
      values (v_ret.id, sl.id, sl.item_id, sl.batch_id, v_qty, v_value, v_value - v_goods) returning id into v_rl;
      -- الضريبة بنسبة الصنف في البيعة دي، على قيمة الكمية اللي راجعة قبل خصم الفاتورة (زي ما اتحسبت في البيع)
      select v.vat_pct into v_vpct from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id
       where x.sale_id = s.id and x.item_id = sl.item_id and x.content_of is null order by x.id limit 1;
      v_vline := greatest(round(sl.line_total * (v_done + v_qty) * coalesce(v_vpct, 0) / (sl.qty_units * 100), 2) - v_dvat, 0);
      if sl.id = v_vlast and abs(s.vat - (v_rem.vat + v_vat + v_vline)) <= v_tol then
        v_vline := greatest(s.vat - (v_rem.vat + v_vat), 0);
      end if;
      if v_vline > 0 then
        insert into ph.sale_return_line_vat (line_id, vat_pct, vat) values (v_rl, v_vpct, v_vline);
        v_vat := v_vat + v_vline;
      end if;
      v_mv := null;
      if not sl.no_stock and (select i.track_stock from ph.items i where i.id = sl.item_id) then
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (sl.item_id, sl.batch_id, s.location_id, v_qty, sl.unit_cost, 'sale_return', v_ret.id) returning id into v_mv;
      end if;
      perform ph.parts_return_exact(sl.id, v_rl, v_mv);
      -- محتوى الكارت «بالقرص» بيرجع بنفس النسبة
      for cl in select * from ph.sale_lines x where x.content_of = sl.id order by x.id loop
        -- بالتراكم: لو الكارت رجع على كذا مرة، المحتوى كله بيرجع بالظبط
        v_cq := round(cl.qty_units * (v_done + v_qty) / sl.qty_units, 2)
                - coalesce((select sum(z.qty_units) from ph.sale_return_lines z where z.sale_line_id = cl.id), 0);
        continue when v_cq <= 0;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, cl.id, cl.item_id, cl.batch_id, v_cq, 0) returning id into v_crl;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (cl.item_id, cl.batch_id, s.location_id, v_cq, cl.unit_cost, 'sale_return', v_ret.id) returning id into v_mv;
        perform ph.parts_return_exact(cl.id, v_crl, v_mv);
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
                    ph.component_cost(it.id), 'unbatched')
            returning id into v_batch;
          end if;
        end if;
        v_batch := coalesce(v_batch, ph.live_batch(it.id, v_loc.id));
        select coalesce(b.unit_cost, ph.component_cost(it.id)) into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (it.id, v_batch, v_loc.id, v_need, v_cost, 'sale_return', v_ret.id);
      end if;
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, null, it.id, v_batch, v_need, v_value) returning id into v_rl;
      -- الضريبة زي البيع: نسبة نوع ضريبة الصنف لو شغال وعلى المبيعات، والشاشة بتبعت اللي حسبت بيه
      v_vpct := ph.sale_vat_pct(it.id);
      if (l ->> 'vat') is not null and round((l ->> 'vat')::numeric, 2) <> v_vpct then
        raise exception 'الضريبة على % اتغيّرت (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_vpct;
      end if;
      v_vline := round(v_value * v_vpct / 100, 2);
      if v_vline > 0 then
        insert into ph.sale_return_line_vat (line_id, vat_pct, vat) values (v_rl, v_vpct, v_vline);
        v_vat := v_vat + v_vline;
      end if;

      -- محتوى الكارت «بالقرص» بيرجع للصنف الأصلي
      for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
        select * into ci from ph.items where id = c.item_id;
        v_cq := round(v_need * c.qty_units, 2);
        continue when v_cq <= 0 or not ci.track_stock;
        v_batch := ph.live_batch(ci.id, v_loc.id);
        select coalesce(b.unit_cost, ph.component_cost(ci.id)) into v_cost from ph.batches b where b.id = v_batch;
        insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
        values (v_ret.id, null, ci.id, v_batch, v_cq, 0);
        insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (ci.id, v_batch, v_loc.id, v_cq, v_cost, 'sale_return', v_ret.id);
      end loop;
      v_total := v_total + v_value;
    end loop;
  end if;

  -- الخصم من إجمالي المرتجع: الهيدر بالصافي (اللي رجع للعميل)، والسطور بقيمتها قبل الخصم، زي مرتجعات فارما فلاي المنقولة
  -- (التقارير بتجيب الخصم = مجموع السطور − الإجمالي)
  if v_disc > v_total then raise exception 'الخصم أكبر من قيمة المرتجع'; end if;
  if v_out > 0 and v_refund <> 'credit' then raise exception 'المدفوع للعميل في «مرتجعات آجلة» بس (على حساب عميل)'; end if;
  v_total := v_total - v_disc + v_vat;   -- الضريبة بترجع للعميل فوق الصافي، زي البيع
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
  -- «المدفوع للعميل» (فارما فلاي «مرتجعات آجلة»): بيطلع من الدرج زي المرتجع النقدي (درج الوردية لو اتبعتت، وإلا حساب «نقدي»)،
  -- وبيتسجل سند «رد فلوس لعميل» (RF) فحسابه بينزل بيه. ده اللي بيدّي بيه العميل فلوسه اللي ليه على الحساب: «/» بصفر والمبلغ هنا
  if v_out > 0 then
    if (p ->> 'shift_id') is not null then
      select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint and status = 'open';
    end if;
    v_acc := coalesce(v_shift.account_id, (select pm.account_id from ph.payment_methods pm where pm.code = 'cash'));
    if v_acc is null then raise exception '«نقدي» مالهاش حساب: اختار حسابها في الإعدادات'; end if;
    perform set_config('ph.return_payout', 'on', true);   -- للدالة دي بس، جوه المعاملة (الشاشة ماتقدرش تحطه)
    v_rpay := ph.post_payment(jsonb_build_object('kind', 'to_customer', 'party_id', v_ret.customer_id, 'amount', v_out, 'account_id', v_acc,
                                                 'shift_id', v_shift.id, 'note', 'رد فلوس مع المرتجع ' || v_ret.no));
    perform set_config('ph.return_payout', '', true);
  end if;
  -- الإجمالي بيتكتب مرة واحدة هنا (الجدول مالوش تريجر قفل على الرأس، والتعديل من برا ممنوع بالصلاحيات)
  update ph.sale_returns set total = v_total, vat = v_vat where id = v_ret.id;
  return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_total, 'discount', v_disc, 'vat', v_vat,
                            'paid_out', v_out, 'pay_no', v_rpay ->> 'no', 'repeat', false);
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
      if v_month is null and i.has_expiry is not false and exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then
        raise exception 'سطر %: «%» له تاريخ صلاحية، اكتبه', v_n, i.name_en;
      end if;
      select b.id, b.unit_cost into v_batch, v_cost from ph.batches b
      where b.item_id = i.id and to_char(b.expiry, 'YYYY-MM') is not distinct from v_month
      order by b.id desc limit 1;
      if not found then
        v_cost := ph.component_cost(i.id);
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

create or replace function ph.save_exchange_doc(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
        v_cost := ph.component_cost(i.id);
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
end $$;

create or replace function ph.apply_stock_count(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid    uuid := nullif(p ->> 'client_uuid', '')::uuid;
  r         jsonb;
  m         jsonb;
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
  v_cost    numeric;
  v_month   text;
  v_mu      numeric;
  v_mtot    numeric;
  v_mseen   text[];
  v_pos     numeric;
  v_plan    jsonb;
  v_any     boolean;
  e         record;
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

    -- ---------------------------------------------------------------- «جدول تعديل الكمية»: كمية لكل تاريخ صلاحية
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
      if exists (select 1 from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                 where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units <> 0
                   and coalesce(to_char(bt.expiry, 'YYYY-MM'), '-') <> all (v_mseen)) then
        raise exception 'سطر %: «%» صلاحياته في المخزن اتغيرت من ساعة ما اتفتح الجدول: افتح «جدول تعديل الكمية» تاني', v_n, i.name_en;
      end if;
      update ph.items set last_counted = now() where id = i.id;

      -- الخطة: {batch_id: الكمية بعد} للتشغيلات اللي هتتغير
      v_plan := '{}';
      for m in select * from jsonb_array_elements(r -> 'months') loop
        v_month := nullif(m ->> 'month', '');
        v_mu := round((m ->> 'units')::numeric, 2);
        v_pos := 0;
        for b in select sb.batch_id, sum(sb.qty_units) as q from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                 where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
                 group by sb.batch_id loop
          if b.q < 0 then v_plan := v_plan || jsonb_build_object(b.batch_id::text, 0);
          elsif b.q > 0 then v_pos := v_pos + b.q;
          end if;
        end loop;
        v_diff := v_mu - v_pos;
        if v_diff < 0 then
          v_left := -v_diff;
          for b in select sb.batch_id, sum(sb.qty_units) as q from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                   where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
                   group by sb.batch_id having sum(sb.qty_units) > 0 order by sb.batch_id loop
            exit when v_left <= 0;
            v_take := least(v_left, b.q);
            v_plan := v_plan || jsonb_build_object(b.batch_id::text, b.q - v_take);
            v_left := v_left - v_take;
          end loop;
        elsif v_diff > 0 then
          -- آخر تشغيلة للشهر ده في المخزن، أو تشغيلة الصنف بالشهر ده، أو تشغيلة جديدة «من غير فاتورة» بآخر تكلفة معروفة
          select sb.batch_id, greatest(sum(sb.qty_units), 0) into v_batch, v_bqty
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
          group by sb.batch_id order by (sum(sb.qty_units) > 0) desc, sb.batch_id desc limit 1;
          if not found then
            v_bqty := 0;
            select bt.id into v_batch from ph.batches bt
            where bt.item_id = i.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month order by bt.id desc limit 1;
            if not found then
              v_cost := ph.component_cost(i.id);
              insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
              values (i.id, case when v_month is null then null else (v_month || '-28')::date end, i.public_price, v_cost, 'unbatched')
              returning id into v_batch;
            end if;
          end if;
          v_plan := v_plan || jsonb_build_object(v_batch::text, v_bqty + v_diff);
        end if;
      end loop;

      -- السطور: التشغيلات اللي كميتها الجديدة غير رصيدها بس
      v_any := false;
      for e in select x.key::bigint as batch_id, x.value::numeric as units from jsonb_each_text(v_plan) x order by 1 loop
        select coalesce(sum(sb.qty_units), 0) into v_bqty from ph.stock_balances sb where sb.batch_id = e.batch_id and sb.location_id = v_loc.id;
        continue when v_bqty = e.units;
        if not v_any then
          v_any := true;
          v_changed := v_changed + 1;
          v_cid := (v_docs ->> v_loc.id::text)::bigint;
          if v_cid is null then
            insert into ph.stock_counts (location_id, scope, client_uuid)
            values (v_loc.id, left(coalesce(nullif(btrim(p ->> 'scope'), ''), 'جرد المخزون'), 120), v_uuid) returning id into v_cid;
            v_docs := v_docs || jsonb_build_object(v_loc.id::text, v_cid);
          end if;
        end if;
        insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, e.batch_id, e.units);
      end loop;
      continue;
    end if;

    -- ---------------------------------------------------------------- رقم واحد للمخزن
    if exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units < 0) then
      raise exception 'سطر %: «%» عليه تاريخ صلاحية رصيده سالب: عدّله من «جدول تعديل الكمية» (F2) أو «تعديل المخزون» (Ctrl+B)', v_n, i.name_en;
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
      -- اللي على الرف في المخزن ده: السارية الأول (آخر واحدة اتحركت)، وبعدها المنتهية (مخزن الهالك). ولو المخزن فاضي منه: ph.live_batch
      v_batch := (select sb.batch_id from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                  where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
                  order by (bt.expiry is null or bt.expiry >= current_date) desc,
                           (select max(m.id) from ph.stock_moves m where m.item_id = i.id and m.batch_id = sb.batch_id and m.location_id = v_loc.id) desc nulls last limit 1);
      v_batch := coalesce(v_batch, ph.live_batch(i.id, v_loc.id));
      v_bqty := coalesce((select sb.qty_units from ph.stock_balances sb where sb.batch_id = v_batch and sb.location_id = v_loc.id), 0);
      insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, v_batch, v_bqty + v_diff);
    end if;
  end loop;

  for v_cid in select (e2.value)::bigint from jsonb_each_text(v_docs) e2 order by 1 loop
    v_nos := v_nos || to_jsonb(ph.post_stock_count(v_cid));
  end loop;
  return jsonb_build_object('nos', v_nos, 'counted', v_n, 'changed', v_changed, 'repeat', false);
end $$;
