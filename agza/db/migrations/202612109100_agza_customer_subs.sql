-- 202612109100_agza_customer_subs — أجزا (2026-12-11): «عملاء تابعون» زي فارما فلاي (البنود 80 و276 و327 و482).
--   فارما فلاي: شباك «مبيعات آجلة» (frmPOSCredit) فيه «رقم الموظف» و«اسم الموظف» وزرار اختيار (cmdSelectSubCustomer)، والتذكرة بتشيلهم
--   (posTickets.SubCustomerX و subCustomer)؛ كارت العميل الآجل فيه «تطبيق أعضاء تابعون» (Cards.MayHaveSub) وشاشة «عملاء تابعون»
--   (CreditCustomerSubs: رقم واسم العامل، جدول SubCustomers)؛ و«تصفية مبيعات أجلة» فيها عمود «اسم المشترك».
--   في أجزا:
--   1) ph.customers.has_subs («تطبيق أعضاء تابعون») وph.customer_subs (قايمة موظفين العميل: الرقم والاسم، والحذف = active false).
--   2) ph.sale_subs: موظف البيعة (رقم و/أو اسم)، مايتعدّلش. ph.post_sale بياخد sub_no / sub_name مع أي عميل، والرقم لوحده بيجيب اسمه من القايمة،
--      ولمستنا: العميل اللي عليه «تطبيق أعضاء تابعون» الموظف الجديد بيتسجل في قايمته لوحده.
--   3) ph.customer_subs_list: القايمة + كل موظف مبيعاته (عدد وقيمة وآخر شرا، للمالك والمدير والصيدلي)، ولمستنا: الموظفين المكتوبين على الفواتير
--      ومش في القايمة (يتضافوا بدوسة). ph.save_customer_sub: اضافة / تعديل / حذف / رجوع.
--   4) ph.save_customer بياخد "subs"، وph.customer_card بيرجّع has_subs وsubs_n، وph.v_customer_pick فيه has_subs.
--   5) ph.customer_unsettled (تصفية مبيعات أجلة) بيرجّع «اسم المشترك» (sub)، وph.sale_follow_detail بيرجّع sub_no / sub_name.
--   6) النقل: ph.import_customer_subs (بعد import_cash_customers): MayHaveSub وSubCustomers وموظف كل تذكرة.
-- الرجوع: ph.post_sale وph.sale_follow_detail زي 202612108900، ph.customer_unsettled زي 202612080300، ph.save_customer وph.customer_card
--   وph.v_customer_pick زي 202612109000؛ drop function ph.import_customer_subs(), ph.customer_subs_list(bigint), ph.save_customer_sub(jsonb)؛
--   drop table ph.sale_subs, ph.customer_subs, stage.customer_subs؛ alter table ph.customers drop column has_subs؛
--   alter table stage.customers drop column has_subs؛ alter table stage.sales drop column sub_no, drop column sub_name؛
--   delete from ph.menu_rpcs where path in ('rpc/customer_subs_list', 'rpc/save_customer_sub').

alter table stage.customers add column has_subs boolean not null default false;
alter table stage.sales add column sub_no text, add column sub_name text;
create table stage.customer_subs (
  customer_code text not null,
  ext_no        text,
  name          text not null
);

alter table ph.customers add column has_subs boolean not null default false;
comment on column ph.customers.has_subs is '«تطبيق أعضاء تابعون» (فارما فلاي Cards.MayHaveSub): قايمة موظفين العميل بتتستعمل في شباك «مبيعات آجلة»';

-- «عملاء تابعون» (فارما فلاي SubCustomers: رقم العامل واسمه)
create table ph.customer_subs (
  id          bigint generated always as identity primary key,
  customer_id bigint not null references ph.customers (id),
  ext_no      text check (char_length(ext_no) between 1 and 30),
  name        text not null check (char_length(name) between 1 and 60),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  by_user     uuid default auth.uid()
);
create unique index customer_subs_no on ph.customer_subs (customer_id, ext_no) where ext_no is not null;
create unique index customer_subs_name on ph.customer_subs (customer_id, lower(name)) where ext_no is null;
alter table ph.customer_subs enable row level security;
create policy staff_read on ph.customer_subs for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
grant select on ph.customer_subs to authenticated;

-- موظف البيعة: بيتكتب مع الفاتورة ومايتعدّلش
create table ph.sale_subs (
  sale_id     bigint primary key references ph.sales (id),
  customer_id bigint not null references ph.customers (id),
  sub_no      text check (char_length(sub_no) <= 30),
  sub_name    text check (char_length(sub_name) <= 60),
  check (sub_no is not null or sub_name is not null)
);
create index on ph.sale_subs (customer_id);
alter table ph.sale_subs enable row level security;
create policy staff_read on ph.sale_subs for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
grant select on ph.sale_subs to authenticated;
create trigger sale_subs_locked before update or delete on ph.sale_subs for each row execute function ph.forbid_change();

