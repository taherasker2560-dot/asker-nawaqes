-- 202612080100_agza_cash_screens — أجزا المرحلة 4 (2026-12-08): قايمة «معاملات النقدية» و«حساب المكسب والخسارة» زي فارما فلاي.
-- اللي اتشاف من داتا فارما فلاي (نسخة القراية):
--   * الدرج = الخزنة اللي بيدخلها بيع الكاش، ورصيده = الوردية اللي شغالة. «تسليم خزينة النقدية» بيطلّع المتوقع كله من الدرج (عملية 5)
--     ويدخّل اللي اتعد الخزينة الرئيسية (عملية 6)، والفرق (عملية 7) مالوش خزنة: الدرج بيرجع صفر (أو «المبلغ الذى سيبقى بالخزينة»).
--     الوردية (Shifts): بدايتها ونهايتها والمتوقع (Cash) والعد الفعلي (Counted) والمستخدم والماكينة؛ حركات التسليم وقتها = نهاية الوردية.
--   * «تعديل القيمة» في المتابعة = حركة تصحيح على الخزنة اللي استلمت (عملية 8).
--   * «سحب من صاحب المنشأة» (عملية 51) و«تمويل من صاحب المنشأة» (عملية 50) فلوس رايحة جاية مع صاحب الصيدلية: مش مصروف ولا إيراد،
--     والمكسب والخسارة بيعرضها في لينك لوحدها. البنود (CashAccountsOthers): DebitCredit −1 = مدفوعات، +1 = مقبوضات.
--   * الخزن في تبويبتين: النقدية (Type 0) والبنوك (Type 1).
--   * المكسب والخسارة: المبيعات بالنوع (نقدية / توصيل طلبات / أجلة) بعد المرتجع، المشتريات بوقت إدخالها (ztime) مسددة وغير مسددة،
--     المخزون أول وآخر الفترة، المصروفات بالبند، الإيرادات، والدخل = صافي المبيعات − المشتريات + فرق المخزون − المصروفات + الإيرادات.
--     قيمة المخزون على قانون التكلفة (آخر شرا)، والاختيار التاني متوسط تكلفة التشغيلات.
-- الدوال كلها للمالك والمدير، إلا التسليم (أي حد بيبيع) وتحصيل العميل (post_payment زي ما هي).
-- الرجوع: drop function ph.cash_drawer_id(), ph.handover_target(), ph.handover_info(), ph.cash_handover(jsonb), ph.shift_list(jsonb),
--   ph.shift_detail(bigint), ph.fix_shift_count(jsonb), ph.cash_accounts_list(), ph.save_cash_account(jsonb), ph.account_moves(jsonb),
--   ph.cash_categories_list(), ph.save_cash_category(jsonb), ph.category_moves(jsonb), ph.save_misc_payment(jsonb),
--   ph.save_misc_receipt(jsonb), ph.supplier_unsettled(integer), ph.pay_supplier(jsonb), ph.stock_value_at(timestamptz, text),
--   ph.report_pnl(jsonb); drop view ph.v_cash_moves_one; drop table ph.cash_others, ph.purchase_entry_times, stage.shifts؛ والأعمدة المضافة تحت، والدوال اللي
--   اتعرّفت تاني (import_cash_history، post_cash_transfer، report_money، v_cash_moves) من تعريفاتها اللي قبل كده.

-- -----------------------------------------------------------------------------------------------------
-- الجداول
-- -----------------------------------------------------------------------------------------------------
alter table ph.cash_accounts add column tab text not null default 'cash' check (tab in ('cash', 'bank'));
update ph.cash_accounts set tab = 'bank' where kind in ('bank', 'wallet');
comment on column ph.cash_accounts.tab is 'تبويبة الخزنة في شاشات فارما فلاي: cash = «النقدية»، bank = «البنوك» (CashAccounts.Type)';

alter table ph.expense_categories
  add column kind      text not null default 'out' check (kind in ('out', 'in')),
  add column active    boolean not null default true,
  add column legacy_id text unique;
comment on column ph.expense_categories.kind is 'out = «حساب دائن (مدفوعات)» (مصروف)، in = «حساب مدين (مقبوضات)» (إيراد)';

alter table ph.expenses add column client_uuid uuid unique;

alter table ph.shifts alter column opened_by drop not null;
alter table ph.shifts
  add column closed_by     uuid,
  add column expected_cash numeric(14, 2),
  add column left_cash     numeric(12, 2) not null default 0 check (left_cash >= 0),
  add column to_account    smallint references ph.cash_accounts (id),
  add column user_name     text check (char_length(user_name) <= 60),
  add column machine       text check (char_length(machine) <= 40),
  add column close_uuid    uuid unique,
  add column legacy_id     bigint unique;
create index shifts_by_drawer on ph.shifts (account_id, id desc);
create index shifts_closed_at on ph.shifts (closed_at);
comment on column ph.shifts.expected_cash is 'المبلغ المتوقع في الدرج ساعة التسليم (رصيد الدرج)';
comment on column ph.shifts.left_cash is '«المبلغ الذى سيبقى بالخزينة»: فكّة فضلت في الدرج للوردية اللي بعدها';

alter table ph.settings add column handover_account smallint references ph.cash_accounts (id);
comment on column ph.settings.handover_account is 'الخزنة اللي بتستلم فلوس الدرج في «تسليم خزينة النقدية» (فارما فلاي: الخزينة الرئيسية)';

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other'));

-- «متنوعة»: السحب والتمويل من صاحب المنشأة، والمقبوضات ببند (المصروف ببنده في ph.expenses زي ما هو)
create table ph.cash_others (
  id           bigint generated always as identity primary key,
  no           text unique,
  kind         text not null check (kind in ('owner_out', 'owner_in', 'revenue')),
  category_id  smallint references ph.expense_categories (id),
  amount       numeric(14, 2) not null check (amount > 0),
  account_id   smallint not null references ph.cash_accounts (id),
  note         text check (char_length(note) <= 300),
  at           timestamptz not null default now(),
  business_day date not null default ph.business_day(),
  client_uuid  uuid unique,
  legacy_no    text,
  by_user      uuid default auth.uid(),
  check ((kind = 'revenue') = (category_id is not null))
);
create index on ph.cash_others (at);
create trigger cash_others_locked before update or delete on ph.cash_others for each row execute function ph.forbid_change();
alter table ph.cash_others enable row level security;
create policy managers_read on ph.cash_others for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.cash_others to authenticated;

-- وقت إدخال فاتورة الشرا المنقولة (ztime): المكسب والخسارة بيحسب المشتريات بيه زي فارما فلاي. الجديدة: posted_at
create table ph.purchase_entry_times (
  doc_type   text not null check (doc_type in ('purchase', 'purchase_return')),
  doc_id     bigint not null,
  entered_at timestamptz not null,
  primary key (doc_type, doc_id)
);
alter table ph.purchase_entry_times enable row level security;

alter table stage.cash_accounts add column tab text not null default 'cash';
alter table stage.expense_categories add column kind text not null default 'out';
alter table stage.cash_moves add column memo text, add column user_login text;
alter table stage.purchases add column entered_at timestamp;
create table stage.shifts (
  id         bigint primary key,
  start_at   timestamp not null,
  end_at     timestamp,              -- فاضي = الوردية الشغالة
  expected   numeric,                -- Cash
  counted    numeric,                -- Counted
  user_login text,
  machine    text
);
revoke all on stage.shifts from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الدرج والخزنة اللي بتستلم
-- -----------------------------------------------------------------------------------------------------
create function ph.cash_drawer_id() returns smallint
language sql stable security definer set search_path = '' as $$
  select m.account_id from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id where m.code = 'cash'
$$;

create function ph.handover_target() returns smallint
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.id from ph.settings s join ph.cash_accounts a on a.id = s.handover_account where s.id = 1 and a.active),
    (select a.id from ph.cash_accounts a
     where a.active and a.kind = 'safe' and a.tab = 'cash' and a.id is distinct from ph.cash_drawer_id()
     order by coalesce(a.legacy_id ~ '^\d+$', false) desc, case when a.legacy_id ~ '^\d+$' then a.legacy_id::int end, a.id limit 1))
