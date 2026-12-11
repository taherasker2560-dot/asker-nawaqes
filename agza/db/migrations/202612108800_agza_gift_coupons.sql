-- 202612108800_agza_gift_coupons — أجزا (2026-12-11، الدفعة 107): «كوبونات الهدايا» والدفع بالكوبون في البيع، زي فارما فلاي
--   (جدول GiftCards: الرقم المتسلسل، الاسم، الرصيد الأفتتاحى والحالى، تاريخ الإصدار واللي أصدره؛ وشباك «انهاء مبيعات»: رقم الكوبون
--   ← «رصيد الكوبون: … باسم: …» وقيمة الكوبون). رسايل فارما فلاي بحروفها: «تمت اضافة كوبون له هذاالرقم المتسلسل من قبل»
--   و«الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى».
--   لمستنا: الرقم بيتعمل لوحده لو اتساب فاضي؛ «صالح لحد» اختياري؛ الكوبون المدفوع تمنه بيدخل حساب (درج الوردية لو مفتوحة) بحركة
--   «بيع كوبون هدية» (مش إيراد: الإيراد وقت ما يتباع بيه)، والكوبون الهدية من الصيدلية من غير فلوس؛ كل حركة على الكوبون في سجل
--   مابيتمسحش (إصدار / بيع / تعديل الرصيد)؛ والإيصال بيكتب الرصيد اللي فاضل في الكوبون.
--   ph.payment_methods 'coupon' من غير حساب (زي الآجل)؛ ph.post_sale بيخصم من الكوبون؛ ph.receipt_info.coupons.
-- الرجوع: post_sale و receipt_info من 202612108700؛ drop function ph.gift_card_json(ph.gift_cards), ph.gift_card_list(jsonb),
--   ph.gift_card_save(jsonb), ph.gift_card_info(text), ph.gift_card_moves_list(bigint); delete from ph.menu_rpcs where path like 'rpc/gift_card%';
--   delete from ph.payment_methods where code = 'coupon' (وقيودها زي ما كانت)؛ drop table ph.gift_card_moves, ph.gift_cards؛
--   وقيد doc_type في ph.money_moves من غير 'coupon'.

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening', 'exchange',
                      'reservation', 'coupon'));

alter table ph.payment_methods drop constraint payment_methods_code_check,
  add constraint payment_methods_code_check check (code in ('cash', 'card', 'wallet', 'instapay', 'credit', 'coupon'));
alter table ph.payment_methods drop constraint payment_methods_check,
  add constraint payment_methods_check check ((code in ('credit', 'coupon')) = (account_id is null));
insert into ph.payment_methods (code, name_ar, account_id) values ('coupon', 'كوبون', null) on conflict (code) do nothing;

create table ph.gift_cards (
  id            bigint generated always as identity primary key,
  serial        text not null unique check (serial ~ '^[0-9A-Za-z-]{1,30}$'),
  holder        text check (char_length(holder) <= 80),
  initial_value numeric(12, 2) not null check (initial_value > 0),
  balance       numeric(12, 2) not null check (balance >= 0),
  issued_at     timestamptz not null default now(),
  issued_by     uuid default auth.uid(),
  expires_on    date,
  account_id    smallint references ph.cash_accounts (id),   -- اتدفع تمنه فين؛ فاضي = هدية من الصيدلية
  note          text check (char_length(note) <= 200),
  client_uuid   uuid unique,
  check (balance <= initial_value)
);
comment on table ph.gift_cards is '«كوبونات الهدايا» (فارما فلاي GiftCards): الرصيد الأفتتاحى والحالى';
alter table ph.gift_cards enable row level security;
create policy managers_read on ph.gift_cards for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.gift_cards to authenticated;

