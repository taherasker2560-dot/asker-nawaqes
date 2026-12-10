-- 202612108200_agza_cheques — أجزا (2026-12-10): الشيكات زي فارما فلاي (Checks / IncomingChecksBanks، الشبابيك CashAccountSelect [F3] الشيكات،
--   «نتيجة الشيكات الشهرية» frmSalesCalender، ChecksPerDay «الشيكات»، CheckData «تعديل بيانات الشيك»، وتنبيه الفتح «يوجد شيك لصالح: …»).
--   فارما فلاي: السداد للمورد بشيك (المورد بينزل ساعتها، والشيك فيه الرقم والاستحقاق والحساب)، ولما ييجي ميعاده البرنامج وهو بيفتح
--   بيقول «يوجد شيك لصالح: … قيمة الشيك: … بتاريخ: …» وبيحطه في التذكير (Reminder) وبيعلّم عليه «اتصرف» (Collected).
--   لمستنا:
--     1) شيك من عميل كمان في «تصفية مبيعات أجلة» (فارما فلاي: «البرنامج لا يسمح باستلام شيكات فى الوقت الراهن»)، بالبنك المسحوب عليه.
--     2) الحساب البنكي بيتخصم منه (أو بيتضاف له) يوم الصرف بس، مش يوم الكتابة؛ و«تحت الصرف» جنب رصيد كل بنك.
--     3) «اتصرف» قبل ميعاده بإيدك، و«الغاء الشيك» (اترفض / اترجع) بيرجّع المديونية في كشف الحساب.
--     4) التنبيه بالشيكات اللي ميعادها بعد يوم لـ 3 أيام كمان.
--   الحسابات: الدفع مستند ph.payments زي أي سداد (المورد / العميل بينزل ساعتها في ph.party_ledger)، من غير حركة خزنة؛
--   حركة الخزنة (ph.money_moves) يوم الصرف على نفس المستند. التعديل والإلغاء قبل الصرف = حركة «adjust» في الحساب (الدفتر مابيتمسحش منه).
-- الرجوع: drop function ph.post_cheque_payment(jsonb), ph.cheque_collect_one(bigint), ph.cheques_due(), ph.cheques_month(jsonb),
--   ph.cheques_day(jsonb), ph.cheque_update(jsonb), ph.cheque_cancel(bigint), ph.cheque_collect(bigint), ph.cheque_banks_list(),
--   ph.cheque_bank_save(jsonb), ph.cheque_bank_delete(smallint); drop table ph.cheques, ph.cheque_banks;
--   delete from ph.menu_rpcs where path like 'rpc/cheque%'; وpay_supplier / collect_customer / cash_accounts_list / supplier_payments
--   من 202612080300 و202612071900 تاني.

-- -----------------------------------------------------------------------------------------------------
-- الجداول
-- -----------------------------------------------------------------------------------------------------
create table ph.cheque_banks (
  id     smallint generated always as identity primary key,
  name   text not null unique check (char_length(btrim(name)) between 2 and 60),
  active boolean not null default true
);
comment on table ph.cheque_banks is '«اختيار البنك المسحوب عليه الشيك» (فارما فلاي IncomingChecksBanks): بنوك شيكات العملاء';
alter table ph.cheque_banks enable row level security;
create policy managers_read on ph.cheque_banks for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.cheque_banks to authenticated;

create table ph.cheques (
  id           bigint generated always as identity primary key,
  no           text unique,
  direction    text not null check (direction in ('out', 'in')),        -- out = لمورد، in = من عميل
  party_id     bigint not null,                                         -- المورد (out) أو العميل (in)
  amount       numeric(12, 2) not null check (amount > 0),
  due_date     date not null,
  cheque_no    text not null check (char_length(btrim(cheque_no)) between 1 and 30),
  bank_id      smallint references ph.cheque_banks (id),                -- البنك المسحوب عليه شيك العميل
  account_id   smallint not null references ph.cash_accounts (id),      -- حسابنا: بيتصرف منه / بيتودع فيه
  payment_id   bigint not null references ph.payments (id),
  status       text not null default 'pending' check (status in ('pending', 'collected', 'cancelled')),
  collected_at timestamptz,
  cancelled_at timestamptz,
  note         text check (char_length(note) <= 300),
  at           timestamptz not null default now(),
  by_user      uuid default auth.uid(),
  check ((direction = 'in') = (bank_id is not null))
);
create index cheques_due on ph.cheques (due_date);
create index cheques_pending on ph.cheques (due_date) where status = 'pending';
comment on table ph.cheques is 'الشيكات (فارما فلاي Checks): المستند في ph.payments، والخزنة بتتحرك يوم الصرف';
alter table ph.cheques enable row level security;
create policy managers_read on ph.cheques for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.cheques to authenticated;

