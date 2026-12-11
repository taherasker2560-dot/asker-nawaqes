-- =====================================================================================================
-- أجزا: «توصيل طلبات» في البيع زي فارما فلاي (الدفعة 115)
--   فارما فلاي: H في شاشة البيع ← «بحث عن حساب» (جزء من الأسم / رقم التليفون) ← frmPOSHD «مبيعات / مرتجعات توصيل للمنازل»: مندوب التوصيل
--   («في الخدمة» أو «الكل»: «لا يوجد بيانات لمندوبين التوصيل في الوقت العمل» / «هل تود تحميل كل مندوبين التوصيل المتاحين؟»)، الخصم،
--   «المبلغ المتوقع دفعه» («يجب ان يكون اكبر من او يساوي الاجمالي») و«النقد المنصرف كباقى»، و«نسبة الخصم اعلى من الخصم المسموح على
--   مبيعات التوصيل» (HDDiscount). PosTickets CustomerType 3 و Collected = 0 و DeliveryBoyId و PaidByCustomer = −(الباقي المنصرف)؛ و
--   frmPOSHDPending «طلبات توصيل لم تنتهى»: «اتمام التوصيل» (Collected = 1، zEndTime، وفي الخزينة «استلام نقدية - تسوية مبيعات توصيل
--   طلبات» بالمتوقع)، «تغيير العميل» («متأكد من تغيير عميل التوصيل؟»)، «تغيير مندوب التوصيل»، وطباعة.
--   1) ph.sales: open_kind 'delivery' (الإجمالي كله unpaid لحد التسليم)، delivery_boy_id، expected (المبلغ المتوقع دفعه)، change_out
--      (الباقي اللي طلع مع المندوب من الدرج)، delivered_at. بيع التوصيل ليه عميل توصيل (القيد اتعدّل)، ومفيش دفع وقت البيع.
--   2) الفلوس (ph.money_moves doc_type 'delivery'، doc_id = الفاتورة): وقت البيع − الباقي المنصرف، ووقت «اتمام التوصيل» + المتوقع؛
--      الصافي = الإجمالي. والتسليم سطر في ph.sale_collections بالإجمالي (فالتقارير بتشوفها اتدفعت).
--   3) ph.delivery_boys (للشباك: المندوبين وساعات شغلهم ومعاه كام طلب برّه)، ph.delivery_list / delivery_detail / delivery_done /
--      delivery_change؛ ph.v_customer_pick + نوع العميل وعنوانه؛ ph.settings.hd_max_discount («أقصى نسبة خصم على مبيعات التوصيل»).
--   4) «متابعة المبيعات» نوع «توصيل الطلبات» وفلتر المندوب، «تقرير المبيعات» و«نتيجة المبيعات الشهرية» بنوع التوصيل (والتذاكر المنقولة
--      من فارما فلاي في ph.delivery_sales)، و«المبيعات المحفوظة / الغير مسددة» من غير التوصيل. health_check: حساب التوصيل.
-- الرجوع: post_sale وsale_follow_detail وhealth_check زي 202612109300؛ report_sales وsales_follow وopen_sales_list وopen_sale_collect زي
--   202612108900؛ month_sales زي 202612093500؛ save_settings وreceipt_info زي 202612109000؛ v_customer_pick زي 202612109300؛
--   drop function ph.delivery_boys(), ph.delivery_list(jsonb), ph.delivery_detail(bigint), ph.delivery_done(jsonb), ph.delivery_change(jsonb)؛
--   delete from ph.menu_rpcs where path like 'rpc/delivery_%'؛ قيد doc_type في ph.money_moves من غير 'delivery'؛
--   alter table ph.sales drop constraint sales_open_check, drop column delivered_at, drop column change_out, drop column expected,
--   ph.forbid_posted_header من 202612106700_agza_purchase_return_edit.sql تاني؛ drop column delivery_boy_id (والقيدين sales_open_kind_check وsales_open_check زي 202612108900)؛ alter table ph.settings drop column hd_max_discount.
-- =====================================================================================================

alter table ph.settings add column hd_max_discount numeric(5, 2) check (hd_max_discount is null or (hd_max_discount > 0 and hd_max_discount <= 100));
comment on column ph.settings.hd_max_discount is '«أقصى نسبة خصم على مبيعات التوصيل» (فارما فلاي HDDiscount): فاضي = زي باقي المبيعات (max_discount)';

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening', 'exchange',
                      'reservation', 'coupon', 'sale_rest', 'delivery'));

alter table ph.sales
  drop constraint sales_open_kind_check,
  drop constraint sales_open_check,
  add column delivery_boy_id integer references ph.employees (id),
  add column expected        numeric(14, 2) check (expected >= 0),
  add column change_out      numeric(14, 2) not null default 0 check (change_out >= 0),
  add column delivered_at    timestamptz,
  add constraint sales_open_kind_check check (open_kind in ('partial', 'cashier', 'delivery')),
  add constraint sales_open_check check ((unpaid = 0 or open_kind is not null)
                                         and (open_kind is null or on_credit = 0)
                                         and (open_kind is null or (open_kind = 'delivery') = (customer_id is not null))
                                         and (open_kind is distinct from 'partial' or open_name is not null)
                                         and ((open_kind = 'delivery') = (expected is not null))
                                         and (open_kind = 'delivery' or (delivery_boy_id is null and change_out = 0 and delivered_at is null)));
comment on column ph.sales.expected is '«المبلغ المتوقع دفعه» في بيع التوصيل: اللي المندوب هيرجع بيه (>= الإجمالي)';
comment on column ph.sales.change_out is '«النقد المنصرف كباقى»: اللي طلع مع المندوب من الدرج = المتوقع − الإجمالي';
comment on column ph.sales.delivered_at is '«اتمام التوصيل»: المندوب رجع بالفلوس (فارما فلاي Collected = 1 و zEndTime)';
create index sales_delivery_open_idx on ph.sales (at) where open_kind = 'delivery' and delivered_at is null;

-- + نوع العميل (آجل / توصيل) وعنوان التوصيل وأرقامه: شباك «توصيل طلبات» في البيع واختيار العميل في التقارير
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct, c.is_cash,
       c.has_subs, coalesce(i.n, 0) as inst_late, i.amount as inst_late_amount, i.first_due as inst_first_due,
       c.pay_before, c.pay_after, c.pay_variable, c.fixed_fee,
       c.is_credit, c.is_delivery, c.title, c.building, c.street, c.floor, c.flat, c.address, c.other_phones
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
left join lateral (select count(*)::int as n, sum(x.amount) as amount, min(x.due_on) as first_due
                   from ph.customer_installments x
                   where x.customer_id = c.id and not x.collected and x.due_on <= ph.business_day()) i on true;

