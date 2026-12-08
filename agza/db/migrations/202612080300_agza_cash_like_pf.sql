-- 202612080300_agza_cash_like_pf — أجزا (2026-12-08): شاشات «معاملات النقدية» نسخة من شاشات فارما فلاي (اتشافت على الجهاز، قراية بس).
-- اللي اتغير في الدفتر عشان الشاشات:
--   1) «تصفية مشتريات» و«تصفية مبيعات أجلة»: فيهم «الخصم» جنب المدفوع. الخصم بيتسجل على حساب المورد / العميل (adjust «خصم تصفية»)
--      ومستند التصفية نفسه في ph.settlements (القيمة المختارة والخصم والمدفوع). المدفوع ممكن صفر لو فيه خصم أو فواتير بتتقفل
--      (فاتورة قصاد إشعار مرتجع). خصم المورد = «خصم اضافى» في المكسب والخسارة (بيقلل المشتريات).
--   2) «تصفية مبيعات أجلة»: فواتير العميل اللي لسه ماتعلّمش عليها «اتحصلت» (فارما فلاي Collected). المتعلّم في ph.settled_sales.
--   3) نوع البيع في المكسب والخسارة زي فارما فلاي (CustomerType): توصيل طلبات (3) / أجلة = تذكرة ليها عميل (2) / نقدية (1).
--      التوصيل المنقول في ph.delivery_sales (البيع المترحّل مابيتعدلش).
--   4) «حسابات الأموال»: «الرصيد الأفتتاحي» للحساب الجديد (حركة opening)، و«الحركة» = آخر N عملية الأحدث الأول بالعميل / المورد والعملية
--      والمستخدم. خزن البداية الأربعة (درج 1، الخزنة، فيزا، محفظة) مش في فارما فلاي: بتستخبى من القوايم لو مالهاش حركة (listed).
--   5) «الحركة» على «سحب من صاحب المنشأة» / «تمويل من صاحب المنشأة» في «العملية» (category_moves بـ owner).
-- الرجوع: drop function ph.import_cash_extras(), ph.account_moves_last(jsonb), ph.customer_unsettled(bigint), ph.collect_customer(jsonb);
--   drop table ph.settled_sales, ph.delivery_sales, ph.settlements; drop column ph.cash_accounts.listed و stage.sales.collected / sale_type؛
--   والدوال اللي اتعرّفت تاني (cash_accounts_list، save_cash_account، supplier_unsettled، pay_supplier، category_moves، report_pnl)
--   من 202612080100_agza_cash_screens.

-- -----------------------------------------------------------------------------------------------------
-- الجداول
-- -----------------------------------------------------------------------------------------------------
alter table ph.cash_accounts add column listed boolean not null default true;
comment on column ph.cash_accounts.listed is 'false = خزنة بداية مش في فارما فلاي ومالهاش حركة: مابتظهرش في القوايم (أول حركة بتظهّرها)';

alter table ph.money_moves drop constraint money_moves_doc_type_check,
  add constraint money_moves_doc_type_check
  check (doc_type in ('sale', 'sale_return', 'payment', 'expense', 'purchase', 'shift', 'transfer', 'import', 'other', 'opening'));

-- مستند «تصفية»: مورد أو عميل، القيمة المختارة، الخصم، والمدفوع (مستند الدفع لو فيه)
create table ph.settlements (
  id          bigint generated always as identity primary key,
  no          text unique,
  party_type  text not null check (party_type in ('customer', 'supplier')),
  party_id    bigint not null,
  value       numeric(14, 2) not null default 0,
  discount    numeric(14, 2) not null default 0 check (discount >= 0),
  paid        numeric(14, 2) not null default 0 check (paid >= 0),
  payment_id  bigint references ph.payments (id),
  docs        integer not null default 0,
  note        text check (char_length(note) <= 300),
  client_uuid uuid unique,
  at          timestamptz not null default now(),
  by_user     uuid default auth.uid()
);
create index on ph.settlements (party_type, party_id, at);
create trigger settlements_locked before update or delete on ph.settlements for each row execute function ph.forbid_change();
alter table ph.settlements enable row level security;
create policy managers_read on ph.settlements for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.settlements to authenticated;