create table ph.gift_card_moves (
  id       bigint generated always as identity primary key,
  card_id  bigint not null references ph.gift_cards (id),
  at       timestamptz not null default now(),
  amount   numeric(12, 2) not null check (amount <> 0),
  doc_type text not null check (doc_type in ('issue', 'sale', 'adjust')),
  doc_id   bigint,
  note     text check (char_length(note) <= 200),
  by_user  uuid default auth.uid()
);
create index on ph.gift_card_moves (card_id, at);
create trigger gift_card_moves_locked before update or delete on ph.gift_card_moves for each row execute function ph.forbid_change();
alter table ph.gift_card_moves enable row level security;
create policy managers_read on ph.gift_card_moves for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.gift_card_moves to authenticated;

create or replace function ph.gift_card_json(g ph.gift_cards) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'serial', g.serial, 'holder', g.holder, 'initial', g.initial_value, 'balance', g.balance,
           'issued_at', g.issued_at, 'by', (select s.name from ph.staff s where s.user_id = g.issued_by), 'expires_on', g.expires_on,
           'account_id', g.account_id, 'account', (select a.name from ph.cash_accounts a where a.id = g.account_id), 'note', g.note,
           'state', case when g.balance = 0 then 'used' when g.expires_on < ph.business_day() then 'expired' else 'active' end)
$$;
revoke all on function ph.gift_card_json(ph.gift_cards) from public, anon, authenticated;

-- «كوبونات الهدايا»: القايمة (بحث بالرقم أو الاسم؛ all = حتى اللي خلص رصيده أو صلاحيته)
create or replace function ph.gift_card_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q   text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_all boolean := coalesce((p ->> 'all')::boolean, false);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return coalesce((select jsonb_agg(ph.gift_card_json(g) order by g.id desc) from ph.gift_cards g where g.id in (
    select x.id from ph.gift_cards x
     where (v_all or (x.balance > 0 and (x.expires_on is null or x.expires_on >= ph.business_day())))
       and (v_q is null or x.serial ilike '%' || v_q || '%' or x.holder ilike '%' || v_q || '%')
     order by x.id desc limit 500)), '[]'::jsonb);
end $$;
revoke all on function ph.gift_card_list(jsonb) from public, anon;
grant execute on function ph.gift_card_list(jsonb) to authenticated;

-- اضافة كوبون (والفلوس لو اتدفع تمنه) أو تعديله (الاسم، الرقم، الصلاحية، الرصيد الحالى). القيمة الأصلية مابتتغيرش بعد الإصدار.
create or replace function ph.gift_card_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g        ph.gift_cards;
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_serial text := nullif(btrim(coalesce(p ->> 'serial', '')), '');
  v_holder text := nullif(left(btrim(coalesce(p ->> 'holder', '')), 80), '');
  v_note   text := nullif(left(btrim(coalesce(p ->> 'note', '')), 200), '');
  v_exp    date;
  v_val    numeric;
  v_bal    numeric;
  v_acc    ph.cash_accounts;
  v_shift  ph.shifts;
