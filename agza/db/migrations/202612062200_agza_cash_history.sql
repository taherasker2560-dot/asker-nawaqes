-- 202612062200_agza_cash_history — أجزا المرحلة 2 (2026-12-06): تاريخ الخزن والمصروفات من فارما فلاي.
-- قبل كده الخزن ماكانتش بتتنقل (المقارنة كانت بتقول «لسه»). دلوقتي:
--   1) كل خزنة في فارما فلاي (CashAccounts) = خزنة في الدفتر (legacy_id)، ونوعها: اللي فيها بيع الكاش = درج، والمحافظ والبنوك بالاسم.
--   2) كل حركة على خزنة (CashFlow اللي ليها AccountID) = حركة في دفتر الخزن بمبلغها زي ما هو:
--      - المصروفات (Operation 1000 + رقم البند في CashAccountsOthers) = مستند مصروف (EX) ببنده + حركته.
--      - سداد المورد والتحصيل القديم (9 و 4) اللي اتنقلوا كدفعات = حركة «payment» مربوطة بالدفعة.
--      - الباقي (بيع كاش، تقفيل الوردية، تحويل بين الخزن، الدفع لصاحب المنشأة…) = حركة «import» باسمها في note.
--      الصفوف من غير خزنة (خصم البيع وغيره) مش فلوس في خزنة: مابتتنقلش.
--   3) المطابقة: رصيد كل خزنة = رصيدها في فارما فلاي وقت النسخة (CashAccounts.Balance)، والفرق تسوية متسجلة في import_issues
--      (cash_reconciled) وبتبان في «عن البرنامج» و«تقرير المقارنة» كـ«التاريخ لوحده ماوصلش».
--   4) طريقة الدفع «كاش» بتدخل درج فارما فلاي، فالبيع الجديد بيكمّل على نفس الدرج.
-- بيتنده بعد ph.import_history: ph.import_cash_history(وقت النسخة).
-- الرجوع: drop function ph.import_cash_history(timestamptz); drop table stage.cash_moves, stage.cash_accounts, stage.expense_categories;
--   delete from ph.money_moves where doc_type = 'import' (القاعدة بتتبني من الأول كل ليلة على اللاب)، والقيود والأعمدة والـview
--   والمقارنة من تعريفاتها اللي قبل كده (202611131400_purchases_cash، 202612061800_agza_trial، 11-import.sql).

alter table ph.cash_accounts add column legacy_id text unique;
comment on column ph.cash_accounts.legacy_id is 'رقم الخزنة في فارما فلاي (للنقل بس)';
alter table ph.money_moves add column note text check (char_length(note) <= 120);
alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import'));
comment on column ph.money_moves.note is 'وصف الحركة لو مالهاش مستند في الدفتر (حركات فارما فلاي المنقولة: doc_type = import)';
alter table ph.expenses add column legacy_no text;
alter table ph.import_issues drop constraint import_issues_kind_check,
  add constraint import_issues_kind_check check (kind in ('sold_without_stock', 'sold_expired', 'over_limit', 'missing_numbers',
                                                          'stock_reconciled', 'balance_reconciled', 'skipped_line', 'credit_without_customer',
                                                          'duplicate_phone', 'duplicate_supplier_doc', 'duplicate_barcode', 'cash_reconciled'));

create table stage.cash_accounts (
  code    text primary key,
  name    text not null,
  kind    text not null default 'safe' check (kind in ('drawer', 'safe', 'bank', 'wallet')),
  balance numeric not null default 0          -- رصيدها في المصدر دلوقتي: للمطابقة بس
);
create table stage.expense_categories (
  code text primary key,                      -- رقم البند في المصدر (الحركة = 1000 + الرقم)
  name text not null
);
create table stage.cash_moves (
  id           bigint primary key,            -- رقم الحركة في المصدر
  at           timestamp not null,
  account_code text not null,
  op           integer not null,              -- نوع الحركة في المصدر (Operation)
  amount       numeric not null,              -- موجب = دخل الخزنة، سالب = خرج
  party_code   text
);