-- اسم المستفيد: المورد للشيك الصادر، والعميل للوارد
create function ph.cheque_party(p_dir text, p_id bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_dir = 'out' then (select s.name from ph.suppliers s where s.id = p_id)
              else (select c.name from ph.customers c where c.id = p_id) end
$$;
revoke all on function ph.cheque_party(text, bigint) from public, anon, authenticated;

create function ph.cheque_json(c ph.cheques) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'no', c.no, 'cheque_no', c.cheque_no, 'direction', c.direction, 'party_id', c.party_id,
    'party', ph.cheque_party(c.direction, c.party_id), 'amount', c.amount, 'due', c.due_date, 'bank_id', c.bank_id,
    'bank', (select b.name from ph.cheque_banks b where b.id = c.bank_id), 'account_id', c.account_id,
    'account', (select a.name from ph.cash_accounts a where a.id = c.account_id), 'status', c.status,
    'collected_at', c.collected_at, 'cancelled_at', c.cancelled_at, 'note', c.note, 'at', c.at,
    'pay_no', (select p.no from ph.payments p where p.id = c.payment_id),
    'by', (select st.name from ph.staff st where st.user_id = c.by_user))
$$;
revoke all on function ph.cheque_json(ph.cheques) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- كتابة الشيك: من «تصفية مشتريات» (صادر) أو «تصفية مبيعات أجلة» (وارد)، مش نداء مباشر
-- {"kind": "to_supplier"|"from_customer", "party_id", "amount", "account_id", "receipt_no", "note", "client_uuid",
--  "cheque": {"no": "000123", "due": "2026-12-31", "bank_id": 2}}
-- -----------------------------------------------------------------------------------------------------
create function ph.post_cheque_payment(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind   text := p ->> 'kind';
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2);
  c        jsonb := coalesce(p -> 'cheque', '{}'::jsonb);
  v_no     text := btrim(coalesce(c ->> 'no', ''));
  v_extra  text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  v_due    date;
  v_bank   ph.cheque_banks;
  v_acc    ph.cash_accounts;
  v_pay    ph.payments;
  v_chq    ph.cheques;
  v_note   text;
begin
  if v_kind not in ('from_customer', 'to_supplier') then raise exception 'نوع الدفع مش معروف: %', v_kind; end if;
  perform ph.require_role(array['owner', 'manager']);
  if (p ->> 'client_uuid') is not null then
    select * into v_pay from ph.payments where client_uuid = (p ->> 'client_uuid')::uuid;
    if found then return jsonb_build_object('payment_id', v_pay.id, 'no', v_pay.no, 'repeat', true); end if;
  end if;
  if v_amount <= 0 then raise exception 'قيمة الشيك لازم تكون أكبر من صفر'; end if;
  if v_no = '' then raise exception 'ادخل رقم الشيك'; end if;
  if char_length(v_no) > 30 then raise exception 'رقم الشيك طويل: 30 حرف بالكتير'; end if;
  begin
    v_due := nullif(c ->> 'due', '')::date;
  exception when others then
    v_due := null;
  end;
  if v_due is null then raise exception 'ادخل تاريخ استحقاق الشيك'; end if;
  if v_due < ph.business_day() - 3650 or v_due > ph.business_day() + 3650 then raise exception 'تاريخ استحقاق الشيك مش مظبوط'; end if;
  select * into v_acc from ph.cash_accounts where id = nullif(p ->> 'account_id', '')::smallint and active;
  if not found then raise exception 'اختار الحساب البنكي'; end if;
  if v_acc.tab is distinct from 'bank' then raise exception 'الشيك بيتصرف من البنك: اختار حساب من «البنوك»'; end if;
  if v_kind = 'from_customer' then
    select * into v_bank from ph.cheque_banks where id = nullif(c ->> 'bank_id', '')::smallint and active;
    if not found then raise exception 'اختار البنك المسحوب عليه الشيك'; end if;
    if exists (select 1 from ph.cheques x where x.direction = 'in' and x.bank_id = v_bank.id and x.cheque_no = v_no and x.status <> 'cancelled') then
      raise exception 'الشيك رقم % على «%» متسجل قبل كده', v_no, v_bank.name;
    end if;
  elsif exists (select 1 from ph.cheques x where x.direction = 'out' and x.account_id = v_acc.id and x.cheque_no = v_no and x.status <> 'cancelled') then
    raise exception 'الشيك رقم % من «%» متسجل قبل كده', v_no, v_acc.name;
  end if;
  -- البيان زي فارما فلاي: «شيك مسحوب على … بتاريخ …»
  v_note := 'شيك رقم ' || v_no || ' مسحوب على ' || coalesce(v_bank.name, v_acc.name) || ' بتاريخ ' || to_char(v_due, 'DD/MM/YYYY');
  insert into ph.payments (no, kind, party_id, amount, account_id, receipt_no, note, client_uuid)
  values (ph.next_doc_no(case when v_kind = 'from_customer' then 'RC' else 'PY' end, v_acc.branch_id), v_kind, (p ->> 'party_id')::bigint,
          v_amount, v_acc.id, nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''), left(concat_ws(' · ', v_note, v_extra), 300),
          nullif(p ->> 'client_uuid', '')::uuid)
  returning * into v_pay;
  insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
  values (case when v_kind = 'from_customer' then 'customer' else 'supplier' end, v_pay.party_id, -v_amount, 'payment', v_pay.id, v_note);
  insert into ph.cheques (no, direction, party_id, amount, due_date, cheque_no, bank_id, account_id, payment_id, note)
  values (ph.next_doc_no('CQ', v_acc.branch_id), case when v_kind = 'from_customer' then 'in' else 'out' end, v_pay.party_id, v_amount, v_due,
          v_no, v_bank.id, v_acc.id, v_pay.id, left(v_extra, 300))
  returning * into v_chq;
  return jsonb_build_object('payment_id', v_pay.id, 'no', v_pay.no, 'repeat', false, 'cheque', v_chq.no, 'cheque_id', v_chq.id);