begin
  perform ph.require_role(array['owner', 'manager']);
  if nullif(btrim(coalesce(p ->> 'expires_on', '')), '') is not null then v_exp := (p ->> 'expires_on')::date; end if;
  if v_serial is not null and v_serial !~ '^[0-9A-Za-z-]{1,30}$' then raise exception 'رقم الكوبون أرقام وحروف انجليزي بس (30 بالكتير)'; end if;

  if (p ->> 'id') is null then
    -- ------------------------------------------------ كوبون جديد
    if v_uuid is not null then
      select * into g from ph.gift_cards where client_uuid = v_uuid;
      if found then return ph.gift_card_json(g) || jsonb_build_object('repeat', true); end if;
    end if;
    if nullif(btrim(coalesce(p ->> 'value', '')), '') is null or btrim(p ->> 'value') !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'اكتب قيمة الكوبون أرقام';
    end if;
    v_val := round((p ->> 'value')::numeric, 2);
    if v_val <= 0 or v_val > 100000 then raise exception 'قيمة الكوبون من 0.01 لـ 100,000'; end if;
    if v_exp is not null and v_exp < ph.business_day() then raise exception 'تاريخ الصلاحية فات'; end if;
    if v_serial is null then
      perform pg_advisory_xact_lock(hashtext('ph.gift_cards.serial'));
      select (coalesce(max(serial::bigint) filter (where serial ~ '^[0-9]{1,15}$'), 1000) + 1)::text into v_serial from ph.gift_cards;
    end if;
    if exists (select 1 from ph.gift_cards where serial = v_serial) then raise exception 'تمت اضافة كوبون له هذاالرقم المتسلسل من قبل'; end if;
    if (p ->> 'account_id') is not null then
      select * into v_acc from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active;
      if not found then raise exception 'الحساب ده مش موجود أو موقوف'; end if;
    end if;
    insert into ph.gift_cards (serial, holder, initial_value, balance, expires_on, account_id, note, client_uuid)
    values (v_serial, v_holder, v_val, v_val, v_exp, v_acc.id, v_note, v_uuid) returning * into g;
    insert into ph.gift_card_moves (card_id, amount, doc_type, note)
    values (g.id, v_val, 'issue', case when v_acc.id is null then 'هدية من الصيدلية' else 'اتدفع تمنه في ' || v_acc.name end);
    if v_acc.id is not null then
      -- الدرج اللي عليه وردية مفتوحة: الحركة على الوردية (تسليم الخزينة بيحسبها)
      select * into v_shift from ph.shifts where account_id = v_acc.id and status = 'open' order by id desc limit 1;
      insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
      values (v_acc.id, v_val, 'coupon', g.id, v_shift.id, left('بيع كوبون هدية · رقم ' || g.serial || coalesce(' باسم ' || g.holder, ''), 120));
    end if;
    return ph.gift_card_json(g) || jsonb_build_object('repeat', false);
  end if;

  -- ------------------------------------------------ تعديل
  select * into g from ph.gift_cards where id = (p ->> 'id')::bigint for update;
  if not found then raise exception 'الكوبون ده مش موجود'; end if;
  if (p ->> 'value') is not null and round((p ->> 'value')::numeric, 2) <> g.initial_value then
    raise exception 'الرصيد الأفتتاحى اتسجل وقت الإصدار ومابيتغيرش: عدّل الرصيد الحالى';
  end if;
  if v_serial is null then raise exception 'اكتب رقم الكوبون'; end if;
  if exists (select 1 from ph.gift_cards where serial = v_serial and id <> g.id) then raise exception 'تمت اضافة كوبون له هذاالرقم المتسلسل من قبل'; end if;
  if v_exp is not null and v_exp is distinct from g.expires_on and v_exp < ph.business_day() then raise exception 'تاريخ الصلاحية فات'; end if;
  v_bal := g.balance;
  if (p ->> 'balance') is not null then
    if btrim(p ->> 'balance') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'اكتب الرصيد الحالى أرقام'; end if;
    v_bal := round((p ->> 'balance')::numeric, 2);
    if v_bal > g.initial_value then raise exception 'الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى'; end if;
  end if;
  if v_bal <> g.balance then
    insert into ph.gift_card_moves (card_id, amount, doc_type, note)
    values (g.id, v_bal - g.balance, 'adjust',
            'تعديل الرصيد من ' || to_char(g.balance, 'FM999999990.00') || ' لـ ' || to_char(v_bal, 'FM999999990.00'));
  end if;
  update ph.gift_cards set serial = v_serial, holder = v_holder, expires_on = v_exp, balance = v_bal,
         note = case when p ? 'note' then v_note else note end
   where id = g.id returning * into g;
  return ph.gift_card_json(g) || jsonb_build_object('repeat', false);
end $$;
revoke all on function ph.gift_card_save(jsonb) from public, anon;
grant execute on function ph.gift_card_save(jsonb) to authenticated;