-- + «توصيل طلبات» (open_kind 'delivery'): عميل توصيل، مندوب، المبلغ المتوقع دفعه، والباقي المنصرف بيطلع من الدرج. الباقي زي 202612109300
create or replace function ph.post_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_sale   ph.sales;
  v_loc    ph.locations;
  v_at     timestamptz := coalesce((p ->> 'at')::timestamptz, now());
  v_cust   ph.customers;
  v_shift  ph.shifts;
  l        jsonb;
  pay      jsonb;
  it       ph.items;
  ci       ph.items;
  b        record;
  c        record;
  v_need   numeric;
  v_cneed  numeric;
  v_pack   numeric;
  v_value  numeric;
  v_left   numeric;
  v_qleft  numeric;
  v_line   numeric;
  v_slash  boolean;
  v_first  bigint;
  v_lid    bigint;
  v_off    numeric;
  v_hand   numeric;
  v_sub    numeric := 0;
  v_disc   numeric := coalesce((p ->> 'discount')::numeric, 0);
  v_total  numeric;
  v_paid   numeric := 0;
  v_credit numeric;
  v_amount numeric;
  v_method ph.payment_methods;
  v_acc    smallint;
  v_bal    numeric;
  v_items  bigint[] := '{}';
  g        ph.gift_cards;
  v_serial text;
  v_cleft  numeric;
  v_open   text := nullif(btrim(coalesce(p ->> 'open_kind', '')), '');
  v_oname  text := nullif(btrim(coalesce(p ->> 'open_name', '')), '');
  v_unpaid numeric := 0;
  v_sno    text := nullif(btrim(coalesce(p ->> 'sub_no', '')), '');
  v_sname  text := nullif(btrim(coalesce(p ->> 'sub_name', '')), '');
  v_fee    numeric := 0;
  v_boy    ph.employees;
  v_expect numeric;
  v_change numeric := 0;
  v_cash   ph.cash_accounts;
  v_dshift ph.shifts;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'unpaid', v_sale.unpaid, 'fee', v_sale.fee,
                              'expected', v_sale.expected, 'change_out', v_sale.change_out, 'repeat', true);
  end if;

  if (p ->> 'location_id') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
  end if;
  if v_loc.id is null then raise exception 'مفيش مكان بيع'; end if;
  if (p ->> 'customer_id') is not null then
    select * into strict v_cust from ph.customers where id = (p ->> 'customer_id')::bigint;
  end if;
  if (p ->> 'shift_id') is not null then
    select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint;
  end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;
  -- «حفظ عملية البيع مع استلام جزء من الثمن» (partial: «اسم العملية» والمدفوع) و«كاشير منفصل» (cashier: البياع بيحفظ والكاشير بيستلم):
  -- الباقي بيفضل على الفاتورة نفسها لحد «استلام نقدية»، مش على كارت عميل (زي فارما فلاي CustomerType 7 و 5).
  -- «توصيل طلبات» (delivery، فارما فلاي CustomerType 3): عميل توصيل ومندوب، والفاتورة كلها مع المندوب لحد «اتمام التوصيل»
  if v_open is not null then
    if v_open not in ('partial', 'cashier', 'delivery') then raise exception 'نوع البيعة الغير مسددة مش معروف: %', v_open; end if;
    if v_open <> 'delivery' and v_cust.id is not null then raise exception 'البيعة دي من غير عميل آجل: الباقي يا على حساب العميل (آجلة) يا على اسم العملية'; end if;
    if v_open = 'partial' and v_oname is null then raise exception 'اكتب اسم العملية'; end if;
    if char_length(v_oname) > 80 then raise exception 'اسم العملية طويل: 80 حرف بالكتير'; end if;
  end if;
  if v_open = 'delivery' then
    -- «يمكنه اجراء مبيعات توصيل طلبات» (فارما فلاي CanSellHD): المالك مستثنى
    if exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.role <> 'owner' and s.perms ->> 'sell_hd' = 'false') then
      raise exception 'غير مسموح لك اجراء مبيعات توصيل طلبات' using errcode = '42501';
    end if;
    if v_cust.id is null then raise exception 'يجب اختيار عميل أولا'; end if;
    if not v_cust.is_delivery then raise exception '«%» مش عميل توصيل: اختاره من «بحث عن حساب» أو اعمله «حساب جديد»', v_cust.name; end if;
    if not v_cust.active then raise exception 'العميل ده ملغى'; end if;
    select * into v_boy from ph.employees e where e.id = nullif(p ->> 'delivery_boy_id', '')::integer and e.kind = 'delivery';
    if v_boy.id is null then raise exception 'اختار مندوب التوصيل'; end if;
    if not v_boy.active then raise exception 'المندوب % ملغى', v_boy.name; end if;
    if coalesce(btrim(p ->> 'expected'), '') !~ '^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'اكتب المبلغ المتوقع دفعه أرقام بس'; end if;
    v_expect := btrim(p ->> 'expected')::numeric;
  end if;
  -- «رقم الموظف» و«اسم الموظف» (فارما فلاي frmPOSCredit txtSubCustomer: العامل في شركة ليها حساب): مع عميل بس، والرقم لوحده بيجيب اسمه من القايمة
  if v_sno is not null or v_sname is not null then
    if v_cust.id is null or v_open = 'delivery' then raise exception 'رقم واسم الموظف بيتكتبوا مع عميل آجل'; end if;
    if char_length(v_sno) > 30 then raise exception 'رقم الموظف: 30 حرف بالكتير'; end if;
    if char_length(v_sname) > 60 then raise exception 'اسم الموظف: 60 حرف بالكتير'; end if;
    if v_sname is null then
      select s.name into v_sname from ph.customer_subs s where s.customer_id = v_cust.id and s.ext_no = v_sno and s.active;
    end if;
  end if;

  -- «اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل» (فارما فلاي CreditAddOnFees، وفي شباك الآجل «قيمة ثابتة مضافة (دمغة) بالجنيه»):
  -- بتتحط على كل بيعة آجلة للعميل فوق الأصناف (sales.fee)، والإجمالي = السطور − الخصم + الدمغة. شباك «مبيعات آجلة» بيبعت اللي حسب بيه
  -- (fee، حتى لو صفر): لو الكارت اتغيّر من ساعتها بنقول. البيع النقدي لعميل (من غير fee) مالوش دمغة
  if p ? 'fee' and v_open is distinct from 'delivery' then
    v_fee := coalesce(v_cust.fixed_fee, 0);
    if round(coalesce(nullif(p ->> 'fee', '')::numeric, 0), 2) <> v_fee then
      raise exception 'الدمغة على العميل اتغيّرت (% دلوقتي): الإجمالي هيتعدّل', to_char(v_fee, 'FM999999990.00');
    end if;
  end if;

  -- صنف جدول (أو كارت محتواه صنف جدول): لازم اسم المريض والدكتور قبل أي حاجة
  if exists (select 1 from jsonb_array_elements(p -> 'lines') x join ph.items i on i.id = (x ->> 'item_id')::bigint where i.is_controlled
             union all
             select 1 from jsonb_array_elements(p -> 'lines') x join ph.item_contents ic on ic.master_item_id = (x ->> 'item_id')::bigint
             join ph.items i on i.id = ic.item_id where i.is_controlled)
     and (coalesce(btrim(p #>> '{rx,patient}'), '') = '' or coalesce(btrim(p #>> '{rx,doctor}'), '') = '') then
    raise exception 'في الفاتورة صنف جدول: لازم اسم المريض والدكتور';
  end if;

  insert into ph.sales (branch_id, location_id, at, business_day, shift_id, customer_id, channel, client_uuid,
                        rx_patient, rx_doctor, rx_no, note, open_kind, open_name, delivery_boy_id, expected)
  values (v_loc.branch_id, v_loc.id, v_at, ph.business_day(v_at), v_shift.id, v_cust.id,
          case when v_open = 'delivery' then 'delivery' else coalesce(p ->> 'channel', 'counter') end, v_uuid,
          p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}', p ->> 'note', v_open, v_oname, v_boy.id, v_expect)
  returning * into v_sale;
  if v_sno is not null or v_sname is not null then
    insert into ph.sale_subs (sale_id, customer_id, sub_no, sub_name) values (v_sale.id, v_cust.id, v_sno, v_sname);
    -- «تطبيق أعضاء تابعون»: الموظف الجديد بيتسجل في قايمة العميل لوحده (المرة الجاية رقمه بيجيب اسمه)
    if v_cust.has_subs and v_sname is not null then
      insert into ph.customer_subs (customer_id, ext_no, name) values (v_cust.id, v_sno, v_sname) on conflict do nothing;
    end if;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint and active;
    if not found then raise exception 'صنف مش موجود أو موقوف: %', l ->> 'item_id'; end if;
    if coalesce((l ->> 'units')::numeric, 0) > 0 and not it.sell_by_unit then
      raise exception '% مابيتباعش بالـ%', it.name_en, it.unit_name;
    end if;
    v_need := coalesce((l ->> 'packs')::numeric, 0) * it.pack_parts + coalesce((l ->> 'units')::numeric, 0);
    if v_need <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    v_items := v_items || it.id;

    -- «/» (مبيعات غير مكودة): على «أصناف متنوعة» بس، ومن غير حركة مخزون
    v_slash := coalesce((l ->> 'no_stock')::boolean, false);
    if v_slash and not it.pass_through then
      raise exception '«/» (مبيعات غير مكودة) بيتسجل على «أصناف متنوعة» بس، مش على %', it.name_en;
    end if;

    -- السعر: سعر الصنف الواحد (مش سعر التشغيلة)، والشاشة تغيّره للصنف «سعر متغيّر» و«أصناف متنوعة» بس
    if (l ->> 'price') is not null then
      if not (it.variable_price or it.pass_through) then
        raise exception 'سعر % ثابت: مايتغيّرش من شاشة البيع', it.name_en;
      end if;
      v_pack := (l ->> 'price')::numeric;
      if v_pack < 0 then raise exception 'سعر غلط في %', it.name_en; end if;
    else
      v_pack := it.public_price;
    end if;
    if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', it.name_en; end if;
    v_value := ph.line_value(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);
    -- «اضافة خصم على صنف» (فارما فلاي frmPosDiscount): نسبة على السطر بإيد البياع، وبتبدّل العرض لو عليه عرض
    v_hand := round((l ->> 'disc')::numeric, 2);
    if v_hand is not null then
      if v_hand > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
      if v_hand <= 0 then raise exception 'نسبة الخصم على % لازم تبقى أكبر من صفر', it.name_en; end if;
      if v_pack = 0 then raise exception 'لا يمكن عمل خصم على صنف سعر بيعه صفر'; end if;
      v_off := v_hand;
    else
      -- العرض ساعة البيع (زي فارما فلاي: القيمة × (1 − النسبة))
      v_off := ph.offer_pct(it.id, v_at);
      if (l ->> 'offer') is not null and round((l ->> 'offer')::numeric, 2) <> v_off then
        raise exception 'العرض على % اتغيّر (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_off;
      end if;
    end if;
    v_value := ph.offer_value(v_value, v_off);
    v_first := null;

    if v_slash or not it.track_stock then
      -- مالوش رصيد («/»، خدمة، الكارت «بالقرص» نفسه): السطر بيتسجل من غير حركة مخزون
      insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, no_stock, offer_pct, hand_disc)
      values (v_sale.id, it.id, ph.no_stock_batch(it.id), v_need, round(v_value / v_need, 4), v_value, null, true, nullif(v_off, 0), v_hand is not null)
      returning id into v_first;
      if it.is_controlled then
        insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
        values (v_sale.id, it.id, v_need, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
      end if;
      v_sub := v_sub + v_value;
    else
      -- الصلاحية المختارة أو الأقرب صلاحية؛ قيمة السطر بتتوزع على التشغيلات بالكمية
      v_left := v_value; v_qleft := v_need;
      for b in select * from ph.sale_portions(it.id, v_loc.id, v_need, (l ->> 'batch_id')::bigint) loop
        v_line := case when b.qty_units >= v_qleft then v_left else least(round(v_value * b.qty_units / v_need, 2), v_left) end;
        v_left := v_left - v_line; v_qleft := v_qleft - b.qty_units;
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, offer_pct, hand_disc)
        values (v_sale.id, it.id, b.batch_id, b.qty_units, round(v_line / b.qty_units, 4), v_line, b.unit_cost, nullif(v_off, 0), v_hand is not null)
        returning id into v_lid;
        v_first := coalesce(v_first, v_lid);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, it.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if it.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, it.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
        v_sub := v_sub + v_line;
      end loop;
    end if;

    -- الكارت «بالقرص»: المحتوى بيطلع من الصنف الأصلي على سطر بسعر صفر
    for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
      select * into ci from ph.items where id = c.item_id;
      v_cneed := round(v_need * c.qty_units, 2);
      continue when v_cneed <= 0 or not ci.track_stock;
      for b in select * from ph.sale_portions(ci.id, v_loc.id, v_cneed, null) loop
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, content_of)
        values (v_sale.id, ci.id, b.batch_id, b.qty_units, 0, 0, b.unit_cost, v_first);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, ci.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if ci.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, ci.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
      end loop;
    end loop;
  end loop;

  -- الخصم بالسالب = «زيادة» (تقريب لفوق)، زي فارما فلاي
  if v_disc > v_sub then raise exception 'الخصم (%) أكبر من الفاتورة (%)', v_disc, v_sub; end if;
  v_total := v_sub - v_disc + v_fee;

  for pay in select * from jsonb_array_elements(coalesce(p -> 'payments', '[]')) loop
    v_amount := (pay ->> 'amount')::numeric;
    continue when coalesce(v_amount, 0) = 0 or pay ->> 'method' = 'credit';
    select * into v_method from ph.payment_methods where code = pay ->> 'method';
    if not found then raise exception 'طريقة دفع مش معروفة: %', pay ->> 'method'; end if;
    -- كوبون هدية (فارما فلاي: رقم الكوبون ← «رصيد الكوبون») : بيتخصم من رصيده، ومفيش فلوس بتدخل خزنة (اتدفعت وقت بيع الكوبون)
    if v_method.code = 'coupon' then
      if v_amount < 0 then raise exception 'مبلغ الكوبون بالسالب'; end if;
      v_serial := nullif(btrim(coalesce(pay ->> 'ref', '')), '');
      if v_serial is null then raise exception 'اكتب رقم الكوبون'; end if;
      select * into g from ph.gift_cards where serial = v_serial for update;
      if not found then raise exception 'مفيش كوبون رقمه %', v_serial; end if;
      if g.expires_on is not null and g.expires_on < v_sale.business_day then
        raise exception 'الكوبون % صلاحيته خلصت %', g.serial, to_char(g.expires_on, 'DD/MM/YYYY');
      end if;
      if v_amount > g.balance then raise exception 'رصيد الكوبون % بس', to_char(g.balance, 'FM999999990.00'); end if;
      update ph.gift_cards set balance = balance - v_amount where id = g.id;
      insert into ph.gift_card_moves (card_id, at, amount, doc_type, doc_id) values (g.id, v_at, -v_amount, 'sale', v_sale.id);
      insert into ph.sale_payments (sale_id, method, account_id, amount, ref) values (v_sale.id, 'coupon', null, v_amount, g.serial);
      v_paid := v_paid + v_amount;
      v_cleft := g.balance - v_amount;
      continue;
    end if;
    -- الكاش بيدخل درج الوردية لو فيه وردية، وغير كده الخزنة المتسجلة للطريقة
    v_acc := case when v_method.code = 'cash' and v_shift.id is not null then v_shift.account_id else v_method.account_id end;
    if v_amount < 0 then raise exception 'مبلغ % بالسالب', v_method.name_ar; end if;
    if v_acc is null then raise exception '«%» مالهاش حساب: اختار حسابها في الإعدادات', v_method.name_ar; end if;
    insert into ph.sale_payments (sale_id, method, account_id, amount, ref)
    values (v_sale.id, v_method.code, v_acc, v_amount, nullif(left(btrim(coalesce(pay ->> 'ref', '')), 40), ''));
    insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, shift_id)
    values (v_at, v_sale.business_day, v_acc, v_amount, 'sale', v_sale.id, v_shift.id);
    v_paid := v_paid + v_amount;
  end loop;
  if v_paid > v_total then raise exception 'المدفوع (%) أكتر من الإجمالي (%): سجّل اللي اتاخد بس', v_paid, v_total; end if;

  -- الباقي آجل: لازم عميل، ومايعدّيش حده إلا بصلاحية
  v_credit := v_total - v_paid;
  if v_open is not null then
    if v_open = 'cashier' and v_paid > 0 then raise exception 'البيعة دي للكاشير: هو اللي بيستلم الفلوس، فمفيش دفع عند البياع'; end if;
    if v_open = 'delivery' then
      if v_paid > 0 then raise exception 'بيع التوصيل بيتحاسب لما المندوب يرجع («اتمام التوصيل»): مفيش دفع دلوقتي'; end if;
      if v_expect < v_total then raise exception 'المبلغ المتوقع دفعه يجب ان يكون اكبر من او يساوي الاجمالي'; end if;
      v_change := v_expect - v_total;
    end if;
    v_unpaid := v_credit;   -- الباقي على الفاتورة، بيتدفع من «المبيعات المحفوظة» أو عند الكاشير أو مع المندوب
    v_credit := 0;
  end if;
  if v_credit > 0 then
    if v_cust.id is null then raise exception 'فاضل % ومفيش عميل: اختار العميل أو كمّل الدفع', v_credit; end if;
    select coalesce(pb.balance, 0) into v_bal from ph.party_balances pb
     where pb.party_type = 'customer' and pb.party_id = v_cust.id;
    v_bal := coalesce(v_bal, 0);
    -- حد الآجل 0 = مفيش حد، زي فارما فلاي (MaxCredit = 0 وعليه بيع آجل في التاريخ)
    if v_cust.credit_limit > 0 and v_bal + v_credit > v_cust.credit_limit
       and not (coalesce((p ->> 'override_limit')::boolean, false)
                and exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.active and s.can_override_limit)) then
      raise exception 'العميل % هيعدّي حده: الحد % وعليه % والفاتورة دي %', v_cust.name, v_cust.credit_limit, v_bal, v_credit
        using errcode = '23514';
    end if;
    insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
    values (v_at, v_sale.business_day, 'customer', v_cust.id, v_credit, 'sale', v_sale.id);
  end if;

  if v_cust.id is not null then
    update ph.customer_meds set last_bought = v_sale.business_day
     where customer_id = v_cust.id and item_id = any (v_items) and active;
  end if;

  update ph.sales
     set status = 'posted', posted_at = now(), subtotal = v_sub, discount = v_disc, fee = v_fee, total = v_total,
         paid = v_paid, on_credit = v_credit, unpaid = v_unpaid, change_out = v_change, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;

  -- «النقد المنصرف كباقى»: الفكة اللي المندوب واخدها معاه بتطلع من درج «نقدي» دلوقتي، وبترجع مع المتوقع في «اتمام التوصيل»
  if v_change > 0 then
    select a.* into v_cash from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id where m.code = 'cash';
    if v_cash.id is null then raise exception '«نقدي» مالهاش حساب: اختار حسابها في الإعدادات'; end if;
    select * into v_dshift from ph.shifts where account_id = v_cash.id and status = 'open' order by id desc limit 1;
    insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, shift_id, note)
    values (v_at, v_sale.business_day, v_cash.id, -v_change, 'delivery', v_sale.id, v_dshift.id,
            left('النقد المنصرف كباقى · توصيل فاتورة ' || v_sale.no || ' · ' || v_boy.name, 120));
  end if;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'unpaid', v_unpaid, 'fee', v_fee, 'coupon_left', v_cleft, 'sub_no', v_sno, 'sub_name', v_sname,
                            'expected', v_expect, 'change_out', v_change, 'boy', v_boy.name, 'repeat', false);
