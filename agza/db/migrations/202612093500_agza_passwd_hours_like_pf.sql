-- أجزا (2026-12-09): «تغيير كلمة السر» و«ساعات البيع» زي فارما فلاي:
--   ph.change_password(القديمة، الجديدة): أي مستخدم لنفسه. القديمة غلط = «كلمة السر القديمة غير صحيحة» (نص فارما فلاي).
--     الدخول على الأجهزة التانية بيتقفل (token_version)، والجهاز ده بياخد مفتاح جديد فمابيطلعش من البرنامج.
--   ph.month_sales: «hours» = مبيعات الشهر بساعة البيع (الفواتير ناقص المرتجعات، وعدد الفواتير) زي «ساعات البيع» في «نتيجة المبيعات الشهرية».
-- الرجوع: drop function ph.change_password(text, text)، و ph.month_sales من 202612072200_agza_month_sales.

create function ph.change_password(p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u auth.users;
begin
  select * into u from auth.users where id = auth.uid() and kind = 'person' and active;
  if not found or not exists (select 1 from ph.staff s where s.user_id = u.id and s.active) then
    raise exception 'مش مسموح' using errcode = '42501';
  end if;
  if extensions.crypt(coalesce(p_old, ''), u.password_hash) <> u.password_hash then raise exception 'كلمة السر القديمة غير صحيحة'; end if;
  if coalesce(p_new, '') = coalesce(p_old, '') then raise exception 'كلمة السر الجديدة زي القديمة'; end if;
  update auth.users set password_hash = auth.hash_password(p_new), token_version = token_version + 1, failed_logins = 0, locked_until = null
   where id = u.id
  returning * into u;
  return auth.make_token(u, interval '12 hours');
end $$;
revoke all on function ph.change_password(text, text) from public, anon;
grant execute on function ph.change_password(text, text) to authenticated;

create or replace function ph.month_sales(p_year integer default null, p_month integer default null, p_kind text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := ph.business_day();
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_y     integer := coalesce(p_year, extract(year from v_today)::integer);
  v_m     integer := coalesce(p_month, extract(month from v_today)::integer);
  v_kind  text := coalesce(nullif(p_kind, ''), 'all');
  v_from  date;
  v_to    date;
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_kind not in ('all', 'cash', 'credit') then raise exception 'نوع البيع مش معروف: %', v_kind; end if;
  if v_m not between 1 and 12 or v_y not between 2000 and 2100 then raise exception 'الشهر أو السنة غلط'; end if;
  v_from := make_date(v_y, v_m, 1);
  v_to := (v_from + interval '1 month' - interval '1 day')::date;

  with m as (
    select s.business_day as day, s.at, s.total as amount, 1 as n
    from ph.sales s
    where s.status = 'posted' and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or s.on_credit = 0)
      and (v_kind <> 'credit' or s.on_credit > 0)
    union all
    select r.business_day, r.at, -r.total, 0
    from ph.sale_returns r
    where r.business_day between v_from and v_to
      and (v_kind = 'all' or r.refund = v_kind)
  ), d as (
    select extract(day from m.day)::integer as d, sum(m.amount) as amount, sum(m.n) as n from m group by 1
  ), h as (
    select extract(hour from m.at at time zone v_tz)::integer as h, sum(m.amount) as amount, sum(m.n) as n from m group by 1
  )
  select jsonb_build_object(
    'year', v_y, 'month', v_m, 'kind', v_kind, 'today', v_today,
    'first_year', coalesce((select extract(year from min(s.business_day))::integer from ph.sales s where s.status = 'posted'), v_y),
    'days', coalesce(jsonb_agg(jsonb_build_object('d', d.d, 'amount', d.amount, 'n', d.n) order by d.d), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('h', h.h, 'amount', h.amount, 'n', h.n) order by h.h) from h), '[]'::jsonb),
    'total', coalesce(sum(d.amount), 0), 'n', coalesce(sum(d.n), 0), 'active_days', count(d.d))
  into v_res
  from d;
  return v_res;
end $$;
