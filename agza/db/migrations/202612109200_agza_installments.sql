-- 202612109200_agza_installments — أجزا (2026-12-11): «جدولة المديونية» و«اقساط مستحقة على العملاء» زي فارما فلاي (البنود 275 و482).
--   فارما فلاي: «خيارات عميل» فيها «جدولة المديونية» (CreditCustomerInstallments: جدول الأقساط بتاريخ الاستحقاق والقيمة وإن كان اتحصل
--   وإمتى، و«اسم العميل» و«صافى المديونية» و«مبيعات غير مسددة» و«رصيد بالحساب» و«مجموع الاقساط»، وأزرار اضافة / تعديل / حذف
--   («متأكد من حذف هذا القسط؟»)، وشباك «بيانات قسط» بالتاريخ والقيمة)، و«اقساط مستحقة على العميل» لحد تاريخ؛ وكروت العملاء الآجلون فيها
--   «الاقساط المستحقة على كل العملاء» («اقساط مستحقة على العملاء حتى تاريخ …»: اسم العميل، تاريخ الاستحقاق، القيمة). الجدول CreditInstallments.
--   في أجزا:
--   1) ph.customer_installments: القسط (العميل، تاريخ الاستحقاق، القيمة، اتحصل ويوم إيه). القراية للمالك والمدير والصيدلي والكاشير، والكتابة
--      من الدوال بس (للمالك والمدير: فلوس).
--   2) ph.customer_schedule(عميل): الجدول + لوحة المديونية + «مجموع الاقساط»، ولمستنا: «من غير جدولة» (المديونية اللي مالهاش أقساط) والمتأخر بالأيام.
--   3) ph.save_installment / ph.delete_installment، ولمستنا: ph.split_installments («تقسيط تلقائي»: عدد الأقساط، أول استحقاق، كل شهر / أسبوعين /
--      أسبوع، والقيمة = اللي من غير جدولة؛ آخر قسط بياخد الكسور)، و"preview" = يحسب من غير ما يحفظ.
--   4) ph.installments_due: «اقساط مستحقة على العملاء حتى تاريخ» لكل العملاء أو لعميل واحد (اللي لسه ماتحصّلتش)، بالتليفون وأيام التأخير.
--   5) ph.v_customer_pick + inst_late / inst_late_amount / inst_first_due: شباك «مبيعات آجلة» بيقول «عليه قسط مستحق» (لمستنا).
--   6) النقل: ph.import_installments من CreditInstallments.
-- الرجوع: ph.v_customer_pick زي 202612109100؛ drop function ph.customer_schedule(bigint), ph.save_installment(jsonb), ph.delete_installment(bigint),
--   ph.split_installments(jsonb), ph.installments_due(jsonb), ph.import_installments()؛ drop table ph.customer_installments, stage.customer_installments؛
--   delete from ph.menu_rpcs where path in ('rpc/customer_schedule', 'rpc/save_installment', 'rpc/delete_installment', 'rpc/split_installments', 'rpc/installments_due').

create table stage.customer_installments (
  legacy_id     text not null,
  customer_code text not null,
  due_on        date,
  amount        numeric(14,2),
  collected     boolean not null default false,
  paid_on       date
);

create table ph.customer_installments (
  id          bigint generated always as identity primary key,
  customer_id bigint not null references ph.customers (id),
  due_on      date not null,
  amount      numeric(12,2) not null check (amount > 0),
  collected   boolean not null default false,
  paid_on     date,
  legacy_id   text,
  created_at  timestamptz not null default now(),
  by_user     uuid default auth.uid(),
  check (collected or paid_on is null)
);
create index on ph.customer_installments (customer_id, due_on);
create index customer_installments_open on ph.customer_installments (due_on) where not collected;
create unique index customer_installments_legacy on ph.customer_installments (legacy_id) where legacy_id is not null;
comment on table ph.customer_installments is 'جدولة المديونية (فارما فلاي CreditInstallments): أقساط العميل الآجل';
alter table ph.customer_installments enable row level security;
create policy staff_read on ph.customer_installments for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
grant select on ph.customer_installments to authenticated;