end $$;

-- القفل: زي 202612106700، وزيادة فاتورة التوصيل اللي لسه مع المندوب (ph.editing_delivery): «اتمام التوصيل» و«تغيير العميل / المندوب»
-- بيغيّروا العميل والمندوب ووقت التسليم بس، وأي خانة تانية مقفولة زي ما هي
create or replace function ph.forbid_posted_header() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('posted', 'deleted') then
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

-- مندوبين التوصيل للشباك: ساعات الشغل وايام العطلات («في الخدمة» بيتحسب في الشاشة زي كروت المندوبين)، ومعاه كام طلب لسه برّه
create function ph.delivery_boys() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'no', e.no, 'name', e.name, 'start_time', e.start_time, 'work_hours', e.work_hours,
           'weekly_off', e.weekly_off, 'phones', case when cardinality(e.phones) > 0 then e.phones else array_remove(array[e.phone], null) end,
           'out', (select count(*) from ph.sales s where s.delivery_boy_id = e.id and s.open_kind = 'delivery' and s.status = 'posted' and s.delivered_at is null))
           order by e.name, e.id), '[]'::jsonb)
  from ph.employees e
  where e.kind = 'delivery' and e.active and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- سطر العنوان: «12 شارع النصر · الدور 3 · شقة 5 · المعادي»
