-- 202612240100_agza_books_exact — أجزا (2026-12-24): مراجعة الحسابات رقم رقم («اتاكدت كده من كل التفاصيل و خصوصا الحسابات؟»).
--   دفتر مستقل برا البرنامج سجّل نفس العمليات العشوائية وقارن كل تقرير بيه. اللي طلع واتصلّح:
--   1) مرتجع فاتورة الجملة: قيمة السطر فيها نصيبه من «الاضافة» و«ضريبة المبيعات»، والبيع محسوب في التقارير من غيرهم، ففاتورة رجعت كلها
--      كانت بتطلّع خسارة. ph.sale_return_lines.fee = النصيب ده لوحده، والتقارير بتاخد البضاعة بس (زي ربح فارما فلاي: Total − Discount − Cost).
--   2) «الارباح و الخسائر»: المرتجع كان بينزل بالضريبة والبيع من غيرها، فالربح كان ناقص ضريبة كل اللي رجع.
--   3) «ارباح المبيعات»: خصم المرتجع اللي من غير فاتورة ماكانش محسوب.
--   4) المرتجع على كذا مرة: كل مرة بتتقرّب لوحدها، فالمجموع كان بيفرق قرش عن اللي اتدفع. دلوقتي بيقفل على الفاتورة بالظبط.
--   5) تعديل فاتورة مشتريات قديمة كان بيخليها «آخر شرا» قدام فاتورة تانية اتسجلت بعدها في نفس اليوم (قانون التكلفة).
--   6) «تقرير المبيعات»: عمود للدمغة وإضافات الجملة، و«تقرير الضريبة»: ضريبة شرا المرتجع بتكلفة بيعته.
--   المبالغ المتسجلة (فواتير، مرتجعات، حسابات، خزن) مابتتغيّرش: الخانة الجديدة بتتملي للقديم من غير ما قيمة سطر تتحرك.
-- الرجوع: الدوال من 202612211000 (post_sale_return, sale_doc) و202612192300 / آخر نسخة ليها قبل الملف ده؛
--   alter table ph.sale_return_lines drop column fee.

alter table ph.sale_return_lines add column fee numeric(14, 2) not null default 0;
comment on column ph.sale_return_lines.fee is 'اللي في value من إضافات الفاتورة (الاضافة + ضريبة المبيعات في مرتجع الجملة، والدمغة في تعديلها): البضاعة = value − fee';

-- مرتجعات الجملة القديمة: الخانة الجديدة بس (value زي ما هي). السطور مقفولة على التعديل، فالقفل بيتفتح للخانة دي وبيرجع
alter table ph.sale_return_lines disable trigger sale_return_lines_locked;
update ph.sale_return_lines rl set fee = x.fee
  from (select y.id, y.value - (round(y.share * sum(y.value) over (partition by y.sale_id order by y.id), 2)   -- بالتراكم: مجموع السطور بيقفل بالقرش
                                - round(y.share * (sum(y.value) over (partition by y.sale_id order by y.id) - y.value), 2)) as fee
          from (select l.id, l.value, r.sale_id,
                       case when w.return_id = r.id then (s.subtotal - greatest(s.discount, 0)) / nullif(s.total, 0)
                            else 1 / ((1 + w.charge_pct / 100) * (1 + w.tax_pct / 100)) end as share
                  from ph.sale_return_lines l join ph.sale_returns r on r.id = l.return_id join ph.sales s on s.id = r.sale_id
                  join ph.sale_wholesale w on w.sale_id = s.id where l.value > 0) y) x
 where rl.id = x.id and x.fee > 0;
alter table ph.sale_return_lines enable trigger sale_return_lines_locked;