$$;

-- -----------------------------------------------------------------------------------------------------
-- تاريخ الخزن من فارما فلاي: زي ما كان + تبويبة الخزنة ونوع البند والورديات والسحب والتمويل ووقت إدخال الشرا
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.import_cash_history(p_cutover timestamptz default now()) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run    bigint := (select max(id) from ph.import_runs);
  v_branch smallint;
  v_tz     text;
  v_start  smallint;
  v_drawer smallint;
  v_safe   smallint;
  v_open   bigint;
  v_times  bigint;
  v_out    jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.money_moves) then
    raise exception 'دفتر الخزن فيه حركات: تاريخ الخزن بيتنقل مرة واحدة على دفتر لسه متنقل';
  end if;
  select id into v_branch from ph.branches order by id limit 1;
  select time_zone, day_starts_at into v_tz, v_start from ph.settings where id = 1;

  -- 0) وقت إدخال فواتير الشرا والمرتجع (ztime) للمكسب والخسارة
  insert into ph.purchase_entry_times (doc_type, doc_id, entered_at)
  select 'purchase', i.id, sp.entered_at at time zone v_tz
  from stage.purchases sp join ph.purchase_invoices i on i.legacy_no = sp.legacy_no and i.source = 'pharmafly'
  where not sp.is_return and sp.entered_at is not null
  union all
  select 'purchase_return', x.id, sp.entered_at at time zone v_tz
  from stage.purchases sp join ph.purchase_returns x on x.legacy_no = sp.legacy_no and x.source = 'pharmafly'
  where sp.is_return and sp.entered_at is not null
  on conflict do nothing;
  get diagnostics v_times = row_count;

  if not exists (select 1 from stage.cash_accounts) then return jsonb_build_object('accounts', 0, 'entry_times', v_times); end if;

  -- 1) الخزن بتبويبتها
  insert into ph.cash_accounts (branch_id, name, kind, legacy_id, tab)
  select v_branch,
         case when count(*) over (partition by n.nm) > 1 or exists (select 1 from ph.cash_accounts c where c.name = n.nm)
              then left(n.nm, 50) || ' (' || n.code || ')' else n.nm end,
         n.kind, n.code, case when n.tab = 'bank' then 'bank' else 'cash' end
  from (select code, kind, tab, case when char_length(btrim(name)) >= 2 then left(btrim(name), 60) else 'خزنة ' || code end as nm
        from stage.cash_accounts) n;

  -- 2) البنود بنوعها (مدفوعات / مقبوضات) ورقمها
  insert into ph.expense_categories (name, kind, legacy_id)
  select distinct on (left(btrim(e.name), 60)) left(btrim(e.name), 60), case when e.kind = 'in' then 'in' else 'out' end, e.code
  from stage.expense_categories e
  where char_length(btrim(e.name)) >= 2
    and not exists (select 1 from ph.expense_categories c where c.name = left(btrim(e.name), 60))
  order by left(btrim(e.name), 60), e.code;
  update ph.expense_categories c set kind = case when e.kind = 'in' then 'in' else 'out' end, legacy_id = e.code
  from (select distinct on (left(btrim(name), 60)) left(btrim(name), 60) as nm, kind, code from stage.expense_categories
        where char_length(btrim(name)) >= 2 order by left(btrim(name), 60), code) e
  where c.name = e.nm and c.legacy_id is null
    and not exists (select 1 from ph.expense_categories o where o.legacy_id = e.code);

  -- 3) الدرج (فيه بيع الكاش) والخزنة اللي بتستلم التسليم (عملية 6)
  select a.id into v_drawer from stage.cash_moves m join ph.cash_accounts a on a.legacy_id = m.account_code
  where m.op = 1 group by a.id order by count(*) desc, a.id limit 1;
  select a.id into v_safe from stage.cash_moves m join ph.cash_accounts a on a.legacy_id = m.account_code
  where m.op = 6 group by a.id order by count(*) desc, a.id limit 1;

  -- 4) الورديات: آخر وردية لو مالهاش نهاية = الشغالة، واللي من غير نهاية قبلها اتقفلت ساعة ما بدأت (من غير أرقام)
  if v_drawer is not null and exists (select 1 from stage.shifts) then
    select id into v_open from stage.shifts where end_at is null and id = (select max(id) from stage.shifts);
    insert into ph.shifts (account_id, opened_by, opened_at, opening_cash, closed_at, counted_cash, status,
                           expected_cash, user_name, machine, legacy_id, to_account)
    select v_drawer, null, s.start_at at time zone v_tz, 0,
           case when s.end_at is not null then s.end_at at time zone v_tz when s.id is distinct from v_open then s.start_at at time zone v_tz end,
           case when s.end_at is not null and s.counted >= 0 then round(s.counted, 2) end,
           case when s.end_at is null and s.id = v_open then 'open' else 'closed' end,
           case when s.end_at is not null then round(s.expected, 2) end,
           nullif(left(btrim(s.user_login), 60), ''), nullif(left(btrim(s.machine), 40), ''), s.id,
           case when s.end_at is not null then v_safe end
    from stage.shifts s order by s.id;
  end if;

  create temp table t_cm on commit drop as
  select m.id as cf_id, m.op, round(m.amount, 2) as amount, a.id as account_id,
         (m.at at time zone v_tz) as ts, (m.at - make_interval(hours => v_start))::date as bday,
         case when m.op > 1000 and m.amount < 0 then ec.id end as category_id,
         case when m.op > 1000 and m.amount > 0 and ec.kind = 'in' then ec.id end as revenue_id,
         p.id as payment_id, sh.id as shift_id, nullif(btrim(m.memo), '') as memo
  from stage.cash_moves m
  join ph.cash_accounts a on a.legacy_id = m.account_code
  left join stage.expense_categories se on m.op > 1000 and se.code = (m.op - 1000)::text
  left join ph.expense_categories ec on ec.name = left(btrim(se.name), 60)
  left join ph.payments p on m.op in (4, 9) and p.source = 'pharmafly' and p.legacy_no = 'C' || m.id
  -- فارما فلاي بتكتب دخول الخزنة (6) قبل نهاية الوردية بأجزاء من الثانية، وخروج الدرج (5) بعدها (بعد ما اللي بعدها بدأت):
  -- الحركة تتربط بأقرب نهاية وردية في حدود 3 ثواني
  left join lateral (select x.id from ph.shifts x
                     where m.op in (5, 6) and x.legacy_id is not null and x.expected_cash is not null
                       and x.closed_at between (m.at at time zone v_tz) - interval '3 seconds' and (m.at at time zone v_tz) + interval '3 seconds'
                     order by abs(extract(epoch from x.closed_at - (m.at at time zone v_tz))), x.id limit 1) sh on true
  where round(m.amount, 2) <> 0;

  -- 5) المصروفات: مستند مصروف + حركته (أرقامها مسلسلة لكل سنة زي باقي المستندات)
  create temp table t_ex on commit drop as
  select nextval(pg_get_serial_sequence('ph.expenses', 'id')) as exp_id, c.*,
         'EX-' || extract(year from c.bday)::int || '-' ||
           lpad((row_number() over (partition by extract(year from c.bday) order by c.ts, c.cf_id))::text, 6, '0') as no
  from pg_temp.t_cm c where c.category_id is not null;
  insert into ph.expenses (id, no, category_id, amount, account_id, business_day, at, by_user, legacy_no, note)
  overriding system value
  select exp_id, no, category_id, -amount, account_id, bday, ts, null, 'F' || cf_id, left(memo, 300) from pg_temp.t_ex;
  insert into ph.doc_counters (doc_type, branch_id, year, last_no)
  select 'EX', v_branch, extract(year from bday)::smallint, count(*) from pg_temp.t_ex group by 3
  on conflict (doc_type, branch_id, year) do update set last_no = greatest(ph.doc_counters.last_no, excluded.last_no);

  -- 6) «متنوعة»: تمويل (50) وسحب (51) من صاحب المنشأة، والمقبوضات ببند
  create temp table t_oc on commit drop as
  select nextval(pg_get_serial_sequence('ph.cash_others', 'id')) as oc_id, c.*,
         case when c.revenue_id is not null then 'revenue' when c.op = 50 then 'owner_in' else 'owner_out' end as kind,
         'MC-' || extract(year from c.bday)::int || '-' ||
           lpad((row_number() over (partition by extract(year from c.bday) order by c.ts, c.cf_id))::text, 6, '0') as no
  from pg_temp.t_cm c
  where c.category_id is null and c.payment_id is null
    and (c.revenue_id is not null or (c.op = 50 and c.amount > 0) or (c.op = 51 and c.amount < 0));
  insert into ph.cash_others (id, no, kind, category_id, amount, account_id, note, at, business_day, legacy_no, by_user)
  overriding system value
  select oc_id, no, kind, revenue_id, abs(amount), account_id, left(memo, 300), ts, bday, 'F' || cf_id, null from pg_temp.t_oc;
  insert into ph.doc_counters (doc_type, branch_id, year, last_no)
  select 'MC', v_branch, extract(year from bday)::smallint, count(*) from pg_temp.t_oc group by 3
  on conflict (doc_type, branch_id, year) do update set last_no = greatest(ph.doc_counters.last_no, excluded.last_no);

  -- 7) حركات الخزن
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user)
  select ts, bday, account_id, amount, 'expense', exp_id, null from pg_temp.t_ex;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user)
  select ts, bday, account_id, amount, 'other', oc_id, null from pg_temp.t_oc;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user)
  select ts, bday, account_id, amount, 'payment', payment_id, null from pg_temp.t_cm where category_id is null and payment_id is not null;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, shift_id, by_user, note)
  select ts, bday, account_id, amount, 'shift', shift_id, shift_id, null,
         case when op = 5 then 'تسليم خزينة النقدية: خرج من الدرج' else 'تسليم خزينة النقدية: دخل الخزنة' end || ' · من فارما فلاي'
  from pg_temp.t_cm where category_id is null and payment_id is null and shift_id is not null;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user, note)
  select c.ts, c.bday, c.account_id, c.amount, 'import', c.cf_id, null,
         left(case c.op when 1 then case when c.amount > 0 then 'بيع كاش' else 'مرتجع بيع كاش' end
                 when 2 then 'تحصيل من عميل' when 4 then 'تحصيل من عميل' when 9 then 'دفع لمورد'
                 when 5 then 'تقفيل وردية: خرج من الدرج' when 6 then 'تقفيل وردية: دخل الخزنة'
                 when 8 then 'تصحيح تسليم الوردية' when 50 then 'تمويل من صاحب المنشأة' when 51 then 'الدفع لصاحب المنشأة'
                 when 52 then 'تحويل لخزنة تانية' when 53 then 'تحويل من خزنة تانية'
                 else case when c.op > 1000 then 'مصروف' else 'حركة فارما فلاي (عملية ' || c.op || ')' end
              end || ' · من فارما فلاي' || coalesce(' · ' || c.memo, ''), 120)
  from pg_temp.t_cm c
  where c.category_id is null and c.payment_id is null and c.shift_id is null
    and not exists (select 1 from pg_temp.t_oc o where o.cf_id = c.cf_id);

  -- 7ب) «المبلغ الذى سيبقى» لكل وردية = المتوقع + اللي خرج من الدرج في تسليمها، وفكّة بداية كل وردية = اللي فضل من اللي قبلها
  --     (كده فكّة البداية + حركات الوردية = المتوقع، زي ما فارما فلاي بتحسبه)
  if v_drawer is not null then
    update ph.shifts sh set left_cash = greatest(round(sh.expected_cash + coalesce(d.out_amt, 0), 2), 0)
    from (select m.shift_id, sum(m.amount) as out_amt from ph.money_moves m
          where m.doc_type = 'shift' and m.account_id = v_drawer and m.shift_id is not null group by m.shift_id) d
    where d.shift_id = sh.id and sh.legacy_id is not null and sh.expected_cash is not null;
    update ph.shifts sh set left_cash = greatest(sh.expected_cash, 0)
    where sh.legacy_id is not null and sh.expected_cash is not null
      and not exists (select 1 from ph.money_moves m where m.doc_type = 'shift' and m.account_id = v_drawer and m.shift_id = sh.id);
    update ph.shifts sh set opening_cash = coalesce(p.prev_left, 0)
    from (select id, lag(left_cash) over (order by legacy_id) as prev_left from ph.shifts where legacy_id is not null and account_id = v_drawer) p
    where p.id = sh.id;
  end if;

  -- 8) المطابقة: رصيد كل خزنة = رصيدها في فارما فلاي وقت النسخة
  create temp table t_cdiff on commit drop as
  select a.id as account_id, a.name, round(s.balance, 2) as target, coalesce(m.bal, 0) as history,
         round(s.balance, 2) - coalesce(m.bal, 0) as diff
  from stage.cash_accounts s
  join ph.cash_accounts a on a.legacy_id = s.code
  left join (select account_id, sum(amount) as bal from ph.money_moves group by 1) m on m.account_id = a.id
  where round(s.balance, 2) <> coalesce(m.bal, 0);
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user, note)
  select p_cutover, ph.business_day(p_cutover), account_id, diff, 'import', v_run, null, 'تسوية النقل: الرصيد = رصيد فارما فلاي وقت النسخة'
  from pg_temp.t_cdiff;
  insert into ph.import_issues (run_id, kind, at, party, detail)
  select v_run, 'cash_reconciled', p_cutover, name, jsonb_build_object('diff', diff, 'pharmafly', target, 'history', history)
  from pg_temp.t_cdiff;

  -- 9) الكاش في البيع الجديد يدخل درج فارما فلاي، والتسليم يروح الخزنة اللي كانت بتستلم
  if v_drawer is not null then update ph.payment_methods set account_id = v_drawer where code = 'cash'; end if;
  if v_safe is not null then update ph.settings set handover_account = v_safe where id = 1; end if;

  select jsonb_build_object(
    'accounts', (select count(*) from ph.cash_accounts where legacy_id is not null),
    'moves', (select count(*) from pg_temp.t_cm),
    'expenses', (select count(*) from pg_temp.t_ex),
    'others', (select count(*) from pg_temp.t_oc),
    'payments_linked', (select count(*) from pg_temp.t_cm where category_id is null and payment_id is not null),
    'shifts', (select count(*) from ph.shifts where legacy_id is not null),
    'shift_moves', (select count(*) from pg_temp.t_cm where category_id is null and payment_id is null and shift_id is not null),
    'entry_times', v_times,
    'skipped', (select count(*) from stage.cash_moves) - (select count(*) from pg_temp.t_cm),
    'reconciled', (select count(*) from pg_temp.t_cdiff))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cash', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_cash_history(timestamptz) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- حركة الخزنة: «متنوعة» والتسليم بوصفهم
