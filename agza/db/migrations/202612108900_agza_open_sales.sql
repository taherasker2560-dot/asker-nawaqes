-- أجزا (2026-12-11): «حفظ عملية البيع مع استلام جزء من الثمن» و«المبيعات المحفوظة» (استلام نقدية) و«مبيعات نقدية لم تسدد» (كاشير منفصل)،
--   زي فارما فلاي (frmPosPartialSaveTicket: اسم العملية، الاجمالى، المدفوع؛ frmPosPartialSavedTickets: بحث بالاسم و«استلام نقدية» «ادخل المبلغ المراد
--   دفعه من تحت حساب العملية المحفوظة»؛ frmPosPendingCash «عمليات البيع الغير مسددة» و frmPosPendingCashEnd «استلام نقدية مبيعات نقدية»؛ PosTickets
--   CustomerType 7 و 5 و Collected). البيعة بتطلّع البضاعة وبتتحسب مبيعات وقتها؛ الباقي على الفاتورة نفسها (مش على كارت عميل)، وكل «استلام نقدية»
--   سطر في ph.sale_collections (مقفول) وحركة فلوس 'sale_rest' في خزنة «نقدي» ووردية الدرج المفتوحة. الفاتورة نفسها مابتتغيّرش (مقفولة بعد الحفظ).
--   ph.sales: open_kind (partial | cashier)، open_name (اسم العملية)، unpaid (اللي ماتدفعش وقت البيع). المدفوع + الآجل + unpaid = الإجمالي.
--   ph.post_sale(open_kind, open_name)؛ ph.open_sales_list؛ ph.open_sale_detail؛ ph.open_sale_collect؛ تقرير المبيعات ومتابعتها نوع «نقدية غير مسددة»؛
--   ph.health_check (الحساب الجديد + فحص التحصيل).
-- رجوع: ارجع post_sale (202612108800)، report_sales (202612092700)، sales_follow (202612092800)، sale_follow_detail (202612108700)،
--   health_check (202612070900)؛ drop function ph.open_sales_list(jsonb), ph.open_sale_detail(bigint), ph.open_sale_collect(jsonb)؛
--   delete from ph.menu_rpcs where path like 'rpc/open_sale%'؛ drop table ph.sale_collections؛ قيد doc_type في ph.money_moves من غير 'sale_rest'؛
--   alter table ph.sales drop constraint sales_open_check, drop column unpaid, drop column open_name, drop column open_kind.

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening', 'exchange',
                      'reservation', 'coupon', 'sale_rest'));

alter table ph.sales
  add column open_kind text check (open_kind in ('partial', 'cashier')),
  add column open_name text check (char_length(open_name) <= 80),
  add column unpaid    numeric(14, 2) not null default 0 check (unpaid >= 0),
  add constraint sales_open_check check ((unpaid = 0 or open_kind is not null)
                                         and (open_kind is null or (customer_id is null and on_credit = 0))
                                         and (open_kind is distinct from 'partial' or open_name is not null));
create index sales_open_idx on ph.sales (at) where open_kind is not null;

-- «استلام نقدية» على بيعة غير مسددة: سطر لكل مرة، مايتعدّلش ولا يتمسح
create table ph.sale_collections (
  id           bigint generated always as identity primary key,
  sale_id      bigint not null references ph.sales (id),
  at           timestamptz not null default now(),
  business_day date not null,
  account_id   smallint not null references ph.cash_accounts (id),
  shift_id     bigint references ph.shifts (id),
  amount       numeric(14, 2) not null check (amount > 0),
  client_uuid  uuid not null unique,
  by_user      uuid default auth.uid()
);
create index on ph.sale_collections (sale_id);
create trigger sale_collections_locked before update or delete on ph.sale_collections for each row execute function ph.forbid_change();
alter table ph.sale_collections enable row level security;
create policy managers_read on ph.sale_collections for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.sale_collections to authenticated;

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
                            'on_credit', v_credit, 'unpaid', v_unpaid, 'coupon_left', v_cleft, 'repeat', false);
end $$;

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
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' when s.unpaid - coalesce(o.got, 0) > 0 then 'نقدية غير مسددة' else 'نقدية' end as type,
           s.subtotal as total, s.discount, s.paid + coalesce(o.got, 0) as paid, s.on_credit + s.unpaid - coalesce(o.got, 0) as remaining
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    where v_sales and s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
      and (v_cust is null or s.customer_id = v_cust)
      and case when s.channel = 'delivery' then v_deliv when s.on_credit > 0 then v_cred when s.unpaid - coalesce(o.got, 0) > 0 then v_open else v_cash end
      and case when s.on_credit > 0 or s.unpaid - coalesce(o.got, 0) > 0 then v_unp else v_paid end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, x.customer_id, x.by_user, x.location_id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end,
           -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total),   -- المرتجع اللي عليه خصم: زي البيع، الإجمالي وبعده الخصم
           case when x.refund = 'cash' then -x.total else 0 end, case when x.refund = 'credit' then -x.total else 0 end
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
                 'total', d.total, 'discount', d.discount, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name, 'store', lo.name)
               order by d.at, d.id)
        from d left join ph.customers c on c.id = d.customer_id left join ph.staff st on st.user_id = d.by_user
        left join ph.locations lo on lo.id = d.location_id)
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

