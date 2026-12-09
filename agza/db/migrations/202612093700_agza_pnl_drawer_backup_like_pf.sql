-- أجزا (2026-12-09): تفاصيل فارما فلاي في المكسب والخسارة والخزينة والشاشة الرئيسية:
--   1) «تعريف المجالات»: مربع «حساب ربح وخسارة» على كل بند (Postable في CashAccountsOthers). «حساب المكسب والخسارة» بياخد
--      البنود اللي عليها العلامة والشغالة بس، زي استعلام فارما فلاي (status = 1 and Postable = 1).
--   2) «جرد خزينة النقدية»: «المبلغ الذى سيبقى بالخزينة» رقم ثابت من «اعدادات فلاى» (MoneyLeftInCashDrawer)، مش خانة بتتكتب.
--   3) «حساب المكسب والخسارة» بيفتح من أول الفترة المالية لحد دلوقتي: الفترات = EndOfPeriod في فارما فلاي (الشغالة من غير EndTime).
--   4) الشاشة الرئيسية: حالة النسخ الاحتياطي («جاري عمل نسخة احتياطية…» وآخر نسخة) للمالك والمدير.
-- الرجوع: drop function ph.import_pnl_extras(), ph.fiscal_period_now(), ph.backup_state();
--   drop table ph.fiscal_periods, stage.fiscal_periods; alter table ph.expense_categories drop column in_pnl;
--   alter table stage.expense_categories drop column in_pnl; alter table ph.settings drop column drawer_keep;
--   ph.report_pnl و ph.cash_categories_list و ph.save_cash_category و ph.handover_info و ph.cash_handover و ph.save_settings
--   يرجعوا زي 202612080300 و 202612080100 و 202612091600؛ delete from ph.menu_rpcs where path = 'rpc/fiscal_period_now';

-- ================================================================== 1) «حساب ربح وخسارة» على البند
alter table ph.expense_categories add column in_pnl boolean not null default true;
comment on column ph.expense_categories.in_pnl is '«حساب ربح وخسارة» في «تعريف المجالات»: البند بيدخل في «حساب المكسب والخسارة» (Postable في فارما فلاي)';
alter table stage.expense_categories add column in_pnl boolean not null default true;

create or replace function ph.cash_categories_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind, 'active', c.active, 'in_pnl', c.in_pnl)
                                    order by c.active desc, c.id)
                   from ph.expense_categories c), '[]'::jsonb);
end $$;

-- {"id": null|3, "name": "…", "kind": "out"|"in", "active": true, "in_pnl": true}
create or replace function ph.save_cash_category(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   smallint := nullif(p ->> 'id', '')::smallint;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'out');
  v_pnl  boolean := coalesce((p ->> 'in_pnl')::boolean, true);
  c      ph.expense_categories;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اسم الحساب من 2 لـ 60 حرف'; end if;
  if v_kind not in ('out', 'in') then raise exception 'النوع: مدفوعات أو مقبوضات'; end if;
  if exists (select 1 from ph.expense_categories where name = v_name and id is distinct from v_id) then raise exception 'فيه بند بنفس الاسم'; end if;
  if v_id is null then
    insert into ph.expense_categories (name, kind, in_pnl) values (v_name, v_kind, v_pnl) returning * into c;
  else
    select * into c from ph.expense_categories where id = v_id for update;
    if not found then raise exception 'البند مش موجود'; end if;
    if c.kind <> v_kind and (exists (select 1 from ph.expenses where category_id = v_id) or exists (select 1 from ph.cash_others where category_id = v_id)) then
      raise exception 'البند عليه حركات: نوعه مايتغيرش';
    end if;
    update ph.expense_categories set name = v_name, kind = v_kind, active = coalesce((p ->> 'active')::boolean, active),
                                     in_pnl = coalesce((p ->> 'in_pnl')::boolean, in_pnl)
    where id = v_id returning * into c;
  end if;
  return jsonb_build_object('id', c.id, 'name', c.name);
end $$;

-- ================================================================== 2) «المبلغ الذى سيبقى بالخزينة» من الإعدادات
alter table ph.settings add column drawer_keep numeric(12, 2) not null default 0 check (drawer_keep >= 0 and drawer_keep < 1000000);
comment on column ph.settings.drawer_keep is '«المبلغ الذى سيبقى بالخزينة» في «جرد خزينة النقدية»: رقم ثابت (MoneyLeftInCashDrawer في فارما فلاي)';

