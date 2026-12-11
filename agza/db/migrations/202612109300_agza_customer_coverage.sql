-- =====================================================================================================
-- أجزا: «نسبة التحمل» و«القيمة الثابتة لكل مبيعة» (الدمغة) على كارت العميل الآجل، زي فارما فلاي (الدفعة 113)
--   فارما فلاي (Cards): CreditPercentToPayBeforeDiscount «نسبة التحمل للعميل قبل الخصم»، CreditPercentToPayAfterDiscount «نسبة التحمل
--   للعميل بعد الخصم»، CreditPercentToPayIsVariable «نسبة التحمل متغيرة»، CreditAddOnFees «اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل».
--   وشباك الآجل (frmPOSCredit): قيمة المبيعات، التحمل قبل الخصم، الخصم، القيمة بعد الخصم، التحمل بعد الخصم، «قيمة ثابتة مضافة (دمغة)
--   بالجنيه»، «أقل مبلغ واجب دفعه»، «المدفوع بواسطة العميل»، و«القيمة المدفوعة اقل من القيمة التى يجب دفعها / هل تريد الاستمرار».
--   1) ph.customers: pay_before / pay_after (0-100)، pay_variable، fixed_fee. تغييرهم للمالك والمدير (save_customer)، وبيبانوا في customer_card.
--   2) ph.sales.fee: الدمغة على البيعة (من كارت العميل ساعة البيع)، والإجمالي = السطور − الخصم + الدمغة. اللي مااتدفعش بيروح على الحساب.
--      «أقل مبلغ واجب دفعه» = قيمة المبيعات × نسبة قبل الخصم + القيمة بعد الخصم × نسبة بعد الخصم + الدمغة: بتتحسب في الشباك
--      وبتتعرض على البياع (المدفوع بيتكتب بيه لوحده)، ولو دفع أقل بيتسأل «هل تريد الاستمرار» زي فارما فلاي (مش قفل).
--   3) ph.v_customer_pick + الأربع خانات. post_sale وsale_follow_detail وhealth_check (حساب الفاتورة بالدمغة).
--   4) النقل: ph.import_customer_coverage (بعد import_customer_discounts) من خانات Cards الأربعة.
-- الرجوع: الدوال زي 202612109100 (post_sale، sale_follow_detail، save_customer، customer_card) و202612108900 (health_check)،
--   وph.v_customer_pick زي 202612109200؛ drop function ph.import_customer_coverage()؛
--   alter table ph.sales drop column fee؛ alter table ph.customers drop column pay_before, drop column pay_after, drop column pay_variable,
--   drop column fixed_fee؛ alter table stage.customers drop column pay_before, drop column pay_after, drop column pay_variable, drop column fixed_fee.
-- =====================================================================================================

alter table stage.customers add column pay_before numeric, add column pay_after numeric, add column fixed_fee numeric,
  add column pay_variable boolean not null default false;
alter table ph.customers
  add column pay_before   numeric(5, 2) not null default 0 check (pay_before between 0 and 100),
  add column pay_after    numeric(5, 2) not null default 0 check (pay_after between 0 and 100),
  add column pay_variable boolean not null default false,
  add column fixed_fee    numeric(10, 2) not null default 0 check (fixed_fee between 0 and 10000);
comment on column ph.customers.pay_before is '«نسبة التحمل للعميل قبل الخصم» (فارما فلاي CreditPercentToPayBeforeDiscount): % من قيمة المبيعات المريض بيدفعها';
comment on column ph.customers.pay_after is '«نسبة التحمل للعميل بعد الخصم» (CreditPercentToPayAfterDiscount): % من القيمة بعد الخصم';
comment on column ph.customers.pay_variable is '«نسبة التحمل متغيرة» (CreditPercentToPayIsVariable): البياع بيكتب نسبة بعد الخصم في كل بيعة';
comment on column ph.customers.fixed_fee is '«اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل» (CreditAddOnFees): الدمغة بالجنيه على كل بيعة';
alter table ph.sales add column fee numeric(14, 2) not null default 0 check (fee >= 0);
comment on column ph.sales.fee is '«قيمة ثابتة مضافة (دمغة) بالجنيه» من كارت العميل ساعة البيع: الإجمالي = السطور − الخصم + الدمغة';
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct, c.is_cash,
       c.has_subs, coalesce(i.n, 0) as inst_late, i.amount as inst_late_amount, i.first_due as inst_first_due,
       c.pay_before, c.pay_after, c.pay_variable, c.fixed_fee
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
left join lateral (select count(*)::int as n, sum(x.amount) as amount, min(x.due_on) as first_due
                   from ph.customer_installments x
                   where x.customer_id = c.id and not x.collected and x.due_on <= ph.business_day()) i on true;