create function ph.hd_address(c ph.customers) returns text
language sql immutable set search_path = '' as $$
  select nullif(concat_ws(' · ', nullif(btrim(concat_ws(' ', c.building, c.street)), ''), 'الدور ' || c.floor, 'شقة ' || c.flat, c.area), '')
$$;

-- «طلبات توصيل لم تنتهى» (frmPOSHDPending): الكود، الوقت، المبلغ، الخصم، العميل، المندوب، الباقي المنصرف. all = واللي اتسلم آخر 7 أيام
create function ph.delivery_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_all boolean := coalesce((p ->> 'all')::boolean, false);
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc, t.id desc), '[]'::jsonb) into v_res
  from (
    select s.id, s.no, s.at, s.subtotal, s.discount, s.total, s.expected, s.change_out, s.delivered_at, s.note,
           s.customer_id, c.name as customer, c.title, ph.show_phone(c.phone) as phone, ph.hd_address(c) as address, c.address as more,
           s.delivery_boy_id as boy_id, e.name as boy, st.name as by
    from ph.sales s
    join ph.customers c on c.id = s.customer_id
    left join ph.employees e on e.id = s.delivery_boy_id
    left join ph.staff st on st.user_id = s.by_user
    where s.status = 'posted' and s.open_kind = 'delivery'
      and (s.delivered_at is null or (v_all and s.at >= now() - interval '7 days'))
    order by s.at desc, s.id desc
    limit 500) t;
  return v_res;