-- نفس 202612091600 + drawer_keep
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric;
begin
  perform ph.require_role(array['owner']);
  if char_length(btrim(coalesce(p ->> 'pharmacy_name', ''))) < 2 then raise exception 'اكتب اسم المنشأة'; end if;
  if coalesce((p ->> 'day_starts_at')::integer, 6) not between 0 and 12 then raise exception 'بداية اليوم من 0 لـ 12 الصبح'; end if;
  select coalesce(array_agg(btrim(d) order by n), '{}') into v_dirs
  from jsonb_array_elements_text(coalesce(p -> 'backup_dirs', '[]'::jsonb)) with ordinality x (d, n) where btrim(d) <> '';
  if cardinality(v_dirs) not between 1 and 3 then raise exception 'مكان النسخ الاحتياطية: من مكان لـ 3'; end if;
  if exists (select 1 from unnest(v_dirs) d where d !~ '^[A-Za-z]:\\' or d ~ '[<>"|?*]' or char_length(d) > 200) then
    raise exception 'مكان النسخ لازم يبقى فولدر على الجهاز، زي D:\AgzaBackups';
  end if;
  select coalesce(array_agg(left(btrim(coalesce(x.l, '')), 60) order by x.n), '{}') into v_lines
  from jsonb_array_elements_text(coalesce(p -> 'receipt_lines', '[]'::jsonb)) with ordinality x (l, n) where x.n <= 5;
  if coalesce(p ->> 'receipt_order', 'sale') not in ('sale', 'abc', 'abc_grouped') then raise exception 'ترتيب الأصناف في الإيصال مش معروف'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
  v_keep := round(coalesce(nullif(p ->> 'drawer_keep', '')::numeric, 0), 2);
  if p ? 'drawer_keep' and (v_keep < 0 or v_keep >= 1000000) then raise exception 'المبلغ الذى سيبقى بالخزينة: من صفر لأقل من مليون'; end if;
  update ph.settings set
    pharmacy_name = left(btrim(p ->> 'pharmacy_name'), 120),
    name_en = nullif(left(btrim(coalesce(p ->> 'name_en', '')), 120), ''),
    address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    city = nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''),
    tel = nullif(left(btrim(coalesce(p ->> 'tel', '')), 40), ''),
    tel2 = nullif(left(btrim(coalesce(p ->> 'tel2', '')), 40), ''),
    cashier_name = coalesce(nullif(left(btrim(coalesce(p ->> 'cashier_name', '')), 40), ''), 'POS'),
    day_starts_at = coalesce((p ->> 'day_starts_at')::smallint, day_starts_at),
    backup_dirs = v_dirs,
    backup_every_hours = least(greatest(coalesce((p ->> 'backup_every_hours')::integer, 0), 0), 24),
    backup_keep = least(greatest(coalesce((p ->> 'backup_keep')::integer, 8), 1), 60),
    receipt_lines = case when p ? 'receipt_lines' then v_lines else receipt_lines end,
    receipt_after_cash = coalesce((p ->> 'receipt_after_cash')::boolean, receipt_after_cash),
    receipt_after_credit = coalesce((p ->> 'receipt_after_credit')::boolean, receipt_after_credit),
    receipt_copies = least(greatest(coalesce((p ->> 'receipt_copies')::integer, receipt_copies), 1), 5),
    receipt_order = coalesce(p ->> 'receipt_order', receipt_order),
    max_discount = case when p ? 'max_discount' then nullif(round(coalesce(nullif(p ->> 'max_discount', '')::numeric, 0), 2), 0) else max_discount end,
    drawer_keep = case when p ? 'drawer_keep' then v_keep else drawer_keep end,
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

-- نفس 202612080100 + 'keep' (المبلغ اللي بيفضل في الدرج، من الإعدادات)
create or replace function ph.handover_info() returns jsonb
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
    'drawer', (select name from ph.cash_accounts where id = v_drawer), 'drawer_id', v_drawer,
    'safe', (select name from ph.cash_accounts where id = v_safe),
    'shift_no', coalesce(sh.legacy_id, sh.id),
    'since', v_since,
    'sales', (select count(*) from ph.sales s where s.status = 'posted' and v_since is not null and s.at >= v_since),
    'keep', (select s.drawer_keep from ph.settings s where s.id = 1),
    'expected', case when v_boss then (select coalesce(sum(amount), 0) from ph.money_moves where account_id = v_drawer) end);
end $$;

-- ================================================================== 3) الفترات المالية (EndOfPeriod)
create table stage.fiscal_periods (
  code           bigint primary key,
  start_at       timestamp not null,
  end_at         timestamp,
  starting_stock numeric,
  ending_stock   numeric,
  net_sales      numeric,
  purchases      numeric,
  expenses       numeric,
  revenues       numeric
);

create table ph.fiscal_periods (
  id             smallint generated always as identity primary key,
  legacy_id      bigint unique,
  start_at       timestamptz not null,
  end_at         timestamptz,
  starting_stock numeric(14, 2),
  ending_stock   numeric(14, 2),
  net_sales      numeric(14, 2),
  purchases      numeric(14, 2),
  expenses       numeric(14, 2),
  revenues       numeric(14, 2),
  check (end_at is null or end_at >= start_at)
);
comment on table ph.fiscal_periods is 'الفترات المالية (EndOfPeriod في فارما فلاي): الشغالة end_at فاضي. «حساب المكسب والخسارة» بيفتح من أول الشغالة';
create unique index fiscal_periods_one_open on ph.fiscal_periods ((true)) where end_at is null;
alter table ph.fiscal_periods enable row level security;
create policy managers_read on ph.fiscal_periods for select to authenticated using ((select ph.has_role(array['owner', 'manager'])));
grant select on ph.fiscal_periods to authenticated;

