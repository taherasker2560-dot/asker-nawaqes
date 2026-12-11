-- 202612109700_agza_vat_sales — أجزا (2026-12-11): «ضريبة القيمة المضافة» على المبيعات زي فارما فلاي (البنود 95، 410، 480 / 486
--   «تقرير ضريبة القيمة المضافة»، وعمود «الضريبة» الباقي من 358). الضريبة بتتحسب لما نوع ضريبة الصنف شغال و«تطبق على المبيعات»
--   (فارما فلاي posItems.VatPercent = VatPercent لو IsVatEnabled و OnSales). الأنواع اللي بتيجي من غير «على المبيعات» = ولا حاجة بتتغيّر.
--   1) فوق السعر زي فارما فلاي (SellingPriceWithVat = السعر × (1 + النسبة)): ضريبة السطر = قيمته بعد العرض / خصم الصنف × النسبة، مقرّبة
--      لقرش، وقبل خصم الفاتورة. إجمالي الفاتورة = السطور − الخصم + الدمغة + الضريبة. ph.sales.vat وph.sale_returns.vat = ضريبة الفاتورة،
--      وph.sale_line_vat / ph.sale_return_line_vat = ضريبة كل صنف (على أول سطر ليه لو اتقسم على تشغيلات). السطور نفسها بقيمتها من غير
--      ضريبة، فالربح والمبيعات بالأصناف زي ما هم، والفلوس والآجل بالإجمالي (فيه الضريبة).
--   2) ph.pos_item: نسبة الضريبة (vat) جنب الصنف (ph.pos_item_core زي ما هي). الشاشة بتبعتها، ولو اتغيّرت من ساعة ما الصنف نزل الدفتر بيقول
--      (زي العرض). ph.item_vat_on: «متأكد من تطبيق الضريبة المضافة على هذا الصنف؟» من شاشة البيع (فارما فلاي: أول نوع ضريبة،
--      و«لم تقم باعداد الضريبة المضافة» لو مفيش).
--   3) ph.post_sale وph.post_sale_return بالضريبة (نفس 202612109500 و202612107100 والزيادة دي بس). المرتجع من فاتورة: نسبة البيعة؛
--      المرتجع لوحده: نسبة الصنف دلوقتي. ph.health_check: فحص 4 بقى بالضريبة، والضريبة = مجموع ضريبة السطور (البيع والمرتجع).
--   4) «متابعة المبيعات»: ph.sale_follow_detail بيرجّع «ضريبة مضافة» (vat) جنب ph.sale_follow_detail_core. «تقرير المبيعات»: عمود «الضريبة»
--      والمرتجع اللي عليه ضريبة خصمه صح.
--   5) «تقرير ضريبة القيمة المضافة» (الأصناف ← عمليات أخرى، فارما فلاي ReportVAT): سطر لكل صنف في كل فاتورة: الكمية، سعر البيع،
--      المجموع، VAT%، ضريبة المشتريات، ضريبة المبيعات، فرق الضريبة. «ضريبة المبيعات» = اللي اتحسبت على الفاتورة. «ضريبة المشتريات» =
--      تكلفة الكمية بقانون التكلفة (آخر شرا يوم البيع أو قبله، من غير ضريبة الشرا في أجزا) × نسبة الصنف لو نوعه «على المشتريات»
--      (فارما فلاي: الكمية × AverageCost × النسبة). من الأول السطور اللي عليها ضريبة بس؛ «كل الأصناف» زي فارما فلاي.
--   ⚠ النقل: ضريبة بيع فارما فلاي القديمة (posTickets.VatValue / posItems.VatPercent) لسه مابتتنقلش (بند متابعة لوحده).
-- الرجوع: drop function ph.pos_item(text), ph.sale_follow_detail(text, bigint)، وبعدها alter function ph.pos_item_core(text) rename to pos_item
--   و ph.sale_follow_detail_core(text, bigint) rename to sale_follow_detail والـgrant لـ authenticated زي الأول؛ post_sale و health_check
--   و report_sales من 202612109500؛ post_sale_return من 202612107100؛ drop function ph.item_vat_on(bigint), ph.report_vat(jsonb),
--   ph.sale_vat_pct(bigint)؛ drop table ph.sale_line_vat, ph.sale_return_line_vat؛ alter table ph.sales drop column vat؛
--   alter table ph.sale_returns drop column vat؛ delete from ph.menu_rpcs where path in ('rpc/item_vat_on', 'rpc/report_vat').