end $$;

-- الطلب بأصنافه (الجدول التاني في الشاشة، والفاتورة اللي بتتطبع للمندوب)
create function ph.delivery_detail(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select jsonb_build_object(
    'id', s.id, 'no', s.no, 'at', s.at, 'by', st.name, 'subtotal', s.subtotal, 'discount', s.discount, 'total', s.total,
    'expected', s.expected, 'change_out', s.change_out, 'delivered_at', s.delivered_at, 'note', s.note,
    'customer_id', c.id, 'customer', c.name, 'title', c.title, 'phone', ph.show_phone(c.phone),
    'phones', coalesce((select jsonb_agg(ph.show_phone(t.v) order by t.o)
                        from unnest(array_remove(array[c.phone] || c.other_phones, null)) with ordinality t(v, o)), '[]'::jsonb),
    'address', ph.hd_address(c), 'more', c.address, 'boy_id', e.id, 'boy', e.name,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'unit', i.unit_name,
                                                          'qty', g.q, 'total', g.t, 'expiry', g.x) order by g.first)
                       from (select l.item_id, sum(l.qty_units) as q, sum(l.line_total) as t, min(b.expiry) as x, min(l.id) as first
                             from ph.sale_lines l left join ph.batches b on b.id = l.batch_id
                             where l.sale_id = s.id and l.content_of is null group by l.item_id) g
                       join ph.items i on i.id = g.item_id), '[]'::jsonb))
  into v_res
  from ph.sales s
  join ph.customers c on c.id = s.customer_id
  left join ph.employees e on e.id = s.delivery_boy_id
  left join ph.staff st on st.user_id = s.by_user
  where s.id = p_id and s.status = 'posted' and s.open_kind = 'delivery';
  if v_res is null then raise exception 'الفاتورة دي مش بيعة توصيل'; end if;
  return v_res;
end $$;

-- «اتمام التوصيل»: المندوب رجع بالمتوقع. سطر تحصيل بالإجمالي، و«استلام نقدية - تسوية مبيعات توصيل طلبات» بالمتوقع في درج «نقدي»
create function ph.delivery_done(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  s       ph.sales;
  c       ph.sale_collections;
  v_acc   ph.cash_accounts;
  v_shift ph.shifts;
  v_boy   text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس التسليم اتبعت قبل كده (النت قطع بعد ما اتسجل)
  select * into c from ph.sale_collections where client_uuid = v_uuid;
  if found then
    select * into s from ph.sales where id = c.sale_id;
    return jsonb_build_object('sale_id', s.id, 'no', s.no, 'total', s.total, 'expected', s.expected, 'change_out', s.change_out, 'repeat', true);
  end if;
  select * into s from ph.sales where id = (p ->> 'sale_id')::bigint and status = 'posted' and open_kind = 'delivery' for update;
  if not found then raise exception 'الفاتورة دي مش بيعة توصيل'; end if;
  if s.delivered_at is not null then raise exception 'الطلب ده اتسلم قبل كده'; end if;
  select a.* into v_acc from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id where m.code = 'cash';
  if v_acc.id is null then raise exception '«نقدي» مالهاش حساب: اختار حسابها في الإعدادات'; end if;
  select * into v_shift from ph.shifts where account_id = v_acc.id and status = 'open' order by id desc limit 1;
  select e.name into v_boy from ph.employees e where e.id = s.delivery_boy_id;
  if s.unpaid > 0 then
    insert into ph.sale_collections (sale_id, business_day, account_id, shift_id, amount, client_uuid)
    values (s.id, ph.business_day(), v_acc.id, v_shift.id, s.unpaid, v_uuid);
  end if;
  if s.expected > 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
    values (v_acc.id, s.expected, 'delivery', s.id, v_shift.id,
            left('استلام نقدية - تسوية مبيعات توصيل طلبات · فاتورة ' || s.no || coalesce(' · ' || v_boy, ''), 120));
  end if;
  perform set_config('ph.editing_delivery', s.id::text, true);
  update ph.sales set delivered_at = now() where id = s.id;
  perform set_config('ph.editing_delivery', '', true);
  return jsonb_build_object('sale_id', s.id, 'no', s.no, 'total', s.total, 'expected', s.expected, 'change_out', s.change_out, 'boy', v_boy, 'repeat', false);
end $$;

-- «تغيير العميل» («متأكد من تغيير عميل التوصيل؟») و«تغيير مندوب التوصيل»: على الطلب اللي لسه ماتسلمش بس
create function ph.delivery_change(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s     ph.sales;
  v_c   ph.customers;
  v_boy ph.employees;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into s from ph.sales where id = (p ->> 'sale_id')::bigint and status = 'posted' and open_kind = 'delivery' for update;
  if not found then raise exception 'الفاتورة دي مش بيعة توصيل'; end if;
  if s.delivered_at is not null then raise exception 'الطلب ده اتسلم: مايتغيّرش'; end if;
  perform set_config('ph.editing_delivery', s.id::text, true);
  if nullif(p ->> 'customer_id', '') is not null then
    select * into v_c from ph.customers where id = (p ->> 'customer_id')::bigint;
    if v_c.id is null or not v_c.is_delivery then raise exception 'اختار عميل توصيل'; end if;
    if not v_c.active then raise exception 'العميل ده ملغى'; end if;
    update ph.sales set customer_id = v_c.id where id = s.id;
  end if;
  if nullif(p ->> 'boy_id', '') is not null then
    select * into v_boy from ph.employees where id = (p ->> 'boy_id')::integer and kind = 'delivery';
    if v_boy.id is null then raise exception 'اختار مندوب التوصيل'; end if;
    if not v_boy.active then raise exception 'المندوب % ملغى', v_boy.name; end if;
    update ph.sales set delivery_boy_id = v_boy.id where id = s.id;
  end if;
  perform set_config('ph.editing_delivery', '', true);
  return (select to_jsonb(t) from (
    select x.id, x.no, x.customer_id, c.name as customer, x.delivery_boy_id as boy_id, e.name as boy
    from ph.sales x join ph.customers c on c.id = x.customer_id left join ph.employees e on e.id = x.delivery_boy_id where x.id = s.id) t);
end $$;

revoke all on function ph.delivery_boys() from public, anon;
revoke all on function ph.hd_address(ph.customers) from public, anon;
revoke all on function ph.delivery_list(jsonb) from public, anon;
revoke all on function ph.delivery_detail(bigint) from public, anon;
revoke all on function ph.delivery_done(jsonb) from public, anon;
revoke all on function ph.delivery_change(jsonb) from public, anon;
grant execute on function ph.delivery_boys() to authenticated;
grant execute on function ph.delivery_list(jsonb) to authenticated;
grant execute on function ph.delivery_detail(bigint) to authenticated;
grant execute on function ph.delivery_done(jsonb) to authenticated;
grant execute on function ph.delivery_change(jsonb) to authenticated;

-- «المبيعات المحفوظة» و«عمليات البيع الغير مسددة» من غير التوصيل (ليه شاشته). الباقي زي 202612108900
create or replace function ph.open_sales_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind text := nullif(p ->> 'kind', '');
  v_q    text := nullif(lower(btrim(coalesce(p ->> 'q', ''))), '');
  v_all  boolean := coalesce((p ->> 'all')::boolean, false);
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_kind is not null and v_kind not in ('partial', 'cashier') then raise exception 'نوع مش معروف: %', v_kind; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc, t.id desc), '[]'::jsonb) into v_res
  from (
    select s.id, s.no, s.open_kind as kind, s.open_name as name, s.at, s.total, s.paid + coalesce(c.got, 0) as paid,
           s.unpaid - coalesce(c.got, 0) as left, coalesce(c.n, 0) as collected, c.last_at, st.name as by
    from ph.sales s
    left join lateral (select sum(x.amount) as got, count(*) as n, max(x.at) as last_at from ph.sale_collections x where x.sale_id = s.id) c on true
    left join ph.staff st on st.user_id = s.by_user
    where s.status = 'posted' and s.open_kind in ('partial', 'cashier') and (v_kind is null or s.open_kind = v_kind)
      and (v_q is null or strpos(lower(coalesce(s.open_name, '')), v_q) > 0 or strpos(lower(s.no), v_q) > 0)
      and (v_all or s.unpaid - coalesce(c.got, 0) > 0)
    order by s.at desc, s.id desc
    limit 500) t;
  return v_res;