end $$;
revoke all on function ph.post_cheque_payment(jsonb) from public, anon, authenticated;

-- الصرف: حركة الخزنة على مستند الدفع (الصادر بيخصم من البنك، والوارد بيتضاف له). true = اتصرف دلوقتي
create function ph.cheque_collect_one(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c ph.cheques;
begin
  select * into c from ph.cheques where id = p_id and status = 'pending' for update;
  if not found then return false; end if;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
  values (c.account_id, case when c.direction = 'in' then c.amount else -c.amount end, 'payment', c.payment_id, left('صرف شيك رقم ' || c.cheque_no, 120));
  update ph.cheques set status = 'collected', collected_at = now() where id = p_id;
  return true;
end $$;
revoke all on function ph.cheque_collect_one(bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- وهو بيفتح (زي فارما فلاي): اللي ميعاده جه بيتصرف، ويتكتب في «قائمة المهام»، ويرجع للتنبيه. ومعاه اللي ميعاده بعد يوم لـ 3 أيام
-- -----------------------------------------------------------------------------------------------------
create function ph.cheques_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r       record;
  v_today date := ph.business_day();
  v_rows  jsonb := '[]'::jsonb;
  v_text  text;
begin
  if not ph.has_role(array['owner', 'manager']) then return jsonb_build_object('due', '[]'::jsonb, 'soon', '[]'::jsonb); end if;
  for r in select c.id, c.direction, c.party_id, c.amount, c.due_date, c.cheque_no from ph.cheques c
            where c.status = 'pending' and c.due_date <= v_today order by c.due_date, c.id
  loop
    continue when not ph.cheque_collect_one(r.id);
    v_text := case when r.direction = 'out' then 'يوجد شيك لصالح: ' else 'يوجد شيك من: ' end || coalesce(ph.cheque_party(r.direction, r.party_id), '') ||
              ' قيمة الشيك: ' || to_char(r.amount, 'FM999,999,990.00') || ' بتاريخ: ' || to_char(r.due_date, 'DD/MM/YYYY');
    insert into ph.tasks (body) values (left(v_text, 500));
    v_rows := v_rows || jsonb_build_object('id', r.id, 'cheque_no', r.cheque_no, 'direction', r.direction, 'party', ph.cheque_party(r.direction, r.party_id),
                                           'amount', r.amount, 'due', r.due_date, 'text', v_text);
  end loop;
  return jsonb_build_object('due', v_rows,
    'soon', coalesce((select jsonb_agg(ph.cheque_json(c) order by c.due_date, c.id) from ph.cheques c
                      where c.status = 'pending' and c.due_date between v_today + 1 and v_today + 3), '[]'::jsonb));
end $$;
comment on function ph.cheques_due() is 'وقت الفتح: الشيكات اللي ميعادها جه بتتصرف وتتكتب في قائمة المهام (زي فارما فلاي)، واللي بعد يوم لـ 3 أيام للتنبيه';
revoke all on function ph.cheques_due() from public, anon;
grant execute on function ph.cheques_due() to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- «نتيجة الشيكات الشهرية»: مجموع كل يوم بالاستحقاق (زي فارما فلاي: sum(amount) group by duedate)، من غير الملغي
-- -----------------------------------------------------------------------------------------------------
create function ph.cheques_month(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_y   integer := coalesce(nullif(p ->> 'y', '')::integer, extract(year from ph.business_day())::integer);
  v_m   integer := coalesce(nullif(p ->> 'm', '')::integer, extract(month from ph.business_day())::integer);
  v_from date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_m not between 1 and 12 or v_y not between 2000 and 2100 then raise exception 'الشهر مش مظبوط'; end if;
  v_from := make_date(v_y, v_m, 1);
  return (
    select jsonb_build_object(
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.due_date, 'total', d.total, 'n', d.n, 'out', d.out_n, 'in', d.in_n,
                                                            'pending', d.pend) order by d.due_date)
                        from (select c.due_date, sum(c.amount) as total, count(*) as n, count(*) filter (where c.direction = 'out') as out_n,
                                     count(*) filter (where c.direction = 'in') as in_n, count(*) filter (where c.status = 'pending') as pend
                                from ph.cheques c
                               where c.status <> 'cancelled' and c.due_date >= v_from and c.due_date < (v_from + interval '1 month')::date
                               group by c.due_date) d), '[]'::jsonb),
      'total', coalesce(sum(c.amount), 0), 'n', count(*),
      'out', coalesce(sum(c.amount) filter (where c.direction = 'out'), 0), 'in', coalesce(sum(c.amount) filter (where c.direction = 'in'), 0))
    from ph.cheques c
    where c.status <> 'cancelled' and c.due_date >= v_from and c.due_date < (v_from + interval '1 month')::date);