-- بعد النقل (refresh-books بينادي عليها بعد import_exchanges): علامة «حساب ربح وخسارة» على البنود، والفترات المالية
create function ph.import_pnl_extras() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_off  integer;
  v_per  integer;
begin
  update ph.expense_categories c set in_pnl = e.in_pnl
  from stage.expense_categories e where c.legacy_id = e.code and c.in_pnl is distinct from e.in_pnl;
  get diagnostics v_off = row_count;

  -- لو فيه أكتر من فترة من غير نهاية (مايحصلش)، الأحدث بس اللي شغالة
  insert into ph.fiscal_periods (legacy_id, start_at, end_at, starting_stock, ending_stock, net_sales, purchases, expenses, revenues)
  select f.code, f.start_at at time zone v_tz,
         case when f.end_at is not null then greatest(f.end_at, f.start_at) at time zone v_tz
              when f.code <> (select max(x.code) from stage.fiscal_periods x where x.end_at is null) then f.start_at at time zone v_tz end,
         round(f.starting_stock, 2), round(f.ending_stock, 2), round(f.net_sales, 2), round(f.purchases, 2), round(f.expenses, 2), round(f.revenues, 2)
  from stage.fiscal_periods f
  order by f.code
  on conflict (legacy_id) do update set end_at = excluded.end_at, ending_stock = excluded.ending_stock, net_sales = excluded.net_sales,
    purchases = excluded.purchases, expenses = excluded.expenses, revenues = excluded.revenues;
  get diagnostics v_per = row_count;

  return jsonb_build_object('heads_off_pnl', (select count(*) from ph.expense_categories where not in_pnl), 'heads_changed', v_off,
                            'periods', v_per, 'open_since', (select to_char(start_at at time zone v_tz, 'YYYY-MM-DD') from ph.fiscal_periods where end_at is null));
end $$;
revoke all on function ph.import_pnl_extras() from public, anon, authenticated;

-- أول الفترة المالية الشغالة (بتاريخ ووقت الصيدلية). مفيش فترات = null والشاشة بتفتح على أول الشهر
create function ph.fiscal_period_now() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  return (select jsonb_build_object('no', coalesce(f.legacy_id, f.id), 'day', (f.start_at at time zone v_tz)::date,
                                    'time', to_char(f.start_at at time zone v_tz, 'HH24:MI'))
          from ph.fiscal_periods f where f.end_at is null order by f.start_at desc limit 1);
end $$;
revoke all on function ph.fiscal_period_now() from public, anon;
grant execute on function ph.fiscal_period_now() to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/fiscal_period_now', '{pnl}');

-- «حساب المكسب والخسارة»: نفس 202612080300، والمصروفات والإيرادات من البنود الشغالة اللي عليها «حساب ربح وخسارة» بس
-- (استعلام فارما فلاي: status = 1 and Postable = 1). الحركة اللي من غير بند بتفضل داخلة.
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
        where e.business_day between r.d_from - 1 and r.d_to + 1 and e.at >= r.t_from and e.at < r.t_to
          and (ec.id is null or (ec.active and ec.in_pnl)) group by 1) g;
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'total', g.total) order by g.total desc), '[]'::jsonb), coalesce(sum(g.total), 0)
  into v_rev, v_rtot
  from (select coalesce(ec.name, 'مقبوضات') as name, sum(o.amount) as total from ph.cash_others o left join ph.expense_categories ec on ec.id = o.category_id
        where o.kind = 'revenue' and o.at >= r.t_from and o.at < r.t_to
          and (ec.id is null or (ec.active and ec.in_pnl)) group by 1) g;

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
    'owner', v_owner,
    'off_pnl', (select count(*) from ph.expense_categories c where not (c.active and c.in_pnl)));
end $$;

-- ================================================================== 4) حالة النسخ الاحتياطي على الشاشة الرئيسية
-- {"running": true|false, "asked_at": …, "last_at": …, "ok": true|false} للمالك والمدير؛ غيرهم null
create function ph.backup_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ph.has_role(array['owner', 'manager']) then return null; end if;
  return jsonb_build_object(
    'running', exists (select 1 from ph.refresh_requests q where q.kind = 'backup' and q.done_at is null),
    'asked_at', (select min(q.asked_at) from ph.refresh_requests q where q.kind = 'backup' and q.done_at is null),
    'last_at', (select q.done_at from ph.refresh_requests q where q.kind = 'backup' and q.done_at is not null order by q.done_at desc, q.id desc limit 1),
    'ok', (select q.result like 'تم%' from ph.refresh_requests q where q.kind = 'backup' and q.done_at is not null order by q.done_at desc, q.id desc limit 1));
end $$;
revoke all on function ph.backup_state() from public, anon;
grant execute on function ph.backup_state() to authenticated;