-- العميل في الاختيار: + الأقساط اللي جه ميعادها ولسه (شباك «مبيعات آجلة» بيقول «عليه قسط مستحق»)
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct, c.is_cash,
       c.has_subs, coalesce(i.n, 0) as inst_late, i.amount as inst_late_amount, i.first_due as inst_first_due
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
left join lateral (select count(*)::int as n, sum(x.amount) as amount, min(x.due_on) as first_due
                   from ph.customer_installments x
                   where x.customer_id = c.id and not x.collected and x.due_on <= ph.business_day()) i on true;

-- «جدولة المديونية» لعميل: {name, code, unsettled, account, balance, total (اللي لسه)، collected_total، unscheduled, today, can_edit, rows}
create function ph.customer_schedule(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_c     ph.customers;
  v_today date := ph.business_day();
  v_bal   numeric := 0;
  v_uns   numeric := 0;
  v_open  numeric := 0;
  v_done  numeric := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into v_c from ph.customers where id = p_customer;
  if not found then raise exception 'العميل مش موجود'; end if;
  v_bal := coalesce((select pb.balance from ph.party_balances pb where pb.party_type = 'customer' and pb.party_id = p_customer), 0);
  v_uns := coalesce((select sum(l.amount) from ph.party_ledger l
                     where l.party_type = 'customer' and l.party_id = p_customer and l.doc_type in ('sale', 'sale_return')
                       and not exists (select 1 from ph.settled_sales x where x.doc_type = l.doc_type and x.doc_id = l.doc_id)), 0);
  select coalesce(sum(amount) filter (where not collected), 0), coalesce(sum(amount) filter (where collected), 0) into v_open, v_done
  from ph.customer_installments where customer_id = p_customer;
  return jsonb_build_object(
    'id', v_c.id, 'name', v_c.name, 'code', coalesce(v_c.legacy_id, v_c.id::text), 'phone', ph.show_phone(v_c.phone),
    'unsettled', v_uns, 'account', v_uns - v_bal, 'balance', v_bal,
    'total', v_open, 'collected_total', v_done, 'unscheduled', greatest(v_bal - v_open, 0), 'today', v_today,
    'can_edit', ph.has_role(array['owner', 'manager']),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'due_on', x.due_on, 'amount', x.amount, 'collected', x.collected, 'paid_on', x.paid_on,
                                                          'late_days', case when not x.collected and x.due_on < v_today then v_today - x.due_on end)
                                       order by x.due_on, x.id)
                      from ph.customer_installments x where x.customer_id = p_customer), '[]'::jsonb));
end $$;
revoke all on function ph.customer_schedule(bigint) from public, anon;
grant execute on function ph.customer_schedule(bigint) to authenticated;