end $$;

-- «استلام نقدية» على بيعة محفوظة أو للكاشير بس (التوصيل بيتقفل من «اتمام التوصيل»). الباقي زي 202612108900
create or replace function ph.open_sale_collect(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_amt   numeric;
  s       ph.sales;
  c       ph.sale_collections;
  v_got   numeric;
  v_left  numeric;
  v_acc   ph.cash_accounts;
  v_shift ph.shifts;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس الاستلام اتبعت قبل كده (النت قطع بعد ما اتسجل)
  select * into c from ph.sale_collections where client_uuid = v_uuid;
  if found then
    select * into s from ph.sales where id = c.sale_id;
    return jsonb_build_object('id', c.id, 'sale_id', s.id, 'no', s.no, 'name', s.open_name, 'total', s.total, 'amount', c.amount,
                              'left', s.unpaid - (select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 'repeat', true);
  end if;
  if coalesce(btrim(p ->> 'amount'), '') !~ '^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'اكتب المبلغ أرقام بس'; end if;
  v_amt := btrim(p ->> 'amount')::numeric;
  if v_amt <= 0 then raise exception 'المبلغ لازم يبقى أكبر من صفر'; end if;
  select * into s from ph.sales where id = (p ->> 'sale_id')::bigint and status = 'posted' and open_kind is not null for update;
  if not found then raise exception 'البيعة دي مش من المبيعات الغير مسددة'; end if;
  if s.open_kind = 'delivery' then raise exception 'دي بيعة توصيل: بتتقفل من «مبيعات توصيل لم تسلم» ← «اتمام التوصيل»'; end if;
  select coalesce(sum(x.amount), 0) into v_got from ph.sale_collections x where x.sale_id = s.id;
  v_left := s.unpaid - v_got;
  if v_left <= 0 then raise exception 'تم التحصيل لهذا البون من قبل'; end if;
  if v_amt > v_left then
    raise exception 'المبلغ (%) أكتر من الباقي على العملية (%)', to_char(v_amt, 'FM999999990.00'), to_char(v_left, 'FM999999990.00');
  end if;
  if s.open_kind = 'cashier' and v_amt <> v_left then
    raise exception 'البيعة دي بتتقفل مرة واحدة: المبلغ %', to_char(v_left, 'FM999999990.00');
  end if;
  select a.* into v_acc from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id where m.code = 'cash';
  if v_acc.id is null then raise exception '«نقدي» مالهاش حساب: اختار حسابها في الإعدادات'; end if;
  select * into v_shift from ph.shifts where account_id = v_acc.id and status = 'open' order by id desc limit 1;
  insert into ph.sale_collections (sale_id, business_day, account_id, shift_id, amount, client_uuid)
  values (s.id, ph.business_day(), v_acc.id, v_shift.id, v_amt, v_uuid)
  returning * into c;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
  values (v_acc.id, v_amt, 'sale_rest', c.id, v_shift.id,
          left(case s.open_kind when 'cashier' then 'مبيعات نقدية · كاشير · فاتورة ' || s.no
                    else 'استلام نقدية - مبيعات محفوظة · فاتورة ' || s.no || coalesce(' باسم ' || s.open_name, '') end, 120));
  return jsonb_build_object('id', c.id, 'sale_id', s.id, 'no', s.no, 'name', s.open_name, 'total', s.total, 'amount', v_amt,
                            'before', s.paid + v_got, 'left', v_left - v_amt, 'repeat', false);
end $$;

-- + نوع «توصيل الطلبات» (التذاكر المنقولة من فارما فلاي في ph.delivery_sales كمان)، وفلتر المندوب (boy_id: «متابعة المبيعات» من كروت
-- المندوبين)، وفي كل سطر: توصيل؟ والمندوب واتسلم إمتى. «نقدي» و«نقدية غير مسددة» من غير التوصيل. الباقي زي 202612108900
create or replace function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_boy  integer := nullif(p ->> 'boy_id', '')::integer;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 2000), 1), 5000);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'open', 'delivery', 'return') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.subtotal, s.total, s.paid + coalesce(o.got, 0) as paid, s.on_credit, s.discount, null::text as refund, s.by_user, s.note,
           s.open_name, case when s.open_kind = 'delivery' then 0 else s.unpaid - coalesce(o.got, 0) end as open_left,
           x.deliv, s.delivery_boy_id, s.delivered_at, case when s.open_kind = 'delivery' then s.unpaid - coalesce(o.got, 0) else 0 end as deliv_left
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    cross join lateral (select s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) as deliv) x
    where s.status = 'posted' and v_kind <> 'return'
      and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or (not x.deliv and s.on_credit = 0 and s.unpaid - coalesce(o.got, 0) = 0))
      and (v_kind <> 'open' or (not x.deliv and s.unpaid - coalesce(o.got, 0) > 0))
      and (v_kind <> 'credit' or s.on_credit > 0)
      and (v_kind <> 'delivery' or x.deliv)
      and (v_cust is null or s.customer_id = v_cust)
      and (v_boy is null or s.delivery_boy_id = v_boy)
      and (v_item is null or exists (select 1 from ph.sale_lines l where l.sale_id = s.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(s.no), v_q) > 0 or s.legacy_no = v_q)
    union all
    select 'return', r.id, r.no, r.legacy_no, r.at, r.business_day, r.customer_id,
           r.total, r.total, 0, 0, 0, r.refund, r.by_user, r.note, null, 0, false, null, null, 0
    from ph.sale_returns r
    where v_kind in ('all', 'return') and v_boy is null
      and r.business_day between v_from and v_to
      and (v_cust is null or r.customer_id = v_cust)
      and (v_item is null or exists (select 1 from ph.sale_return_lines l where l.return_id = r.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(r.no), v_q) > 0 or r.legacy_no = v_q)
  ),
  cut as (
    select m.* from m order by m.at desc, m.id desc limit v_lim
  ),
  top as (
    select c.kind, c.id, c.no, c.legacy_no, c.at, c.day, c.customer_id, cu.name as customer, c.subtotal, c.total, c.paid, c.on_credit,
           c.discount, coalesce(x.items_discount, 0) as items_discount, c.refund, c.note, st.name as by_name, c.open_name, c.open_left,
           c.deliv as delivery, e.name as boy, c.delivered_at, c.deliv_left
    from cut c
    left join ph.customers cu on cu.id = c.customer_id
    left join ph.staff st on st.user_id = c.by_user
    left join ph.employees e on e.id = c.delivery_boy_id
    left join lateral (
      -- سعر السطر بعد العرض متخزن (unit_price = line_total / الكمية)، فقيمته قبل العرض = line_total / (1 − النسبة)
      select sum(greatest(round(l.line_total / (1 - l.offer_pct / 100), 2) - l.line_total, 0)) as items_discount
      from ph.sale_lines l
      where c.kind = 'sale' and l.sale_id = c.id and l.offer_pct > 0 and l.offer_pct < 100
    ) x on true
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_to, 'kind', v_kind, 'limit', v_lim,
    'n', count(*),
    'sales_n', count(*) filter (where m.kind = 'sale'),
    'sales_total', coalesce(sum(m.total) filter (where m.kind = 'sale'), 0),
    'on_credit', coalesce(sum(m.on_credit) filter (where m.kind = 'sale'), 0),
    'open_left', coalesce(sum(m.open_left) filter (where m.kind = 'sale'), 0),
    'deliv_left', coalesce(sum(m.deliv_left) filter (where m.kind = 'sale'), 0),
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at, t.id) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;