-- العميل في الاختيار: + «تطبيق أعضاء تابعون» (شباك «مبيعات آجلة» بيطلّع زرار اختيار الموظف)
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct, c.is_cash,
       c.has_subs
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id;

-- {..., "sub_no": رقم الموظف, "sub_name": اسم الموظف}: الباقي زي 202612108900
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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'unpaid', v_sale.unpaid, 'repeat', true);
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
  v_total := v_sub - v_disc;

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
     set status = 'posted', posted_at = now(), subtotal = v_sub, discount = v_disc, total = v_total,
         paid = v_paid, on_credit = v_credit, unpaid = v_unpaid, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'unpaid', v_unpaid, 'coupon_left', v_cleft, 'sub_no', v_sno, 'sub_name', v_sname, 'repeat', false);
end $$;

-- «تصفية مبيعات أجلة»: + «اسم المشترك» (sub). الباقي زي 202612080300
create or replace function ph.customer_unsettled(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  with d as (
    select 'sale'::text as doc_type, s.id as doc_id, coalesce(s.legacy_no, s.no) as no, s.at,
           s.subtotal as value, s.discount, s.total as net, s.paid, s.on_credit as rest,
           (select concat_ws(' · ', ss.sub_name, ss.sub_no) from ph.sale_subs ss where ss.sale_id = s.id) as sub
    from ph.sales s
    where s.customer_id = p_customer and s.status = 'posted'
      and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
    union all
    select 'sale_return', r.id, coalesce(r.legacy_no, r.no), r.at, -r.total, 0, -r.total,
           case when r.refund = 'credit' then 0 else -r.total end, case when r.refund = 'credit' then -r.total else 0 end,
           null::text
    from ph.sale_returns r
    where r.customer_id = p_customer
      and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale_return' and z.doc_id = r.id)
  ),
  l as (select * from d order by at desc, doc_id desc limit 3000)
  select jsonb_build_object(
    'balance', coalesce((select balance from ph.party_balances where party_type = 'customer' and party_id = p_customer), 0),
    'n', (select count(*) from d),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('doc_type', l.doc_type, 'doc_id', l.doc_id, 'no', l.no, 'day', (l.at at time zone v_tz)::date,
                                                          'time', to_char(l.at at time zone v_tz, 'HH24:MI'), 'value', l.value, 'discount', l.discount,
                                                          'net', l.net, 'paid', l.paid, 'rest', l.rest, 'sub', l.sub) order by l.at, l.doc_id) from l), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- + sub_no / sub_name. الباقي زي 202612108900
create or replace function ph.sale_follow_detail(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_kind = 'sale' then
    select jsonb_build_object(
      'kind', 'sale', 'id', s.id, 'no', s.no, 'legacy_no', s.legacy_no, 'at', s.at, 'day', s.business_day,
      'customer_id', s.customer_id, 'customer', c.name, 'by', st.name, 'channel', s.channel,
      'subtotal', s.subtotal, 'discount', s.discount, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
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

-- {..., "subs": true/false «تطبيق أعضاء تابعون»} (مش مبعوت = زي ما هو). الباقي زي 202612109000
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
    'subs_n', (select count(*) from ph.customer_subs s where s.customer_id = c.id and s.active),
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'is_cash', c.is_cash, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- «عملاء تابعون» (فارما فلاي CreditCustomerSubs): القايمة + مبيعات كل موظف، والموظفين المكتوبين على الفواتير ومش في القايمة (id فاضي)
create function ph.customer_subs_list(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_money boolean := ph.has_role(array['owner', 'manager', 'pharmacist']);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return jsonb_build_object(
    'has_subs', (select c.has_subs from ph.customers c where c.id = p_customer),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.ext_no, 'name', x.name, 'active', x.active, 'sales_n', x.n,
                                          'total', case when v_money then x.total end, 'last_at', x.last_at)
                       order by x.id is null, x.active desc, x.name)
      from (select l.id, l.ext_no, l.name, l.active, count(s.id) as n, coalesce(sum(s.total), 0) as total, max(s.at) as last_at
            from ph.customer_subs l
            left join ph.sale_subs ss on ss.customer_id = l.customer_id
                  and ((l.ext_no is not null and ss.sub_no = l.ext_no) or (l.ext_no is null and ss.sub_no is null and lower(ss.sub_name) = lower(l.name)))
            left join ph.sales s on s.id = ss.sale_id and s.status = 'posted'
            where l.customer_id = p_customer
            group by l.id
            union all
            select null, ss.sub_no, max(ss.sub_name), true, count(s.id), coalesce(sum(s.total), 0), max(s.at)
            from ph.sale_subs ss join ph.sales s on s.id = ss.sale_id and s.status = 'posted'
            where ss.customer_id = p_customer
              and not exists (select 1 from ph.customer_subs l where l.customer_id = ss.customer_id
                              and ((l.ext_no is not null and ss.sub_no = l.ext_no) or (l.ext_no is null and ss.sub_no is null and lower(ss.sub_name) = lower(l.name))))
            group by ss.sub_no, case when ss.sub_no is null then lower(ss.sub_name) end
            having max(ss.sub_name) is not null) x), '[]'::jsonb));