create or replace function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 2000), 1), 5000);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'open', 'return') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.subtotal, s.total, s.paid + coalesce(o.got, 0) as paid, s.on_credit, s.discount, null::text as refund, s.by_user, s.note,
           s.open_name, s.unpaid - coalesce(o.got, 0) as open_left
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    where s.status = 'posted' and v_kind <> 'return'
      and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or (s.on_credit = 0 and s.unpaid - coalesce(o.got, 0) = 0))
      and (v_kind <> 'open' or s.unpaid - coalesce(o.got, 0) > 0)
      and (v_kind <> 'credit' or s.on_credit > 0)
      and (v_cust is null or s.customer_id = v_cust)
      and (v_item is null or exists (select 1 from ph.sale_lines l where l.sale_id = s.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(s.no), v_q) > 0 or s.legacy_no = v_q)
    union all
    select 'return', r.id, r.no, r.legacy_no, r.at, r.business_day, r.customer_id,
           r.total, r.total, 0, 0, 0, r.refund, r.by_user, r.note, null, 0
    from ph.sale_returns r
    where v_kind in ('all', 'return')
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
           c.discount, coalesce(x.items_discount, 0) as items_discount, c.refund, c.note, st.name as by_name, c.open_name, c.open_left
    from cut c
    left join ph.customers cu on cu.id = c.customer_id
    left join ph.staff st on st.user_id = c.by_user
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
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at, t.id) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;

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
      'unpaid', s.unpaid, 'open_kind', s.open_kind, 'open_name', s.open_name,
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
                             or s.total <> s.subtotal - s.discount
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
  -- 4) كل فاتورة بيع: الإجمالي = السطور − الخصم، والمدفوع + الآجل + الغير مسدد = الإجمالي، والدفع = المدفوع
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

-- «المبيعات المحفوظة» (partial) و«عمليات البيع الغير مسددة» (cashier): اللي عليها باقي، أو كلها (all). q = جزء من الاسم أو رقم الفاتورة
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
    where s.status = 'posted' and s.open_kind is not null and (v_kind is null or s.open_kind = v_kind)
      and (v_q is null or strpos(lower(coalesce(s.open_name, '')), v_q) > 0 or strpos(lower(s.no), v_q) > 0)
      and (v_all or s.unpaid - coalesce(c.got, 0) > 0)
    order by s.at desc, s.id desc
    limit 500) t;
  return v_res;
end $$;

-- البيعة الغير مسددة بسطورها (للإيصال وشباك الاستلام): الأصناف متجمّعة بالصنف، ووقت البيع وكل «استلام نقدية» والباقي بعده
create or replace function ph.open_sale_detail(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select jsonb_build_object(
    'id', s.id, 'no', s.no, 'kind', s.open_kind, 'name', s.open_name, 'at', s.at, 'by', st.name,
    'subtotal', s.subtotal, 'discount', s.discount, 'total', s.total,
    'paid', s.paid + coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0),
    'left', s.unpaid - coalesce((select sum(x.amount) from ph.sale_collections x where x.sale_id = s.id), 0),
    'moves', (select jsonb_agg(jsonb_build_object('at', m.at, 'what', m.what, 'amount', m.amount, 'by', m.by, 'left', m.left) order by m.k, m.at, m.id)
              from (select y.*, s.total - sum(y.amount) over (order by y.k, y.at, y.id) as left
                    from (select 0 as k, s.at, 0::bigint as id, 'وقت البيع' as what, s.paid as amount, st.name as by
                          union all
                          select 1, x.at, x.id, 'استلام نقدية', x.amount, xs.name
                          from ph.sale_collections x left join ph.staff xs on xs.user_id = x.by_user where x.sale_id = s.id) y) m),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'unit', i.unit_name,
                                                          'qty', g.q, 'total', g.t, 'expiry', g.x) order by g.first)
                       from (select l.item_id, sum(l.qty_units) as q, sum(l.line_total) as t, min(b.expiry) as x, min(l.id) as first
                             from ph.sale_lines l left join ph.batches b on b.id = l.batch_id
                             where l.sale_id = s.id and l.content_of is null group by l.item_id) g
                       join ph.items i on i.id = g.item_id), '[]'::jsonb))
  into v_res
  from ph.sales s left join ph.staff st on st.user_id = s.by_user
  where s.id = p_id and s.status = 'posted' and s.open_kind is not null;
  if v_res is null then raise exception 'البيعة دي مش من المبيعات الغير مسددة'; end if;
  return v_res;
end $$;

-- «استلام نقدية»: «ادخل المبلغ المراد دفعه من تحت حساب العملية المحفوظة» (partial: أي مبلغ لحد الباقي)، والكاشير بيقفل البيعة مرة واحدة (cashier).
-- الفلوس في خزنة «نقدي» (الدرج) ووردية الدرج المفتوحة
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

revoke all on function ph.open_sales_list(jsonb) from public, anon;
revoke all on function ph.open_sale_detail(bigint) from public, anon;
revoke all on function ph.open_sale_collect(jsonb) from public, anon;
grant execute on function ph.open_sales_list(jsonb) to authenticated;
grant execute on function ph.open_sale_detail(bigint) to authenticated;
grant execute on function ph.open_sale_collect(jsonb) to authenticated;

-- من شاشة البيع («خيارات ← المبيعات المحفوظة») أو قايمة «مبيعات ← مبيعات نقدية لم تسدد»
insert into ph.menu_rpcs (path, keys) values
  ('rpc/open_sales_list', '{sales,unpaid}'), ('rpc/open_sale_detail', '{sales,unpaid}'), ('rpc/open_sale_collect', '{sales,unpaid}');