-- -----------------------------------------------------------------------------------------------------
-- 1) المرتجع من فاتورة: كل سطر فيه نصيبه من الإضافة والضريبة لوحده (fee)، والمجموع بيقفل على الفاتورة بالقرش
CREATE OR REPLACE FUNCTION ph.post_sale_return(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

-- سعر العلبة على سطر متباع بالشريط: المتسجل سعر الشريط بعد الرفع لأقرب 5 قروش، وضربه في عدد الشرايط بيطلّع سعر مش سعر الصنف
-- (علبة بـ100 من 3: الشريط 33.35، و33.35 × 3 = 100.05). لو الفرق من الرفع بس يبقى السعر هو سعر الصنف؛ غير كده اللي متسجل. الاتنين بعد خصم السطر
create or replace function ph.line_pack_price(p_unit numeric, p_parts numeric, p_qty numeric, p_now numeric, p_off numeric) returns numeric
language sql immutable set search_path to '' as $$
  select case when p_parts > 1 and p_qty > 0 and p_unit > 0 and p_now > 0 and p_qty % p_parts <> 0
                   and p_unit * p_parts - p_now * (1 - coalesce(p_off, 0) / 100) between -0.02 and 0.05 * p_parts / p_qty + 0.02
              then round(p_now * (1 - coalesce(p_off, 0) / 100), 4) else round(p_unit * p_parts, 4) end
$$;
revoke all on function ph.line_pack_price(numeric, numeric, numeric, numeric, numeric) from public, anon;

-- -----------------------------------------------------------------------------------------------------
-- 2) شباك المرتجع من فاتورة: اللي رجع من كل سطر بقيمته وضريبته
CREATE OR REPLACE FUNCTION ph.sale_doc(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select jsonb_build_object(
    'id', s.id, 'no', coalesce(s.legacy_no, s.no), 'pf', s.source = 'pharmafly', 'status', s.status,
    'day', s.business_day, 'time', to_char(s.at at time zone v_tz, 'HH24:MI'),
    'customer_id', s.customer_id, 'customer', c.name, 'by', st.name, 'note', s.note,
    'subtotal', s.subtotal, 'discount', s.discount, 'vat', s.vat, 'fee', s.fee, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
    'refund', case when s.on_credit > 0 and s.customer_id is not null then 'credit' else 'cash' end,
    'factor', (case when s.subtotal > 0 then 1 - greatest(s.discount, 0) / s.subtotal else 1 end)
              * coalesce((select (1 + w.charge_pct / 100) * (1 + w.tax_pct / 100) from ph.sale_wholesale w where w.sale_id = s.id), 1),
    'wholesale_code', (select w.invoice_code from ph.sale_wholesale w where w.sale_id = s.id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                 'line_id', l.id, 'item_id', i.id, 'name', i.name_en, 'name_ar', i.name_ar, 'parts', i.pack_parts, 'unit', i.unit_name,
                 'sell_by_unit', i.sell_by_unit, 'variable', i.variable_price or i.pass_through,
                 'qty_units', l.qty_units, 'unit_price', l.unit_price, 'pack_price', ph.line_pack_price(l.unit_price, i.pack_parts, l.qty_units, i.public_price, l.offer_pct), 'line_total', l.line_total,
                 'expiry', to_char(b.expiry, 'YYYY-MM'),
                 -- الصنف اللي اتباع من تشغيلتين ضريبته متسجلة على أول سطر: نفس اللي المرتجع بيقراه (ph.post_sale_return)
                 'vat_pct', coalesce((select v.vat_pct from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id
                                      where x.sale_id = s.id and x.item_id = l.item_id and x.content_of is null order by x.id limit 1), 0),
                 'returned', bk.qty, 'returned_value', bk.val, 'returned_vat', bk.vat) order by l.id)
               from ph.sale_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
               cross join lateral (select coalesce(sum(rl.qty_units), 0) as qty, coalesce(sum(rl.value), 0) as val, coalesce(sum(v.vat), 0) as vat
                                   from ph.sale_return_lines rl left join ph.sale_return_line_vat v on v.line_id = rl.id where rl.sale_line_id = l.id) bk
               where l.sale_id = s.id and l.content_of is null), '[]'::jsonb),
    -- اللي بيرجع لو الفاتورة رجعت كلها (من غير الدمغة ولا «الزيادة»): الشاشة بتقفّل عليه كسور آخر سطر زي الدفتر
    'back_total', s.total - s.vat - coalesce((select w.fixed_fee from ph.sale_wholesale w where w.sale_id = s.id), s.fee) + least(s.discount, 0),
    'back_up', case when s.discount < 0 and -s.discount < coalesce((select x.total_round from ph.settings x where x.id = 1), 0)
                     and not exists (select 1 from ph.sale_wholesale w where w.sale_id = s.id) then -s.discount else 0 end,   -- قروش «تقريب الإجمالي»: بترجع مع آخر مرتجع
    'back_net', s.subtotal - greatest(s.discount, 0),   -- البضاعة بعد خصم الفاتورة، وback_wf = نصيب الجنيه من إضافة وضريبة الجملة
    'back_wf', coalesce((select (1 + w.charge_pct / 100) * (1 + w.tax_pct / 100) from ph.sale_wholesale w where w.sale_id = s.id), 1),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('no', coalesce(r.legacy_no, r.no), 'day', r.business_day,
                                                             'time', to_char(r.at at time zone v_tz, 'HH24:MI'), 'total', r.total) order by r.id)
                         from ph.sale_returns r where r.sale_id = s.id), '[]'::jsonb))
  into v_res
  from ph.sales s
  left join ph.customers c on c.id = s.customer_id
  left join ph.staff st on st.user_id = s.by_user
  where s.id = p_id;
  if v_res is null then raise exception 'Sales Ticket not found: الفاتورة مش موجودة'; end if;
  return v_res;
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 3) «تقرير المبيعات»: عمود الإضافات (دمغة + إضافة + ضريبة مبيعات)، فالمجموع − الخصم + الضريبة + الإضافات = المدفوع + الباقى
CREATE OR REPLACE FUNCTION ph.report_sales(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cash  boolean := coalesce((p ->> 'cash')::boolean, true);
  v_deliv boolean := coalesce((p ->> 'delivery')::boolean, true);
  v_cred  boolean := coalesce((p ->> 'credit')::boolean, true);
  v_open  boolean := coalesce((p ->> 'open')::boolean, true);   -- «نقدية غير مسددة»: بيعة بباقي لسه ماتدفعش
  v_sales boolean := coalesce((p ->> 'sales')::boolean, true);
  v_ret   boolean := coalesce((p ->> 'returns')::boolean, true);
  v_paid  boolean := coalesce((p ->> 'paid')::boolean, true);
  v_unp   boolean := coalesce((p ->> 'unpaid')::boolean, true);
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_by not in ('ticket', 'item', 'item_sum', 'category', 'customer') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with d as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, s.customer_id, s.by_user, s.location_id,
           case when x.deliv then 'توصيل' when s.on_credit > 0 then 'آجلة' when s.unpaid - coalesce(o.got, 0) > 0 then 'نقدية غير مسددة' else 'نقدية' end as type,
           s.subtotal as total, s.discount, s.paid + coalesce(o.got, 0) as paid, s.on_credit + s.unpaid - coalesce(o.got, 0) as remaining, s.delivery_boy_id as boy_id, s.vat, s.fee
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    cross join lateral (select s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) as deliv) x
    where v_sales and s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
      and (v_cust is null or s.customer_id = v_cust)
      and case when x.deliv then v_deliv when s.on_credit > 0 then v_cred when s.unpaid - coalesce(o.got, 0) > 0 then v_open else v_cash end
      and case when s.on_credit > 0 or s.unpaid - coalesce(o.got, 0) > 0 then v_unp else v_paid end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, x.customer_id, x.by_user, x.location_id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end,
           -- المرتجع زي البيع: البضاعة قبل الخصم، والخصم، والضريبة لوحدها، ونصيب مرتجع الجملة من الإضافة وضريبة المبيعات لوحده
           -coalesce(g.gross, x.total - x.vat), x.total - x.vat - coalesce(g.fee, 0) - coalesce(g.gross, x.total - x.vat),
           case when x.refund = 'cash' then -x.total else coalesce(w.got, 0) end, case when x.refund = 'credit' then -x.total - coalesce(w.got, 0) else 0 end, null::integer, -x.vat, -coalesce(g.fee, 0)
    from ph.sale_returns x
    left join lateral (select sum(rl.value - rl.fee) as gross, sum(rl.fee) as fee from ph.sale_return_lines rl where rl.return_id = x.id) g on true
    left join lateral (   -- تعديل فاتورة جملة: اللي كان مدفوع فيها رجع فلوس، فبيتطرح من «المدفوع» مش من «الباقى»
      select case when x.refund = 'credit' and exists (select 1 from ph.sale_wholesale sw where sw.return_id = x.id)
                  then (select sum(m.amount) from ph.money_moves m where m.business_day between x.business_day - 1 and x.business_day + 1
                                                                     and m.doc_type = 'sale_return' and m.doc_id = x.id) end as got) w on true
    where v_ret and x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
      and (v_cust is null or x.customer_id = v_cust)
      and case when x.refund = 'credit' then v_cred and v_unp else v_cash and v_paid end
  ),
  l as (   -- السطور (للعرض بالأصناف أو بالفئة). price = سعر الوحدة
    select d.kind, d.id, d.no, d.at, d.type, d.customer_id, d.by_user, d.location_id,
           sl.item_id, sl.batch_id, sl.qty_units as qty, sl.unit_price as price, sl.line_total as value, sl.id as lid
    from d join ph.sale_lines sl on d.kind = 'sale' and sl.sale_id = d.id
    where v_by in ('item', 'item_sum', 'category')
    union all
    select d.kind, d.id, d.no, d.at, d.type, d.customer_id, d.by_user, d.location_id,
           rl.item_id, rl.batch_id, -rl.qty_units, case when rl.qty_units <> 0 then round((rl.value - rl.fee) / rl.qty_units, 2) end, -(rl.value - rl.fee), rl.id
    from d join ph.sale_return_lines rl on d.kind = 'return' and rl.return_id = d.id
    where v_by in ('item', 'item_sum', 'category')
  ),
  sb as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb
         where v_by = 'item_sum' and sb.item_id in (select l.item_id from l) group by sb.item_id)
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(
    case v_by
      when 'ticket' then (
        select jsonb_agg(jsonb_build_object(
                 'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', d.type,
                 'customer_code', coalesce(c.legacy_id, c.id::text), 'customer', c.name,
                 'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                 'total', d.total, 'discount', d.discount, 'vat', d.vat, 'fee', d.fee, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name, 'store', lo.name, 'boy', e.name)
               order by d.at, d.id)
        from d left join ph.customers c on c.id = d.customer_id left join ph.staff st on st.user_id = d.by_user
        left join ph.locations lo on lo.id = d.location_id left join ph.employees e on e.id = d.boy_id)
      when 'item' then (
        select jsonb_agg(jsonb_build_object(
                 'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                 'day', (l.at at time zone v_tz)::date, 'time', to_char(l.at at time zone v_tz, 'HH24:MI'),
                 'code', i.id, 'name', i.name_en, 'packs', trunc(l.qty / i.pack_parts), 'units', l.qty - trunc(l.qty / i.pack_parts) * i.pack_parts,
                 'price', l.price, 'total', l.value, 'expiry', b.expiry, 'category', c.name_ar, 'main_category', mc.name,
                 'type', l.type, 'customer', cu.name, 'by', st.name, 'store', lo.name)
               order by l.at, l.id, l.lid)
        from l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
        left join ph.categories c on c.id = i.category_id left join ph.main_categories mc on mc.id = i.main_category_id
        left join ph.customers cu on cu.id = l.customer_id left join ph.staff st on st.user_id = l.by_user
        left join ph.locations lo on lo.id = l.location_id)
      when 'item_sum' then (
        select jsonb_agg(jsonb_build_object(
                 'code', i.id, 'name', i.name_en, 'packs', trunc(g.qty / i.pack_parts), 'units', g.qty - trunc(g.qty / i.pack_parts) * i.pack_parts,
                 'price', i.public_price, 'total', g.value,
                 'balance_packs', trunc(coalesce(sb.units, 0) / i.pack_parts), 'balance_units', coalesce(sb.units, 0) - trunc(coalesce(sb.units, 0) / i.pack_parts) * i.pack_parts,
                 'supplier', su.name, 'category', c.name_ar, 'main_category', mc.name, 'store', lo.name)
               order by i.name_en, i.id, lo.name)
        from (select l.item_id, l.location_id, sum(l.qty) as qty, sum(l.value) as value from l group by l.item_id, l.location_id) g
        join ph.items i on i.id = g.item_id left join sb on sb.item_id = g.item_id
        left join ph.suppliers su on su.id = i.supplier_id left join ph.categories c on c.id = i.category_id
        left join ph.main_categories mc on mc.id = i.main_category_id left join ph.locations lo on lo.id = g.location_id)
      when 'customer' then (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select d.type, coalesce(c.legacy_id, c.id::text) as customer_code, coalesce(c.name, 'بدون عميل') as customer,
                     count(*) as tickets, sum(d.total) as total, sum(d.discount) as discount, sum(d.vat) as vat, sum(d.fee) as fee, sum(d.paid) as paid, sum(d.remaining) as remaining, c.area
              from d left join ph.customers c on c.id = d.customer_id
              group by d.type, c.id, c.legacy_id, c.name, c.area) g)
      else (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select coalesce(c.name_ar, 'غير مخصص') as category, lo.name as store, round(sum(l.qty / i.pack_parts), 2) as packs, sum(l.value) as total,
                     count(distinct (l.kind, l.id)) as tickets
              from l join ph.items i on i.id = l.item_id left join ph.categories c on c.id = i.category_id
              left join ph.locations lo on lo.id = l.location_id
              group by 1, 2) g)
    end, '[]'::jsonb))
  into v_res;
  return v_res;
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 4) «ارباح المبيعات»: المرتجع بقيمة البضاعة بس زي البيع، والخصم اللي عليه محسوب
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
           -case when i.pass_through then coalesce(round(sl.line_total * rl.qty_units / nullif(sl.qty_units, 0), 2), rl.value - rl.fee)
                 else round(rl.qty_units * case when rl.sale_line_id is not null
                                                then coalesce(case when v_item then sic.item_cost end, slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end,
           rl.id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end, x.customer_id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    left join ph.sale_line_item_costs sic on sic.sale_line_id = rl.sale_line_id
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

-- -----------------------------------------------------------------------------------------------------
-- 5) «الارباح و الخسائر»: صافي المبيعات − المرتجع من غير الضريبة
CREATE OR REPLACE FUNCTION ph.report_pnl(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r        record;
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_basis  text := coalesce(nullif(p ->> 'basis', ''), 'law');
  v_sales  jsonb;
  v_net    numeric;
  v_unpaid numeric;
  v_paid   numeric;
  v_extra  numeric;
  v_begin  numeric;
  v_end    numeric;
  v_exp    jsonb;
  v_etot   numeric;
  v_rev    jsonb;
  v_rtot   numeric;
  v_owner  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_basis not in ('law', 'batch') then raise exception 'أساس التكلفة مش معروف: %', v_basis; end if;
  select * into r from ph.report_range(p);

  with d as (
    select case when s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) then 'delivery'
                when s.customer_id is not null then 'credit' else 'cash' end as t,
           s.subtotal as gross, s.discount as disc
    from ph.sales s where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select case when x.customer_id is not null or x.refund = 'credit' then 'credit' else 'cash' end, -coalesce(g.gross, x.total - x.vat),
           x.total - x.vat - coalesce(g.fee, 0) - coalesce(g.gross, x.total - x.vat)   -- زي البيع: من غير الضريبة ولا إضافات الجملة
    from ph.sale_returns x
    left join lateral (select sum(rl.value - rl.fee) as gross, sum(rl.fee) as fee from ph.sale_return_lines rl where rl.return_id = x.id) g on true
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  t as (select k.t, k.label, k.o, coalesce(sum(d.gross), 0) as value, coalesce(sum(d.disc), 0) as discount
        from (values ('cash', 'نقدية', 1), ('delivery', 'توصيل طلبات', 2), ('credit', 'أجلة', 3)) k(t, label, o)
        left join d on d.t = k.t group by k.t, k.label, k.o),
  tot as (select sum(value) as value, sum(discount) as discount, sum(value - discount) as net from t)
  select jsonb_build_object(
           'rows', (select jsonb_agg(jsonb_build_object('type', t.t, 'label', t.label, 'value', t.value, 'discount', t.discount, 'net', t.value - t.discount,
                                                        'disc_pct', case when t.value <> 0 then round(t.discount / t.value * 100, 2) else 0 end,
                                                        'share', case when tot.net <> 0 then round((t.value - t.discount) / tot.net * 100, 2) else 0 end) order by t.o)
                    from t, tot),
           'total', (select jsonb_build_object('value', value, 'discount', discount, 'net', net,
                                               'disc_pct', case when value <> 0 then round(discount / value * 100, 2) else 0 end, 'share', 100) from tot)),
         (select net from tot)
  into v_sales, v_net;

  with d as (
    select coalesce(et.entered_at, i.posted_at) as at, coalesce(i.total, 0) as total,
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase' and s.doc_id = i.id) as settled
    from ph.purchase_invoices i left join ph.purchase_entry_times et on et.doc_type = 'purchase' and et.doc_id = i.id
    where i.status = 'posted'
    union all
    select coalesce(et.entered_at, x.posted_at), -coalesce(x.total, 0),
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase_return' and s.doc_id = x.id)
    from ph.purchase_returns x left join ph.purchase_entry_times et on et.doc_type = 'purchase_return' and et.doc_id = x.id
    where x.status = 'posted'
  )
  select coalesce(sum(total) filter (where not settled), 0), coalesce(sum(total) filter (where settled), 0)
  into v_unpaid, v_paid from d where at >= r.t_from and at < r.t_to;
  select coalesce(sum(discount), 0) into v_extra from ph.settlements where party_type = 'supplier' and at >= r.t_from and at < r.t_to;

  v_begin := ph.stock_value_at(r.t_from, v_basis);
  v_end := ph.stock_value_at(r.t_to, v_basis);

  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total) order by g.total desc), '[]'::jsonb), coalesce(sum(g.total), 0)
  into v_exp, v_etot
  from (select coalesce(ec.name, 'مصروف') as name, sum(e.amount) as total from ph.expenses e left join ph.expense_categories ec on ec.id = e.category_id
        where e.business_day between r.d_from - 1 and r.d_to + 1 and e.at >= r.t_from and e.at < r.t_to
          and (ec.id is null or (ec.active and ec.in_pnl)) group by 1) g;
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total) order by g.total desc), '[]'::jsonb), coalesce(sum(g.total), 0)
  into v_rev, v_rtot
  from (select coalesce(ec.name, 'مقبوضات') as name, sum(o.amount) as total from ph.cash_others o left join ph.expense_categories ec on ec.id = o.category_id
        where o.kind = 'revenue' and o.at >= r.t_from and o.at < r.t_to
          and (ec.id is null or (ec.active and ec.in_pnl)) group by 1) g;

  select jsonb_build_object(
    'in', coalesce(sum(o.amount) filter (where o.kind = 'owner_in'), 0), 'out', coalesce(sum(o.amount) filter (where o.kind = 'owner_out'), 0),
    'rows', coalesce(jsonb_agg(jsonb_build_object('day', (o.at at time zone v_tz)::date, 'time', to_char(o.at at time zone v_tz, 'HH24:MI'),
                                                  'kind', case o.kind when 'owner_in' then 'تمويل من صاحب المنشأة' else 'سحب من صاحب المنشأة' end,
                                                  'amount', o.amount, 'account', a.name, 'note', o.note) order by o.at, o.id), '[]'::jsonb))
  into v_owner
  from ph.cash_others o join ph.cash_accounts a on a.id = o.account_id
  where o.kind in ('owner_in', 'owner_out') and o.at >= r.t_from and o.at < r.t_to;

  return jsonb_build_object(
    'from', r.d_from, 'to', r.d_to, 'from_time', to_char(r.t_from at time zone v_tz, 'HH24:MI'),
    'to_time', to_char((r.t_to - interval '1 minute') at time zone v_tz, 'HH24:MI'), 'basis', v_basis,
    'sales', v_sales,
    'purchases', jsonb_build_object('unpaid', v_unpaid, 'paid', v_paid, 'extra_discount', v_extra, 'total', v_unpaid + v_paid - v_extra),
    'stock', jsonb_build_object('begin', v_begin, 'end', v_end, 'diff', v_end - v_begin),
    'expenses', jsonb_build_object('rows', v_exp, 'total', v_etot),
    'revenues', jsonb_build_object('rows', v_rev, 'total', v_rtot),
    'income', coalesce(v_net, 0) - (v_unpaid + v_paid - v_extra) + (v_end - v_begin) - v_etot + v_rtot,
    'owner', v_owner,
    'off_pnl', (select count(*) from ph.expense_categories c where not (c.active and c.in_pnl)));
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 6) «تقرير ضريبة القيمة المضافة»: ضريبة شرا المرتجع بنفس تكلفة بيعته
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
           sum(l.qty_units * coalesce(c.law_cost, l.unit_cost, 0)) as cost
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
           -sum(rl.qty_units * case when rl.sale_line_id is not null then coalesce(sc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                    else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end)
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
    select g.*, i.name_en, i.pack_parts, round(g.cost * coalesce(vt.pct, 0) / 100, 2) as purchase_vat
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

-- -----------------------------------------------------------------------------------------------------
-- 7) «اصناف العميل» و«متابعة المبيعات بالاصناف»: نفس القاعدة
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
           -case when i.pass_through then coalesce(round(sl.line_total * rl.qty_units / nullif(sl.qty_units, 0), 2), rl.value - rl.fee)
                 else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end,
           rl.id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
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