-- + بيع التوصيل: المندوب، المتوقع، الباقي المنصرف، اتسلم إمتى، والعنوان. الباقي زي 202612109300
create or replace function ph.sale_follow_detail(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
                  'qty_units', l.qty_units, 'unit_price', l.unit_price, 'line_total', l.line_total, 'expiry', b.expiry,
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
end $$;

-- «تقرير المبيعات»: التوصيل = channel 'delivery' أو تذكرة فارما فلاي «توصيل طلبات» (ph.delivery_sales)، وعمود «مندوب التوصيل» (boy). الباقي زي 202612108900
create or replace function ph.report_sales(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
           s.subtotal as total, s.discount, s.paid + coalesce(o.got, 0) as paid, s.on_credit + s.unpaid - coalesce(o.got, 0) as remaining, s.delivery_boy_id as boy_id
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
           -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total),   -- المرتجع اللي عليه خصم: زي البيع، الإجمالي وبعده الخصم
           case when x.refund = 'cash' then -x.total else 0 end, case when x.refund = 'credit' then -x.total else 0 end, null::integer
    from ph.sale_returns x
    left join lateral (select sum(rl.value) as gross from ph.sale_return_lines rl where rl.return_id = x.id) g on true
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
           rl.item_id, rl.batch_id, -rl.qty_units, case when rl.qty_units <> 0 then round(rl.value / rl.qty_units, 2) end, -rl.value, rl.id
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
                 'total', d.total, 'discount', d.discount, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name, 'store', lo.name, 'boy', e.name)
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
                     count(*) as tickets, sum(d.total) as total, sum(d.discount) as discount, sum(d.paid) as paid, sum(d.remaining) as remaining, c.area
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
end $$;

-- «نتيجة المبيعات الشهرية»: نوع البيع «مبيعات التوصيـل» زي فارما فلاي، و«النقدية» من غير التوصيل. الباقي زي 202612093500
create or replace function ph.month_sales(p_year integer default null, p_month integer default null, p_kind text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := ph.business_day();
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_y     integer := coalesce(p_year, extract(year from v_today)::integer);
  v_m     integer := coalesce(p_month, extract(month from v_today)::integer);
  v_kind  text := coalesce(nullif(p_kind, ''), 'all');
  v_from  date;
  v_to    date;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_kind not in ('all', 'cash', 'delivery', 'credit') then raise exception 'نوع البيع مش معروف: %', v_kind; end if;
  if v_m not between 1 and 12 or v_y not between 2000 and 2100 then raise exception 'الشهر أو السنة غلط'; end if;
  v_from := make_date(v_y, v_m, 1);
  v_to := (v_from + interval '1 month' - interval '1 day')::date;

  with m as (
    select s.business_day as day, s.at, s.total as amount, 1 as n
    from ph.sales s
    cross join lateral (select s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) as deliv) x
    where s.status = 'posted' and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or (s.on_credit = 0 and not x.deliv))
      and (v_kind <> 'delivery' or x.deliv)
      and (v_kind <> 'credit' or s.on_credit > 0)
    union all
    select r.business_day, r.at, -r.total, 0
    from ph.sale_returns r
    where r.business_day between v_from and v_to
      and v_kind <> 'delivery'
      and (v_kind = 'all' or r.refund = v_kind)
  ), d as (
    select extract(day from m.day)::integer as d, sum(m.amount) as amount, sum(m.n) as n from m group by 1
  ), h as (
    select extract(hour from m.at at time zone v_tz)::integer as h, sum(m.amount) as amount, sum(m.n) as n from m group by 1
  )
  select jsonb_build_object(
    'year', v_y, 'month', v_m, 'kind', v_kind, 'today', v_today,
    'first_year', coalesce((select extract(year from min(s.business_day))::integer from ph.sales s where s.status = 'posted'), v_y),
    'days', coalesce(jsonb_agg(jsonb_build_object('d', d.d, 'amount', d.amount, 'n', d.n) order by d.d), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('h', h.h, 'amount', h.amount, 'n', h.n) order by h.h) from h), '[]'::jsonb),
    'total', coalesce(sum(d.amount), 0), 'n', coalesce(sum(d.n), 0), 'active_days', count(d.d))
  into v_res
  from d;
  return v_res;
end $$;

-- + hd_max_discount. الباقي زي 202612109000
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
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

-- + hd_max_discount لشباك «توصيل طلبات». الباقي زي 202612109000
create or replace function ph.receipt_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy_name', s.pharmacy_name, 'address', s.address, 'tel', s.tel, 'tel2', s.tel2,
           'cashier_name', s.cashier_name, 'lines', to_jsonb(s.receipt_lines), 'after_cash', s.receipt_after_cash,
           'after_credit', s.receipt_after_credit, 'copies', s.receipt_copies, 'order', s.receipt_order, 'max_discount', s.max_discount,
           'hd_max_discount', s.hd_max_discount,
           'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['card', 'wallet', 'instapay'], m.code))
                                    from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id
                                    where m.code not in ('cash', 'credit') and a.active), '[]'::jsonb),
           -- فيه كوبونات عليها رصيد: شباك الدفع بيعرض سطر «كوبون»
           'coupons', exists (select 1 from ph.gift_cards g where g.balance > 0 and (g.expires_on is null or g.expires_on >= ph.business_day())),
           'cash_customers', s.use_cash_customers, 'cash_customer_must', s.cash_customer_must)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- 11) التحصيل من غير التوصيل، و12) حساب بيع التوصيل. الباقي زي 202612109300
create or replace function ph.health_check() returns table (check_name text, ok boolean, detail text)
language plpgsql stable security definer set search_path = '' set work_mem = '64MB' set jit = off as $$
declare
  n     bigint;
  n5    bigint;
  v_txt text;