end $$;
revoke all on function ph.cheques_month(jsonb) from public, anon;
grant execute on function ph.cheques_month(jsonb) to authenticated;

-- «الشيكات» (ChecksPerDay): شيكات يوم، الملغي كمان (عشان يبان)
create function ph.cheques_day(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_day date;
begin
  perform ph.require_role(array['owner', 'manager']);
  begin
    v_day := (p ->> 'day')::date;
  exception when others then
    v_day := null;
  end;
  if v_day is null then raise exception 'اختار اليوم'; end if;
  return jsonb_build_object('day', v_day,
    'rows', coalesce((select jsonb_agg(ph.cheque_json(c) order by c.status = 'cancelled', c.direction desc, c.id) from ph.cheques c where c.due_date = v_day), '[]'::jsonb));
end $$;
revoke all on function ph.cheques_day(jsonb) from public, anon;
grant execute on function ph.cheques_day(jsonb) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- «تعديل بيانات الشيك» (CheckData): القيمة والاستحقاق والرقم والمستفيد (والبنك والبيان)
-- {"id": 5, "amount": 1500, "due": "2026-12-31", "cheque_no": "123", "party_id": 7, "bank_id": 2, "note": "…"}
-- قبل الصرف: فرق القيمة أو تغيير المستفيد بيتسجل في كشف الحساب (adjust). بعد الصرف: الرقم والاستحقاق والبيان بس.
-- -----------------------------------------------------------------------------------------------------
create function ph.cheque_update(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c        ph.cheques;
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, -1), 2);
  v_no     text := btrim(coalesce(p ->> 'cheque_no', ''));
  v_party  bigint := nullif(p ->> 'party_id', '')::bigint;
  v_bank   smallint := nullif(p ->> 'bank_id', '')::smallint;
  v_ptype  text;
  v_due    date;
  v_name   text;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.cheques where id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'الشيك ده مش موجود'; end if;
  if c.status = 'cancelled' then raise exception 'الشيك ده اتلغى: مايتعدّلش'; end if;
  v_ptype := case when c.direction = 'out' then 'supplier' else 'customer' end;
  if v_amount <= 0 then raise exception 'قيمة الشيك لازم تكون أكبر من صفر'; end if;
  if v_no = '' then raise exception 'ادخل رقم الشيك'; end if;
  if char_length(v_no) > 30 then raise exception 'رقم الشيك طويل: 30 حرف بالكتير'; end if;
  begin
    v_due := (p ->> 'due')::date;
  exception when others then
    v_due := null;
  end;
  if v_due is null then raise exception 'ادخل تاريخ استحقاق الشيك'; end if;
  v_party := coalesce(v_party, c.party_id);
  if v_ptype = 'supplier' and not exists (select 1 from ph.suppliers where id = v_party) then raise exception 'اختار المورد'; end if;
  if v_ptype = 'customer' and not exists (select 1 from ph.customers where id = v_party) then raise exception 'اختار العميل'; end if;
  if c.direction = 'in' then
    v_bank := coalesce(v_bank, c.bank_id);
    if not exists (select 1 from ph.cheque_banks where id = v_bank) then raise exception 'اختار البنك المسحوب عليه الشيك'; end if;
  else
    v_bank := null;
  end if;
  if c.status = 'collected' and (v_amount <> c.amount or v_party <> c.party_id) then
    raise exception 'الشيك ده اتصرف: القيمة والمستفيد مايتغيروش';
  end if;
  if v_party <> c.party_id then
    v_name := ph.cheque_party(c.direction, v_party);
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
    values (v_ptype, c.party_id, c.amount, 'adjust', c.id, left('الشيك رقم ' || v_no || ' اتنقل لـ ' || coalesce(v_name, ''), 300)),
           (v_ptype, v_party, -v_amount, 'adjust', c.id, left('شيك رقم ' || v_no || ' (اتنقل من ' || coalesce(ph.cheque_party(c.direction, c.party_id), '') || ')', 300));
  elsif v_amount <> c.amount then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
    values (v_ptype, c.party_id, -(v_amount - c.amount), 'adjust', c.id,
            'تعديل قيمة الشيك رقم ' || v_no || ' من ' || to_char(c.amount, 'FM999,999,990.00') || ' لـ ' || to_char(v_amount, 'FM999,999,990.00'));
  end if;
  update ph.cheques set amount = v_amount, due_date = v_due, cheque_no = v_no, party_id = v_party, bank_id = v_bank,
         note = left(nullif(btrim(coalesce(p ->> 'note', '')), ''), 300)
   where id = c.id returning * into c;
  return ph.cheque_json(c);