CREATE OR REPLACE FUNCTION ph.sales_follow_items(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v    jsonb := ph.sales_follow(p);   -- الصلاحية والفلاتر والحد من نفس المتابعة
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  with d as (
    select r ->> 'kind' as kind, (r ->> 'id')::bigint as id, coalesce(r ->> 'legacy_no', r ->> 'no') as no, (r ->> 'at')::timestamptz as at,
           (r ->> 'subtotal')::numeric as subtotal, (r ->> 'discount')::numeric as discount, (r ->> 'total')::numeric as total
    from jsonb_array_elements(v -> 'rows') r
  ),
  l as (
    select d.kind, d.id, l.id as lid, l.item_id, l.qty_units as qty, l.line_total as value, coalesce(l.offer_pct, 0) as offer
    from d join ph.sale_lines l on d.kind = 'sale' and l.sale_id = d.id
    union all
    select d.kind, d.id, x.id, x.item_id, -x.qty_units, -(x.value - x.fee), 0
    from d join ph.sale_return_lines x on d.kind = 'return' and x.return_id = d.id
  ),
  t as (
    select d.kind, d.no, d.at, d.id, l.lid, i.name_en as name, i.pack_parts as parts, l.qty, l.value, l.offer,
           round(l.value / nullif(l.qty, 0) * i.pack_parts, 2) as after_price,
           case when d.kind = 'sale' and d.subtotal > 0 then round(d.discount / d.subtotal * 100, 2) else 0 end as doc_pct,
           case when d.kind = 'return' then -d.total else d.total end as total
    from l join d on d.kind = l.kind and d.id = l.id join ph.items i on i.id = l.item_id
  ),
  cut as (select * from t order by t.at, t.id, t.lid limit 5000)
  select jsonb_build_object('from', v -> 'from', 'to', v -> 'to', 'n', (select count(*) from t),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
              'kind', c.kind, 'no', c.no, 'day', (c.at at time zone v_tz)::date, 'time', to_char(c.at at time zone v_tz, 'HH24:MI'), 'name', c.name,
              'price', case when c.offer > 0 and c.offer < 100 then round(c.after_price / (1 - c.offer / 100), 2) else c.after_price end,
              'packs', trunc(c.qty / c.parts), 'units', c.qty - trunc(c.qty / c.parts) * c.parts, 'parts', c.parts,
              'offer', c.offer, 'after', c.after_price, 'doc_pct', c.doc_pct, 'value', c.value, 'total', c.total)
              order by c.at, c.id, c.lid) from cut c), '[]'::jsonb))
  into v_res;
  return v_res;
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 8) تعديل فاتورة مشتريات قديمة مايخليهاش «آخر شرا» قدام اللي بعدها في نفس اليوم
CREATE OR REPLACE FUNCTION ph.edit_purchase_core(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id      bigint := (p ->> 'purchase_id')::bigint;
  v_uuid    uuid := (p ->> 'client_uuid')::uuid;
  v_doc     text := nullif(btrim(coalesce(p ->> 'supplier_doc_no', '')), '');
  v_inv     ph.purchase_invoices;
  v_sup     ph.suppliers;
  e         ph.purchase_edits;
  ol        ph.purchase_invoice_lines;
  it        ph.items;
  l         jsonb;
  v_date    date;
  v_note    text;
  v_block   text;
  v_settled boolean;
  v_allow   boolean;
  v_back    bigint[];
  v_keep    bigint[] := '{}';
  v_items   bigint[] := '{}';
  v_before  jsonb;
  v_changes jsonb := '[]'::jsonb;
  v_day     date;          -- يوم حركة الشرا الأصلية في المخزون
  v_lday    date;          -- يوم الفاتورة في حساب المورد
  v_lid     bigint;
  v_packs   numeric;
  v_parts   numeric;
  v_bonus   numeric;
  v_d1      numeric;
  v_d2      numeric;
  v_price   numeric;
  v_exp     date;
  v_cost    numeric;
  v_u0      numeric;
  v_u1      numeric;
  v_bal     numeric;
  v_batch   bigint;
  v_free    boolean;        -- «بالقيمة»: سطر من غير تشغيلة ولا حركة مخزون
  v_sum     numeric := 0;
  v_net     numeric;
  v_lines   boolean := false;  -- سطر اتضاف أو اتعدّل أو اتمسح
  v_oday    date;
  v_nday    date;
  v_pts    jsonb;
  v_pitems  bigint[];
  v_from    date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس التعديل اتبعت قبل كده (النت قطع بعد ما اتسجل): رجّع اللي اتسجل
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', e.purchase_id, 'no', (select x.no from ph.purchase_invoices x where x.id = e.purchase_id),
                              'total', e.new_total, 'old_total', e.old_total, 'changes', jsonb_array_length(e.changes), 'repeat', true);
  end if;

  select * into v_inv from ph.purchase_invoices where id = v_id for update;
  v_block := ph.purchase_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  v_before := ph.purchase_edit_load(v_id);
  v_settled := exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = v_id);
  select coalesce(array_agg(distinct rl.batch_id), '{}') into v_back
  from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id where r.purchase_id = v_id;
  select coalesce(min(m.business_day), ph.business_day(v_inv.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
  v_allow := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);

  -- الرأس: المورد ورقم فاتورته وتاريخها والملاحظة (المخزن زي ما هو)
  select * into v_sup from ph.suppliers where id = coalesce((p ->> 'supplier_id')::integer, v_inv.supplier_id);
  if not found then raise exception 'اختار المورد'; end if;
  if v_sup.id <> v_inv.supplier_id then
    if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
    if v_settled or v_inv.paid_amount > 0 then
      raise exception 'الفاتورة اتسدد منها للمورد: موردها مايتغيرش (اعمل مرتجع، وفاتورة على المورد الصح)';
    end if;
    if cardinality(v_back) > 0 then raise exception 'على الفاتورة اشعار مرتجع للمورد: موردها مايتغيرش'; end if;
  end if;
  if v_doc is null then raise exception 'اكتب رقم فاتورة المورد'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم فاتورة المورد طويل: أقصاه 60 حرف'; end if;
  if not coalesce((p ->> 'dup_ok')::boolean, false)   -- «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم (2026-12-17)
     and exists (select 1 from ph.purchase_invoices x where x.supplier_id = v_sup.id and x.supplier_doc_no = v_doc and x.id <> v_id) then
    raise exception 'فاتورة المورد رقم % اتسجلت قبل كده على %', v_doc, v_sup.name using errcode = '23505';
  end if;
  v_date := coalesce((p ->> 'invoice_date')::date, v_inv.invoice_date);
  if v_date > current_date then raise exception 'تاريخ الفاتورة (%) بعد النهارده', v_date; end if;
  if (p ->> 'location_id') is not null and (p ->> 'location_id')::smallint is distinct from v_inv.location_id then
    raise exception 'مخزن الفاتورة مايتغيرش في التعديل: البضاعة اتحطت فيه، انقلها بـ«تحويل»';
  end if;
  v_note := case when p ? 'note' then nullif(btrim(coalesce(p ->> 'note', '')), '') else v_inv.note end;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;

  perform set_config('ph.editing_purchase', v_id::text, true);
  perform set_config('ph.price_source', 'purchase', true);

  -- السطور
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_lid := (l ->> 'line_id')::bigint;
    if v_lid is not null then
      select * into ol from ph.purchase_invoice_lines where id = v_lid and invoice_id = v_id;
      if not found then raise exception 'سطر مش من الفاتورة دي (%)', v_lid; end if;
      if v_lid = any (v_keep) then raise exception 'السطر % متكرر', v_lid; end if;
      v_keep := v_keep || v_lid;
      if ol.batch_id = any (v_back) then            -- رجع للمورد بإشعار: بيفضل زي ما هو
        v_sum := v_sum + ol.cost_total;
        continue;
      end if;
    end if;
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if v_lid is not null and it.id <> ol.item_id then raise exception 'الصنف في السطر مايتغيرش: امسح السطر وضيف الصنف الصح'; end if;
    if v_lid is null and not it.active then
      raise exception '% ملغى: مايتشريش في فاتورة', it.name_en;
    end if;
    -- «بالقيمة» (2026-12-17): الصنف اللي مالوش مخزون (كود 1 «أصناف متنوعة») في سطر جديد، أو سطره القديم اللي اتحفظ من غير تشغيلة.
    -- سطره القديم اللي ليه تشغيلة بيفضل زي الأول (الفرق حركة على تشغيلته)
    v_free := (it.pass_through or not it.track_stock) and (v_lid is null or ol.batch_id is null);
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    -- «أجزاء» زي فارما فلاي (PurchaseItems.units): العلب صحيحة + الأجزاء، والكمية بالعلبة بالظبط (جزء من 3 = 0.333333)
    begin
      v_parts := coalesce(nullif(l ->> 'units', '')::numeric, 0);
    exception when others then
      raise exception 'الأجزاء في % رقم بس', it.name_en;
    end;
    if v_parts <> 0 then
      if v_parts < 0 or v_parts <> trunc(v_parts) then raise exception 'الأجزاء في % عدد صحيح', it.name_en; end if;
      if it.pack_parts <= 1 then raise exception '% العلبة منه جزء واحد: اكتب الكمية علب من غير أجزاء', it.name_en; end if;
      if v_packs < 0 or v_packs <> trunc(v_packs) then raise exception 'الكمية مع الأجزاء علب صحيحة في %', it.name_en; end if;
      v_packs := round(v_packs + v_parts / it.pack_parts, 6);
    elsif v_packs <> round(v_packs, 2) then
      raise exception 'كمية غلط في %', it.name_en;
    end if;    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;

    -- السعر: سعر السطر زي ما هو، أو سعر الكارت، أو السعر الجديد بـ I (بيتكتب في الكارت)
    v_price := (l ->> 'price')::numeric;
    if coalesce((l ->> 'set_price')::boolean, false) then
      if v_price is null or v_price <= 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      if it.public_price is distinct from v_price then
        update ph.items set public_price = v_price where id = it.id;
        it.public_price := v_price;
      end if;
    elsif v_lid is not null and (v_price is null or v_price = ol.public_price) then
      v_price := ol.public_price;
    else
      if it.public_price is not null and v_price is not null and v_price <> it.public_price then
        raise exception 'سعر % في الكارت اتغيّر (% بدل %): راجع الفاتورة واحفظ تاني', it.name_en, it.public_price, v_price;
      end if;
      v_price := coalesce(it.public_price, v_price);
    end if;
    if v_price is null or v_price <= 0 then raise exception '% مالوش سعر بيع: دوس I واكتب سعره', it.name_en; end if;

    -- الصلاحية: بتتراجع لو اتغيّرت (السطر القديم بتاريخه زي ما هو)
    v_exp := case when v_free then null else (l ->> 'expiry')::date end;   -- «بالقيمة»: مالوش صلاحية
    if not v_free and (v_lid is null or v_exp is distinct from ol.expiry) then
      if v_exp is not null and v_exp < date_trunc('month', current_date)::date then
        raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
      end if;
      if v_exp is null and coalesce(ph.item_has_expiry(it.id), false) then raise exception '% له تاريخ صلاحية: اكتبه', it.name_en; end if;
    end if;

    -- التكلفة زي الحفظ؛ والسطر اللي عدده وسعره وخصمه زي ما هم بياخد تكلفته المحفوظة بالقرش
    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    if v_lid is not null and v_packs = ol.packs and v_price = ol.public_price and v_d2 = 0 and ol.packs * ol.public_price > 0
       and v_d1 = round(100 * (1 - ol.cost_total / (ol.packs * ol.public_price)), 4) then
      v_cost := ol.cost_total;
    end if;
    v_u1 := round((v_packs + v_bonus) * it.pack_parts, 2);   -- الأجزاء: 0.333333 × 3 = جزء واحد

    if v_lid is null then
      if v_free then
        -- «بالقيمة»: السطر بقيمته بس، من غير تشغيلة ولا حركة
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, null)
        returning id into v_lid;
      else
        -- «اضافة صنف جديد»: تشغيلة وحركة دخول زي الترحيل
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (it.id, v_exp, v_price, round(v_cost / v_u1, 4), 'purchase')
        returning id into v_batch;
        insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_day, it.id, v_batch, v_inv.location_id, v_u1, round(v_cost / v_u1, 4), 'purchase', v_id);
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry, batch_id)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp, v_batch)
        returning id into v_lid;
      end if;
      v_keep := v_keep || v_lid;
      if it.public_price is null or v_price > it.public_price then update ph.items set public_price = v_price where id = it.id; end if;
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', it.id, 'name', it.name_en,
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    elsif (v_packs, v_bonus, v_price, v_cost, v_exp) is distinct from (ol.packs, ol.bonus_packs, ol.public_price, ol.cost_total, ol.expiry) then
      -- «تعديل الصنف»: الفرق في المخزون على تشغيلة السطر، والتشغيلة بصلاحيتها وسعرها وتكلفتها الجديدة
      if ol.batch_id is null and not v_free then raise exception 'سطر % مالوش تشغيلة: مايتعدلش', it.name_en; end if;
      -- والسطر «بالقيمة» (من غير تشغيلة): قيمته بس، مفيش حركة مخزون
      if not v_free then
        select coalesce(sum(m.qty_units), 0) into v_u0
        from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
        if v_packs = ol.packs and v_bonus = ol.bonus_packs and v_u0 > 0 then v_u1 := v_u0; end if;   -- العدد زي ما هو: نفس الوحدات اللي دخلت
        if v_u1 < v_u0 and not v_allow then
          select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
          if v_bal < v_u0 - v_u1 then
            raise exception 'من % اتباع أو اتنقل جزء: الموجود من السطر ده % علبة، والتعديل بينقّص %. قلّل على قد الموجود', it.name_en,
              trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round((v_u0 - v_u1) / greatest(it.pack_parts, 1), 2));
          end if;
        end if;
        if v_u1 <> v_u0 then
          insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
          values (v_day, it.id, ol.batch_id, v_inv.location_id, v_u1 - v_u0, round(v_cost / v_u1, 4), 'purchase', v_id);
        end if;
        update ph.batches set expiry = v_exp, public_price = v_price, unit_cost = round(v_cost / v_u1, 4)
         where id = ol.batch_id and (expiry, public_price, unit_cost) is distinct from (v_exp, v_price, round(v_cost / v_u1, 4));
      end if;
      update ph.purchase_invoice_lines set packs = v_packs, bonus_packs = v_bonus, public_price = v_price, cost_total = v_cost, expiry = v_exp
       where id = ol.id;
      if v_price <> ol.public_price and v_price > coalesce(it.public_price, 0) then
        update ph.items set public_price = v_price where id = it.id;   -- السعر الرسمي بيزيد بس، زي الترحيل
      end if;
      v_changes := v_changes || jsonb_build_object('kind', 'edit', 'item_id', it.id, 'name', it.name_en,
        'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry),
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    end if;
    v_sum := v_sum + v_cost;
  end loop;

  -- «حذف الصنف»: السطر القديم اللي مش في السطور. حركته بتطلع، والسطر بيتشال (السجل فيه قبل التعديل)
  for ol in select * from ph.purchase_invoice_lines x where x.invoice_id = v_id and not (x.id = any (v_keep)) order by x.id loop
    if ol.batch_id = any (v_back) then v_sum := v_sum + ol.cost_total; continue; end if;
    select * into it from ph.items where id = ol.item_id;
    select coalesce(sum(m.qty_units), 0) into v_u0
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
    if not v_allow then
      select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      if v_bal < v_u0 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): السطر مايتمسحش، قلّل كميته على قد الموجود', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u0 / greatest(it.pack_parts, 1), 2));
      end if;
    end if;
    if v_u0 <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, ol.item_id, ol.batch_id, v_inv.location_id, -v_u0, (select b.unit_cost from ph.batches b where b.id = ol.batch_id), 'purchase', v_id);
    end if;
    delete from ph.purchase_invoice_lines where id = ol.id;
    v_changes := v_changes || jsonb_build_object('kind', 'delete', 'item_id', ol.item_id, 'name', it.name_en,
      'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry));
    v_items := v_items || ol.item_id;
    v_lines := true;
  end loop;
  if not exists (select 1 from ph.purchase_invoice_lines x where x.invoice_id = v_id) then raise exception 'الفاتورة فاضية'; end if;

  -- «اجمالي قيمة الفاتورة»: الفرق عن السطور على الفاتورة كلها، زي الحفظ
  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum + v_inv.header_adjust);
  if v_net < 0 then raise exception 'إجمالي الفاتورة بالسالب'; end if;
  if v_inv.paid_amount > v_net then raise exception 'المدفوع (%) أكتر من الفاتورة (%)', v_inv.paid_amount, v_net; end if;
  if v_doc is distinct from v_inv.supplier_doc_no then
    v_changes := v_changes || jsonb_build_object('kind', 'doc', 'before', v_inv.supplier_doc_no, 'after', v_doc);
  end if;
  if v_date <> v_inv.invoice_date then
    v_changes := v_changes || jsonb_build_object('kind', 'date', 'before', v_inv.invoice_date, 'after', v_date);
  end if;
  if v_sup.id <> v_inv.supplier_id then
    v_changes := v_changes || jsonb_build_object('kind', 'supplier', 'before', (select s.name from ph.suppliers s where s.id = v_inv.supplier_id), 'after', v_sup.name);
  end if;
  if v_note is distinct from v_inv.note then
    v_changes := v_changes || jsonb_build_object('kind', 'note', 'before', v_inv.note, 'after', v_note);
  end if;
  if v_net <> v_inv.total then
    v_changes := v_changes || jsonb_build_object('kind', 'total', 'before', v_inv.total, 'after', v_net);
  end if;
  if jsonb_array_length(v_changes) = 0 then
    perform set_config('ph.editing_purchase', '', true);
    return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'total', v_inv.total, 'old_total', v_inv.total, 'changes', 0,
                              'unchanged', true, 'repeat', false);
  end if;

  update ph.purchase_invoices
     set supplier_id = v_sup.id, supplier_doc_no = v_doc, invoice_date = v_date, note = v_note,
         header_adjust = v_net - v_sum, total = v_net
   where id = v_id;

  -- حساب المورد: الفرق بس (والمورد اللي اتغيّر: الفاتورة بتطلع من حسابه وتدخل حساب الجديد)، بيوم الفاتورة في الحساب
  if v_sup.id <> v_inv.supplier_id then
    if v_inv.total <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_inv.supplier_id, -v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات: المورد اتغيّر');
    end if;
    if v_net <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_sup.id, v_net, 'purchase', v_id, 'تعديل فاتورة مشتريات');
    end if;
  elsif v_net <> v_inv.total then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_sup.id, v_net - v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات');
  end if;

  -- قانون التكلفة: نقط الفاتورة دي تتكتب تاني (اليوم = تاريخ الفاتورة، إلا لو بعد يوم ترحيلها)، وتكلفة البيع من يومها تتحسب تاني
  if v_lines or v_date <> v_inv.invoice_date then
    select min(c.day), coalesce(array_agg(distinct c.item_id), '{}') into v_oday, v_pitems from ph.item_cost_points c where c.purchase_id = v_id;
    -- النقط بترجع بنفس دورها (رقمها القديم): التعديل مايخليش فاتورة قديمة «آخر شرا» قدام فاتورة اتسجلت بعدها في نفس اليوم.
    -- آخر سطر للصنف في الفاتورة هو اللي بيتحسب، فبياخد أكبر رقم كان ليها، وصنف جديد على الفاتورة بياخد رقم جديد
    v_pts := coalesce((select jsonb_object_agg(q.item_id, q.id) from (select c.item_id, max(c.id) as id from ph.item_cost_points c
                                                                      where c.purchase_id = v_id group by c.item_id) q), '{}'::jsonb);
    delete from ph.item_cost_points where purchase_id = v_id;
    v_nday := least(v_date, ph.business_day(v_inv.posted_at));
    insert into ph.item_cost_points (id, item_id, day, unit_cost, purchase_id) overriding system value
    select coalesce((v_pts ->> z.item_id::text)::bigint, nextval(pg_get_serial_sequence('ph.item_cost_points', 'id'))), z.item_id, v_nday, z.uc, v_id
    from (select distinct on (x.item_id) x.id, x.item_id, round(x.cost_total / (x.packs * greatest(i.pack_parts, 1)), 4) as uc
          from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id
          where x.invoice_id = v_id and x.cost_total > 0 and not coalesce(x.batch_id = any (v_back), false)
            and not (i.pass_through or not i.track_stock)   -- «بالقيمة»: مش شرا صنف
          order by x.item_id, x.id desc) z
    order by z.id;
    -- الصنف pass_through (كود 1): تكلفة بيعه سعره (ph.sale_line_law_cost) مش من الفاتورة، فمابتتحسبش تاني
    v_items := array(select distinct t.u from unnest(v_items || v_pitems
                       || array(select x.item_id from ph.purchase_invoice_lines x where x.invoice_id = v_id)) as t(u)
                     join ph.items i on i.id = t.u where not i.pass_through);
    v_from := least(coalesce(v_oday, v_nday), v_nday);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from;
    delete from ph.sales_day_cost where business_day >= v_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
  end if;

  insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, v_inv.total, v_net, v_changes, v_before);
  perform set_config('ph.editing_purchase', '', true);
  return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'code', v_doc, 'total', v_net, 'old_total', v_inv.total,
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'repeat', false);
end $function$;