-- -----------------------------------------------------------------------------------------------------
create or replace view ph.v_cash_moves as
select m.id, m.account_id, a.name as account, m.at, m.business_day, m.doc_type, m.doc_id, m.amount, m.shift_id,
       sum(m.amount) over (partition by m.account_id order by m.at, m.id) as balance_after,
       case m.doc_type
         when 'sale' then (select s.no from ph.sales s where s.id = m.doc_id)
         when 'sale_return' then (select r.no from ph.sale_returns r where r.id = m.doc_id)
         when 'payment' then (select p.no from ph.payments p where p.id = m.doc_id)
         when 'expense' then (select e.no from ph.expenses e where e.id = m.doc_id)
         when 'purchase' then (select i.no from ph.purchase_invoices i where i.id = m.doc_id)
         when 'transfer' then (select t.no from ph.cash_transfers t where t.id = m.doc_id)
         when 'other' then (select o.no from ph.cash_others o where o.id = m.doc_id)
         when 'shift' then 'وردية ' || coalesce((select coalesce(sh.legacy_id, sh.id) from ph.shifts sh where sh.id = m.doc_id)::text, m.doc_id::text)
       end as doc_no,
       case m.doc_type
         when 'sale' then coalesce((select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id), 'بيع')
         when 'sale_return' then 'مرتجع بيع'
         when 'payment' then (select case p.kind when 'from_customer' then 'تحصيل من ' else 'دفع لـ ' end
                                     || coalesce((select c.name from ph.customers c where p.kind <> 'to_supplier' and c.id = p.party_id),
                                                 (select su.name from ph.suppliers su where p.kind = 'to_supplier' and su.id = p.party_id), '')
                              from ph.payments p where p.id = m.doc_id)
         when 'expense' then (select coalesce(ec.name, 'مصروف') || coalesce(' · ' || e.note, '') from ph.expenses e
                                left join ph.expense_categories ec on ec.id = e.category_id where e.id = m.doc_id)
         when 'purchase' then (select 'فاتورة شرا · ' || su.name from ph.purchase_invoices i join ph.suppliers su on su.id = i.supplier_id where i.id = m.doc_id)
         when 'transfer' then (select case when m.amount < 0 then 'تحويل لـ ' || ta.name else 'تحويل من ' || fa.name end || coalesce(' · ' || t.note, '')
                               from ph.cash_transfers t join ph.cash_accounts fa on fa.id = t.from_account join ph.cash_accounts ta on ta.id = t.to_account
                               where t.id = m.doc_id)
         when 'other' then (select case o.kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                   else coalesce(ec.name, 'مقبوضات') end || coalesce(' · ' || o.note, '')
                            from ph.cash_others o left join ph.expense_categories ec on ec.id = o.category_id where o.id = m.doc_id)
         when 'shift' then coalesce(m.note, 'فرق الدرج عند قفل الوردية')
         when 'import' then m.note
       end as description