end $$;
revoke all on function ph.cheque_update(jsonb) from public, anon;
grant execute on function ph.cheque_update(jsonb) to authenticated;

-- «الغاء الشيك» (اترفض / اترجع): قبل الصرف بس، والمديونية بترجع في كشف الحساب
create function ph.cheque_cancel(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c ph.cheques;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.cheques where id = p_id for update;
  if not found then raise exception 'الشيك ده مش موجود'; end if;
  if c.status = 'cancelled' then raise exception 'الشيك ده اتلغى قبل كده'; end if;
  if c.status = 'collected' then raise exception 'الشيك ده اتصرف يوم %: مايتلغيش', to_char(c.collected_at at time zone 'Africa/Cairo', 'DD/MM/YYYY'); end if;
  insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
  values (case when c.direction = 'out' then 'supplier' else 'customer' end, c.party_id, c.amount, 'adjust', c.id, 'الغاء الشيك رقم ' || c.cheque_no);
  update ph.cheques set status = 'cancelled', cancelled_at = now() where id = c.id returning * into c;
  return ph.cheque_json(c);
end $$;
revoke all on function ph.cheque_cancel(bigint) from public, anon;
grant execute on function ph.cheque_cancel(bigint) to authenticated;

-- «اتصرف» بإيدك (قبل ميعاده أو بعده)
create function ph.cheque_collect(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c ph.cheques;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.cheques where id = p_id;
  if not found then raise exception 'الشيك ده مش موجود'; end if;
  if c.status = 'cancelled' then raise exception 'الشيك ده اتلغى'; end if;
  if not ph.cheque_collect_one(p_id) then raise exception 'الشيك ده اتصرف قبل كده'; end if;
  select * into c from ph.cheques where id = p_id;
  return ph.cheque_json(c);
end $$;
revoke all on function ph.cheque_collect(bigint) from public, anon;
grant execute on function ph.cheque_collect(bigint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- «اختيار البنك المسحوب عليه الشيك»: اضافة («ادخل اسم البنك») / تعديل («قم بادخال الاسم المعدل للحساب») / حذف («هل تريد حذف البنك:»)
-- -----------------------------------------------------------------------------------------------------
create function ph.cheque_banks_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name,
                                                       'n', (select count(*) from ph.cheques c where c.bank_id = b.id)) order by b.name)
                     from ph.cheque_banks b where b.active), '[]'::jsonb);
end $$;
revoke all on function ph.cheque_banks_list() from public, anon;
grant execute on function ph.cheque_banks_list() to authenticated;