-- + الدمغة (fee): من كارت العميل، فوق الأصناف. الباقي زي 202612109100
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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'unpaid', v_sale.unpaid, 'fee', v_sale.fee, 'repeat', true);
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
  -- الباقي بيفضل على الفاتورة نفسها لحد «استلام نقدية»، مش على كارت عميل (زي فارما فلاي CustomerType 7 و 5)
  if v_open is not null then
    if v_open not in ('partial', 'cashier') then raise exception 'نوع البيعة الغير مسددة مش معروف: %', v_open; end if;
    if v_cust.id is not null then raise exception 'البيعة دي من غير عميل آجل: الباقي يا على حساب العميل (آجلة) يا على اسم العملية'; end if;
    if v_open = 'partial' and v_oname is null then raise exception 'اكتب اسم العملية'; end if;
    if char_length(v_oname) > 80 then raise exception 'اسم العملية طويل: 80 حرف بالكتير'; end if;
  end if;
  -- «رقم الموظف» و«اسم الموظف» (فارما فلاي frmPOSCredit txtSubCustomer: العامل في شركة ليها حساب): مع عميل بس، والرقم لوحده بيجيب اسمه من القايمة
  if v_sno is not null or v_sname is not null then
    if v_cust.id is null then raise exception 'رقم واسم الموظف بيتكتبوا مع عميل آجل'; end if;
    if char_length(v_sno) > 30 then raise exception 'رقم الموظف: 30 حرف بالكتير'; end if;
    if char_length(v_sname) > 60 then raise exception 'اسم الموظف: 60 حرف بالكتير'; end if;
    if v_sname is null then
      select s.name into v_sname from ph.customer_subs s where s.customer_id = v_cust.id and s.ext_no = v_sno and s.active;
    end if;
  end if;

  -- «اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل» (فارما فلاي CreditAddOnFees، وفي شباك الآجل «قيمة ثابتة مضافة (دمغة) بالجنيه»):
  -- بتتحط على كل بيعة آجلة للعميل فوق الأصناف (sales.fee)، والإجمالي = السطور − الخصم + الدمغة. شباك «مبيعات آجلة» بيبعت اللي حسب بيه
  -- (fee، حتى لو صفر): لو الكارت اتغيّر من ساعتها بنقول. البيع النقدي لعميل (من غير fee) مالوش دمغة
  if p ? 'fee' then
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
                        rx_patient, rx_doctor, rx_no, note, open_kind, open_name)
  values (v_loc.branch_id, v_loc.id, v_at, ph.business_day(v_at), v_shift.id, v_cust.id,
          coalesce(p ->> 'channel', 'counter'), v_uuid, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}', p ->> 'note', v_open, v_oname)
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
    v_unpaid := v_credit;   -- الباقي على الفاتورة، بيتدفع من «المبيعات المحفوظة» أو عند الكاشير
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
         paid = v_paid, on_credit = v_credit, unpaid = v_unpaid, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'unpaid', v_unpaid, 'fee', v_fee, 'coupon_left', v_cleft, 'sub_no', v_sno, 'sub_name', v_sname, 'repeat', false);
end $$;

-- + fee. الباقي زي 202612109100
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