from ph.money_moves m join ph.cash_accounts a on a.id = m.account_id
where ph.has_role(array['owner', 'manager']);

-- التحويل بين الخزن: رصيد الخزنة = مجموع حركاتها (الفكّة اللي بتفضل في الدرج حركة فيه خلاص، ماتتحسبش مرتين)
create or replace function ph.post_cash_transfer(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_from ph.cash_accounts; v_to ph.cash_accounts; t ph.cash_transfers;
  v_amount numeric := (p ->> 'amount')::numeric;
  v_bal numeric; v_sf bigint; v_st bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if (p ->> 'client_uuid') is not null then
    select * into t from ph.cash_transfers where client_uuid = (p ->> 'client_uuid')::uuid;
    if found then return t.no; end if;
  end if;
  select * into v_from from ph.cash_accounts where id = (p ->> 'from_account')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتحول منه'; end if;
  select * into v_to from ph.cash_accounts where id = (p ->> 'to_account')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتحول له'; end if;
  if v_from.id = v_to.id then raise exception 'التحويل لازم بين حسابين مختلفين'; end if;
  if coalesce(v_amount, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  perform 1 from ph.cash_accounts where id = v_from.id for update;
  select sh.id into v_sf from ph.shifts sh where sh.account_id = v_from.id and sh.status = 'open' order by sh.opened_at desc limit 1;
  select sh.id into v_st from ph.shifts sh where sh.account_id = v_to.id and sh.status = 'open' order by sh.opened_at desc limit 1;
  select coalesce(sum(amount), 0) into v_bal from ph.money_moves where account_id = v_from.id;
  if v_amount > v_bal then raise exception 'في % بس % ج: مايكفيش لتحويل %', v_from.name, v_bal, v_amount; end if;
  insert into ph.cash_transfers (no, from_account, to_account, amount, note, client_uuid)
  values (ph.next_doc_no('CT', v_from.branch_id), v_from.id, v_to.id, v_amount, nullif(btrim(p ->> 'note'), ''), (p ->> 'client_uuid')::uuid)
  returning * into t;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id)
  values (v_from.id, -v_amount, 'transfer', t.id, v_sf), (v_to.id, v_amount, 'transfer', t.id, v_st);
  return t.no;
end $$;
revoke all on function ph.post_cash_transfer(jsonb) from public, anon;
grant execute on function ph.post_cash_transfer(jsonb) to authenticated;

-- «تقرير المصروفات والإيرادات»: نفس الدفتر، والبند للتحويل والتسليم و«متنوعة» والحركات المنقولة بأسمائهم
create or replace function ph.report_money(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r     record;
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into r from ph.report_range(p);
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'head', case m.doc_type when 'sale' then 'مبيعات' when 'sale_return' then 'مرتجع مبيعات' when 'payment' then
                     case y.kind when 'from_customer' then 'استلام من عميل' when 'to_customer' then 'رد فلوس لعميل' else 'سداد مورد' end
                     when 'expense' then coalesce(ec.name, 'مصروف') when 'purchase' then 'مشتريات نقدي'
                     when 'transfer' then 'تحويل نقدية' when 'shift' then 'تسليم خزينة النقدية'
                     when 'other' then case o.kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                         else coalesce(oc.name, 'مقبوضات') end
                     else coalesce(nullif(regexp_replace(coalesce(m.note, ''), ' · .*$', ''), ''), 'خزينة') end,
           'note', coalesce(case when m.doc_type = 'import' then substring(m.note from ' · من فارما فلاي · (.*)$') else m.note end,
                     e.note, y.note, o.note,
                     (select c.name from ph.customers c where y.kind <> 'to_supplier' and c.id = y.party_id),
                     (select u.name from ph.suppliers u where y.kind = 'to_supplier' and u.id = y.party_id)),
           'in', case when m.amount > 0 then m.amount else 0 end, 'out', case when m.amount < 0 then -m.amount else 0 end,
           'account', a.name, 'by', st.name) order by m.at, m.id), '[]'::jsonb))
  into v_res
  from ph.money_moves m
  join ph.cash_accounts a on a.id = m.account_id
  left join ph.payments y on m.doc_type = 'payment' and y.id = m.doc_id
  left join ph.expenses e on m.doc_type = 'expense' and e.id = m.doc_id
  left join ph.expense_categories ec on ec.id = e.category_id
  left join ph.cash_others o on m.doc_type = 'other' and o.id = m.doc_id
  left join ph.expense_categories oc on oc.id = o.category_id
  left join ph.staff st on st.user_id = m.by_user
  where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to;
  return v_res;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «تسليم خزينة النقدية» (Ctrl+D): أي حد بيبيع. العد من غير ما يشوف المتوقع (زي فارما فلاي)؛ المالك والمدير بيشوفوا المتوقع
-- -----------------------------------------------------------------------------------------------------
create function ph.handover_info() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_drawer smallint := ph.cash_drawer_id();
  v_safe   smallint := ph.handover_target();
  sh       ph.shifts;
  v_since  timestamptz;
  v_boss   boolean := ph.has_role(array['owner', 'manager']);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_drawer is null then return jsonb_build_object('drawer', null); end if;
  select * into sh from ph.shifts where account_id = v_drawer and status = 'open' order by id desc limit 1;
  v_since := coalesce(sh.opened_at, (select max(closed_at) from ph.shifts where account_id = v_drawer));
  return jsonb_build_object(
    'drawer', (select name from ph.cash_accounts where id = v_drawer), 'drawer_id', v_drawer,   -- التحصيل من الكاشير بيدخل الدرج
    'safe', (select name from ph.cash_accounts where id = v_safe),
    'shift_no', coalesce(sh.legacy_id, sh.id),
    'since', v_since,
    'sales', (select count(*) from ph.sales s where s.status = 'posted' and v_since is not null and s.at >= v_since),
    'expected', case when v_boss then (select coalesce(sum(amount), 0) from ph.money_moves where account_id = v_drawer) end);
end $$;

