-- أجزا (2026-12-06): تجربة الدفتر على اللاب جنب فارما فلاي.
--   ph.refresh_requests : زرار «حدّث الداتا دلوقتي» و«تحديث البرنامج» في الشاشة بيسجّل طلب، وسكريبت على اللاب بينفّذه.
--   ph.compare_runs     : نتيجة مقارنة الدفتر بنسخة فارما فلاي بعد كل نقل (بيكتبها سكريبت المقارنة على اللاب).
--   ph.v_about          : شاشة «عن البرنامج»: آخر نقل، آخر مقارنة، والطلبات اللي لسه.

create table ph.refresh_requests (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('data', 'program')),
  asked_by  uuid default auth.uid(),
  asked_at  timestamptz not null default now(),
  done_at   timestamptz,
  result    text
);
create index on ph.refresh_requests (done_at) where done_at is null;

create table ph.compare_runs (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  data_at  timestamptz,                -- آخر حركة في نسخة فارما فلاي اللي اتنقلت
  summary  jsonb not null              -- الأرقام بالظبط زي ما سكريبت المقارنة حسبها
);

alter table ph.refresh_requests enable row level security;
alter table ph.compare_runs enable row level security;
create policy managers_read on ph.refresh_requests for select to authenticated using (ph.has_role(array['owner', 'manager']));
create policy managers_read on ph.compare_runs for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.refresh_requests, ph.compare_runs to authenticated;

-- طلب تحديث: المالك والمدير بس، وطلب واحد مستني من كل نوع (الدوسة التانية بترجع نفس الطلب)
create function ph.request_refresh(p_kind text default 'data') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r ph.refresh_requests;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_kind not in ('data', 'program') then raise exception 'نوع تحديث مش معروف: %', p_kind; end if;
  select * into r from ph.refresh_requests where kind = p_kind and done_at is null order by id limit 1;
  if found then
    return jsonb_build_object('id', r.id, 'asked_at', r.asked_at, 'repeat', true);
  end if;
  insert into ph.refresh_requests (kind) values (p_kind) returning * into r;
  return jsonb_build_object('id', r.id, 'asked_at', r.asked_at, 'repeat', false);
end $$;
revoke all on function ph.request_refresh(text) from public, anon;
grant execute on function ph.request_refresh(text) to authenticated;

create view ph.v_about with (security_invoker = true) as
select
  (select jsonb_build_object('source', r.source, 'started_at', r.started_at, 'finished_at', r.finished_at)
     from ph.import_runs r order by r.id desc limit 1)                                         as last_import,
  (select jsonb_build_object('at', c.at, 'data_at', c.data_at, 'summary', c.summary)
     from ph.compare_runs c order by c.id desc limit 1)                                        as last_compare,
  (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'asked_at', q.asked_at, 'state', q.result) order by q.id), '[]'::jsonb)
     from ph.refresh_requests q where q.done_at is null)                                       as pending,
  (select jsonb_build_object('kind', q.kind, 'done_at', q.done_at, 'result', q.result)
     from ph.refresh_requests q where q.done_at is not null order by q.done_at desc, q.id desc limit 1) as last_done,
  (select max(s.at) from ph.sales s)                                                           as last_sale_at;
grant select on ph.v_about to authenticated;

-- المقارنة بفارما فلاي بعد النقل (في نفس القاعدة اللي لسه فيها stage و pf_raw، قبل ما تتمسح):
--   الرصيد  : مجموع الدفتر لكل صنف (كل المخازن) = رصيد فارما فلاي (stage.current_stock من جدول Work)
--   العملاء : رصيد كل عميل في الدفتر = رصيده في فارما فلاي (stage.current_balances)
--   الموردين: رصيد كل مورد في الدفتر = قاعدة فارما فلاي: Σ PurchaseInvoices.AmountAdjustment + Σ CashFlow.Amount (Operation 9)
--             (لو pf_raw مش موجود، زي الاختبار: stage.current_balances)
--   الرصيد والعملاء بيتسوّوا على فارما فلاي في آخر النقل، فـ«مختلف» بعدها المفروض صفر (فحص إن التسوية اشتغلت). الفرق
--   الحقيقي = «التاريخ لوحده ماوصلش»: كام صنف/عميل وبكام (fixed_from_history، history_abs_*) من import_issues
-- بيكتب صف في ph.compare_runs ويرجّعه. من اتصال مباشر بالقاعدة بس (سكريبت التحديث)، مش من البرنامج.
create function ph.compare_with_pharmafly(p_data_at timestamptz) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_stock jsonb; v_cust jsonb; v_sup jsonb; v_out jsonb;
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

  v_out := jsonb_build_object(
    'stock', v_stock, 'customers', v_cust, 'suppliers', v_sup,
    'skipped', (select summary -> 'skipped' from ph.import_runs where id = v_run),
    'counts', (select summary - 'skipped' - 'issues' from ph.import_runs where id = v_run),
    'cash', 'لسه: الخزنة بتتنقل في المرحلة 2');
  insert into ph.compare_runs (data_at, summary) values (p_data_at, v_out);
  return v_out;
end $$;
revoke all on function ph.compare_with_pharmafly(timestamptz) from public, anon, authenticated;
