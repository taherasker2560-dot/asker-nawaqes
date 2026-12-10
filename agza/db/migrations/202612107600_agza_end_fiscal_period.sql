-- 202612107600_agza_end_fiscal_period — أجزا (2026-12-10): «انهاء الفترة المالية» (أدوات) زي فارما فلاي (جدول EndOfPeriod):
--   «متأكد من انهاء الفترة المالية الحالية؟» ← «انت على وشك البدء فى فترة مالية جديدة» ← الفترة الشغالة بتتقفل دلوقتي بأرقامها
--   (صافى المبيعات، المشتريات، المصروفات، المقبوضات، المخزون أول وآخر الفترة على قانون التكلفة، نفس «حساب المكسب والخسارة»)
--   وفترة جديدة بتبدأ دلوقتي بمخزون آخر اللي قبلها. «حساب المكسب والخسارة» بيفتح بعدها من أول الفترة الجديدة.
--   مفيش فترات خالص = أول فترة من أول عملية في الدفتر (فارما فلاي: أقدم فاتورة مشتريات أو بيع) لحد دلوقتي.
--   وزي فارما فلاي «نسخة كاملة» معاها: بيطلب نسخة احتياطية (ph.request_refresh('backup')، الشباك اللي بيعمل النسخ بياخدها).
--   للمالك والمشرف.
-- الرجوع: drop function ph.fiscal_periods_list(), ph.end_fiscal_period();
--   delete from ph.menu_rpcs where path in ('rpc/fiscal_periods_list', 'rpc/end_fiscal_period').

-- الفترات، الأحدث فوق: [{no, from, to, open, days, starting_stock, ending_stock, net_sales, purchases, expenses, revenues}]
create function ph.fiscal_periods_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('no', x.no, 'from', to_char(x.start_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'),
             'to', to_char(x.end_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'), 'open', x.end_at is null,
             'days', (coalesce(x.end_at, now()) at time zone v_tz)::date - (x.start_at at time zone v_tz)::date,
             'starting_stock', x.starting_stock, 'ending_stock', x.ending_stock, 'net_sales', x.net_sales, 'purchases', x.purchases,
             'expenses', x.expenses, 'revenues', x.revenues) order by x.start_at desc, x.id desc)
    from (select f.*, row_number() over (order by f.start_at, f.id) as no from ph.fiscal_periods f) x), '[]'::jsonb);
end $$;

create function ph.end_fiscal_period() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_now   timestamptz := date_trunc('minute', now());
  v_last  timestamptz := date_trunc('minute', now()) - interval '1 minute';
  f       ph.fiscal_periods;
  v_first timestamptz;
  v_p     jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  lock table ph.fiscal_periods in share row exclusive mode;
  select * into f from ph.fiscal_periods x where x.end_at is null order by x.start_at desc, x.id desc limit 1;
  if not found then
    v_first := date_trunc('minute', least((select min(s.at) from ph.sales s where s.status = 'posted'),
                                          (select min(i.posted_at) from ph.purchase_invoices i where i.status = 'posted')));
    if v_first is null then raise exception 'مفيش عمليات في الدفتر لسه: الفترة المالية بتبدأ مع أول بيع أو شرا'; end if;
    insert into ph.fiscal_periods (start_at, starting_stock) values (v_first, round(ph.stock_value_at(v_first, 'law'), 2)) returning * into f;
  end if;
  if v_now <= f.start_at then raise exception 'الفترة المالية الحالية لسه بادئة دلوقتي'; end if;

  -- نفس أرقام «حساب المكسب والخسارة» من أول الفترة لحد دلوقتي (قانون التكلفة)
  v_p := ph.report_pnl(jsonb_build_object(
    'from', (f.start_at at time zone v_tz)::date, 'from_time', to_char(f.start_at at time zone v_tz, 'HH24:MI'),
    'to', (v_last at time zone v_tz)::date, 'to_time', to_char(v_last at time zone v_tz, 'HH24:MI'), 'basis', 'law'));
  update ph.fiscal_periods x set end_at = v_now,
    starting_stock = coalesce(x.starting_stock, round((v_p #>> '{stock,begin}')::numeric, 2)),
    ending_stock = round((v_p #>> '{stock,end}')::numeric, 2),
    net_sales = round(coalesce((v_p #>> '{sales,total,net}')::numeric, 0), 2),
    purchases = round((v_p #>> '{purchases,total}')::numeric, 2),
    expenses = round((v_p #>> '{expenses,total}')::numeric, 2),
    revenues = round((v_p #>> '{revenues,total}')::numeric, 2)
  where x.id = f.id returning * into f;
  insert into ph.fiscal_periods (start_at, starting_stock) values (v_now, f.ending_stock);
  perform ph.request_refresh('backup');

  return jsonb_build_object(
    'closed', jsonb_build_object('from', to_char(f.start_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'), 'to', to_char(f.end_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'),
                                 'net_sales', f.net_sales, 'purchases', f.purchases, 'expenses', f.expenses, 'revenues', f.revenues,
                                 'starting_stock', f.starting_stock, 'ending_stock', f.ending_stock, 'income', round((v_p ->> 'income')::numeric, 2)),
    'open_since', to_char(v_now at time zone v_tz, 'YYYY-MM-DD HH24:MI'), 'backup', true,
    'list', ph.fiscal_periods_list());
end $$;

comment on function ph.end_fiscal_period() is '«انهاء الفترة المالية» زي فارما فلاي: الفترة الشغالة بتتقفل بأرقام «حساب المكسب والخسارة» وفترة جديدة بتبدأ';
revoke all on function ph.fiscal_periods_list(), ph.end_fiscal_period() from public, anon;
grant execute on function ph.fiscal_periods_list(), ph.end_fiscal_period() to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/fiscal_periods_list', '{endperiod}'), ('rpc/end_fiscal_period', '{endperiod}');