-- -----------------------------------------------------------------------------------------------------
-- 1) ضريبة الفاتورة والسطور
alter table ph.sales add column vat numeric(14, 2) not null default 0 check (vat >= 0);
comment on column ph.sales.vat is '«ضريبة القيمة المضافة» على البيعة (فارما فلاي posTickets.VatValue): مجموع ضريبة السطور، وجوه الإجمالي';
alter table ph.sale_returns add column vat numeric(14, 2) not null default 0 check (vat >= 0);
comment on column ph.sale_returns.vat is '«ضريبة القيمة المضافة» اللي رجعت مع المرتجع: مجموع ضريبة السطور، وجوه الإجمالي';

create table ph.sale_line_vat (
  line_id bigint primary key references ph.sale_lines (id),
  vat_pct numeric(5, 2) not null check (vat_pct > 0 and vat_pct <= 100),
  vat     numeric(12, 2) not null check (vat > 0)
);
comment on table ph.sale_line_vat is '«ضريبة القيمة المضافة» على صنف في فاتورة بيع (على أول سطر ليه): نسبتها وقيمتها. الصنف من غير ضريبة مالوش صف';
create table ph.sale_return_line_vat (
  line_id bigint primary key references ph.sale_return_lines (id),
  vat_pct numeric(5, 2) not null check (vat_pct > 0 and vat_pct <= 100),
  vat     numeric(12, 2) not null check (vat > 0)
);
comment on table ph.sale_return_line_vat is '«ضريبة القيمة المضافة» اللي رجعت على سطر مرتجع: نسبتها وقيمتها';
alter table ph.sale_line_vat enable row level security;
alter table ph.sale_return_line_vat enable row level security;
create policy staff_read on ph.sale_line_vat for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.sale_return_line_vat for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.sale_line_vat, ph.sale_return_line_vat from public, anon, authenticated;
grant select on ph.sale_line_vat, ph.sale_return_line_vat to authenticated;

-- نسبة ضريبة البيع لصنف: نوعه شغال و«تطبق على المبيعات»، وإلا صفر
create function ph.sale_vat_pct(p_item bigint) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((select t.pct from ph.items i join ph.vat_types t on t.id = i.vat_id where i.id = p_item and t.active and t.on_sales), 0)
$$;
comment on function ph.sale_vat_pct(bigint) is 'نسبة «ضريبة القيمة المضافة» على بيع الصنف (نوعه شغال وعلى المبيعات)، وإلا 0';
revoke all on function ph.sale_vat_pct(bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 2) الصنف في شاشة البيع بنسبة ضريبته، و«تطبيق الضريبة المضافة على هذا الصنف» من البيع
alter function ph.pos_item(text) rename to pos_item_core;
revoke all on function ph.pos_item_core(text) from public, anon, authenticated;
create function ph.pos_item(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select x.v || jsonb_build_object('vat', ph.sale_vat_pct((x.v ->> 'id')::bigint))
  from (select ph.pos_item_core(q) as v) x
  where x.v is not null
$$;
comment on function ph.pos_item(text) is 'الصنف في شاشة البيع (ph.pos_item_core) ومعاه نسبة ضريبة القيمة المضافة على البيع (vat)';

create function ph.item_vat_on(p_item bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it ph.items;
  t  ph.vat_types;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into it from ph.items where id = p_item for update;
  if not found then raise exception 'صنف مش موجود: %', p_item; end if;
  if it.vat_id is null then
    -- زي فارما فلاي (Select … From VatTypes Order By ID): أول نوع، والشغال بس عندنا
    select * into t from ph.vat_types v where v.active order by v.id limit 1;
    if t.id is null then raise exception 'لم تقم باعداد الضريبة المضافة: الأصناف ← عمليات أخرى ← ضريبة القيمة المضافة'; end if;
    update ph.items set vat_id = t.id where id = it.id;
  else
    select * into t from ph.vat_types v where v.id = it.vat_id;
  end if;
  return jsonb_build_object('item_id', it.id, 'vat_id', t.id, 'name', t.name, 'pct', t.pct, 'active', t.active, 'on_sales', t.on_sales,
                            'already', it.vat_id is not null, 'vat', ph.sale_vat_pct(it.id));
end $$;
comment on function ph.item_vat_on(bigint) is '«متأكد من تطبيق الضريبة المضافة على هذا الصنف؟» من شاشة البيع: الصنف بياخد أول نوع ضريبة شغال';

-- -----------------------------------------------------------------------------------------------------
-- 3) البيع بالضريبة: زي 202612109500، وزيادة ضريبة كل سطر (v_vpct / v_vline) وضريبة الفاتورة (v_vat) جوه الإجمالي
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
  v_vpct   numeric;          -- «ضريبة القيمة المضافة» على السطر: نسبة نوع ضريبة الصنف لو شغال وعلى المبيعات
  v_vline  numeric;
  v_vat    numeric := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'unpaid', v_sale.unpaid, 'fee', v_sale.fee,
                              'expected', v_sale.expected, 'change_out', v_sale.change_out, 'vat', v_sale.vat, 'repeat', true);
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
    -- «ضريبة القيمة المضافة» (فارما فلاي posItems.VatPercent): على قيمة السطر بعد العرض / خصم الصنف وقبل خصم الفاتورة، مقرّبة لقرش.
    -- الشاشة بتبعت النسبة اللي حسبت بيها: لو اتغيّرت من ساعة ما الصنف نزل بنقول (زي العرض)
    v_vpct := ph.sale_vat_pct(it.id);
    if (l ->> 'vat') is not null and round((l ->> 'vat')::numeric, 2) <> v_vpct then
      raise exception 'الضريبة على % اتغيّرت (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_vpct;
    end if;
    v_vline := round(v_value * v_vpct / 100, 2);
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

    if v_vline > 0 and v_first is not null then
      insert into ph.sale_line_vat (line_id, vat_pct, vat) values (v_first, v_vpct, v_vline);
      v_vat := v_vat + v_vline;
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
  v_total := v_sub - v_disc + v_fee + v_vat;   -- الضريبة فوق، زي SellingPriceWithVat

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
     set status = 'posted', posted_at = now(), subtotal = v_sub, discount = v_disc, fee = v_fee, vat = v_vat, total = v_total,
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
                            'expected', v_expect, 'change_out', v_change, 'boy', v_boy.name, 'vat', v_vat, 'repeat', false);
