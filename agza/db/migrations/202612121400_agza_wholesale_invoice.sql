-- 202612121400_agza_wholesale_invoice — أجزا (2026-12-12): «مبيعات الجملة» زي فارما فلاي (wholeSales2 «تسجيل مبيعات» لعميل الجملة)
--   وتاب «مبيعات الجملة» في كارت الصنف (Items.Discount1 «خصم الجملة» / Discount2 «خصم الموزع»).
--   فوق الفاتورة: العميل (عميل جملة بس)، كود الفاتورة، التاريخ، المندوب، طريقة الدفع، نوع التسعير، المخزن، «تطبيق ضريبة مبيعات على هذه الفاتورة».
--   سعر الصنف زي فارما فلاي (SalesPriceW = SalesPrice × (100 − الخصم) / 100): الخصم = آخر خصم للعميل على الصنف لو «تفضيل اخر سعر بيع
--   لهذا العميل ان وجد»، وإلا خصم الجملة (نوع التسعير 2) أو خصم الموزع (3) من كارت الصنف؛ ولو صفر = «خصم السطر» من كارت العميل (غالبًا).
--   تحت: «خصم اضافى» % و«اضافة» % من كارت العميل (Extra_Discount / Extra_Charge → posTickets.Discount / ChargeValue)، و«قيمة مضافة» (الدمغة)،
--   و«ضريبة المبيعات» (SalesTaxValue) بنسبة الإعداد على (الاجمالي − الخصم + الاضافة). فاتورة الجملة مالهاش عروض البيع ولا ضريبة الصنف
--   (فارما فلاي بيسجلها من غير VatValue).
--   1) ph.post_sale بـ p.wholesale (نفس 202612109700 والزيادة دي بس): ph.sales.fee = الدمغة + الاضافة + ضريبة المبيعات (فحص الحساب زي ما هو)،
--      وph.sale_wholesale (رأس الفاتورة) وph.sale_wholesale_lines (السطور زي ما اتكتبت: سعر الجمهور والخصم والقيمة). الدفع: «آجل» = على حساب
--      العميل (وحد الائتمان)، غير كده الفاتورة كلها بالطريقة دي. الشاشة بتبعت الإجمالي اللي حسبته: لو الدفتر حسب غيره بيقول.
--   2) ph.wholesale_setup / wholesale_line / wholesale_disc / wholesale_get / wholesale_list / set_wholesale_tax.
--   3) ph.items.wholesale_disc / dist_disc (تاب «مبيعات الجملة») والنقل ph.import_item_wholesale (Items.Discount1 / Discount2).
--   «تعديل» فاتورة جملة متحفظة («يمكنه تعديل مبيعات الجملة») في الدفعة اللي بعدها.
-- الرجوع: post_sale من 202612109700؛ drop function ph.wholesale_setup(), ph.wholesale_line(text, bigint, smallint),
--   ph.wholesale_disc(bigint, bigint, smallint), ph.wholesale_get(bigint), ph.wholesale_list(jsonb), ph.set_wholesale_tax(numeric),
--   ph.wholesale_next_code(), ph.import_item_wholesale(); drop table ph.sale_wholesale_lines, ph.sale_wholesale;
--   alter table ph.items drop column wholesale_disc, drop column dist_disc; alter table stage.items drop column wholesale_disc, drop column dist_disc;
--   alter table ph.settings drop column wholesale_tax_pct; menu_rpcs: rpc/post_sale = {sales} ومن غير صفوف الجملة.

-- -----------------------------------------------------------------------------------------------------
-- 1) كارت الصنف: خصم الجملة والموزع
alter table ph.items
  add column wholesale_disc numeric(5, 2) not null default 0 check (wholesale_disc between 0 and 100),
  add column dist_disc      numeric(5, 2) not null default 0 check (dist_disc between 0 and 100);
comment on column ph.items.wholesale_disc is '«خصم الجملة» % من سعر البيع لعميل الجملة بنوع تسعير «سعر الجملة» (فارما فلاي Items.Discount1)';
comment on column ph.items.dist_disc is '«خصم الموزع» % من سعر البيع لعميل الجملة بنوع تسعير «سعر الموزع» (فارما فلاي Items.Discount2)';
alter table stage.items add column wholesale_disc numeric, add column dist_disc numeric;