-- {"counted": 1500, "left": 0, "client_uuid": "…"} ← بيقفل الوردية الشغالة ويفتح اللي بعدها
create function ph.cash_handover(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_drawer   smallint := ph.cash_drawer_id();
  v_safe     smallint := ph.handover_target();
  v_counted  numeric := round((p ->> 'counted')::numeric, 2);
  v_left     numeric := round(coalesce(nullif(p ->> 'left', '')::numeric, 0), 2);
  v_uuid     uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_expected numeric;
  v_boss     boolean := ph.has_role(array['owner', 'manager']);
  sh         ph.shifts;
  v_new      bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is not null then
    select * into sh from ph.shifts where close_uuid = v_uuid;
    if found then
      return jsonb_build_object('shift_no', coalesce(sh.legacy_id, sh.id), 'repeat', true, 'counted', sh.counted_cash,
        'expected', case when v_boss then sh.expected_cash end, 'diff', case when v_boss then sh.counted_cash - sh.expected_cash end);
    end if;
  end if;
  if v_drawer is null then raise exception 'مفيش درج للكاش: طريقة الدفع «كاش» مش مربوطة بخزنة'; end if;
  if v_safe is null then raise exception 'مفيش خزنة تستلم: اعمل خزنة في «الحسابات النقدية والبنوك»'; end if;
  if v_counted is null or v_counted < 0 then raise exception 'اكتب المبلغ اللي اتعد في الدرج'; end if;
  if v_left < 0 or v_left > v_counted then raise exception 'المبلغ اللي هيفضل في الدرج لازم من صفر لحد اللي اتعد (%)', v_counted; end if;

  -- الوردية الشغالة (لو مفيش: بتبدأ من آخر تسليم)
  perform 1 from ph.cash_accounts where id = v_drawer for update;
  select * into sh from ph.shifts where account_id = v_drawer and status = 'open' order by id desc limit 1 for update;
  if not found then
    insert into ph.shifts (account_id, opened_at, opening_cash)
    values (v_drawer, coalesce((select max(closed_at) from ph.shifts where account_id = v_drawer),
                               (select min(at) from ph.money_moves where account_id = v_drawer), now()), 0)
    returning * into sh;
  end if;
  select coalesce(sum(amount), 0) into v_expected from ph.money_moves where account_id = v_drawer;

  -- الدرج يفضل فيه «المبلغ الذى سيبقى»، والخزنة تستلم اللي اتعد ناقصه؛ الفرق (عجز / زيادة) مالوش خزنة زي فارما فلاي
  if v_left - v_expected <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
    values (v_drawer, v_left - v_expected, 'shift', sh.id, sh.id, 'تسليم خزينة النقدية: خرج من الدرج');
  end if;
  if v_counted - v_left <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
    values (v_safe, v_counted - v_left, 'shift', sh.id, sh.id, 'تسليم خزينة النقدية: دخل الخزنة');
  end if;
  update ph.shifts set status = 'closed', closed_at = now(), closed_by = auth.uid(), expected_cash = v_expected,
                       counted_cash = v_counted, left_cash = v_left, to_account = v_safe, close_uuid = v_uuid,
                       machine = coalesce(machine, 'أجزا')
  where id = sh.id;
  insert into ph.shifts (account_id, opening_cash, machine) values (v_drawer, v_left, 'أجزا') returning id into v_new;
  return jsonb_build_object('shift_no', coalesce(sh.legacy_id, sh.id), 'repeat', false, 'counted', v_counted, 'left', v_left,
    'safe', (select name from ph.cash_accounts where id = v_safe),
    'expected', case when v_boss then v_expected end, 'diff', case when v_boss then v_counted - v_expected end);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «متابعة خزينة النقدية» (Ctrl+F): الورديات الأحدث الأول، والشغالة متوقعها = رصيد الدرج دلوقتي
-- -----------------------------------------------------------------------------------------------------
create function ph.shift_list(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_drawer smallint := ph.cash_drawer_id();
  v_limit  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 300), 1), 2000);
  v_before bigint := nullif(p ->> 'before_id', '')::bigint;
  v_now    numeric;
  v_res    jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select coalesce(sum(amount), 0) into v_now from ph.money_moves where account_id = v_drawer;
  select jsonb_build_object('drawer', (select name from ph.cash_accounts where id = v_drawer), 'rows', coalesce(jsonb_agg(x order by (x ->> 'id')::bigint desc), '[]'::jsonb))
  into v_res
  from (select jsonb_build_object(
                 'id', sh.id, 'no', coalesce(sh.legacy_id, sh.id), 'open', sh.status = 'open',
                 'start', sh.opened_at, 'end', sh.closed_at,
                 'expected', case when sh.status = 'open' then v_now else sh.expected_cash end,
                 'counted', sh.counted_cash, 'left', sh.left_cash,
                 'diff', case when sh.status = 'closed' then sh.counted_cash - sh.expected_cash end,
                 'user', coalesce(sc.name, so.name, sh.user_name), 'machine', coalesce(sh.machine, 'أجزا'),
                 'safe', ta.name) as x
        from ph.shifts sh
        left join ph.staff sc on sc.user_id = sh.closed_by
        left join ph.staff so on so.user_id = sh.opened_by
        left join ph.cash_accounts ta on ta.id = sh.to_account
        where sh.account_id = v_drawer and (v_before is null or sh.id < v_before)
        order by sh.id desc limit v_limit) t;
  return v_res;
end $$;

-- «تفاصيل الوردية»: حركات الدرج من بدايتها لنهايتها (من غير التسليم نفسه)، مجمعة بالبند وبالتفصيل
create function ph.shift_detail(p_shift bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  sh    ph.shifts;
  v_end timestamptz;
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into sh from ph.shifts where id = p_shift;
  if not found then raise exception 'الوردية مش موجودة'; end if;
  v_end := coalesce(sh.closed_at, now() + interval '1 minute');
  with m as (
    select mm.id, mm.at, mm.amount, st.name as by,
           case mm.doc_type when 'sale' then 'مبيعات نقدية' when 'sale_return' then 'مرتجع مبيعات'
                when 'payment' then case y.kind when 'from_customer' then 'تحصيل من عميل' when 'to_customer' then 'رد فلوس لعميل' else 'سداد مورد' end
                when 'expense' then 'مصروف: ' || coalesce(ec.name, '')
                when 'purchase' then 'مشتريات نقدي' when 'transfer' then 'تحويل نقدية'
                when 'other' then case o.kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                    else 'مقبوضات: ' || coalesce(oc.name, '') end
                else coalesce(nullif(regexp_replace(coalesce(mm.note, ''), ' · .*$', ''), ''), 'حركة') end as head,
           coalesce(case when mm.doc_type = 'import' then substring(mm.note from ' · من فارما فلاي · (.*)$') end,
                    (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where mm.doc_type = 'sale' and s.id = mm.doc_id),
                    (select c.name from ph.customers c where y.kind <> 'to_supplier' and c.id = y.party_id),
                    (select u.name from ph.suppliers u where y.kind = 'to_supplier' and u.id = y.party_id),
                    e.note, o.note, y.note) as note
    from ph.money_moves mm
    left join ph.payments y on mm.doc_type = 'payment' and y.id = mm.doc_id
    left join ph.expenses e on mm.doc_type = 'expense' and e.id = mm.doc_id
    left join ph.expense_categories ec on ec.id = e.category_id
    left join ph.cash_others o on mm.doc_type = 'other' and o.id = mm.doc_id
    left join ph.expense_categories oc on oc.id = o.category_id
    left join ph.staff st on st.user_id = mm.by_user
    where mm.account_id = sh.account_id and mm.at >= sh.opened_at and mm.at < v_end and mm.doc_type <> 'shift'
  )
  select jsonb_build_object(
    'shift', jsonb_build_object('no', coalesce(sh.legacy_id, sh.id), 'start', sh.opened_at, 'end', sh.closed_at, 'open', sh.status = 'open',
                                'opening', sh.opening_cash, 'expected', sh.expected_cash, 'counted', sh.counted_cash,
                                'diff', sh.counted_cash - sh.expected_cash),
    'heads', coalesce((select jsonb_agg(jsonb_build_object('head', h.head, 'n', h.n, 'total', h.total) order by h.n desc)
                       from (select head, count(*) as n, sum(amount) as total from m group by head) h), '[]'::jsonb),
    'total', (select coalesce(sum(amount), 0) from m),
    'n', (select count(*) from m),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('day', (x.at at time zone v_tz)::date, 'time', to_char(x.at at time zone v_tz, 'HH24:MI'),
                                                          'head', x.head, 'note', x.note,
                                                          'in', case when x.amount > 0 then x.amount else 0 end,
                                                          'out', case when x.amount < 0 then -x.amount else 0 end, 'by', x.by) order by x.at, x.id)
                      from (select * from m order by at desc, id desc limit 3000) x), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- «تعديل القيمة»: العد الفعلي لوردية اتقفلت اتكتب غلط ← حركة تصحيح على الخزنة اللي استلمت (زي عملية 8)