end $$;

-- المرتجع بالضريبة: زي 202612107100، وزيادة ضريبة كل سطر وضريبة المرتجع جوه الإجمالي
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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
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

  if (p ->> 'sale_id') is not null then
    -- ------------------------------------------------ من فاتورة بيع
    select * into strict s from ph.sales where id = (p ->> 'sale_id')::bigint;
    if s.status <> 'posted' then raise exception 'الفاتورة دي مش مرحّلة'; end if;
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
      select coalesce(sum(rl.qty_units), 0) into v_done from ph.sale_return_lines rl where rl.sale_line_id = sl.id;
      if v_qty <= 0 or v_done + v_qty > sl.qty_units then
        raise exception 'مايتنفعش ترجّع % (اتباع % ورجع قبل كده %)', v_qty, sl.qty_units, v_done;
      end if;
      -- القيمة بنفس سعر البيع بعد نصيبها من خصم الفاتورة («الزيادة» مابترجعش)
      v_value := round(sl.line_total * v_qty / sl.qty_units * (1 - greatest(s.discount, 0) / nullif(s.subtotal, 0)), 2);
      insert into ph.sale_return_lines (return_id, sale_line_id, item_id, batch_id, qty_units, value)
      values (v_ret.id, sl.id, sl.item_id, sl.batch_id, v_qty, v_value) returning id into v_rl;
      -- الضريبة بنسبة الصنف في البيعة دي، على قيمة الكمية اللي راجعة قبل خصم الفاتورة (زي ما اتحسبت في البيع)
      select v.vat_pct into v_vpct from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id
       where x.sale_id = s.id and x.item_id = sl.item_id and x.content_of is null order by x.id limit 1;
      v_vline := round(sl.line_total * v_qty / sl.qty_units * coalesce(v_vpct, 0) / 100, 2);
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
  -- الإجمالي بيتكتب مرة واحدة هنا (الجدول مالوش تريجر قفل على الرأس، والتعديل من برا ممنوع بالصلاحيات)
  update ph.sale_returns set total = v_total, vat = v_vat where id = v_ret.id;
  return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_total, 'discount', v_disc, 'vat', v_vat, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 4) فحص الدفاتر: زي 202612109500، وفحص 4 بالضريبة (الإجمالي فيه الضريبة، والضريبة = ضريبة السطور في البيع والمرتجع)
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
                             or s.total <> s.subtotal - s.discount + s.fee + s.vat
                             or s.vat <> coalesce(v.vt, 0)
                             or s.paid + s.on_credit + s.unpaid <> s.total
                             or s.paid <> coalesce(p.a, 0)),
         count(*) filter (where s.source <> 'pharmafly' and coalesce(l.q, 0) <> -coalesce(m.q, 0))
  into n, n5
  from ph.sales s
  left join (select x.sale_id, sum(x.line_total) as st, sum(x.qty_units) filter (where i.track_stock and not x.no_stock) as q
             from ph.sale_lines x join ph.items i on i.id = x.item_id group by 1) l on l.sale_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_payments group by 1) p on p.sale_id = s.id
  left join (select x.sale_id, sum(v.vat) as vt from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id group by 1) v on v.sale_id = s.id
  left join (select doc_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'sale' group by 1) m on m.doc_id = s.id
  where s.status = 'posted';
  -- والمرتجع: ضريبته = مجموع ضريبة سطوره
  n := n + (select count(*) from ph.sale_returns r
            left join (select l.return_id, sum(v.vat) as vt from ph.sale_return_line_vat v join ph.sale_return_lines l on l.id = v.line_id group by 1) v on v.return_id = r.id
            where r.vat <> coalesce(v.vt, 0));
  -- 4) كل فاتورة بيع: الإجمالي = السطور − الخصم + الدمغة + الضريبة (والضريبة = مجموع ضريبة السطور، والمرتجع كمان)، والمدفوع + الآجل + الغير مسدد = الإجمالي، والدفع = المدفوع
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