alter table ph.settings add column wholesale_tax_pct numeric(5, 2) not null default 14 check (wholesale_tax_pct between 0 and 100);
comment on column ph.settings.wholesale_tax_pct is '«ضريبة المبيعات» % على فاتورة الجملة لما «تطبيق ضريبة مبيعات على هذه الفاتورة» (فارما فلاي SalesTaxPercentage)';

-- -----------------------------------------------------------------------------------------------------
-- 2) فاتورة الجملة
create table ph.sale_wholesale (
  sale_id        bigint primary key references ph.sales (id),
  invoice_code   text not null unique check (char_length(invoice_code) between 1 and 12),
  invoice_date   date not null,
  customer_id    bigint not null references ph.customers (id),
  pricing_type   smallint not null check (pricing_type in (1, 2, 3)),
  pay_method     text not null references ph.payment_methods (code),
  sales_rep_id   integer references ph.employees (id),
  extra_disc_pct numeric(5, 2) not null default 0,
  charge_pct     numeric(5, 2) not null default 0,
  charge         numeric(14, 2) not null default 0 check (charge >= 0),
  tax_enabled    boolean not null default false,
  tax_pct        numeric(5, 2) not null default 0,
  tax            numeric(14, 2) not null default 0 check (tax >= 0),
  fixed_fee      numeric(14, 2) not null default 0
);
comment on table ph.sale_wholesale is '«مبيعات الجملة» (فارما فلاي wholeSales2): رأس الفاتورة. ph.sales.fee = fixed_fee + charge + tax';
create index sale_wholesale_customer on ph.sale_wholesale (customer_id, sale_id desc);
create table ph.sale_wholesale_lines (
  sale_id      bigint not null references ph.sales (id),
  n            smallint not null,
  item_id      bigint not null references ph.items (id),
  packs        numeric(12, 2) not null default 0,
  units        numeric(12, 2) not null default 0,
  public_price numeric(12, 2) not null,
  disc_pct     numeric(5, 2) not null check (disc_pct between 0 and 100),
  value        numeric(14, 2) not null,
  primary key (sale_id, n)
);
comment on table ph.sale_wholesale_lines is 'سطور فاتورة الجملة زي ما اتكتبت: «سعر الجمهور» والخصم % والقيمة (سطور البيع نفسها في ph.sale_lines بالتشغيلات)';
create index sale_wholesale_lines_item on ph.sale_wholesale_lines (item_id, sale_id desc);
alter table ph.sale_wholesale enable row level security;
alter table ph.sale_wholesale_lines enable row level security;
revoke all on ph.sale_wholesale, ph.sale_wholesale_lines from public, anon, authenticated;

-- خصم الصنف لعميل الجملة (فارما فلاي: آخر خصم للعميل على الصنف لو «تفضيل اخر سعر»، وإلا Discount1 / Discount2 حسب نوع التسعير)
create function ph.wholesale_disc(p_customer bigint, p_item bigint, p_pricing smallint) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select x.disc_pct from ph.sale_wholesale_lines x join ph.sale_wholesale w on w.sale_id = x.sale_id join ph.sales s on s.id = x.sale_id
      where c.prefer_last_price and w.customer_id = c.id and x.item_id = i.id and s.status = 'posted'
      order by x.sale_id desc, x.n desc limit 1),
    case p_pricing when 2 then nullif(i.wholesale_disc, 0) when 3 then nullif(i.dist_disc, 0) end,
    nullif(c.line_discount, 0), 0)
  from ph.customers c, ph.items i
  where c.id = p_customer and i.id = p_item
$$;
revoke all on function ph.wholesale_disc(bigint, bigint, smallint) from public, anon, authenticated;

-- كود الفاتورة اللي جاي (الأكواد الأرقام بس)
create function ph.wholesale_next_code() returns text
language sql stable security definer set search_path = '' as $$
  select (coalesce(max(invoice_code::bigint) filter (where invoice_code ~ '^[0-9]{1,12}$'), 0) + 1)::text from ph.sale_wholesale