create table ph.settled_sales (
  doc_type      text not null check (doc_type in ('sale', 'sale_return')),
  doc_id        bigint not null,
  at            timestamptz not null default now(),
  settlement_id bigint references ph.settlements (id),
  primary key (doc_type, doc_id)
);
comment on table ph.settled_sales is 'فواتير ومرتجعات العميل اللي اتعلّم عليها «اتحصلت» (فارما فلاي Collected). اللي مش هنا بيظهر في «تصفية مبيعات أجلة»';
alter table ph.settled_sales enable row level security;
create policy managers_read on ph.settled_sales for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.settled_sales to authenticated;

create table ph.delivery_sales (sale_id bigint primary key references ph.sales (id));
comment on table ph.delivery_sales is 'تذاكر فارما فلاي «توصيل طلبات» (CustomerType 3): البيع المنقول مابيتعدلش، فنوعه هنا';
alter table ph.delivery_sales enable row level security;
create policy managers_read on ph.delivery_sales for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.delivery_sales to authenticated;

alter table stage.sales add column collected boolean not null default false, add column sale_type smallint;

-- -----------------------------------------------------------------------------------------------------
-- بعد النقل: خزن البداية، والمتحصّل، والتوصيل (refresh-books بينادي عليها بعد import_card_extras)
-- -----------------------------------------------------------------------------------------------------
create function ph.import_cash_extras() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_hidden  integer;
  v_settled integer;
  v_deliv   integer;
begin
  update ph.cash_accounts a set listed = false
  where a.legacy_id is null and a.listed
    and exists (select 1 from ph.cash_accounts x where x.legacy_id is not null)
    and not exists (select 1 from ph.money_moves m where m.account_id = a.id);
  get diagnostics v_hidden = row_count;

  insert into ph.settled_sales (doc_type, doc_id, at)
  select 'sale', s.id, s.at from stage.sales g join ph.sales s on s.source = 'pharmafly' and s.legacy_no = g.legacy_no
  where g.collected and g.kind = 'sale'
  union all
  select 'sale_return', r.id, r.at from stage.sales g join ph.sale_returns r on r.source = 'pharmafly' and r.legacy_no = g.legacy_no
  where g.collected and g.kind = 'return'
  on conflict do nothing;
  get diagnostics v_settled = row_count;

  insert into ph.delivery_sales (sale_id)
  select s.id from stage.sales g join ph.sales s on s.source = 'pharmafly' and s.legacy_no = g.legacy_no
  where g.sale_type = 3 and g.kind = 'sale'
  on conflict do nothing;
  get diagnostics v_deliv = row_count;

  return jsonb_build_object('hidden_accounts', v_hidden, 'settled_sales', v_settled, 'delivery_sales', v_deliv);
end $$;
revoke all on function ph.import_cash_extras() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- «حسابات الأموال»
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.cash_accounts_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_drawer smallint := ph.cash_drawer_id(); v_safe smallint := ph.handover_target();
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'tab', a.tab, 'kind', a.kind, 'active', a.active,
                                                      'balance', coalesce(b.bal, 0), 'n', coalesce(b.n, 0), 'code', a.legacy_id,
                                                      'drawer', a.id = v_drawer, 'safe', a.id = v_safe)
                                   order by coalesce(a.legacy_id ~ '^\d+$', false) desc, case when a.legacy_id ~ '^\d+$' then a.legacy_id::int end, a.id)
                   from ph.cash_accounts a
                   left join (select account_id, sum(amount) as bal, count(*) as n from ph.money_moves group by 1) b on b.account_id = a.id
                   where a.listed or coalesce(b.n, 0) > 0), '[]'::jsonb);
end $$;