create function ph.fix_shift_count(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sh      ph.shifts;
  v_new   numeric := round((p ->> 'counted')::numeric, 2);
  v_delta numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into sh from ph.shifts where id = (p ->> 'shift_id')::bigint for update;
  if not found then raise exception 'الوردية مش موجودة'; end if;
  if sh.status <> 'closed' or sh.counted_cash is null then raise exception 'الوردية دي لسه ماتسلمتش: سلّمها الأول'; end if;
  if v_new is null or v_new < sh.left_cash then raise exception 'العد الفعلي لازم رقم ومش أقل من اللي فضل في الدرج (%)', sh.left_cash; end if;
  v_delta := v_new - sh.counted_cash;
  if v_delta = 0 then raise exception 'نفس القيمة: مفيش تعديل'; end if;
  if sh.to_account is null then raise exception 'الوردية دي مالهاش خزنة استلمت: مش هينفع تتعدل من هنا'; end if;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id, note)
  values (sh.to_account, v_delta, 'shift', sh.id, sh.id,
          left('تعديل قيمة الوردية ' || coalesce(sh.legacy_id, sh.id) || ': من ' || sh.counted_cash || ' لـ ' || v_new, 120));
  update ph.shifts set counted_cash = v_new where id = sh.id;
  return jsonb_build_object('shift_no', coalesce(sh.legacy_id, sh.id), 'counted', v_new, 'diff', v_new - sh.expected_cash, 'delta', v_delta);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «الحسابات النقدية والبنوك»
-- -----------------------------------------------------------------------------------------------------
create function ph.cash_accounts_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_drawer smallint := ph.cash_drawer_id(); v_safe smallint := ph.handover_target();
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'tab', a.tab, 'kind', a.kind, 'active', a.active,
                                                      'balance', coalesce(b.bal, 0), 'n', coalesce(b.n, 0), 'code', a.legacy_id,
                                                      'drawer', a.id = v_drawer, 'safe', a.id = v_safe)
                                   order by coalesce(a.legacy_id ~ '^\d+$', false) desc, case when a.legacy_id ~ '^\d+$' then a.legacy_id::int end, a.id)
                   from ph.cash_accounts a
                   left join (select account_id, sum(amount) as bal, count(*) as n from ph.money_moves group by 1) b on b.account_id = a.id), '[]'::jsonb);
end $$;

-- {"id": null|5, "name": "…", "tab": "cash"|"bank", "active": true}
create function ph.save_cash_account(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     smallint := nullif(p ->> 'id', '')::smallint;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_tab    text := coalesce(nullif(p ->> 'tab', ''), 'cash');
  v_active boolean := coalesce((p ->> 'active')::boolean, true);
  a        ph.cash_accounts;
  v_bal    numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اسم الحساب من 2 لـ 60 حرف'; end if;
  if v_tab not in ('cash', 'bank') then raise exception 'التبويبة: النقدية أو البنوك'; end if;
  if exists (select 1 from ph.cash_accounts where name = v_name and id is distinct from v_id) then raise exception 'فيه حساب بنفس الاسم'; end if;
  if v_id is null then
    insert into ph.cash_accounts (branch_id, name, kind, tab)
    values ((select id from ph.branches order by id limit 1), v_name, case when v_tab = 'bank' then 'bank' else 'safe' end, v_tab)
    returning * into a;
  else
    select * into a from ph.cash_accounts where id = v_id for update;
    if not found then raise exception 'الحساب مش موجود'; end if;
    if not v_active and a.active then
      if a.id = ph.cash_drawer_id() then raise exception 'ده درج الكاش: مايتوقفش'; end if;
      select coalesce(sum(amount), 0) into v_bal from ph.money_moves where account_id = a.id;
      if v_bal <> 0 then raise exception 'رصيده % ج: حوّله لحساب تاني الأول', v_bal; end if;
    end if;
    update ph.cash_accounts set name = v_name, tab = v_tab, active = v_active where id = v_id returning * into a;
  end if;
  return jsonb_build_object('id', a.id, 'name', a.name);
end $$;

-- «الحركة»: رصيد أول الفترة، والحركات بالرصيد بعد كل واحدة، ورصيد آخر الفترة (آخر 3000 حركة)
create function ph.account_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r      record;
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_acc  smallint := (p ->> 'account_id')::smallint;
  v_open numeric;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.cash_accounts where id = v_acc) then raise exception 'اختار الحساب'; end if;
  select * into r from ph.report_range(p);
  select coalesce(sum(amount), 0) into v_open from ph.money_moves where account_id = v_acc and at < r.t_from;
  with m as (select * from ph.money_moves where account_id = v_acc and at >= r.t_from and at < r.t_to),
       x as (select m.*, v_open + sum(m.amount) over (order by m.at, m.id) as after from m order by m.at desc, m.id desc limit 3000)
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'opening', v_open,
    'closing', v_open + (select coalesce(sum(amount), 0) from m), 'n', (select count(*) from m),
    'in', (select coalesce(sum(amount), 0) from m where amount > 0), 'out', (select coalesce(-sum(amount), 0) from m where amount < 0),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
               'day', (x.at at time zone v_tz)::date, 'time', to_char(x.at at time zone v_tz, 'HH24:MI'),
               'doc', v.doc_no, 'note', v.description,
               'in', case when x.amount > 0 then x.amount else 0 end, 'out', case when x.amount < 0 then -x.amount else 0 end,
               'balance', x.after) order by x.at, x.id)
             from x join ph.v_cash_moves_one v on v.id = x.id), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «تعريف مجالات المصروفات والمقبوضات»
-- -----------------------------------------------------------------------------------------------------
create function ph.cash_categories_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind, 'active', c.active) order by c.active desc, c.id)
                   from ph.expense_categories c), '[]'::jsonb);
end $$;

-- {"id": null|3, "name": "…", "kind": "out"|"in", "active": true}
create function ph.save_cash_category(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   smallint := nullif(p ->> 'id', '')::smallint;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'out');
  c      ph.expense_categories;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اسم الحساب من 2 لـ 60 حرف'; end if;
  if v_kind not in ('out', 'in') then raise exception 'النوع: مدفوعات أو مقبوضات'; end if;
  if exists (select 1 from ph.expense_categories where name = v_name and id is distinct from v_id) then raise exception 'فيه بند بنفس الاسم'; end if;
  if v_id is null then
    insert into ph.expense_categories (name, kind) values (v_name, v_kind) returning * into c;
  else
    select * into c from ph.expense_categories where id = v_id for update;
    if not found then raise exception 'البند مش موجود'; end if;
    if c.kind <> v_kind and (exists (select 1 from ph.expenses where category_id = v_id) or exists (select 1 from ph.cash_others where category_id = v_id)) then
      raise exception 'البند عليه حركات: نوعه مايتغيرش';
    end if;
    update ph.expense_categories set name = v_name, kind = v_kind, active = coalesce((p ->> 'active')::boolean, active)
    where id = v_id returning * into c;
  end if;
  return jsonb_build_object('id', c.id, 'name', c.name);
end $$;