$$;
revoke all on function ph.wholesale_next_code() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- ph.post_sale: نفس 202612109700 + «مبيعات الجملة» (p.wholesale)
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
  -- «مبيعات الجملة» (فارما فلاي wholeSales2): p.wholesale
  v_ws     jsonb := p -> 'wholesale';
  v_wprice smallint;
  v_wpm    text;
  v_wrep   ph.employees;
  v_wtaxon boolean := false;
  v_wtaxp  numeric := 0;
  v_wcode  text;
  v_wdate  date;
  v_wdef   numeric;
  v_wchg   numeric := 0;
  v_wtax   numeric := 0;
  v_wfixed numeric := 0;
  v_wn     integer := 0;
  v_pays   jsonb;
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

  -- «مبيعات الجملة» (فارما فلاي wholeSales2): عميل جملة شغال، ونوع التسعير وطريقة الدفع والمندوب والضريبة من الفاتورة (والفاضي من كارت العميل)
  if v_ws is not null then
    if v_cust.id is null then raise exception 'يجب اختيار عميل أولا'; end if;
    if not v_cust.is_wholesale then raise exception '«%» مش عميل جملة: اختاره من «كروت العملاء ← عملاء الجملة»', v_cust.name; end if;
    if not v_cust.active then raise exception 'العميل ده ملغى'; end if;
    if v_open is not null or v_sno is not null or v_sname is not null then raise exception 'فاتورة الجملة بتتسجل على حساب عميل الجملة بس'; end if;
    v_wprice := coalesce(nullif(v_ws ->> 'pricing_type', '')::smallint, v_cust.pricing_type);
    if v_wprice is null or v_wprice not in (1, 2, 3) then raise exception 'لم يتم اختيار نوع التسعير'; end if;
    if v_wprice <> v_cust.pricing_type and not ph.has_role(array['owner', 'manager']) then
      raise exception 'تغيير نوع التسعير في الفاتورة للمالك والمدير بس' using errcode = '42501';
    end if;
    v_wpm := coalesce(nullif(v_ws ->> 'pay_method', ''), v_cust.pay_method);
    if v_wpm is null then raise exception 'لم يتم اختيار طريقة الدفع'; end if;
    if v_wpm = 'coupon' or not exists (select 1 from ph.payment_methods m where m.code = v_wpm) then raise exception 'طريقة الدفع مش معروفة'; end if;
    if v_ws ? 'sales_rep_id' then
      if nullif(v_ws ->> 'sales_rep_id', '') is not null then
        select * into v_wrep from ph.employees e where e.id = (v_ws ->> 'sales_rep_id')::integer and e.active;
        if v_wrep.id is null then raise exception 'المندوب مش موجود أو موقوف'; end if;
      end if;
    elsif v_cust.sales_rep_id is not null then
      select * into v_wrep from ph.employees e where e.id = v_cust.sales_rep_id;
    end if;
    v_wtaxon := coalesce((v_ws ->> 'tax')::boolean, v_cust.tax_enabled);
    if v_wtaxon then v_wtaxp := coalesce((select s.wholesale_tax_pct from ph.settings s where s.id = 1), 0); end if;
    v_wcode := coalesce(nullif(btrim(coalesce(v_ws ->> 'code', '')), ''), ph.wholesale_next_code());
    if char_length(v_wcode) > 12 then raise exception 'كود الفاتورة: 12 حرف بالكتير'; end if;
    if exists (select 1 from ph.sale_wholesale x where x.invoice_code = v_wcode) then
      raise exception 'كود الفاتورة % مسجل على فاتورة تانية', v_wcode;
    end if;
    v_wdate := coalesce(nullif(v_ws ->> 'date', '')::date, ph.business_day(v_at));
    if v_wdate > ph.business_day(v_at) or v_wdate < date '2000-01-01' then raise exception 'تاريخ الفاتورة مش مظبوط'; end if;
  end if;

  -- «اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل» (فارما فلاي CreditAddOnFees، وفي شباك الآجل «قيمة ثابتة مضافة (دمغة) بالجنيه»):
  -- بتتحط على كل بيعة آجلة للعميل فوق الأصناف (sales.fee)، والإجمالي = السطور − الخصم + الدمغة. شباك «مبيعات آجلة» بيبعت اللي حسب بيه
  -- (fee، حتى لو صفر): لو الكارت اتغيّر من ساعتها بنقول. البيع النقدي لعميل (من غير fee) مالوش دمغة
  if p ? 'fee' and v_open is distinct from 'delivery' and v_ws is null then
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
    if v_ws is not null then
      -- الجملة: خصم السطر من نوع التسعير (أو آخر خصم للعميل)، من غير عروض البيع. خصم غير ده بالإيد: «يمكنه اجراء خصم» (المالك مستثنى)
      v_wdef := ph.wholesale_disc(v_cust.id, it.id, v_wprice);
      v_off := coalesce(v_hand, v_wdef);
      if v_off < 0 or v_off > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
      if v_off <> v_wdef then
        if exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.role <> 'owner' and s.perms ->> 'sales_discount' = 'false') then
          raise exception 'غير مصرح لك بعمل خصم' using errcode = '42501';
        end if;
        if v_pack = 0 then raise exception 'لا يمكن عمل خصم على صنف سعر بيعه صفر'; end if;
        v_hand := v_off;
      else
        v_hand := null;
      end if;
    elsif v_hand is not null then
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
    v_vpct := case when v_ws is null then ph.sale_vat_pct(it.id) else 0 end;   -- الجملة: «ضريبة المبيعات» على الفاتورة بدل ضريبة الصنف
    if (l ->> 'vat') is not null and round((l ->> 'vat')::numeric, 2) <> v_vpct then
      raise exception 'الضريبة على % اتغيّرت (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_vpct;
    end if;
    v_vline := round(v_value * v_vpct / 100, 2);
    v_first := null;

    if v_slash or not it.track_stock then
      -- مالوش رصيد («/»، خدمة، الكارت «بالقرص» نفسه): السطر بيتسجل من غير حركة مخزون
      insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, no_stock, offer_pct, hand_disc)
      values (v_sale.id, it.id, ph.no_stock_batch(it.id), v_need, round(v_value / v_need, 4), v_value, null, true, case when v_ws is null then nullif(v_off, 0) end, v_hand is not null)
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
        values (v_sale.id, it.id, b.batch_id, b.qty_units, round(v_line / b.qty_units, 4), v_line, b.unit_cost, case when v_ws is null then nullif(v_off, 0) end, v_hand is not null)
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
    if v_ws is not null then
      v_wn := v_wn + 1;
      insert into ph.sale_wholesale_lines (sale_id, n, item_id, packs, units, public_price, disc_pct, value)
      values (v_sale.id, v_wn, it.id, coalesce((l ->> 'packs')::numeric, 0), coalesce((l ->> 'units')::numeric, 0), v_pack, v_off, v_value);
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

  -- الجملة: «خصم اضافى» و«اضافة» من كارت العميل، و«ضريبة المبيعات» على (الاجمالي − الخصم + الاضافة)، و«قيمة مضافة» (الدمغة) فوق
  if v_ws is not null then
    v_disc := round(v_sub * coalesce(v_cust.extra_discount, 0) / 100, 2);
    v_wchg := round((v_sub - v_disc) * coalesce(v_cust.extra_charge, 0) / 100, 2);
    v_wtax := round((v_sub - v_disc + v_wchg) * v_wtaxp / 100, 2);
    v_wfixed := coalesce(v_cust.fixed_fee, 0);
    v_fee := v_wfixed + v_wchg + v_wtax;
  end if;
  -- الخصم بالسالب = «زيادة» (تقريب لفوق)، زي فارما فلاي
  if v_disc > v_sub then raise exception 'الخصم (%) أكبر من الفاتورة (%)', v_disc, v_sub; end if;
  v_total := v_sub - v_disc + v_fee + v_vat;   -- الضريبة فوق، زي SellingPriceWithVat
  -- الجملة: الشاشة بتبعت الإجمالي اللي حسبته (لو سعر أو خصم اتغيّر من ساعتها بنقول)، والدفع كله بطريقة الفاتورة («آجل» = على حساب العميل)
  if v_ws is not null and nullif(v_ws ->> 'total', '') is not null and round((v_ws ->> 'total')::numeric, 2) <> v_total then
    raise exception 'حساب الفاتورة اتغيّر (الاجمالي % دلوقتي): راجع الأسعار والخصومات', to_char(v_total, 'FM999999990.00');
  end if;
  v_pays := case when v_ws is null then coalesce(p -> 'payments', '[]'::jsonb) when v_wpm = 'credit' then '[]'::jsonb
                 else jsonb_build_array(jsonb_build_object('method', v_wpm, 'amount', v_total)) end;

  for pay in select * from jsonb_array_elements(v_pays) loop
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
  if v_ws is not null then
    insert into ph.sale_wholesale (sale_id, invoice_code, invoice_date, customer_id, pricing_type, pay_method, sales_rep_id, extra_disc_pct,
                                   charge_pct, charge, tax_enabled, tax_pct, tax, fixed_fee)
    values (v_sale.id, v_wcode, v_wdate, v_cust.id, v_wprice, v_wpm, v_wrep.id, coalesce(v_cust.extra_discount, 0),
            coalesce(v_cust.extra_charge, 0), v_wchg, v_wtaxon, v_wtaxp, v_wtax, v_wfixed);
  end if;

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
                            'expected', v_expect, 'change_out', v_change, 'boy', v_boy.name, 'vat', v_vat, 'invoice_code', v_wcode, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 3) الشاشة