-- {"id": null|5, "name": "…", "tab": "cash"|"bank", "active": true, "opening": 0}  (الرصيد الأفتتاحي للحساب الجديد بس)
create or replace function ph.save_cash_account(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     smallint := nullif(p ->> 'id', '')::smallint;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_tab    text := coalesce(nullif(p ->> 'tab', ''), 'cash');
  v_active boolean := coalesce((p ->> 'active')::boolean, true);
  v_open   numeric := round(coalesce(nullif(p ->> 'opening', '')::numeric, 0), 2);
  a        ph.cash_accounts;
  v_bal    numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اسم الحساب من 2 لـ 60 حرف'; end if;
  if v_tab not in ('cash', 'bank') then raise exception 'نوع الحساب: نقدي أو بنكي'; end if;
  if exists (select 1 from ph.cash_accounts where name = v_name and id is distinct from v_id) then raise exception 'فيه حساب بنفس الاسم'; end if;
  if v_id is null then
    insert into ph.cash_accounts (branch_id, name, kind, tab)
    values ((select id from ph.branches order by id limit 1), v_name, case when v_tab = 'bank' then 'bank' else 'safe' end, v_tab)
    returning * into a;
    if v_open <> 0 then
      insert into ph.money_moves (account_id, amount, doc_type, doc_id, note) values (a.id, v_open, 'opening', a.id, 'رصيد افتتاحي');
    end if;
  else
    select * into a from ph.cash_accounts where id = v_id for update;
    if not found then raise exception 'الحساب مش موجود'; end if;
    if not v_active and a.active then
      if a.id = ph.cash_drawer_id() then raise exception 'ده درج الكاش: مايتوقفش'; end if;
      select coalesce(sum(amount), 0) into v_bal from ph.money_moves where account_id = a.id;
      if v_bal <> 0 then raise exception 'رصيده % ج: حوّله لحساب تاني الأول', v_bal; end if;
    end if;
    update ph.cash_accounts set name = v_name, tab = v_tab, active = v_active, listed = true where id = v_id returning * into a;
  end if;
  return jsonb_build_object('id', a.id, 'name', a.name);
end $$;

-- «الحركة» زي فارما فلاي: آخر N عملية على الحساب الأحدث الأول (من غير رصيد)، بالعميل / المورد والعملية والبيان والمستخدم.
-- التاريخ المنقول: العملية والعميل والمستخدم من حركة فارما فلاي نفسها (stage.cash_moves)
create function ph.account_moves_last(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_acc smallint := (p ->> 'account_id')::smallint;
  v_n   integer := least(greatest(coalesce(nullif(p ->> 'n', '')::integer, 1000), 1), 20000);
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.cash_accounts where id = v_acc) then raise exception 'اختار الحساب'; end if;
  with x as (select * from ph.money_moves where account_id = v_acc order by at desc, id desc limit v_n),
  d as (
    select x.id, x.at, x.amount, x.doc_type, x.note, x.by_user,
           coalesce(s.customer_id, sr.customer_id) as cust, y.kind as pay_kind, y.party_id as pay_party, y.note as pay_note,
           e.category_id as e_cat, e.note as e_note, o.kind as o_kind, o.category_id as o_cat, o.note as o_note, t.note as t_note,
           pi.supplier_id as pi_sup, sh.user_name as sh_user, cm.op as cm_op, cm.party_code as cm_party, cm.user_login as cm_user, cm.memo as cm_memo
    from x
    left join ph.sales s on x.doc_type = 'sale' and s.id = x.doc_id
    left join ph.sale_returns sr on x.doc_type = 'sale_return' and sr.id = x.doc_id
    left join ph.payments y on x.doc_type = 'payment' and y.id = x.doc_id
    left join ph.expenses e on x.doc_type = 'expense' and e.id = x.doc_id
    left join ph.cash_others o on x.doc_type = 'other' and o.id = x.doc_id
    left join ph.cash_transfers t on x.doc_type = 'transfer' and t.id = x.doc_id
    left join ph.purchase_invoices pi on x.doc_type = 'purchase' and pi.id = x.doc_id
    left join ph.shifts sh on x.doc_type = 'shift' and sh.id = x.doc_id
    left join stage.cash_moves cm on cm.id = case
           when x.doc_type = 'import' and x.note not like 'تسوية النقل%' then x.doc_id
           when x.doc_type = 'expense' and e.legacy_no ~ '^F\d+$' then substr(e.legacy_no, 2)::bigint
           when x.doc_type = 'other' and o.legacy_no ~ '^F\d+$' then substr(o.legacy_no, 2)::bigint
           when x.doc_type = 'payment' and y.legacy_no ~ '^C\d+$' then substr(y.legacy_no, 2)::bigint end
  )
  select jsonb_build_object(
    'name', (select name from ph.cash_accounts where id = v_acc),
    'total', (select count(*) from ph.money_moves where account_id = v_acc),
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI:SS'), 'amount', d.amount,
      'party', coalesce((select c.name from ph.customers c where c.id = d.cust),
                        case when d.pay_kind = 'to_supplier' then (select u.name from ph.suppliers u where u.id = d.pay_party)
                             else (select c.name from ph.customers c where c.id = d.pay_party) end,
                        (select u.name from ph.suppliers u where u.id = d.pi_sup),
                        case when d.cm_op = 9 then (select u.name from ph.suppliers u where u.legacy_id = d.cm_party)
                             else (select c.name from ph.customers c where c.legacy_id = d.cm_party) end),
      'op', case d.doc_type
              when 'sale' then case when d.cust is not null then 'مبيعات أو مرتجعات أجلة' else 'مبيعات أو مرتجعات نقدية' end
              when 'sale_return' then case when d.cust is not null then 'مبيعات أو مرتجعات أجلة' else 'مبيعات أو مرتجعات نقدية' end
              when 'payment' then case d.pay_kind when 'from_customer' then 'استلام نقدية - مبيعات أجلة' when 'to_customer' then 'رد نقدية لعميل'
                                  else 'مدفوعات نقدية - سداد مشتريات' end
              when 'expense' then coalesce((select ec.name from ph.expense_categories ec where ec.id = d.e_cat), 'مدفوعات نقدية - متنوعة')
              when 'other' then case d.o_kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                else coalesce((select ec.name from ph.expense_categories ec where ec.id = d.o_cat), 'استلام نقدية - متنوعة') end
              when 'transfer' then 'تحويل نقدية بين الحسابات'
              when 'purchase' then 'مشتريات نقدية'
              when 'opening' then 'رصيد افتتاحي'
              when 'shift' then case when d.note like 'تعديل قيمة%' then 'تعديل قيمة الجرد'
                                     when d.amount < 0 then 'جرد الخزينة - سحب النقدية من خزينة البيع' else 'جرد الخزينة - استلام النقدية في الخزينة' end
              else case d.cm_op when 1 then 'مبيعات أو مرتجعات نقدية' when 2 then 'مبيعات أو مرتجعات أجلة' when 4 then 'استلام نقدية - مبيعات أجلة'
                                when 5 then 'جرد الخزينة - سحب النقدية من خزينة البيع' when 6 then 'جرد الخزينة - استلام النقدية في الخزينة'
                                when 8 then 'تعديل قيمة الجرد' when 9 then 'مدفوعات نقدية - سداد مشتريات'
                                when 50 then 'تمويل من صاحب المنشأة' when 51 then 'سحب من صاحب المنشأة'
                                when 52 then 'تحويل نقدية بين الحسابات' when 53 then 'تحويل نقدية بين الحسابات'
                                else coalesce(nullif(regexp_replace(coalesce(d.note, ''), ' · .*$', ''), ''), 'حركة') end
            end,
      'note', coalesce(d.pay_note, d.e_note, d.o_note, d.t_note, d.cm_memo, case when d.doc_type = 'import' and d.cm_op is null then d.note end),
      'user', coalesce((select st.name from ph.staff st where st.user_id = d.by_user), d.cm_user, d.sh_user)) order by d.at desc, d.id desc), '[]'::jsonb))
  into v_res
  from d;
  return v_res;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «الحركة» على البند، أو على «سحب من صاحب المنشأة» / «تمويل من صاحب المنشأة» (owner: out | in)
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.category_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cat   smallint := nullif(p ->> 'category_id', '')::smallint;
  v_owner text := nullif(p ->> 'owner', '');
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_owner is not null then
    if v_owner not in ('out', 'in') then raise exception 'العملية مش معروفة'; end if;
  elsif not exists (select 1 from ph.expense_categories where id = v_cat) then
    raise exception 'اختار البند';
  end if;
  select * into r from ph.report_range(p);
  with x as (
    select e.no, e.at, -e.amount as amount, e.account_id, e.note, e.by_user from ph.expenses e
    where v_owner is null and e.category_id = v_cat and e.at >= r.t_from and e.at < r.t_to
    union all
    select o.no, o.at, o.amount, o.account_id, o.note, o.by_user from ph.cash_others o
    where o.at >= r.t_from and o.at < r.t_to
      and case when v_owner is null then o.category_id = v_cat else o.kind = case when v_owner = 'out' then 'owner_out' else 'owner_in' end end
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'total', (select coalesce(sum(abs(amount)), 0) from x), 'n', (select count(*) from x),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('no', x.no, 'day', (x.at at time zone v_tz)::date, 'time', to_char(x.at at time zone v_tz, 'HH24:MI'),
                                                          'amount', abs(x.amount), 'account', a.name, 'note', x.note, 'by', st.name) order by x.at, x.no)
                      from x join ph.cash_accounts a on a.id = x.account_id left join ph.staff st on st.user_id = x.by_user), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «تصفية مشتريات»: الفواتير اللي لسه، بـ«قيمة المنشأة للفاتورة» (السطور) و«القيمة الآجلة للفاتورة» (اللي على المورد)
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.supplier_unsettled(p_supplier integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object(
    'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = p_supplier), 0),
    'rows', coalesce((select jsonb_agg(x order by x ->> 'day', x ->> 'doc_type', (x ->> 'doc_id')::bigint) from (
      select jsonb_build_object('doc_type', 'purchase', 'doc_id', i.id, 'no', coalesce(i.supplier_doc_no, i.legacy_no, i.no),
                                'day', i.invoice_date, 'kind', 'مشتريات', 'value', coalesce(i.total, 0) - coalesce(i.header_adjust, 0),
                                'total', coalesce(i.total, 0) - coalesce(i.paid_amount, 0)) as x
      from ph.purchase_invoices i
      where i.supplier_id = p_supplier and i.status = 'posted'
        and not exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase' and s.doc_id = i.id)
      union all
      select jsonb_build_object('doc_type', 'purchase_return', 'doc_id', r.id, 'no', 'اشعار->' || coalesce(r.credit_note_no, r.legacy_no, r.no),
                                'day', coalesce(r.return_date, (r.posted_at at time zone 'Africa/Cairo')::date), 'kind', 'مرتجعات',
                                'value', -(coalesce(r.total, 0) - coalesce(r.header_adjust, 0)), 'total', -coalesce(r.total, 0))
      from ph.purchase_returns r
      where r.supplier_id = p_supplier and r.status = 'posted'
        and not exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase_return' and s.doc_id = r.id)) t), '[]'::jsonb));
end $$;

-- {"supplier_id": 7, "amount": 1000, "discount": 0, "account_id": 2, "receipt_no": "…", "note": "…", "client_uuid": "…",
--  "settle": [{"doc_type": "purchase", "doc_id": 12}, …]}
-- المدفوع ممكن صفر لو فيه خصم أو فواتير بتتقفل. الخصم بينزّل حساب المورد (adjust «خصم تصفية»)
create or replace function ph.pay_supplier(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sup    integer := (p ->> 'supplier_id')::integer;
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2);
  v_disc   numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_settle jsonb := coalesce(p -> 'settle', '[]'::jsonb);
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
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
    v_pay := ph.post_payment(jsonb_build_object('kind', 'to_supplier', 'party_id', v_sup, 'amount', v_amount,
                                                'account_id', (p ->> 'account_id')::smallint, 'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''),
                                                'note', v_note, 'client_uuid', v_uuid));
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
    'balance', coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = v_sup), 0));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «تصفية مبيعات أجلة»: فواتير العميل اللي لسه ماتعلّمش عليها «اتحصلت» (آخر 3000)، وتحصيلها بخصم
-- -----------------------------------------------------------------------------------------------------
create function ph.customer_unsettled(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  with d as (
    select 'sale'::text as doc_type, s.id as doc_id, coalesce(s.legacy_no, s.no) as no, s.at,
           s.subtotal as value, s.discount, s.total as net, s.paid, s.on_credit as rest
    from ph.sales s
    where s.customer_id = p_customer and s.status = 'posted'
      and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
    union all
    select 'sale_return', r.id, coalesce(r.legacy_no, r.no), r.at, -r.total, 0, -r.total,
           case when r.refund = 'credit' then 0 else -r.total end, case when r.refund = 'credit' then -r.total else 0 end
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
                                                          'net', l.net, 'paid', l.paid, 'rest', l.rest) order by l.at, l.doc_id) from l), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- {"customer_id": 100001, "amount": 500, "discount": 0, "account_id": 1, "receipt_no": "…", "note": "…", "client_uuid": "…",
--  "settle": [{"doc_type": "sale", "doc_id": 12}, …]}   الخصم للمالك والمدير بس
create function ph.collect_customer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cust   bigint := (p ->> 'customer_id')::bigint;
  v_amount numeric := round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2);
  v_disc   numeric := round(coalesce(nullif(p ->> 'discount', '')::numeric, 0), 2);
  v_uuid   uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_settle jsonb := coalesce(p -> 'settle', '[]'::jsonb);
  v_note   text := nullif(btrim(coalesce(p ->> 'note', '')), '');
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
    v_pay := ph.post_payment(jsonb_build_object('kind', 'from_customer', 'party_id', v_cust, 'amount', v_amount,
                                                'account_id', (p ->> 'account_id')::smallint, 'receipt_no', nullif(btrim(coalesce(p ->> 'receipt_no', '')), ''),
                                                'note', v_note, 'client_uuid', v_uuid));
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
  return jsonb_build_object('no', coalesce(v_pay ->> 'no', st.no), 'repeat', false, 'settled', v_n, 'settlement', st.no,
    'balance', coalesce((select balance from ph.party_balances where party_type = 'customer' and party_id = v_cust), 0));
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «حساب المكسب والخسارة»: نوع البيع زي فارما فلاي (توصيل / تذكرة ليها عميل / نقدية)، و«خصم اضافى» = خصم تصفية الموردين
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.report_pnl(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r        record;
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_basis  text := coalesce(nullif(p ->> 'basis', ''), 'law');
  v_sales  jsonb;
  v_net    numeric;
  v_unpaid numeric;
  v_paid   numeric;
  v_extra  numeric;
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

  -- المبيعات بالنوع بعد المرتجع: توصيل طلبات، أجلة (تذكرة ليها عميل)، نقدية
  with d as (
    select case when s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) then 'delivery'
                when s.customer_id is not null then 'credit' else 'cash' end as t,
           s.subtotal as gross, s.discount as disc
    from ph.sales s where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select case when x.customer_id is not null or x.refund = 'credit' then 'credit' else 'cash' end, -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total)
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
  select coalesce(sum(discount), 0) into v_extra from ph.settlements where party_type = 'supplier' and at >= r.t_from and at < r.t_to;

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
    'purchases', jsonb_build_object('unpaid', v_unpaid, 'paid', v_paid, 'extra_discount', v_extra, 'total', v_unpaid + v_paid - v_extra),
    'stock', jsonb_build_object('begin', v_begin, 'end', v_end, 'diff', v_end - v_begin),
    'expenses', jsonb_build_object('rows', v_exp, 'total', v_etot),
    'revenues', jsonb_build_object('rows', v_rev, 'total', v_rtot),
    'income', coalesce(v_net, 0) - (v_unpaid + v_paid - v_extra) + (v_end - v_begin) - v_etot + v_rtot,
    'owner', v_owner);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- الصلاحيات
-- -----------------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['ph.account_moves_last(jsonb)', 'ph.customer_unsettled(bigint)', 'ph.collect_customer(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