create function ph.cheque_bank_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   smallint := nullif(p ->> 'id', '')::smallint;
  v_name text := regexp_replace(btrim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g');
  b      ph.cheque_banks;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'ادخل اسم البنك (من 2 لـ 60 حرف)'; end if;
  select * into b from ph.cheque_banks where lower(name) = lower(v_name) and id is distinct from v_id;
  if found then
    if b.active then raise exception 'البنك ده موجود قبل كده'; end if;
    if v_id is null then
      update ph.cheque_banks set active = true, name = v_name where id = b.id returning * into b;   -- كان اتحذف: يرجع
      return jsonb_build_object('id', b.id, 'name', b.name);
    end if;
    raise exception 'فيه بنك اتحذف بنفس الاسم';
  end if;
  if v_id is null then
    insert into ph.cheque_banks (name) values (v_name) returning * into b;
  else
    update ph.cheque_banks set name = v_name where id = v_id returning * into b;
    if not found then raise exception 'البنك ده مش موجود'; end if;
  end if;
  return jsonb_build_object('id', b.id, 'name', b.name);
end $$;
revoke all on function ph.cheque_bank_save(jsonb) from public, anon;
grant execute on function ph.cheque_bank_save(jsonb) to authenticated;

-- البنك اللي عليه شيكات بيستخبى بس (الشيكات تفضل باسمه)
create function ph.cheque_bank_delete(p_id smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.cheque_banks where id = p_id and active) then raise exception 'البنك ده مش موجود'; end if;
  if exists (select 1 from ph.cheques where bank_id = p_id) then
    update ph.cheque_banks set active = false where id = p_id;
    return jsonb_build_object('hidden', true);
  end if;
  delete from ph.cheque_banks where id = p_id;
  return jsonb_build_object('hidden', false);
end $$;
revoke all on function ph.cheque_bank_delete(smallint) from public, anon;
grant execute on function ph.cheque_bank_delete(smallint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- التصفيتين: «المدفوع» بشيك لو {"cheque": {...}} (التاني زي ما هو)
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.pay_supplier(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sup    integer := (p ->> 'supplier_id')::integer;
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2);
  v_disc   numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_settle jsonb := coalesce(p -> 'settle', '[]'::jsonb);
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  v_chq    boolean := jsonb_typeof(p -> 'cheque') = 'object';
  v_value  numeric;
  v_docs   integer;
  v_bad    integer;
  v_pay    jsonb;
  st       ph.settlements;
  v_n      integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into st from ph.settlements where client_uuid = v_uuid;
    if found then
      return jsonb_build_object('no', coalesce((select no from ph.payments where id = st.payment_id), st.no), 'repeat', true, 'settled', st.docs,
        'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = v_sup), 0));
    end if;
    if exists (select 1 from ph.payments where client_uuid = v_uuid) then
      return jsonb_build_object('no', (select no from ph.payments where client_uuid = v_uuid), 'repeat', true, 'settled', 0,
        'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = v_sup), 0));
    end if;
  end if;
  if not exists (select 1 from ph.suppliers where id = v_sup) then raise exception 'اختار المورد'; end if;
  if v_amount < 0 or v_disc < 0 then raise exception 'المدفوع والخصم مايبقوش بالسالب'; end if;
  if v_chq and v_amount = 0 then raise exception 'اكتب قيمة الشيك في «المدفوع»'; end if;
  if v_amount = 0 and v_disc = 0 and jsonb_array_length(v_settle) = 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  if v_amount > 0 and not exists (select 1 from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active) then
    raise exception 'اختار الحساب اللي هيتدفع منه';
  end if;
  select coalesce(sum(case when x.doc_type = 'purchase' then coalesce(i.total, 0) - coalesce(i.paid_amount, 0) else -coalesce(r.total, 0) end), 0),
         count(*) filter (where i.id is not null or r.id is not null), count(*) filter (where i.id is null and r.id is null)
  into v_value, v_docs, v_bad
  from jsonb_to_recordset(v_settle) as x(doc_type text, doc_id bigint)
  left join ph.purchase_invoices i on x.doc_type = 'purchase' and i.id = x.doc_id and i.supplier_id = v_sup and i.status = 'posted'
  left join ph.purchase_returns r on x.doc_type = 'purchase_return' and r.id = x.doc_id and r.supplier_id = v_sup and r.status = 'posted';
  if v_bad > 0 then raise exception 'فاتورة مش بتاعة المورد ده'; end if;

  if v_amount > 0 then
    v_pay := case when v_chq then
               ph.post_cheque_payment(jsonb_build_object('kind', 'to_supplier', 'party_id', v_sup, 'amount', v_amount, 'account_id', (p ->> 'account_id')::smallint,
                                                         'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''), 'note', v_note,
                                                         'client_uuid', v_uuid, 'cheque', p -> 'cheque'))
             else
               ph.post_payment(jsonb_build_object('kind', 'to_supplier', 'party_id', v_sup, 'amount', v_amount,
                                                  'account_id', (p ->> 'account_id')::smallint, 'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''),
                                                  'note', v_note, 'client_uuid', v_uuid))
             end;
  end if;
  insert into ph.settlements (no, party_type, party_id, value, discount, paid, payment_id, docs, note, client_uuid)
  values (ph.next_doc_no('ST', (select id from ph.branches order by id limit 1)), 'supplier', v_sup, v_value, v_disc, v_amount,
          (v_pay ->> 'payment_id')::bigint, v_docs, left(v_note, 300), v_uuid)
  returning * into st;
  if v_disc > 0 then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
    values ('supplier', v_sup, -v_disc, 'adjust', st.id, 'خصم تصفية ' || st.no);
  end if;
  insert into ph.settled_purchases (doc_type, doc_id)
  select distinct x.doc_type, x.doc_id from jsonb_to_recordset(v_settle) as x(doc_type text, doc_id bigint)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return jsonb_build_object('no', coalesce(v_pay ->> 'no', st.no), 'repeat', false, 'settled', v_n, 'settlement', st.no, 'payment_id', (v_pay ->> 'payment_id')::bigint,
    'cheque', v_pay ->> 'cheque',
    'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = v_sup), 0));
end $$;

create or replace function ph.collect_customer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cust   bigint := (p ->> 'customer_id')::bigint;
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2);
  v_disc   numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_settle jsonb := coalesce(p -> 'settle', '[]'::jsonb);
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  v_chq    boolean := jsonb_typeof(p -> 'cheque') = 'object';
  v_value  numeric;
  v_docs   integer;
  v_bad    integer;
  v_pay    jsonb;
  st       ph.settlements;
  v_n      integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is not null then
    select * into st from ph.settlements where client_uuid = v_uuid;
    if found then
      return jsonb_build_object('no', coalesce((select no from ph.payments where id = st.payment_id), st.no), 'repeat', true, 'settled', st.docs,
        'balance', coalesce((select balance from ph.party_balances where party_type = 'customer' and party_id = v_cust), 0));
    end if;
  end if;
  if not exists (select 1 from ph.customers where id = v_cust) then raise exception 'اختار العميل'; end if;
  if v_amount < 0 or v_disc < 0 then raise exception 'المدفوع والخصم مايبقوش بالسالب'; end if;
  if v_disc > 0 and not ph.has_role(array['owner', 'manager']) then raise exception 'الخصم للمالك والمدير بس'; end if;
  if v_chq and not ph.has_role(array['owner', 'manager']) then raise exception 'استلام الشيكات للمالك والمدير بس'; end if;
  if v_chq and v_amount = 0 then raise exception 'اكتب قيمة الشيك في «المدفوع»'; end if;
  if v_amount = 0 and v_disc = 0 and jsonb_array_length(v_settle) = 0 then raise exception 'اكتب المدفوع أو اختار الفواتير'; end if;
  if v_amount > 0 and not exists (select 1 from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active) then
    raise exception 'اختار الحساب اللي هيتضاف له';
  end if;
  select coalesce(sum(case when x.doc_type = 'sale' then s.on_credit when r.refund = 'credit' then -r.total else 0 end), 0),
         count(*) filter (where s.id is not null or r.id is not null), count(*) filter (where s.id is null and r.id is null)
  into v_value, v_docs, v_bad
  from jsonb_to_recordset(v_settle) as x(doc_type text, doc_id bigint)
  left join ph.sales s on x.doc_type = 'sale' and s.id = x.doc_id and s.customer_id = v_cust and s.status = 'posted'
  left join ph.sale_returns r on x.doc_type = 'sale_return' and r.id = x.doc_id and r.customer_id = v_cust;
  if v_bad > 0 then raise exception 'فاتورة مش بتاعة العميل ده'; end if;

  if v_amount > 0 then
    v_pay := case when v_chq then
               ph.post_cheque_payment(jsonb_build_object('kind', 'from_customer', 'party_id', v_cust, 'amount', v_amount, 'account_id', (p ->> 'account_id')::smallint,
                                                         'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''), 'note', v_note,
                                                         'client_uuid', v_uuid, 'cheque', p -> 'cheque'))
             else
               ph.post_payment(jsonb_build_object('kind', 'from_customer', 'party_id', v_cust, 'amount', v_amount,
                                                  'account_id', (p ->> 'account_id')::smallint, 'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''),
                                                  'note', v_note, 'client_uuid', v_uuid))
             end;
  end if;
  insert into ph.settlements (no, party_type, party_id, value, discount, paid, payment_id, docs, note, client_uuid)
  values (ph.next_doc_no('ST', (select id from ph.branches order by id limit 1)), 'customer', v_cust, v_value, v_disc, v_amount,
          (v_pay ->> 'payment_id')::bigint, v_docs, left(v_note, 300), v_uuid)
  returning * into st;
  if v_disc > 0 then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
    values ('customer', v_cust, -v_disc, 'adjust', st.id, 'خصم تصفية ' || st.no);
  end if;
  insert into ph.settled_sales (doc_type, doc_id, settlement_id)
  select distinct x.doc_type, x.doc_id, st.id from jsonb_to_recordset(v_settle) as x(doc_type text, doc_id bigint)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return jsonb_build_object('no', coalesce(v_pay ->> 'no', st.no), 'repeat', false, 'settled', v_n, 'settlement', st.no, 'cheque', v_pay ->> 'cheque',
    'balance', coalesce((select balance from ph.party_balances where party_type = 'customer' and party_id = v_cust), 0));
end $$;

-- «حسابات الأموال» وشباك «اختيار الحساب»: «تحت الصرف» جنب كل بنك (الصادر بالسالب والوارد بالموجب)
create or replace function ph.cash_accounts_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_drawer smallint := ph.cash_drawer_id(); v_safe smallint := ph.handover_target();
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'tab', a.tab, 'kind', a.kind, 'active', a.active,
                                                      'balance', coalesce(b.bal, 0), 'n', coalesce(b.n, 0), 'code', a.legacy_id,
                                                      'drawer', a.id = v_drawer, 'safe', a.id = v_safe,
                                                      'cheques', coalesce(q.amt, 0), 'cheques_n', coalesce(q.n, 0))
                                   order by coalesce(a.legacy_id ~ '^\d+$', false) desc, case when a.legacy_id ~ '^\d+$' then a.legacy_id::int end, a.id)
                   from ph.cash_accounts a
                   left join (select account_id, sum(amount) as bal, count(*) as n from ph.money_moves group by 1) b on b.account_id = a.id
                   left join (select account_id, sum(case when direction = 'in' then amount else -amount end) as amt, count(*) as n
                                from ph.cheques where status = 'pending' group by 1) q on q.account_id = a.id
                   where a.listed or coalesce(b.n, 0) > 0), '[]'::jsonb);