-- اللي الشاشة محتاجاه وهي بتفتح: طرق الدفع، المندوبين (الموظفين الشغالين)، المخازن، نسبة ضريبة المبيعات، والكود اللي جاي
create function ph.wholesale_setup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['credit', 'cash', 'card', 'wallet', 'instapay'], m.code))
                             from ph.payment_methods m where m.code <> 'coupon'), '[]'::jsonb),
    'reps', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'no', e.no, 'name', e.name) order by e.name) from ph.employees e where e.active), '[]'::jsonb),
    'locations', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'default', l.is_default_sale) order by l.id) from ph.locations l), '[]'::jsonb),
    'tax_pct', (select s.wholesale_tax_pct from ph.settings s where s.id = 1),
    'next_code', ph.wholesale_next_code())
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- الصنف بالكود أو الباركود (زي البيع: ph.pos_item) وخصمه لعميل الجملة
create function ph.wholesale_line(p_q text, p_customer bigint, p_pricing smallint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb := ph.pos_item(p_q);
begin
  if r is null then return null; end if;
  return r || jsonb_build_object('disc', ph.wholesale_disc(p_customer, (r ->> 'id')::bigint, coalesce(p_pricing, 1::smallint)));
end $$;

-- الفاتورة زي ما اتحفظت (للعرض والطباعة: فارما فلاي InvoicePritingW4Discount)
create function ph.wholesale_get(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('sale_id', s.id, 'no', s.no, 'code', w.invoice_code, 'date', w.invoice_date, 'at', s.at,
    'customer_id', c.id, 'customer', c.name, 'customer_code', coalesce(c.legacy_id, c.id::text), 'address', c.address, 'city', c.city, 'area', c.area,
    'pricing_type', w.pricing_type, 'pay_method', w.pay_method, 'pay_name', m.name_ar, 'rep_id', w.sales_rep_id, 'rep', e.name,
    'location_id', s.location_id, 'location', l.name, 'tax_enabled', w.tax_enabled, 'tax_pct', w.tax_pct, 'tax', w.tax,
    'extra_disc_pct', w.extra_disc_pct, 'discount', s.discount, 'charge_pct', w.charge_pct, 'charge', w.charge, 'fixed_fee', w.fixed_fee,
    'subtotal', s.subtotal, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'item_id', x.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar,
                         'pack_parts', i.pack_parts, 'unit_name', i.unit_name, 'packs', x.packs, 'units', x.units, 'price', x.public_price,
                         'disc', x.disc_pct, 'value', x.value, 'public_value', ph.line_value(x.public_price, i.pack_parts, x.packs, x.units)) order by x.n)
                       from ph.sale_wholesale_lines x join ph.items i on i.id = x.item_id where x.sale_id = s.id), '[]'::jsonb))
  from ph.sales s
  join ph.sale_wholesale w on w.sale_id = s.id
  join ph.customers c on c.id = w.customer_id
  left join ph.payment_methods m on m.code = w.pay_method
  left join ph.employees e on e.id = w.sales_rep_id
  left join ph.locations l on l.id = s.location_id
  where s.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- «بحث»: فواتير الجملة في فترة (بتاريخ الفاتورة)، بالكود أو اسم العميل