-- «تقرير المبيعات»: عمود «الضريبة» (vat)، والمرتجع اللي عليه ضريبة خصمه من غيرها. الباقي زي 202612109500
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
           s.subtotal as total, s.discount, s.paid + coalesce(o.got, 0) as paid, s.on_credit + s.unpaid - coalesce(o.got, 0) as remaining, s.delivery_boy_id as boy_id, s.vat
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
           -coalesce(g.gross, x.total - x.vat), x.total - x.vat - coalesce(g.gross, x.total - x.vat),   -- المرتجع اللي عليه خصم: زي البيع، الإجمالي وبعده الخصم (والضريبة لوحدها)
           case when x.refund = 'cash' then -x.total else 0 end, case when x.refund = 'credit' then -x.total else 0 end, null::integer, -x.vat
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
                 'total', d.total, 'discount', d.discount, 'vat', d.vat, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name, 'store', lo.name, 'boy', e.name)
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
                     count(*) as tickets, sum(d.total) as total, sum(d.discount) as discount, sum(d.vat) as vat, sum(d.paid) as paid, sum(d.remaining) as remaining, c.area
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

-- -----------------------------------------------------------------------------------------------------
-- 5) «متابعة المبيعات»: سطر «ضريبة مضافة» في ملخص الفاتورة (فارما فلاي frmPOSMonitor VatValue)، والباقي من ph.sale_follow_detail_core
alter function ph.sale_follow_detail(text, bigint) rename to sale_follow_detail_core;
revoke all on function ph.sale_follow_detail_core(text, bigint) from public, anon, authenticated;
create function ph.sale_follow_detail(p_kind text, p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select x.v || jsonb_build_object('vat', coalesce(case when p_kind = 'sale' then (select s.vat from ph.sales s where s.id = p_id)
                                                        else (select r.vat from ph.sale_returns r where r.id = p_id) end, 0))
  from (select ph.sale_follow_detail_core(p_kind, p_id) as v) x
  where x.v is not null
$$;
comment on function ph.sale_follow_detail(text, bigint) is 'تفاصيل فاتورة في «متابعة المبيعات» (ph.sale_follow_detail_core) ومعاها «ضريبة مضافة» (vat)';

-- -----------------------------------------------------------------------------------------------------
-- 6) «تقرير ضريبة القيمة المضافة» (فارما فلاي ReportVAT): {from, to, from_time, to_time, all}
create function ph.report_vat(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    -- المرتجع بالسالب (زي تذاكر المرتجع في فارما فلاي)، والتكلفة بالقانون يوم المرتجع
    select x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -sum(rl.qty_units), -sum(rl.value),
           max(v.vat_pct), -coalesce(sum(v.vat), 0),
           -sum(rl.qty_units * coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0))
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id and rl.value <> 0
    left join ph.sale_return_line_vat v on v.line_id = rl.id
    left join ph.batches b on b.id = rl.batch_id
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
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
end $$;
comment on function ph.report_vat(jsonb) is '«تقرير ضريبة القيمة المضافة»: لكل صنف في كل فاتورة بيع / مرتجع ضريبة المبيعات وضريبة المشتريات (بقانون التكلفة) والفرق';

revoke all on function ph.pos_item(text), ph.item_vat_on(bigint), ph.post_sale(jsonb), ph.post_sale_return(jsonb), ph.sale_follow_detail(text, bigint),
  ph.report_sales(jsonb), ph.report_vat(jsonb) from public, anon;
grant execute on function ph.pos_item(text), ph.item_vat_on(bigint), ph.post_sale(jsonb), ph.post_sale_return(jsonb), ph.sale_follow_detail(text, bigint),
  ph.report_sales(jsonb), ph.report_vat(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/item_vat_on', '{sales,returns,items}'), ('rpc/report_vat', '{rep-vat}');
