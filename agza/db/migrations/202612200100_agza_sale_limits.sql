-- 202612200100_agza_sale_limits — أجزا (2026-12-20): من كارت الصنف في فارما فلاي «كوتة المبيعات» (اليومية والشهرية) و«اقل مبيعات من الصنف»،
--   وحد «أدنى ربح» لخصم الصنف (MinimumProfitPercent، رسالة «نسبة الخصم تعدت النسبة المتاحة»).
--   فارما فلاي مابيبانش من ملفه بيمنع ولا بينبه: أجزا بينبه في الكوتة وأقل كمية (مابيمنعش بيع)، وبيرفض خصم الصنف اللي بينزل الربح
--   عن الحد (فاضي = مفيش حد). «الربح» = (سعر البيع بعد الخصم − تكلفة آخر شرا) ÷ التكلفة (قانون التكلفة).
-- الرجوع: drop function ph.sale_limits(bigint), ph.discount_ok(bigint, numeric, numeric), ph.min_profit(), ph.save_min_profit(numeric);
--   delete from ph.menu_rpcs where path in ('rpc/sale_limits', 'rpc/discount_ok');
--   alter table ph.items drop column daily_quota, drop column monthly_quota, drop column min_sale;
--   alter table ph.settings drop column min_profit_percent;
alter table ph.items
  add column daily_quota   numeric(12, 2) not null default 0 check (daily_quota >= 0),
  add column monthly_quota numeric(12, 2) not null default 0 check (monthly_quota >= 0),
  add column min_sale      numeric(12, 2) not null default 0 check (min_sale >= 0);
comment on column ph.items.daily_quota is '«كوتة المبيعات» اليومية بالعلب (صفر = من غير)';
comment on column ph.items.monthly_quota is '«كوتة المبيعات» الشهرية بالعلب (صفر = من غير)';
comment on column ph.items.min_sale is '«اقل مبيعات من الصنف» بالعلب في الفاتورة (صفر = من غير)';

alter table ph.settings
  add column min_profit_percent numeric(6, 2) check (min_profit_percent is null or (min_profit_percent > 0 and min_profit_percent <= 1000));

-- للبيع: حدود الصنف واللي اتباع منه النهارده والشهر ده (بالعلب)؛ من غير حدود = null
create function ph.sale_limits(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when i.daily_quota = 0 and i.monthly_quota = 0 and i.min_sale = 0 then null else
    jsonb_build_object('daily_quota', i.daily_quota, 'monthly_quota', i.monthly_quota, 'min_sale', i.min_sale,
      'sold_day', coalesce(round(sum(x.qty_units) filter (where x.business_day = d.day) / i.pack_parts, 2), 0),
      'sold_month', coalesce(round(sum(x.qty_units) / i.pack_parts, 2), 0)) end
  from ph.items i
  cross join (select ph.business_day() as day) d
  left join lateral (
    select l.qty_units, s.business_day from ph.sale_lines l join ph.sales s on s.id = l.sale_id
    where l.item_id = i.id and s.status = 'posted' and s.business_day between date_trunc('month', d.day)::date and d.day) x on true
  where i.id = p_item and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
  group by i.id, d.day
$$;
comment on function ph.sale_limits(bigint) is 'كوتة الصنف وأقل كمية واللي اتباع منه (لشاشة البيع)';

-- «نسبة الخصم تعدت النسبة المتاحة»: الخصم ده بيسيب أدنى ربح؟ (نعم/لا بس: البياع مايشوفش التكلفة)
create function ph.discount_ok(p_item bigint, p_pct numeric, p_price numeric default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select coalesce(p_price, i.public_price) * (1 - coalesce(p_pct, 0) / 100) / i.pack_parts >= c.cost * (1 + s.min_profit_percent / 100) - 0.0005
    from ph.items i cross join ph.settings s
    cross join lateral (select ph.law_unit_cost(i.id, ph.business_day()) as cost) c
    where i.id = p_item and s.id = 1 and s.min_profit_percent is not null and c.cost > 0 and coalesce(p_price, i.public_price) > 0), true)
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
comment on function ph.discount_ok(bigint, numeric, numeric) is 'خصم الصنف بيسيب «أدنى ربح» ولا لأ';

create function ph.min_profit() returns numeric
language sql stable security definer set search_path = '' as $$
  select min_profit_percent from ph.settings where id = 1 and ph.has_role(array['owner', 'manager'])
$$;

create function ph.save_min_profit(p_pct numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v numeric := nullif(round(coalesce(p_pct, 0), 2), 0);
begin
  perform ph.require_role(array['owner']);
  if v < 0 or v > 1000 then raise exception 'أدنى ربح رقم من صفر لـ 1000'; end if;
  update ph.settings set min_profit_percent = v where id = 1;
  return v;
end $$;

revoke all on function ph.sale_limits(bigint), ph.discount_ok(bigint, numeric, numeric), ph.min_profit(), ph.save_min_profit(numeric) from public, anon;
grant execute on function ph.sale_limits(bigint), ph.discount_ok(bigint, numeric, numeric), ph.min_profit(), ph.save_min_profit(numeric) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/sale_limits', '{sales}'), ('rpc/discount_ok', '{sales}');