create function ph.wholesale_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, current_date - 90);
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, current_date);
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_out  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select coalesce(jsonb_agg(jsonb_build_object('sale_id', t.sale_id, 'code', t.invoice_code, 'date', t.invoice_date, 'customer', t.name,
                                               'lines', t.n, 'total', t.total) order by t.invoice_date desc, t.sale_id desc), '[]'::jsonb)
  into v_out
  from (select w.sale_id, w.invoice_code, w.invoice_date, c.name, s.total,
               (select count(*) from ph.sale_wholesale_lines x where x.sale_id = w.sale_id) as n
        from ph.sale_wholesale w join ph.sales s on s.id = w.sale_id join ph.customers c on c.id = w.customer_id
        where s.status = 'posted'
          and (case when v_q is null then w.invoice_date between v_from and v_to
                    else w.invoice_code = v_q or c.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' end)
        order by w.invoice_date desc, w.sale_id desc
        limit 200) t;
  return v_out;
end $$;

-- نسبة ضريبة المبيعات (الإعداد): المالك والمدير
create function ph.set_wholesale_tax(p_pct numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_pct is null or p_pct < 0 or p_pct > 100 then raise exception 'نسبة الضريبة من 0 لـ 100'; end if;
  update ph.settings set wholesale_tax_pct = round(p_pct, 2) where id = 1;
  return round(p_pct, 2);
end $$;

revoke all on function ph.wholesale_setup(), ph.wholesale_line(text, bigint, smallint), ph.wholesale_get(bigint), ph.wholesale_list(jsonb),
  ph.set_wholesale_tax(numeric) from public, anon;
grant execute on function ph.wholesale_setup(), ph.wholesale_line(text, bigint, smallint), ph.wholesale_get(bigint), ph.wholesale_list(jsonb),
  ph.set_wholesale_tax(numeric) to authenticated;

update ph.menu_rpcs set keys = '{sales,wholesale}' where path = 'rpc/post_sale';
insert into ph.menu_rpcs (path, keys) values
  ('rpc/wholesale_setup', '{wholesale}'), ('rpc/wholesale_line', '{wholesale}'), ('rpc/wholesale_get', '{wholesale}'),
  ('rpc/wholesale_list', '{wholesale}'), ('rpc/set_wholesale_tax', '{wholesale}');

-- -----------------------------------------------------------------------------------------------------
-- 4) النقل من فارما فلاي: Items.Discount1 / Discount2. صنف خصمه عندنا صفر بس (اللي اتكتب في أجزا مابيتلمسش)
create function ph.import_item_wholesale() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i
  set wholesale_disc = case when i.wholesale_disc = 0 and s.wholesale_disc between 0 and 100 then round(s.wholesale_disc, 2) else i.wholesale_disc end,
      dist_disc = case when i.dist_disc = 0 and s.dist_disc between 0 and 100 then round(s.dist_disc, 2) else i.dist_disc end
  from stage.items s
  where s.code = i.id and (coalesce(s.wholesale_disc, 0) > 0 or coalesce(s.dist_disc, 0) > 0);
  select jsonb_build_object('wholesale', count(*) filter (where wholesale_disc > 0), 'dist', count(*) filter (where dist_disc > 0)) into v_out from ph.items;
  return v_out;
end $$;
revoke all on function ph.import_item_wholesale() from public, anon, authenticated;