-- -----------------------------------------------------------------------------------------------------
-- 9) تعديل أمر تشغيل قديم: نفس القاعدة
CREATE OR REPLACE FUNCTION ph.save_manufacture(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id    bigint := nullif(p ->> 'id', '')::bigint;
  v_no    text := btrim(coalesce(p ->> 'no', ''));
  v_memo  text := nullif(btrim(coalesce(p ->> 'memo', '')), '');
  v_now   timestamptz := clock_timestamp();   -- كل حركات الحفظ ده بنفس الوقت (والتعديل بوقته هو)
  v_day   date;
  o       ph.manufacture_orders;
  v_loc   ph.locations;
  l       jsonb;
  it      ph.items;
  r       record;
  b       record;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_cost  numeric;
  v_lcost numeric;
  v_sum   numeric := 0;
  v_exp   date;
  v_batch bigint;
  v_lmemo text;
  v_items bigint[] := '{}';
  v_oday  date;
  v_from  date;
  v_pts   jsonb := '{}';   -- أرقام نقط التكلفة القديمة في التعديل: {كود الصنف: [أرقام]}
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null and v_id is null then
    select * into o from ph.manufacture_orders x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', o.id, 'no', o.no, 'total_cost', o.total_cost, 'repeat', true); end if;
  end if;
  begin
    v_day := coalesce(nullif(p ->> 'day', '')::date, ph.business_day());
  exception when others then
    raise exception 'تاريخ التشغيل مش مظبوط';
  end;
  if v_day > ph.business_day() then raise exception 'تاريخ التشغيل بعد النهارده'; end if;
  if v_day < date '2000-01-01' then raise exception 'تاريخ التشغيل مش مظبوط'; end if;
  if v_no = '' then raise exception 'اكتب رقم أمر التشغيل'; end if;
  if char_length(v_no) > 25 then raise exception 'رقم أمر التشغيل لحد 25 حرف'; end if;
  if char_length(v_memo) > 2000 then raise exception 'ملاحظات التشغيل لحد 2000 حرف'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'مفيش أصناف'; end if;
  if jsonb_array_length(p -> 'lines') > 100 then raise exception 'الأصناف كتير: 100 صنف بالكتير'; end if;
  select * into v_loc from ph.locations x where x.is_default_sale order by x.id limit 1;
  if not found then raise exception 'مفيش مخزن افتراضي'; end if;
  if exists (select 1 from ph.manufacture_orders x where lower(x.no) = lower(v_no) and x.id is distinct from v_id) then
    raise exception 'رقم أمر التشغيل ده متسجل قبل كده';
  end if;

  if v_id is null then
    insert into ph.manufacture_orders (no, run_day, memo, location_id, client_uuid) values (v_no, v_day, v_memo, v_loc.id, v_uuid)
    returning * into o;
  else
    select * into o from ph.manufacture_orders x where x.id = v_id for update;
    if not found then raise exception 'أمر التشغيل ده مش موجود'; end if;
    if o.source <> 'ph' then raise exception 'أمر التشغيل ده من فارما فلاي: للعرض بس'; end if;
    insert into ph.manufacture_edits (order_id, at, before)
    values (o.id, v_now, jsonb_build_object('no', o.no, 'day', o.run_day, 'memo', o.memo, 'total_cost', o.total_cost,
              'lines', (select coalesce(jsonb_agg(jsonb_build_object('item_id', x.item_id, 'packs', x.packs, 'memo', x.memo) order by x.line_no), '[]'::jsonb)
                        from ph.manufacture_lines x where x.order_id = o.id)));
    -- الحركة القديمة بترجع على نفس التشغيلات (المكونات الأول)
    for r in
      select m.item_id, m.batch_id, m.location_id, sum(m.qty_units) as q, max(m.unit_cost) as c
      from ph.stock_moves m where m.doc_type = 'manufacture' and m.doc_id = o.id
      group by 1, 2, 3 having sum(m.qty_units) <> 0
      order by sum(m.qty_units) < 0 desc, 1, 2
    loop
      insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_now, r.item_id, r.batch_id, r.location_id, -r.q, r.c, 'manufacture', o.id);
    end loop;
    select min(c.day), coalesce(array_agg(distinct c.item_id), '{}') into v_oday, v_items
    from ph.item_cost_points c where c.manufacture_id = o.id;
    v_pts := coalesce((select jsonb_object_agg(q.item_id, q.ids) from (select c.item_id, jsonb_agg(c.id order by c.id) as ids from ph.item_cost_points c
                                                                       where c.manufacture_id = o.id group by c.item_id) q), '{}'::jsonb);
    delete from ph.item_cost_points c where c.manufacture_id = o.id;
    delete from ph.manufacture_lines x where x.order_id = o.id;
    update ph.manufacture_orders x set no = v_no, run_day = v_day, memo = v_memo, edited_at = v_now, edited_by = auth.uid()
    where x.id = o.id returning * into o;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into it from ph.items x where x.id = nullif(l ->> 'item_id', '')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not it.manufactured then
      raise exception 'سطر %: «%» مش صنف بيتصنع (علّم «صنف (له رصيد) يصنع من المكونات التالية» في كارت الصنف)', v_n, it.name_en;
    end if;
    if not exists (select 1 from ph.item_recipes x where x.master_item_id = it.id) then
      raise exception 'سطر %: «%» مالوش مكونات (كارت الصنف ← مكونات)', v_n, it.name_en;
    end if;
    v_packs := case when coalesce(l ->> 'packs', '') ~ '^[0-9]{1,6}$' then (l ->> 'packs')::numeric end;
    if v_packs is null or v_packs <= 0 then raise exception 'سطر %: «%» الكمية عدد عبوات صحيح', v_n, it.name_en; end if;
    v_lmemo := nullif(btrim(coalesce(l ->> 'memo', '')), '');
    if char_length(v_lmemo) > 1000 then raise exception 'سطر %: البيان لحد 1000 حرف', v_n; end if;

    -- المكونات بتطلع بأقرب صلاحية، وتكلفتها بقانون التكلفة
    v_lcost := 0;
    v_exp := null;
    for r in select x.item_id, x.qty_units from ph.item_recipes x where x.master_item_id = it.id order by x.item_id loop
      v_units := round(v_packs * r.qty_units, 2);
      continue when v_units <= 0;
      for b in select * from ph.pick_batches(r.item_id, v_loc.id, v_units) loop
        insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_now, r.item_id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'manufacture', o.id);
        v_exp := least(v_exp, (select bt.expiry from ph.batches bt where bt.id = b.batch_id));
      end loop;
      v_lcost := v_lcost + v_units * coalesce(ph.component_cost(r.item_id), 0);
    end loop;

    -- الصنف المصنّع: تشغيلة جديدة بتكلفة المكونات وأقرب صلاحية فيها
    v_cost := round(v_lcost / (v_packs * greatest(it.pack_parts, 1)), 4);
    insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
    values (it.id, case when it.has_expiry is distinct from false then v_exp end, nullif(it.public_price, 0), v_cost, 'manufacture')
    returning id into v_batch;
    insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    values (v_now, it.id, v_batch, v_loc.id, v_packs * greatest(it.pack_parts, 1), v_cost, 'manufacture', o.id);
    insert into ph.manufacture_lines (order_id, line_no, item_id, packs, price, memo, unit_cost, batch_id)
    values (o.id, v_n, it.id, v_packs, it.public_price, v_lmemo, v_cost, v_batch);
    -- التعديل بياخد رقم النقطة القديم: أمر تشغيل قديم مايبقاش «آخر تكلفة» قدام اللي اتعمل بعده في نفس اليوم
    insert into ph.item_cost_points (id, item_id, day, unit_cost, manufacture_id) overriding system value
    values (coalesce((v_pts #>> array[it.id::text, '0'])::bigint, nextval(pg_get_serial_sequence('ph.item_cost_points', 'id'))),
            it.id, least(v_day, ph.business_day()), v_cost, o.id);
    v_pts := v_pts #- array[it.id::text, '0'];
    v_items := array_append(v_items, it.id);
    v_sum := v_sum + v_lcost;
  end loop;

  -- قانون التكلفة: بيع الصنف المصنّع من يوم التشغيل (أو من اليوم القديم لو اتعدّل) بيتحسب تاني
  v_from := least(coalesce(v_oday, v_day), v_day);
  perform ph.recost_sales(v_items, v_from);   -- وأمر النهارده كمان: الصنف ممكن يكون اتباع الصبح قبله

  update ph.manufacture_orders x set total_cost = round(v_sum, 2) where x.id = o.id returning * into o;
  return jsonb_build_object('id', o.id, 'no', o.no, 'total_cost', o.total_cost, 'lines', v_n, 'edited', v_id is not null, 'repeat', false);
end $function$;

-- متابعة المبيعات وإعادة طباعة الإيصال: سعر العلبة زي ما كان على الإيصال
CREATE OR REPLACE FUNCTION ph.sale_follow_detail_core(p_kind text, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_kind = 'sale' then
    select jsonb_build_object(
      'kind', 'sale', 'id', s.id, 'no', s.no, 'legacy_no', s.legacy_no, 'at', s.at, 'day', s.business_day,
      'customer_id', s.customer_id, 'customer', c.name, 'by', st.name, 'channel', s.channel,
      'subtotal', s.subtotal, 'discount', s.discount, 'fee', s.fee, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
      'unpaid', s.unpaid, 'open_kind', s.open_kind, 'open_name', s.open_name, 'sub_no', ss.sub_no, 'sub_name', ss.sub_name,
      'open_left', s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0),
      'collections', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'amount', x.amount, 'by', xs.name) order by x.id)
                               from ph.sale_collections x left join ph.staff xs on xs.user_id = x.by_user where x.sale_id = s.id), '[]'::jsonb),
      'delivery', s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id),
      'boy', e.name, 'expected', s.expected, 'change_out', s.change_out, 'delivered_at', s.delivered_at,
      'address', case when s.open_kind = 'delivery' then ph.hd_address(c) end, 'phone', case when s.open_kind = 'delivery' then ph.show_phone(c.phone) end,
      'note', s.note, 'rx_patient', s.rx_patient, 'rx_doctor', s.rx_doctor, 'rx_no', s.rx_no,
      'payments', coalesce((select jsonb_agg(jsonb_build_object('method', pm.name_ar, 'amount', sp.amount, 'ref', sp.ref) order by pm.code)
                            from ph.sale_payments sp join ph.payment_methods pm on pm.code = sp.method where sp.sale_id = s.id), '[]'::jsonb),
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
                  'qty_units', l.qty_units, 'unit_price', l.unit_price, 'pack_price', ph.line_pack_price(l.unit_price, i.pack_parts, l.qty_units, i.public_price, l.offer_pct), 'line_total', l.line_total, 'expiry', b.expiry,
                  'content_of', l.content_of, 'offer_pct', l.offer_pct) order by l.id)
                from ph.sale_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
                where l.sale_id = s.id), '[]'::jsonb))
    into v_res
    from ph.sales s
    left join ph.customers c on c.id = s.customer_id
    left join ph.staff st on st.user_id = s.by_user
    left join ph.sale_subs ss on ss.sale_id = s.id
    left join ph.employees e on e.id = s.delivery_boy_id
    where s.id = p_id;
  elsif p_kind = 'return' then
    select jsonb_build_object(
      'kind', 'return', 'id', r.id, 'no', r.no, 'legacy_no', r.legacy_no, 'at', r.at, 'day', r.business_day,
      'customer_id', r.customer_id, 'customer', c.name, 'by', st.name, 'refund', r.refund, 'total', r.total, 'note', r.note,
      'sale_no', s.no,
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
                  'qty_units', l.qty_units, 'unit_price', null, 'line_total', l.value, 'expiry', b.expiry,
                  'content_of', null, 'offer_pct', null) order by l.id)
                from ph.sale_return_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
                where l.return_id = r.id), '[]'::jsonb))
    into v_res
    from ph.sale_returns r
    left join ph.customers c on c.id = r.customer_id
    left join ph.staff st on st.user_id = r.by_user
    left join ph.sales s on s.id = r.sale_id
    where r.id = p_id;
  else
    raise exception 'نوع غلط: % (sale أو return)', p_kind;
  end if;
  return v_res;
end $function$;