end $$;
revoke all on function ph.customer_subs_list(bigint) from public, anon;
grant execute on function ph.customer_subs_list(bigint) to authenticated;

-- {"id": فاضي = جديد, "customer_id", "no": رقم العامل (اختياري), "name": اسم العامل, "active": false = حذف / true = رجوع}
create function ph.save_customer_sub(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   bigint := nullif(p ->> 'id', '')::bigint;
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_no   text := nullif(btrim(coalesce(p ->> 'no', '')), '');
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_act  boolean := coalesce((p ->> 'active')::boolean, true);
  v_row  ph.customer_subs;
  v_who  text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_id is not null then
    select * into v_row from ph.customer_subs where id = v_id;
    if not found then raise exception 'الموظف ده مش موجود'; end if;
    v_cust := v_row.customer_id;
    if not (p ? 'name') then v_name := v_row.name; end if;
    if not (p ? 'no') then v_no := v_row.ext_no; end if;
  end if;
  if not exists (select 1 from ph.customers where id = v_cust) then raise exception 'العميل مش موجود'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then raise exception 'اكتب اسم الموظف (أقصاه 60 حرف)'; end if;
  if char_length(v_no) > 30 then raise exception 'رقم الموظف: 30 حرف بالكتير'; end if;
  select s.name into v_who from ph.customer_subs s
   where s.customer_id = v_cust and s.id is distinct from v_id
     and ((v_no is not null and s.ext_no = v_no) or (v_no is null and s.ext_no is null and lower(s.name) = lower(v_name)));
  if v_who is not null then
    raise exception '%', case when v_no is not null then 'رقم الموظف ' || v_no || ' متسجل لـ «' || v_who || '»' else 'الموظف «' || v_name || '» متسجل قبل كده' end;
  end if;
  if v_id is null then
    insert into ph.customer_subs (customer_id, ext_no, name, active) values (v_cust, v_no, v_name, v_act) returning id into v_id;
  else
    update ph.customer_subs set ext_no = v_no, name = v_name, active = v_act where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'name', v_name, 'no', v_no, 'active', v_act);
end $$;
revoke all on function ph.save_customer_sub(jsonb) from public, anon;
grant execute on function ph.save_customer_sub(jsonb) to authenticated;

-- النقل (بعد ph.import_cash_customers): «تطبيق أعضاء تابعون»، وقايمة SubCustomers، وموظف كل تذكرة بيع (رقمه واسمه)
create function ph.import_customer_subs() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.customers c set has_subs = true
  from stage.customers x where x.code = c.legacy_id and x.has_subs and not c.has_subs;
  insert into ph.customer_subs (customer_id, ext_no, name)
  select c.id, left(nullif(btrim(s.ext_no), ''), 30), left(btrim(s.name), 60)
  from stage.customer_subs s join ph.customers c on c.legacy_id = s.customer_code
  where nullif(btrim(s.name), '') is not null
  on conflict do nothing;
  insert into ph.sale_subs (sale_id, customer_id, sub_no, sub_name)
  select s.id, s.customer_id, left(nullif(btrim(x.sub_no), ''), 30), left(nullif(btrim(x.sub_name), ''), 60)
  from stage.sales x join ph.sales s on s.legacy_no = x.legacy_no
  where x.kind = 'sale' and s.customer_id is not null
    and (nullif(btrim(x.sub_no), '') is not null or nullif(btrim(x.sub_name), '') is not null)
  on conflict (sale_id) do nothing;
  select jsonb_build_object('cards', (select count(*) from ph.customers where has_subs),
                            'subs', (select count(*) from ph.customer_subs),
                            'sales', (select count(*) from ph.sale_subs)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('customer_subs', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_customer_subs() from public, anon, authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/customer_subs_list', '{creditcards,sales}'), ('rpc/save_customer_sub', '{creditcards}');