-- -----------------------------------------------------------------------------------------------------
create function ph.import_cash_history(p_cutover timestamptz default now()) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run    bigint := (select max(id) from ph.import_runs);
  v_branch smallint;
  v_tz     text;
  v_start  smallint;
  v_drawer smallint;
  v_out    jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.money_moves) then
    raise exception 'دفتر الخزن فيه حركات: تاريخ الخزن بيتنقل مرة واحدة على دفتر لسه متنقل';
  end if;
  if not exists (select 1 from stage.cash_accounts) then return jsonb_build_object('accounts', 0); end if;
  select id into v_branch from ph.branches order by id limit 1;
  select time_zone, day_starts_at into v_tz, v_start from ph.settings where id = 1;

  -- 1) الخزن
  insert into ph.cash_accounts (branch_id, name, kind, legacy_id)
  select v_branch,
         case when count(*) over (partition by n.nm) > 1 or exists (select 1 from ph.cash_accounts c where c.name = n.nm)
              then left(n.nm, 50) || ' (' || n.code || ')' else n.nm end,
         n.kind, n.code
  from (select code, kind, case when char_length(btrim(name)) >= 2 then left(btrim(name), 60) else 'خزنة ' || code end as nm
        from stage.cash_accounts) n;

  -- 2) بنود المصروفات
  insert into ph.expense_categories (name)
  select distinct left(btrim(e.name), 60) from stage.expense_categories e
  where char_length(btrim(e.name)) >= 2
    and not exists (select 1 from ph.expense_categories c where c.name = left(btrim(e.name), 60));

  create temp table t_cm on commit drop as
  select m.id as cf_id, m.op, round(m.amount, 2) as amount, a.id as account_id,
         (m.at at time zone v_tz) as ts, (m.at - make_interval(hours => v_start))::date as bday,
         case when m.op > 1000 and m.amount < 0 then ec.id end as category_id, p.id as payment_id
  from stage.cash_moves m
  join ph.cash_accounts a on a.legacy_id = m.account_code
  left join stage.expense_categories se on m.op > 1000 and se.code = (m.op - 1000)::text
  left join ph.expense_categories ec on ec.name = left(btrim(se.name), 60)
  left join ph.payments p on m.op in (4, 9) and p.source = 'pharmafly' and p.legacy_no = 'C' || m.id
  where round(m.amount, 2) <> 0;

  -- 3) المصروفات: مستند مصروف + حركته (أرقامها مسلسلة لكل سنة زي باقي المستندات)
  create temp table t_ex on commit drop as
  select nextval(pg_get_serial_sequence('ph.expenses', 'id')) as exp_id, c.*,
         'EX-' || extract(year from c.bday)::int || '-' ||
           lpad((row_number() over (partition by extract(year from c.bday) order by c.ts, c.cf_id))::text, 6, '0') as no
  from pg_temp.t_cm c where c.category_id is not null;
  insert into ph.expenses (id, no, category_id, amount, account_id, business_day, at, by_user, legacy_no)
  overriding system value
  select exp_id, no, category_id, -amount, account_id, bday, ts, null, 'F' || cf_id from pg_temp.t_ex;
  insert into ph.doc_counters (doc_type, branch_id, year, last_no)
  select 'EX', v_branch, extract(year from bday)::smallint, count(*) from pg_temp.t_ex group by 3
  on conflict (doc_type, branch_id, year) do update set last_no = greatest(ph.doc_counters.last_no, excluded.last_no);

  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user)
  select ts, bday, account_id, amount, 'expense', exp_id, null from pg_temp.t_ex;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user)
  select ts, bday, account_id, amount, 'payment', payment_id, null from pg_temp.t_cm where category_id is null and payment_id is not null;
  insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, by_user, note)
  select ts, bday, account_id, amount, 'import', cf_id, null,
         case op when 1 then case when amount > 0 then 'بيع كاش' else 'مرتجع بيع كاش' end
                 when 2 then 'تحصيل من عميل' when 4 then 'تحصيل من عميل' when 9 then 'دفع لمورد'
                 when 5 then 'تقفيل وردية: خرج من الدرج' when 6 then 'تقفيل وردية: دخل الخزنة'
                 when 8 then 'تصحيح تسليم الوردية' when 51 then 'الدفع لصاحب المنشأة'
                 when 52 then 'تحويل لخزنة تانية' when 53 then 'تحويل من خزنة تانية'
                 else case when op > 1000 then 'مصروف' else 'حركة فارما فلاي (عملية ' || op || ')' end
         end || ' · من فارما فلاي'
  from pg_temp.t_cm where category_id is null and payment_id is null;

  -- 4) المطابقة: رصيد كل خزنة = رصيدها في فارما فلاي وقت النسخة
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

  -- 5) الكاش في البيع الجديد يدخل الدرج اللي فيه بيع الكاش في فارما فلاي
  select c.account_id into v_drawer from pg_temp.t_cm c where c.op = 1 group by c.account_id order by count(*) desc limit 1;
  if v_drawer is not null then update ph.payment_methods set account_id = v_drawer where code = 'cash'; end if;

  select jsonb_build_object(
    'accounts', (select count(*) from ph.cash_accounts where legacy_id is not null),
    'moves', (select count(*) from pg_temp.t_cm),
    'expenses', (select count(*) from pg_temp.t_ex),
    'payments_linked', (select count(*) from pg_temp.t_cm where category_id is null and payment_id is not null),
    'skipped', (select count(*) from stage.cash_moves) - (select count(*) from pg_temp.t_cm),
    'reconciled', (select count(*) from pg_temp.t_cdiff))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cash', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_cash_history(timestamptz) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- حركة الخزنة: الحركات المنقولة من غير مستند بتبان بوصفها (note)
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
         when 'shift' then 'وردية ' || m.doc_id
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
         when 'shift' then 'فرق الدرج عند قفل الوردية'
         when 'import' then m.note
       end as description