begin
  -- من البرنامج: المالك والمدير بس. من اتصال مباشر بالقاعدة (سكريبتات اللاب): مسموح
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager']); end if;

  -- 1) رصيد كل تشغيلة = مجموع دفتر الحركة
  select count(*) into n from (
    select m.item_id from (select item_id, location_id, batch_id, sum(qty_units) q from ph.stock_moves group by 1, 2, 3) m
    full join ph.stock_balances b using (item_id, location_id, batch_id)
    where coalesce(m.q, 0) <> coalesce(b.qty_units, 0)) d;
  return query select 'الرصيد = دفتر الحركة', n = 0, n || ' تشغيلة مختلفة';

  -- 2) مفيش رصيد بالسالب (إلا لو الإعداد سامح)
  select count(*) into n from ph.stock_balances where qty_units < 0;
  return query select 'مفيش رصيد بالسالب',
    n = 0 or coalesce((select allow_negative_stock from ph.settings where id = 1), false), n || ' تشغيلة بالسالب';

  -- 3) حساب كل عميل ومورد = مجموع دفتره
  select count(*) into n from (
    select l.party_id from (select party_type, party_id, sum(amount) a from ph.party_ledger group by 1, 2) l
    full join ph.party_balances b using (party_type, party_id)
    where coalesce(l.a, 0) <> coalesce(b.balance, 0)) d;
  return query select 'الحسابات = دفتر الحسابات', n = 0, n || ' حساب مختلف';

  -- 4) و 5) في لفّة واحدة على فواتير البيع
  select count(*) filter (where s.subtotal <> coalesce(l.st, 0)
                             or s.total <> s.subtotal - s.discount + s.fee
                             or s.paid + s.on_credit + s.unpaid <> s.total
                             or s.paid <> coalesce(p.a, 0)),
         count(*) filter (where s.source <> 'pharmafly' and coalesce(l.q, 0) <> -coalesce(m.q, 0))
  into n, n5
  from ph.sales s
  left join (select x.sale_id, sum(x.line_total) as st, sum(x.qty_units) filter (where i.track_stock and not x.no_stock) as q
             from ph.sale_lines x join ph.items i on i.id = x.item_id group by 1) l on l.sale_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_payments group by 1) p on p.sale_id = s.id
  left join (select doc_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'sale' group by 1) m on m.doc_id = s.id
  where s.status = 'posted';
  -- 4) كل فاتورة بيع: الإجمالي = السطور − الخصم + الدمغة، والمدفوع + الآجل + الغير مسدد = الإجمالي، والدفع = المدفوع
  return query select 'حساب فواتير البيع مظبوط', n = 0, n || ' فاتورة';
  -- 5) كل سطر بيع ليه حركة مخزون بنفس الكمية (اللي مالوش رصيد أو «/» مالوش حركة). على البيع اللي اتعمل في أجزا بس:
  --    حركة تاريخ فارما فلاي من سلسلة أرصدته (سطر ما حرّكش الرصيد هناك مالوش حركة هنا)، وبتتراجع بالمقارنة مع فارما فلاي
  return query select 'البيع طلّع من المخزون نفس الكمية', n5 = 0, n5 || ' فاتورة';

  -- 6) كل فاتورة شرا: الإجمالي = تكلفة السطور + اللي على الفاتورة كلها (header_adjust)
  select count(*) into n from ph.purchase_invoices i
  left join (select invoice_id, sum(cost_total) as c from ph.purchase_invoice_lines group by 1) l on l.invoice_id = i.id
  where i.status = 'posted' and i.total <> coalesce(l.c, 0) + i.header_adjust;
  return query select 'حساب فواتير الشرا مظبوط', n = 0, n || ' فاتورة';

  -- 7) أرقام المستندات مسلسلة من غير فراغات ولا تكرار (لكل نوع وسنة). الرقم فريد في كل جدول، فبيتعد في جدوله
  select string_agg(k || ' ناقص ' || gap, '، ') into v_txt from (
    select k, max(mx) - sum(c) as gap from (
      select split_part(no, '-', 1) || '-' || split_part(no, '-', 2) as k, max(split_part(no, '-', 3)::integer) as mx, count(*) as c
      from (select no from ph.sales union all select no from ph.sale_returns union all select no from ph.purchase_invoices
            union all select no from ph.purchase_returns union all select no from ph.payments union all select no from ph.expenses
            union all select no from ph.stock_adjustments union all select no from ph.transfers union all select no from ph.stock_counts) x
      where no ~ '^[A-Z]+-[0-9]{4}-[0-9]+$'
      group by 1) t
    group by k) g
  where gap <> 0;
  return query select 'الأرقام مسلسلة', v_txt is null, coalesce(v_txt, '');

  -- 8) مفيش بيع من تشغيلة منتهية (بعد البرنامج ما اشتغل، مش تاريخ فارمافلاي)
  select count(*) into n from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.batches b on b.id = l.batch_id
  where s.source = 'ph' and b.expiry is not null and b.expiry < s.business_day;
  return query select 'مفيش بيع منتهي', n = 0, n || ' سطر';

  -- 9) وضع النقل مقفول
  return query select 'وضع النقل مقفول', not coalesce((select import_mode from ph.settings where id = 1), false), '';

  -- 11) المبيعات الغير مسددة: اللي اتحصّل مايعدّيش الباقي، وكل تحصيل ليه حركة فلوس بنفس المبلغ (التوصيل في 12)
  select count(*) into n from (
    select s.id from ph.sales s join ph.sale_collections c on c.sale_id = s.id group by s.id, s.unpaid having sum(c.amount) > s.unpaid
    union all
    select c.id from ph.sale_collections c join ph.sales s on s.id = c.sale_id
    left join ph.money_moves mm on mm.doc_type = 'sale_rest' and mm.doc_id = c.id
    where s.open_kind is distinct from 'delivery' and mm.amount is distinct from c.amount) d;
  return query select 'تحصيل المبيعات الغير مسددة مظبوط', n = 0, n || ' فاتورة';

  -- 12) بيع التوصيل: الباقي المنصرف = المتوقع − الإجمالي، وفلوسه في الدرج = − الباقي المنصرف لحد التسليم و= الإجمالي بعده،
  --     والتحصيل = الإجمالي بعد التسليم بس
  select count(*) into n
  from ph.sales s
  left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'delivery' group by 1) m on m.doc_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_collections group by 1) c on c.sale_id = s.id
  where s.status = 'posted' and s.open_kind = 'delivery'
    and (s.change_out <> s.expected - s.total
         or coalesce(m.a, 0) <> case when s.delivered_at is null then -s.change_out else s.total end
         or coalesce(c.a, 0) <> case when s.delivered_at is null then 0 else s.unpaid end);
  return query select 'حساب مبيعات التوصيل مظبوط', n = 0, n || ' فاتورة';

  -- 10) مفيش وردية مفتوحة من أكتر من يوم (تنبيه)
  select count(*) into n from ph.shifts where status = 'open' and opened_at < now() - interval '24 hours';
  return query select 'الورديات اتقفلت', n = 0, n || ' وردية مفتوحة من أكتر من يوم';
end $$;

-- القايمة: «مبيعات توصيل لم تسلم» (Ctrl+E)، والمندوبين من شاشة البيع كمان
insert into ph.menu_rpcs (path, keys) values
  ('rpc/delivery_list', '{undelivered}'), ('rpc/delivery_detail', '{undelivered}'), ('rpc/delivery_done', '{undelivered}'),
  ('rpc/delivery_change', '{undelivered}'), ('rpc/delivery_boys', '{sales,undelivered}');
-- F6 / F7 في شباك «توصيل طلبات» بيستعمل rpc/save_customer زي ما هو: اللي مالوش «كروت عملاء توصيل الطلبات» في قايمته الدفتر بيرفضه