-- شباك الدفع: «رصيد الكوبون: … باسم: …» (فاضي = مفيش كوبون بالرقم ده)
create or replace function ph.gift_card_info(p_serial text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g ph.gift_cards;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into g from ph.gift_cards where serial = btrim(coalesce(p_serial, ''));
  if not found then return null; end if;
  return jsonb_build_object('serial', g.serial, 'holder', g.holder, 'balance', g.balance, 'expires_on', g.expires_on,
                            'expired', g.expires_on is not null and g.expires_on < ph.business_day());
end $$;
revoke all on function ph.gift_card_info(text) from public, anon;
grant execute on function ph.gift_card_info(text) to authenticated;

-- «الحركة»: كل اللي حصل على الكوبون (الإصدار، فواتير البيع بأرقامها، تعديل الرصيد) والرصيد بعد كل حركة
create or replace function ph.gift_card_moves_list(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return coalesce((select jsonb_agg(jsonb_build_object('at', m.at, 'kind', m.doc_type, 'amount', m.amount, 'note', m.note,
           'no', case when m.doc_type = 'sale' then (select s.no from ph.sales s where s.id = m.doc_id) end,
           'by', (select st.name from ph.staff st where st.user_id = m.by_user),
           'after', m.after) order by m.at, m.id)
    from (select x.*, sum(x.amount) over (order by x.at, x.id) as after from ph.gift_card_moves x where x.card_id = p_id) m), '[]'::jsonb);
end $$;
revoke all on function ph.gift_card_moves_list(bigint) from public, anon;
grant execute on function ph.gift_card_moves_list(bigint) to authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/gift_card_list', '{coupons}'), ('rpc/gift_card_save', '{coupons}'), ('rpc/gift_card_moves_list', '{coupons}'),
  ('rpc/gift_card_info', '{sales,coupons}');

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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'repeat', true);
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

  -- صنف جدول (أو كارت محتواه صنف جدول): لازم اسم المريض والدكتور قبل أي حاجة
  if exists (select 1 from jsonb_array_elements(p -> 'lines') x join ph.items i on i.id = (x ->> 'item_id')::bigint where i.is_controlled
             union all
             select 1 from jsonb_array_elements(p -> 'lines') x join ph.item_contents ic on ic.master_item_id = (x ->> 'item_id')::bigint
             join ph.items i on i.id = ic.item_id where i.is_controlled)
     and (coalesce(btrim(p #>> '{rx,patient}'), '') = '' or coalesce(btrim(p #>> '{rx,doctor}'), '') = '') then
    raise exception 'في الفاتورة صنف جدول: لازم اسم المريض والدكتور';
  end if;

  insert into ph.sales (branch_id, location_id, at, business_day, shift_id, customer_id, channel, client_uuid,
                        rx_patient, rx_doctor, rx_no, note)
  values (v_loc.branch_id, v_loc.id, v_at, ph.business_day(v_at), v_shift.id, v_cust.id,
          coalesce(p ->> 'channel', 'counter'), v_uuid, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}', p ->> 'note')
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
         paid = v_paid, on_credit = v_credit, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'coupon_left', v_cleft, 'repeat', false);
end $$;

create or replace function ph.receipt_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy_name', s.pharmacy_name, 'address', s.address, 'tel', s.tel, 'tel2', s.tel2,
           'cashier_name', s.cashier_name, 'lines', to_jsonb(s.receipt_lines), 'after_cash', s.receipt_after_cash,
           'after_credit', s.receipt_after_credit, 'copies', s.receipt_copies, 'order', s.receipt_order, 'max_discount', s.max_discount,
           'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['card', 'wallet', 'instapay'], m.code))
                                    from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id
                                    where m.code not in ('cash', 'credit') and a.active), '[]'::jsonb),
           -- فيه كوبونات عليها رصيد: شباك الدفع بيعرض سطر «كوبون»
           'coupons', exists (select 1 from ph.gift_cards g where g.balance > 0 and (g.expires_on is null or g.expires_on >= ph.business_day())))
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