create function ph.category_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r     record;
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cat smallint := (p ->> 'category_id')::smallint;
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.expense_categories where id = v_cat) then raise exception 'اختار البند'; end if;
  select * into r from ph.report_range(p);
  with x as (
    select e.no, e.at, -e.amount as amount, e.account_id, e.note, e.by_user from ph.expenses e
    where e.category_id = v_cat and e.at >= r.t_from and e.at < r.t_to
    union all
    select o.no, o.at, o.amount, o.account_id, o.note, o.by_user from ph.cash_others o
    where o.category_id = v_cat and o.at >= r.t_from and o.at < r.t_to
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'total', (select coalesce(sum(abs(amount)), 0) from x), 'n', (select count(*) from x),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('no', x.no, 'day', (x.at at time zone v_tz)::date, 'time', to_char(x.at at time zone v_tz, 'HH24:MI'),
                                                          'amount', abs(x.amount), 'account', a.name, 'note', x.note, 'by', st.name) order by x.at, x.no)
                      from x join ph.cash_accounts a on a.id = x.account_id left join ph.staff st on st.user_id = x.by_user), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «مدفوعات نقدية متنوعة» و«استلام نقدية متنوعة»
-- -----------------------------------------------------------------------------------------------------
-- {"kind": "owner"|"expense", "category_id": 3, "amount": 500, "account_id": 2, "note": "…", "client_uuid": "…"}
create function ph.save_misc_payment(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind   text := p ->> 'kind';
  v_amount numeric := round((p ->> 'amount')::numeric, 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  a        ph.cash_accounts;
  c        ph.expense_categories;
  v_no     text;
  v_id     bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select no into v_no from ph.expenses where client_uuid = v_uuid;
    if v_no is null then select no into v_no from ph.cash_others where client_uuid = v_uuid; end if;
    if v_no is not null then return jsonb_build_object('no', v_no, 'repeat', true); end if;
  end if;
  if v_kind not in ('owner', 'expense') then raise exception 'اختار العملية'; end if;
  if coalesce(v_amount, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  select * into a from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتخصم منه'; end if;
  if v_kind = 'expense' then
    select * into c from ph.expense_categories where id = (p ->> 'category_id')::smallint and active and kind = 'out';
    if not found then raise exception 'اختار بند المدفوعات'; end if;
    insert into ph.expenses (no, category_id, amount, account_id, note, client_uuid)
    values (ph.next_doc_no('EX', a.branch_id), c.id, v_amount, a.id, left(v_note, 300), v_uuid) returning id, no into v_id, v_no;
    insert into ph.money_moves (account_id, amount, doc_type, doc_id) values (a.id, -v_amount, 'expense', v_id);
  else
    insert into ph.cash_others (no, kind, amount, account_id, note, client_uuid)
    values (ph.next_doc_no('MC', a.branch_id), 'owner_out', v_amount, a.id, left(v_note, 300), v_uuid) returning id, no into v_id, v_no;
    insert into ph.money_moves (account_id, amount, doc_type, doc_id) values (a.id, -v_amount, 'other', v_id);
  end if;
  return jsonb_build_object('no', v_no, 'repeat', false, 'balance', (select coalesce(sum(amount), 0) from ph.money_moves where account_id = a.id));
end $$;

-- {"kind": "owner"|"revenue", "category_id": 3, "amount": 500, "account_id": 2, "note": "…", "client_uuid": "…"}
create function ph.save_misc_receipt(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind   text := p ->> 'kind';
  v_amount numeric := round((p ->> 'amount')::numeric, 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  a        ph.cash_accounts;
  c        ph.expense_categories;
  v_no     text;
  v_id     bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select no into v_no from ph.cash_others where client_uuid = v_uuid;
    if v_no is not null then return jsonb_build_object('no', v_no, 'repeat', true); end if;
  end if;
  if v_kind not in ('owner', 'revenue') then raise exception 'اختار العملية'; end if;
  if coalesce(v_amount, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  select * into a from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتضاف له'; end if;
  if v_kind = 'revenue' then
    select * into c from ph.expense_categories where id = (p ->> 'category_id')::smallint and active and kind = 'in';
    if not found then raise exception 'اختار بند المقبوضات'; end if;
  end if;
  insert into ph.cash_others (no, kind, category_id, amount, account_id, note, client_uuid)
  values (ph.next_doc_no('MC', a.branch_id), case when v_kind = 'owner' then 'owner_in' else 'revenue' end, c.id, v_amount, a.id,
          left(v_note, 300), v_uuid) returning id, no into v_id, v_no;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id) values (a.id, v_amount, 'other', v_id);
  return jsonb_build_object('no', v_no, 'repeat', false, 'balance', (select coalesce(sum(amount), 0) from ph.money_moves where account_id = a.id));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «سداد مشتريات»: فواتير المورد اللي لسه، والسداد بيعلّم على اللي اتختار «مسددة» (زي Settled في فارما فلاي)
-- -----------------------------------------------------------------------------------------------------
create function ph.supplier_unsettled(p_supplier integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object(
    'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = p_supplier), 0),
    'rows', coalesce((select jsonb_agg(x order by x ->> 'day', x ->> 'doc_type', (x ->> 'doc_id')::bigint) from (
      select jsonb_build_object('doc_type', 'purchase', 'doc_id', i.id, 'no', coalesce(i.supplier_doc_no, i.legacy_no, i.no),
                                'day', i.invoice_date, 'kind', 'مشتريات', 'total', coalesce(i.total, 0)) as x
      from ph.purchase_invoices i
      where i.supplier_id = p_supplier and i.status = 'posted'
        and not exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase' and s.doc_id = i.id)
      union all
      select jsonb_build_object('doc_type', 'purchase_return', 'doc_id', r.id, 'no', coalesce(r.credit_note_no, r.legacy_no, r.no),
                                'day', coalesce(r.return_date, (r.posted_at at time zone 'Africa/Cairo')::date), 'kind', 'مرتجعات', 'total', -coalesce(r.total, 0))
      from ph.purchase_returns r
      where r.supplier_id = p_supplier and r.status = 'posted'
        and not exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase_return' and s.doc_id = r.id)) t), '[]'::jsonb));
end $$;

-- {"supplier_id": 7, "amount": 1000, "account_id": 2, "receipt_no": "…", "note": "…", "client_uuid": "…",
--  "settle": [{"doc_type": "purchase", "doc_id": 12}, …]}
create function ph.pay_supplier(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sup  integer := (p ->> 'supplier_id')::integer;
  v_res  jsonb;
  d      jsonb;
  v_n    integer := 0;
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.suppliers where id = v_sup) then raise exception 'اختار المورد'; end if;
  if not exists (select 1 from ph.cash_accounts where id = (p ->> 'account_id')::smallint and active) then
    raise exception 'اختار الحساب اللي هيتدفع منه';
  end if;
  if coalesce((p ->> 'amount')::numeric, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  v_res := ph.post_payment(jsonb_build_object('kind', 'to_supplier', 'party_id', v_sup, 'amount', round((p ->> 'amount')::numeric, 2),
                                              'account_id', (p ->> 'account_id')::smallint, 'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''),
                                              'note', nullif(btrim(coalesce(p ->> 'note', '')), ''), 'client_uuid', p ->> 'client_uuid'));
  if not coalesce((v_res ->> 'repeat')::boolean, false) then
    for d in select * from jsonb_array_elements(coalesce(p -> 'settle', '[]')) loop
      if d ->> 'doc_type' = 'purchase' and exists (select 1 from ph.purchase_invoices where id = (d ->> 'doc_id')::bigint and supplier_id = v_sup and status = 'posted')
         or d ->> 'doc_type' = 'purchase_return' and exists (select 1 from ph.purchase_returns where id = (d ->> 'doc_id')::bigint and supplier_id = v_sup and status = 'posted') then
        insert into ph.settled_purchases (doc_type, doc_id) values (d ->> 'doc_type', (d ->> 'doc_id')::bigint) on conflict do nothing;
        if found then v_n := v_n + 1; end if;
      else
        raise exception 'فاتورة مش بتاعة المورد ده: %', d;
      end if;
    end loop;
  end if;
  return v_res || jsonb_build_object('settled', v_n,
    'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = v_sup), 0));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «حساب المكسب والخسارة»
-- -----------------------------------------------------------------------------------------------------
-- قيمة المخزون في لحظة: رصيد كل صنف دلوقتي ناقص اللي اتحرك بعدها، على قانون التكلفة (آخر شرا يومها أو قبله) أو متوسط تكلفة التشغيلات
create function ph.stock_value_at(p_at timestamptz, p_basis text default 'law') returns numeric
language sql stable security definer set search_path = '' as $$
  with later as (
    select m.item_id, sum(m.qty_units) as units from ph.stock_moves m
    where m.business_day >= ph.business_day(p_at) - 1 and m.at >= p_at group by 1
  ),
  bal as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb group by 1),
  o as (select item_id, coalesce(bal.units, 0) - coalesce(later.units, 0) as units from bal full join later using (item_id)),
  avg_cost as (select b.item_id, avg(b.unit_cost) as unit_cost from ph.batches b where b.unit_cost > 0 group by 1)
  select coalesce(round(sum(o.units * coalesce(case when p_basis = 'law' then ph.law_unit_cost(o.item_id, ph.business_day(p_at)) end, n.unit_cost, 0)), 2), 0)
  from o join ph.items i on i.id = o.item_id left join avg_cost n on n.item_id = o.item_id
  where o.units > 0 and i.track_stock
$$;
revoke all on function ph.stock_value_at(timestamptz, text) from public, anon, authenticated;

-- {from, to, from_time, to_time, basis: law|batch}
create function ph.report_pnl(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r        record;
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_basis  text := coalesce(nullif(p ->> 'basis', ''), 'law');
  v_sales  jsonb;
  v_net    numeric;
  v_unpaid numeric;
  v_paid   numeric;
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

  -- المبيعات بالنوع بعد المرتجع (المرتجع الآجل على «أجلة»، والباقي على «نقدية»)
  with d as (
    select case when s.channel = 'delivery' then 'delivery' when s.on_credit > 0 then 'credit' else 'cash' end as t,
           s.subtotal as gross, s.discount as disc
    from ph.sales s where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select case when x.refund = 'credit' then 'credit' else 'cash' end, -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total)
    from ph.sale_returns x
    left join lateral (select sum(rl.value) as gross from ph.sale_return_lines rl where rl.return_id = x.id) g on true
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

  -- المشتريات بوقت إدخالها (فارما فلاي ztime؛ الجديدة وقت الترحيل)، والمرتجع بالسالب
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

  v_begin := ph.stock_value_at(r.t_from, v_basis);
  v_end := ph.stock_value_at(r.t_to, v_basis);

  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total) order by g.total desc), '[]'::jsonb), coalesce(sum(g.total), 0)
  into v_exp, v_etot
  from (select coalesce(ec.name, 'مصروف') as name, sum(e.amount) as total from ph.expenses e left join ph.expense_categories ec on ec.id = e.category_id
        where e.business_day between r.d_from - 1 and r.d_to + 1 and e.at >= r.t_from and e.at < r.t_to group by 1) g;
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total) order by g.total desc), '[]'::jsonb), coalesce(sum(g.total), 0)
  into v_rev, v_rtot
  from (select coalesce(ec.name, 'مقبوضات') as name, sum(o.amount) as total from ph.cash_others o left join ph.expense_categories ec on ec.id = o.category_id
        where o.kind = 'revenue' and o.at >= r.t_from and o.at < r.t_to group by 1) g;

  -- السحب والتمويل من صاحب المنشأة: بره الدخل، بيبان في اللينك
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
    'purchases', jsonb_build_object('unpaid', v_unpaid, 'paid', v_paid, 'extra_discount', 0, 'total', v_unpaid + v_paid),
    'stock', jsonb_build_object('begin', v_begin, 'end', v_end, 'diff', v_end - v_begin),
    'expenses', jsonb_build_object('rows', v_exp, 'total', v_etot),
    'revenues', jsonb_build_object('rows', v_rev, 'total', v_rtot),
    'income', coalesce(v_net, 0) - (v_unpaid + v_paid) + (v_end - v_begin) - v_etot + v_rtot,
    'owner', v_owner);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- صف واحد من حركة الخزنة بوصفه (من غير رصيد): لشاشة «الحركة» اللي بتحسب الرصيد على الفترة بس
-- -----------------------------------------------------------------------------------------------------
create view ph.v_cash_moves_one as
select v.id, v.doc_no, v.description from (
  select m.id, m.doc_type, m.doc_id, m.amount, m.note from ph.money_moves m) mm
cross join lateral (
  select mm.id,
         case mm.doc_type
           when 'sale' then (select s.no from ph.sales s where s.id = mm.doc_id)
           when 'sale_return' then (select r.no from ph.sale_returns r where r.id = mm.doc_id)
           when 'payment' then (select p.no from ph.payments p where p.id = mm.doc_id)
           when 'expense' then (select e.no from ph.expenses e where e.id = mm.doc_id)
           when 'purchase' then (select i.no from ph.purchase_invoices i where i.id = mm.doc_id)
           when 'transfer' then (select t.no from ph.cash_transfers t where t.id = mm.doc_id)
           when 'other' then (select o.no from ph.cash_others o where o.id = mm.doc_id)
           when 'shift' then 'وردية ' || coalesce((select coalesce(sh.legacy_id, sh.id) from ph.shifts sh where sh.id = mm.doc_id)::text, mm.doc_id::text)
         end as doc_no,
         case mm.doc_type
           when 'sale' then coalesce((select 'بيع · ' || c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = mm.doc_id), 'بيع')
           when 'sale_return' then 'مرتجع بيع'
           when 'payment' then (select case p.kind when 'from_customer' then 'تحصيل من ' when 'to_customer' then 'رد فلوس لـ ' else 'سداد لـ ' end
                                       || coalesce((select c.name from ph.customers c where p.kind <> 'to_supplier' and c.id = p.party_id),
                                                   (select su.name from ph.suppliers su where p.kind = 'to_supplier' and su.id = p.party_id), '')
                                from ph.payments p where p.id = mm.doc_id)
           when 'expense' then (select coalesce(ec.name, 'مصروف') || coalesce(' · ' || e.note, '') from ph.expenses e
                                  left join ph.expense_categories ec on ec.id = e.category_id where e.id = mm.doc_id)
           when 'purchase' then (select 'فاتورة شرا · ' || su.name from ph.purchase_invoices i join ph.suppliers su on su.id = i.supplier_id where i.id = mm.doc_id)
           when 'transfer' then (select case when mm.amount < 0 then 'تحويل لـ ' || ta.name else 'تحويل من ' || fa.name end || coalesce(' · ' || t.note, '')
                                 from ph.cash_transfers t join ph.cash_accounts fa on fa.id = t.from_account join ph.cash_accounts ta on ta.id = t.to_account
                                 where t.id = mm.doc_id)
           when 'other' then (select case o.kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                     else coalesce(ec.name, 'مقبوضات') end || coalesce(' · ' || o.note, '')
                              from ph.cash_others o left join ph.expense_categories ec on ec.id = o.category_id where o.id = mm.doc_id)
           when 'shift' then coalesce(mm.note, 'تسليم خزينة النقدية')
           else mm.note
         end as description) v
where ph.has_role(array['owner', 'manager']);
revoke all on ph.v_cash_moves_one from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الصلاحيات: النداء من الشاشة (والفحص جوه كل دالة)
-- -----------------------------------------------------------------------------------------------------
revoke all on function ph.cash_drawer_id(), ph.handover_target() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['ph.handover_info()', 'ph.cash_handover(jsonb)', 'ph.shift_list(jsonb)', 'ph.shift_detail(bigint)',
                           'ph.fix_shift_count(jsonb)', 'ph.cash_accounts_list()', 'ph.save_cash_account(jsonb)', 'ph.account_moves(jsonb)',
                           'ph.cash_categories_list()', 'ph.save_cash_category(jsonb)', 'ph.category_moves(jsonb)', 'ph.save_misc_payment(jsonb)',
                           'ph.save_misc_receipt(jsonb)', 'ph.supplier_unsettled(integer)', 'ph.pay_supplier(jsonb)', 'ph.report_pnl(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
