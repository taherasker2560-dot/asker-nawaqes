-- 202612251500_agza_return_round_up
-- المطلوب: المرتجع الحر (من غير فاتورة) إجماليه يتقرّب لفوق لأقرب 5 قروش زي البيع وزي فارما فلاي. كان بيتقرّب لتحت، لأن الدفتر كان بيرفض
--   أي «زيادة» على المرتجع (47.99 كانت بترجع 47.95، والصح 48.00). اتقاست على مرتجعات فارما فلاي: كلها لفوق.
--   الدفتر بيقبل دلوقتي خصم بالسالب على المرتجع الحر لحد التقريب بالظبط، بنفس حساب شاشة البيع (ph.round_total على المجموع بكسوره، قبل ما كل
--   سطر شرايط يتقرّب لوحده)، وأي زيادة أكبر لسه مرفوضة.
--   المرتجع من فاتورة زي ما هو (بيرجّع اللي اتدفع فيها بالظبط). المرتجعات القديمة ماتتغيرش.
-- الرجوع: post_sale_return من 202612250900_agza_live_batch.sql.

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
  v_over   numeric := 0;   -- اللي سطور الشرايط اترفعت بيه فوق قيمتها بالكسور (ph.line_over)، للتقريب زي الشاشة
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
  -- بالسالب = «زيادة» على اللي بيرجع للعميل: في المرتجع الحر بس، وبقروش «تقريب اجمالى الفاتورة» بس (تحت، بعد السطور)
  if v_disc < 0 and nullif(p ->> 'sale_id', '') is not null then
    raise exception 'الخصم على المرتجع مايبقاش بالسالب';
  end if;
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
      v_over := v_over + ph.line_over(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);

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
  -- الزيادة لحد التقريب بالظبط: «تقريب اجمالى الفاتورة» على المجموع بكسوره زي الشاشة، مش أكتر، ومافيش زيادة على مرتجع من غير قيمة
  if v_disc < 0 and v_total + v_vat - v_disc > greatest(v_total + v_vat, ph.round_total(v_total + v_vat, v_over)) then
    raise exception 'الخصم على المرتجع مايبقاش بالسالب';
  end if;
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