-- + pay_before / pay_after / fixed_fee / pay_variable (مش مبعوت = زي ما هو؛ تغييرهم للمالك والمدير). الباقي زي 202612109100
create or replace function ph.save_customer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'id')::bigint;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_phones text[] := ph.card_phones(p -> 'phones');
  v_keep   text[] := '{}';
  v_main   text;
  v_warn   text;
  v_x      text;
  v_n      text;
  v_owner  text;
  v_limit  numeric := coalesce((p ->> 'credit_limit')::numeric, 0);
  v_max    numeric := coalesce((p ->> 'max_ticket')::numeric, 0);
  v_deliv  boolean := coalesce((p ->> 'delivery')::boolean, false);
  v_cash   boolean := coalesce((p ->> 'cash')::boolean, false);
  v_disc   numeric := round(nullif(p ->> 'discount_pct', '')::numeric, 2);
  v_was    numeric;
  v_city   text := nullif(btrim(coalesce(p ->> 'city', '')), '');
  v_email  text := nullif(btrim(coalesce(p ->> 'email', '')), '');
  v_subs   boolean := (p ->> 'subs')::boolean;
  v_pb     numeric := round(nullif(p ->> 'pay_before', '')::numeric, 2);
  v_pa     numeric := round(nullif(p ->> 'pay_after', '')::numeric, 2);
  v_fee    numeric := round(nullif(p ->> 'fixed_fee', '')::numeric, 2);
  v_pvar   boolean := (p ->> 'pay_variable')::boolean;
  v_old    ph.customers;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'اكتب اسم العميل (أقصاه 80 حرف)'; end if;
  if v_limit < 0 or v_max < 0 then raise exception 'الحد مايبقاش بالسالب'; end if;
  if v_disc < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if v_disc > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
  if char_length(v_city) > 80 then raise exception 'المدينة: 80 حرف بالكتير'; end if;
  if char_length(v_email) > 120 then raise exception 'البريد الالكترونى: 120 حرف بالكتير'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'البريد الالكترونى مش مظبوط'; end if;
  if v_id is not null and not exists (select 1 from ph.customers where id = v_id) then raise exception 'العميل مش موجود'; end if;
  if v_pb < 0 or v_pb > 100 or v_pa < 0 or v_pa > 100 then raise exception 'نسبة التحمل من 0 لـ 100%%'; end if;
  if v_fee < 0 or v_fee > 10000 then raise exception 'القيمة الثابتة لكل مبيعة من 0 لـ 10000'; end if;
  select * into v_old from ph.customers where id = v_id;
  -- نسبة التحمل والدمغة فلوس: للمالك والمدير بس (زي نسبة الخصم)
  if ((v_pb is not null and v_pb <> coalesce(v_old.pay_before, 0)) or (v_pa is not null and v_pa <> coalesce(v_old.pay_after, 0))
      or (v_fee is not null and v_fee <> coalesce(v_old.fixed_fee, 0)) or (v_pvar is not null and v_pvar <> coalesce(v_old.pay_variable, false)))
     and not ph.has_role(array['owner', 'manager']) then
    raise exception 'نسبة التحمل والقيمة الثابتة للمالك والمدير بس' using errcode = '42501';
  end if;
  select discount_pct into v_was from ph.customers where id = v_id;
  v_disc := coalesce(v_disc, v_was, 0);
  if v_disc <> coalesce(v_was, 0) and not ph.has_role(array['owner', 'manager']) then
    raise exception 'نسبة خصم العميل للمالك والمدير بس' using errcode = '42501';
  end if;

  -- الرقم الأساسي = أول رقم سليم مش متسجل على عميل تاني (فارما فلاي بيسمح بنفس الرقم على كارتين: بننبّه بس)
  foreach v_x in array v_phones loop
    v_n := ph.norm_phone(v_x);
    select c.name into v_owner from ph.customers c where c.id is distinct from v_id and (c.phone = v_n or v_n = any (c.other_phones)) limit 1;
    if v_owner is not null and v_warn is null then v_warn := 'الرقم ' || v_x || ' متسجل كمان على «' || v_owner || '»'; end if;
    if v_main is null and v_n is not null and not exists (select 1 from ph.customers c where c.id is distinct from v_id and c.phone = v_n) then
      v_main := v_n;
    else
      v_keep := v_keep || coalesce(v_n, v_x);
    end if;
  end loop;

  if v_id is null then
    -- فارما فلاي: «هذا الأسم تمت اضافته من قبل» للعميل النقدي الجديد بنفس الاسم
    if v_cash and exists (select 1 from ph.customers c where c.is_cash and lower(btrim(c.name)) = lower(v_name)) then
      raise exception 'هذا الأسم تمت اضافته من قبل';
    end if;
    insert into ph.customers (name, source, is_credit, is_delivery, is_cash)
    values (v_name, 'counter', not v_deliv and not v_cash, v_deliv, v_cash) returning id into v_id;
  end if;
  update ph.customers set
    name = v_name, phone = v_main, other_phones = v_keep,
    -- كارت النقدي مافيهوش المنطقة وشروط التعاقد والحدود: اللي مش مبعوت بيفضل زي ما هو (العميل ممكن يبقى آجل ونقدي)
    area = case when v_cash and not (p ? 'area') then area else nullif(btrim(coalesce(p ->> 'area', '')), '') end,
    address = nullif(btrim(coalesce(p ->> 'address', '')), ''),
    terms = case when v_cash and not (p ? 'terms') then terms else nullif(btrim(coalesce(p ->> 'terms', '')), '') end,
    credit_limit = case when v_cash and not (p ? 'credit_limit') then credit_limit else v_limit end,
    max_ticket = case when v_cash and not (p ? 'max_ticket') then max_ticket else v_max end,
    discount_pct = v_disc,
    city = case when p ? 'city' then v_city else city end,
    email = case when p ? 'email' then v_email else email end,
    has_subs = coalesce(v_subs, has_subs),
    pay_before = coalesce(v_pb, pay_before), pay_after = coalesce(v_pa, pay_after), fixed_fee = coalesce(v_fee, fixed_fee), pay_variable = coalesce(v_pvar, pay_variable),
    is_credit = is_credit or (not v_deliv and not v_cash), is_delivery = is_delivery or v_deliv, is_cash = is_cash or v_cash
  where id = v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'warn', v_warn);