-- «بيانات قسط»: {"id": فاضي = جديد, "customer_id", "due_on", "amount", "collected": true/false, "paid_on": يوم التحصيل (فاضي = النهارده)}
create function ph.save_installment(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   bigint := nullif(p ->> 'id', '')::bigint;
  v_row  ph.customer_installments;
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_due  date;
  v_amt  numeric;
  v_col  boolean;
  v_paid date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_id is not null then
    select * into v_row from ph.customer_installments where id = v_id for update;
    if not found then raise exception 'القسط ده مش موجود'; end if;
    v_cust := v_row.customer_id;
  end if;
  if not exists (select 1 from ph.customers where id = v_cust and is_credit) then raise exception 'اختار عميل آجل'; end if;
  v_due := case when p ? 'due_on' then nullif(p ->> 'due_on', '')::date else v_row.due_on end;
  v_amt := case when p ? 'amount' then nullif(p ->> 'amount', '')::numeric else v_row.amount end;
  v_col := coalesce((p ->> 'collected')::boolean, v_row.collected, false);
  v_paid := case when not v_col then null when p ? 'paid_on' then coalesce(nullif(p ->> 'paid_on', '')::date, ph.business_day())
                 else coalesce(v_row.paid_on, ph.business_day()) end;
  if v_due is null then raise exception 'اكتب تاريخ الاستحقاق'; end if;
  if v_due < date '2000-01-01' or v_due > ph.business_day() + 3650 then raise exception 'تاريخ الاستحقاق مش مظبوط'; end if;
  if v_amt is null or v_amt <= 0 then raise exception 'قيمة القسط لازم أكبر من صفر'; end if;
  if v_amt >= 10000000 then raise exception 'قيمة القسط كبيرة أوي'; end if;
  if round(v_amt, 2) <> v_amt then raise exception 'القيمة بالقرش بس (رقمين بعد العلامة)'; end if;
  if v_id is null then
    insert into ph.customer_installments (customer_id, due_on, amount, collected, paid_on) values (v_cust, v_due, v_amt, v_col, v_paid)
    returning * into v_row;
  else
    update ph.customer_installments set due_on = v_due, amount = v_amt, collected = v_col, paid_on = v_paid where id = v_id returning * into v_row;
  end if;
  return jsonb_build_object('id', v_row.id, 'due_on', v_row.due_on, 'amount', v_row.amount, 'collected', v_row.collected, 'paid_on', v_row.paid_on);
end $$;
revoke all on function ph.save_installment(jsonb) from public, anon;
grant execute on function ph.save_installment(jsonb) to authenticated;

-- «حذف» (فارما فلاي بيمسح القسط: «متأكد من حذف هذا القسط؟»)
create function ph.delete_installment(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row ph.customer_installments;
begin
  perform ph.require_role(array['owner', 'manager']);
  delete from ph.customer_installments where id = p_id returning * into v_row;
  if not found then raise exception 'القسط ده مش موجود'; end if;
  return jsonb_build_object('id', v_row.id, 'due_on', v_row.due_on, 'amount', v_row.amount);
end $$;
revoke all on function ph.delete_installment(bigint) from public, anon;
grant execute on function ph.delete_installment(bigint) to authenticated;

-- «تقسيط تلقائي» (لمستنا): {"customer_id", "count": عدد الأقساط, "first_due", "every": "month" | "2weeks" | "week", "total": القيمة (فاضي = اللي من غير جدولة),
--   "preview": true = يحسب بس}. الأقساط متساوية بالقرش وآخر واحد بياخد الباقي
create function ph.split_installments(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_n     int := nullif(p ->> 'count', '')::int;
  v_first date := nullif(p ->> 'first_due', '')::date;
  v_every text := coalesce(nullif(p ->> 'every', ''), 'month');
  v_prev  boolean := coalesce((p ->> 'preview')::boolean, false);
  v_total numeric := nullif(p ->> 'total', '')::numeric;
  v_one   numeric;
  v_rows  jsonb := '[]'::jsonb;
  v_due   date;
  v_amt   numeric;
  i       int;
begin
  perform ph.require_role(case when v_prev then array['owner', 'manager', 'pharmacist'] else array['owner', 'manager'] end);
  if not exists (select 1 from ph.customers where id = v_cust and is_credit) then raise exception 'اختار عميل آجل'; end if;
  if v_n is null or v_n < 1 or v_n > 120 then raise exception 'عدد الأقساط من 1 لـ 120'; end if;
  if v_first is null then raise exception 'اكتب تاريخ أول قسط'; end if;
  if v_first < ph.business_day() - 31 or v_first > ph.business_day() + 3650 then raise exception 'تاريخ أول قسط مش مظبوط'; end if;
  if v_every not in ('month', '2weeks', 'week') then raise exception 'كل شهر أو أسبوعين أو أسبوع'; end if;
  if v_total is null then
    v_total := greatest(coalesce((select pb.balance from ph.party_balances pb where pb.party_type = 'customer' and pb.party_id = v_cust), 0)
                        - coalesce((select sum(amount) from ph.customer_installments where customer_id = v_cust and not collected), 0), 0);
  end if;
  if v_total <= 0 then raise exception 'مفيش مديونية من غير جدولة على العميل ده: اكتب القيمة'; end if;
  if round(v_total, 2) <> v_total or v_total >= 10000000 then raise exception 'القيمة مش مظبوطة'; end if;
  v_one := trunc(v_total / v_n, 2);
  if v_one <= 0 then raise exception 'القيمة أقل من عدد الأقساط'; end if;
  for i in 0 .. v_n - 1 loop
    v_due := case v_every when 'month' then (v_first + make_interval(months => i))::date
                          when '2weeks' then v_first + i * 14 else v_first + i * 7 end;
    v_amt := case when i = v_n - 1 then v_total - v_one * (v_n - 1) else v_one end;
    v_rows := v_rows || jsonb_build_object('due_on', v_due, 'amount', v_amt);
    if not v_prev then
      insert into ph.customer_installments (customer_id, due_on, amount) values (v_cust, v_due, v_amt);
    end if;
  end loop;
  return jsonb_build_object('n', v_n, 'total', v_total, 'saved', not v_prev, 'rows', v_rows);
end $$;
revoke all on function ph.split_installments(jsonb) from public, anon;
grant execute on function ph.split_installments(jsonb) to authenticated;

-- «اقساط مستحقة على العملاء حتى تاريخ» (أو لعميل واحد): {"to": يوم (فاضي = النهارده), "customer_id": اختياري}
create function ph.installments_due(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_to    date := coalesce(nullif(p ->> 'to', '')::date, ph.business_day());
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_today date := ph.business_day();
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (
    select jsonb_build_object('to', v_to, 'today', v_today, 'n', count(*), 'total', coalesce(sum(x.amount), 0),
                              'rows', coalesce(jsonb_agg(to_jsonb(x) order by x.due_on, x.name, x.id), '[]'::jsonb))
    from (select i.id, c.id as customer_id, coalesce(c.legacy_id, c.id::text) as code, c.name, ph.show_phone(c.phone) as phone,
                 i.due_on, i.amount, case when i.due_on < v_today then v_today - i.due_on else 0 end as late_days
          from ph.customer_installments i join ph.customers c on c.id = i.customer_id
          where not i.collected and i.due_on <= v_to and (v_cust is null or i.customer_id = v_cust)) x);
end $$;
revoke all on function ph.installments_due(jsonb) from public, anon;
grant execute on function ph.installments_due(jsonb) to authenticated;

-- النقل (بعد ph.import_customer_subs): CreditInstallments
create function ph.import_installments() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  insert into ph.customer_installments (customer_id, due_on, amount, collected, paid_on, legacy_id, by_user)
  select c.id, x.due_on, round(x.amount, 2), x.collected, case when x.collected then x.paid_on end, x.legacy_id, null
  from stage.customer_installments x join ph.customers c on c.legacy_id = x.customer_code
  where x.due_on is not null and round(coalesce(x.amount, 0), 2) > 0 and x.amount < 10000000
  on conflict (legacy_id) where legacy_id is not null do nothing;
  select jsonb_build_object('installments', (select count(*) from ph.customer_installments where legacy_id is not null),
                            'open', (select count(*) from ph.customer_installments where legacy_id is not null and not collected),
                            'skipped', (select count(*) from stage.customer_installments x
                                        where not exists (select 1 from ph.customer_installments i where i.legacy_id = x.legacy_id))) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('installments', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_installments() from public, anon, authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/customer_schedule', '{creditcards}'), ('rpc/save_installment', '{creditcards}'), ('rpc/delete_installment', '{creditcards}'),
  ('rpc/split_installments', '{creditcards}'), ('rpc/installments_due', '{creditcards}');