from ph.money_moves m join ph.cash_accounts a on a.id = m.account_id
where ph.has_role(array['owner', 'manager']);

-- -----------------------------------------------------------------------------------------------------
-- المقارنة بفارما فلاي: الخزن كمان (رصيد كل خزنة في الدفتر = رصيدها في فارما فلاي)
create or replace function ph.compare_with_pharmafly(p_data_at timestamptz) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_stock jsonb; v_cust jsonb; v_sup jsonb; v_cash jsonb; v_out jsonb;
begin
  -- الرصيد لكل صنف
  with pf as (select item_code as item_id, sum(qty_units) as qty from stage.current_stock group by 1),
       bk as (select item_id, sum(qty_units) as qty from ph.stock_balances group by 1),
       d as (select coalesce(pf.item_id, bk.item_id) as item_id, coalesce(pf.qty, 0) as pf, coalesce(bk.qty, 0) as books
             from pf full join bk on bk.item_id = pf.item_id)
  select jsonb_build_object(
    'items', (select count(*) from d where pf <> 0 or books <> 0),
    'differ', (select count(*) from d where pf <> books),
    'abs_units', (select coalesce(sum(abs(pf - books)), 0) from d),
    'not_in_books', (select count(*) from pf where not exists (select 1 from ph.items i where i.id = pf.item_id)),
    'fixed_from_history', (select count(*) from ph.import_issues where run_id = v_run and kind = 'stock_reconciled'),
    'history_abs_units', (select coalesce(sum(abs((detail ->> 'diff_units')::numeric)), 0) from ph.import_issues
                          where run_id = v_run and kind = 'stock_reconciled'),
    'top', coalesce((select jsonb_agg(x) from (
              select jsonb_build_object('id', d.item_id, 'name', i.name_en, 'pharmafly', d.pf, 'books', d.books) as x
              from d left join ph.items i on i.id = d.item_id where d.pf <> d.books
              order by abs(d.pf - d.books) desc, d.item_id limit 10) t), '[]'))
  into v_stock;

  -- العملاء
  with pf as (select c.id, sum(cb.balance) as bal from stage.current_balances cb
              join ph.customers c on c.legacy_id = cb.party_code where cb.party_type = 'customer' group by 1),
       bk as (select party_id as id, balance as bal from ph.party_balances where party_type = 'customer'),
       d as (select coalesce(pf.id, bk.id) as id, coalesce(pf.bal, 0) as pf, coalesce(bk.bal, 0) as books
             from pf full join bk on bk.id = pf.id)
  select jsonb_build_object(
    'customers', (select count(*) from d where pf <> 0 or books <> 0),
    'differ', (select count(*) from d where abs(pf - books) >= 0.01),
    'abs_diff', (select coalesce(sum(abs(pf - books)), 0) from d),
    'fixed_from_history', (select count(*) from ph.import_issues
                           where run_id = v_run and kind = 'balance_reconciled' and detail ->> 'party_type' = 'customer'),
    'history_abs_diff', (select coalesce(sum(abs((detail ->> 'diff')::numeric)), 0) from ph.import_issues
                         where run_id = v_run and kind = 'balance_reconciled' and detail ->> 'party_type' = 'customer'))
  into v_cust;

  -- الموردين
  create temp table t_sup_pf (code text, bal numeric) on commit drop;
  if to_regclass('pf_raw."PurchaseInvoices"') is not null then
    execute $q$
      insert into pg_temp.t_sup_pf
      select code, round(sum(amt)::numeric, 2) from (
        select "vendor_id"::text as code, coalesce("AmountAdjustment", 0)::numeric as amt from pf_raw."PurchaseInvoices"
        union all
        select "DealerID"::text, coalesce("Amount", 0)::numeric from pf_raw."CashFlow" where "Operation" = 9) m
      group by code $q$;
  else
    insert into pg_temp.t_sup_pf select party_code, sum(balance) from stage.current_balances where party_type = 'supplier' group by 1;
  end if;
  with pf as (select s.id, t.bal from pg_temp.t_sup_pf t join ph.suppliers s on s.legacy_id = t.code),
       bk as (select party_id as id, balance as bal from ph.party_balances where party_type = 'supplier'),
       d as (select coalesce(pf.id, bk.id) as id, coalesce(pf.bal, 0) as pf, coalesce(bk.bal, 0) as books
             from pf full join bk on bk.id = pf.id)
  select jsonb_build_object(
    'suppliers', (select count(*) from d where abs(pf) >= 0.01 or abs(books) >= 0.01),
    'differ', (select count(*) from d where abs(pf - books) >= 1),
    'abs_diff', (select coalesce(sum(abs(pf - books)), 0) from d),
    'not_in_books', (select count(*) from pg_temp.t_sup_pf t
                     where abs(t.bal) >= 0.01 and not exists (select 1 from ph.suppliers s where s.legacy_id = t.code)),
    'top', coalesce((select jsonb_agg(x) from (
              select jsonb_build_object('name', s.name, 'pharmafly', d.pf, 'books', d.books) as x
              from d join ph.suppliers s on s.id = d.id where abs(d.pf - d.books) >= 1
              order by abs(d.pf - d.books) desc, d.id limit 10) t), '[]'))
  into v_sup;

  -- الخزن: رصيد كل خزنة في الدفتر = رصيدها في فارما فلاي (بتتسوّى في آخر النقل زي الرصيد والعملاء)
  if exists (select 1 from ph.cash_accounts where legacy_id is not null) then
    with d as (select a.id, a.name, round(s.balance, 2) as pf,
                      coalesce((select sum(m.amount) from ph.money_moves m where m.account_id = a.id), 0) as books
               from stage.cash_accounts s join ph.cash_accounts a on a.legacy_id = s.code)
    select jsonb_build_object(
      'boxes', (select count(*) from d),
      'differ', (select count(*) from d where abs(pf - books) >= 0.01),
      'abs_diff', (select coalesce(sum(abs(pf - books)), 0) from d),
      'fixed_from_history', (select count(*) from ph.import_issues where run_id = v_run and kind = 'cash_reconciled'),
      'history_abs_diff', (select coalesce(sum(abs((detail ->> 'diff')::numeric)), 0) from ph.import_issues
                           where run_id = v_run and kind = 'cash_reconciled'),
      'top', coalesce((select jsonb_agg(x) from (
                select jsonb_build_object('name', d.name, 'pharmafly', d.pf, 'books', d.books) as x
                from d where abs(d.pf - d.books) >= 0.01 order by abs(d.pf - d.books) desc, d.id limit 10) t), '[]'))
    into v_cash;
  end if;

  v_out := jsonb_build_object(
    'stock', v_stock, 'customers', v_cust, 'suppliers', v_sup,
    'skipped', (select summary -> 'skipped' from ph.import_runs where id = v_run),
    'counts', (select summary - 'skipped' - 'issues' - 'cash' from ph.import_runs where id = v_run),
    'cash', coalesce(v_cash, to_jsonb('لسه: تاريخ الخزن مااتنقلش'::text)));
  insert into ph.compare_runs (data_at, summary) values (p_data_at, v_out);
  return v_out;
end $$;
revoke all on function ph.compare_with_pharmafly(timestamptz) from public, anon, authenticated;