end $$;

create or replace function ph.customer_card(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'code', coalesce(c.legacy_id, c.id::text), 'name', c.name,
    'phones', coalesce((select jsonb_agg(ph.show_phone(t.v) order by t.o)
                          from unnest(array_remove(array[c.phone] || c.other_phones, null)) with ordinality t(v, o)), '[]'::jsonb),
    'area', c.area, 'address', c.address, 'terms', c.terms, 'credit_limit', c.credit_limit, 'max_ticket', c.max_ticket,
    'discount_pct', c.discount_pct, 'city', c.city, 'email', c.email, 'has_subs', c.has_subs,
    'pay_before', c.pay_before, 'pay_after', c.pay_after, 'pay_variable', c.pay_variable, 'fixed_fee', c.fixed_fee,
    'subs_n', (select count(*) from ph.customer_subs s where s.customer_id = c.id and s.active),
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'is_cash', c.is_cash, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- 4) حساب فاتورة البيع بالدمغة. الباقي زي 202612108900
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

  -- 11) المبيعات الغير مسددة: اللي اتحصّل مايعدّيش الباقي، وكل تحصيل ليه حركة فلوس بنفس المبلغ
  select count(*) into n from (
    select s.id from ph.sales s join ph.sale_collections c on c.sale_id = s.id group by s.id, s.unpaid having sum(c.amount) > s.unpaid
    union all
    select c.id from ph.sale_collections c left join ph.money_moves mm on mm.doc_type = 'sale_rest' and mm.doc_id = c.id
    where mm.amount is distinct from c.amount) d;
  return query select 'تحصيل المبيعات الغير مسددة مظبوط', n = 0, n || ' فاتورة';

  -- 10) مفيش وردية مفتوحة من أكتر من يوم (تنبيه)
  select count(*) into n from ph.shifts where status = 'open' and opened_at < now() - interval '24 hours';
  return query select 'الورديات اتقفلت', n = 0, n || ' وردية مفتوحة من أكتر من يوم';
end $$;

-- النقل من فارما فلاي: الأربع خانات من stage.customers (بعد import_customer_discounts). نسبة برا 0-100 أو دمغة برا 0-10000 مابتتنقلش
create function ph.import_customer_coverage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_res jsonb;
begin
  update ph.customers c set pay_before = round(coalesce(x.pay_before, 0), 2), pay_after = round(coalesce(x.pay_after, 0), 2),
                            fixed_fee = round(coalesce(x.fixed_fee, 0), 2), pay_variable = x.pay_variable
  from stage.customers x
  where x.code = c.legacy_id
    and coalesce(x.pay_before, 0) between 0 and 100 and coalesce(x.pay_after, 0) between 0 and 100 and coalesce(x.fixed_fee, 0) between 0 and 10000
    and (round(coalesce(x.pay_before, 0), 2), round(coalesce(x.pay_after, 0), 2), round(coalesce(x.fixed_fee, 0), 2), x.pay_variable)
        is distinct from (c.pay_before, c.pay_after, c.fixed_fee, c.pay_variable);
  select jsonb_build_object(
    'coverage', (select count(*) from ph.customers where pay_before > 0 or pay_after > 0),
    'variable', (select count(*) from ph.customers where pay_variable),
    'fee', (select count(*) from ph.customers where fixed_fee > 0),
    'skipped', (select count(*) from stage.customers x where not (coalesce(x.pay_before, 0) between 0 and 100 and coalesce(x.pay_after, 0) between 0 and 100
                                                                   and coalesce(x.fixed_fee, 0) between 0 and 10000)))
  into v_res;
  return v_res;
end $$;
revoke all on function ph.import_customer_coverage() from public, anon, authenticated;