end $$;

-- «متابعة المدفوعات لهذا المورد»: الشيك بحالته (الملغي مابيدخلش في المجموع)
create or replace function ph.supplier_payments(p_id integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object(
    'n', (select count(*) from ph.payments p where p.kind = 'to_supplier' and p.party_id = p_id),
    'total', (select coalesce(sum(p.amount), 0) from ph.payments p
               where p.kind = 'to_supplier' and p.party_id = p_id
                 and not exists (select 1 from ph.cheques c where c.payment_id = p.id and c.status = 'cancelled')),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
      select p.at, p.amount, p.no, p.receipt_no, a.name as account,
             concat_ws(' · ', p.note, case c.status when 'pending' then 'لسه ماتصرفش' when 'cancelled' then 'الشيك اتلغى' end) as note
      from ph.payments p left join ph.cash_accounts a on a.id = p.account_id
      left join ph.cheques c on c.payment_id = p.id
      where p.kind = 'to_supplier' and p.party_id = p_id order by p.at desc limit 500) x), '[]'::jsonb));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- القوايم: «نتيجة الشيكات» (checks)، والبنوك كمان من شاشتين التصفية
-- -----------------------------------------------------------------------------------------------------
insert into ph.menu_rpcs (path, keys) values
  ('rpc/cheques_month', '{checks}'), ('rpc/cheques_day', '{checks}'), ('rpc/cheque_update', '{checks}'),
  ('rpc/cheque_cancel', '{checks}'), ('rpc/cheque_collect', '{checks}'),
  ('rpc/cheque_banks_list', '{checks,collect,paysupplier,suppliers}'), ('rpc/cheque_bank_save', '{checks,collect,paysupplier,suppliers}'),
  ('rpc/cheque_bank_delete', '{checks,collect,paysupplier,suppliers}');
