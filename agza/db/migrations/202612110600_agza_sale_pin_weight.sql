-- 202612110600_agza_sale_pin_weight — أجزا (2026-12-11): دفعة 126 زي فارما فلاي:
--   1) «ادخل رقم التعريف الخاص بك» مع كل بيعة (فارما فلاي UsePinNumberInSales، والتذكرة بتتكتب باسم كارت الموظف صاحب الرقم
--      PosTickets.PinNumber = Cards.ID): ph.settings.pin_in_sales (مقفول من الأول)، ولما يتفتح شاشة البيع والمرتجع بتسأل عن رقم
--      التعريف قبل الحفظ، والفاتورة بتتسجل على الموظف في جدول جنبها (ph.sale_employees / ph.sale_return_employees: الفاتورة المترحّلة
--      مابتتعدلش).
--      ph.sale_pin_check بيتأكد من الرقم (الشباك)، وph.post_sale_pin / ph.post_sale_return_pin بيحفظوا ويكتبوا الموظف في نفس
--      العملية: الرقم الغلط = مفيش فاتورة. لمستنا: الموظف اللي ساب الشغل أو كارته في المحذوفة رقمه مايتقبلش.
--   2) «متابعة المبيعات» من «كروت الموظفين» (كانت رسالة بس): ph.sales_follow بفلتر employee_id، واسم الموظف (emp) في كل سطر.
--   3) نقل فارما فلاي: PinNumber بتاع التذاكر (stage.sales.pin_code) بيتربط بكارت الموظف (ph.import_sale_pins، بعد الموظفين).
--   4) «الوزن» في كارت الصنف (Items.Weight): ph.items.weight، وبيتنقل مع ph.import_item_card.
-- الرجوع: drop function ph.post_sale_pin(jsonb), ph.post_sale_return_pin(jsonb), ph.sale_pin_check(text), ph.pin_employee(text),
--   ph.import_sale_pins(); delete from ph.menu_rpcs where path in ('rpc/post_sale_pin', 'rpc/post_sale_return_pin', 'rpc/sale_pin_check');
--   drop table ph.sale_employees, ph.sale_return_employees; alter table stage.sales drop column pin_code;
--   alter table ph.settings drop column pin_in_sales; alter table ph.items drop column weight; alter table stage.items drop column weight;
--   sales_follow من 202612109500، وsave_settings من 202612110200، وreceipt_info من 202612109500، وimport_item_card من 202612110500.

alter table ph.settings add column pin_in_sales boolean not null default false;
comment on column ph.settings.pin_in_sales is '«استخدام رقم التعريف فى المبيعات» (فارما فلاي UsePinNumberInSales): البيع والمرتجع بيسألوا عن رقم الموظف قبل الحفظ';
create table ph.sale_employees (
  sale_id     bigint primary key references ph.sales (id) on delete cascade,
  employee_id integer not null references ph.employees (id)
);
create table ph.sale_return_employees (
  return_id   bigint primary key references ph.sale_returns (id) on delete cascade,
  employee_id integer not null references ph.employees (id)
);
create index sale_employees_emp on ph.sale_employees (employee_id);
create index sale_return_employees_emp on ph.sale_return_employees (employee_id);
comment on table ph.sale_employees is 'الموظف صاحب «رقم التعريف» اللي اتكتب وقت حفظ الفاتورة (فارما فلاي PosTickets.PinNumber)';
comment on table ph.sale_return_employees is 'الموظف صاحب «رقم التعريف» اللي اتكتب وقت حفظ المرتجع';
alter table ph.sale_employees enable row level security;
alter table ph.sale_return_employees enable row level security;
revoke all on ph.sale_employees, ph.sale_return_employees from public, anon, authenticated;
alter table stage.sales add column pin_code bigint;
alter table ph.items add column weight numeric(12, 3) check (weight >= 0 and weight <= 100000);
comment on column ph.items.weight is '«الوزن» في كارت الصنف (فارما فلاي Items.Weight)';
alter table stage.items add column weight numeric;

-- الموظف صاحب الرقم: كارت موظف (مش مندوب)، في الحالية، وماسابش الشغل
create function ph.pin_employee(p_pin text) returns ph.employees
language plpgsql stable security definer set search_path = '' as $$
declare v_pin text := btrim(coalesce(p_pin, '')); e ph.employees;
begin
  if v_pin !~ '^\d{1,12}$' then raise exception 'اكتب رقم التعريف (أرقام بس)'; end if;
  select * into e from ph.employees x where x.pin = v_pin::bigint and x.kind = 'employee';
  if not found then raise exception 'رقم التعريف غير صحيح'; end if;
  if not e.active or (e.left_on is not null and e.left_on <= ph.business_day()) then
    raise exception 'رقم التعريف ده لموظف ساب الشغل: مايتقبلش';
  end if;
  return e;
end $$;
revoke all on function ph.pin_employee(text) from public, anon, authenticated;

-- شباك «ادخل رقم التعريف الخاص بك»: بيرجّع اسم الموظف (الرقم نفسه مابيرجعش)
create function ph.sale_pin_check(p_pin text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e ph.employees;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  e := ph.pin_employee(p_pin);
  return jsonb_build_object('id', e.id, 'name', e.name);
end $$;
comment on function ph.sale_pin_check(text) is '«ادخل رقم التعريف الخاص بك»: الموظف صاحب الرقم (أو «رقم التعريف غير صحيح»)';

-- الحفظ برقم التعريف: post_sale / post_sale_return زي ما هم، والموظف بيتكتب في نفس العملية (الرقم الغلط = مفيش فاتورة)
create function ph.post_sale_pin(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare e ph.employees; v jsonb;
begin
  e := ph.pin_employee(p ->> 'pin');
  v := ph.post_sale(p - 'pin');
  insert into ph.sale_employees (sale_id, employee_id) values ((v ->> 'sale_id')::bigint, e.id) on conflict (sale_id) do nothing;
  return v || jsonb_build_object('employee', e.name);
end $$;
comment on function ph.post_sale_pin(jsonb) is 'البيع مع «رقم التعريف»: ph.post_sale والفاتورة باسم الموظف';

create function ph.post_sale_return_pin(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare e ph.employees; v jsonb;
begin
  e := ph.pin_employee(p ->> 'pin');
  v := ph.post_sale_return(p - 'pin');
  insert into ph.sale_return_employees (return_id, employee_id) values ((v ->> 'return_id')::bigint, e.id) on conflict (return_id) do nothing;
  return v || jsonb_build_object('employee', e.name);
end $$;
comment on function ph.post_sale_return_pin(jsonb) is 'المرتجع مع «رقم التعريف»: ph.post_sale_return والمرتجع باسم الموظف';

insert into ph.menu_rpcs (path, keys) values ('rpc/post_sale_pin', '{sales}'), ('rpc/post_sale_return_pin', '{returns}'),
  ('rpc/sale_pin_check', '{sales,returns}');

-- نقل فارما فلاي: التذكرة اللي عليها PinNumber = كارت الموظف (ph.employees.pf_code). مرة واحدة: اللي اتكتب مابيتغيرش
create function ph.import_sale_pins() returns jsonb
language plpgsql set search_path = '' as $$
declare v_run bigint := (select max(id) from ph.import_runs); n1 bigint; n2 bigint; v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  insert into ph.sale_employees (sale_id, employee_id)
  select s.id, e.id
  from stage.sales x join ph.employees e on e.pf_code = x.pin_code join ph.sales s on s.source = 'pharmafly' and s.legacy_no = x.legacy_no
  where x.pin_code is not null and x.kind = 'sale'
  on conflict (sale_id) do nothing;
  get diagnostics n1 = row_count;
  insert into ph.sale_return_employees (return_id, employee_id)
  select r.id, e.id
  from stage.sales x join ph.employees e on e.pf_code = x.pin_code join ph.sale_returns r on r.source = 'pharmafly' and r.legacy_no = x.legacy_no
  where x.pin_code is not null and x.kind = 'return'
  on conflict (return_id) do nothing;
  get diagnostics n2 = row_count;
  v_out := jsonb_build_object('sales', (select count(*) from ph.sale_employees se join ph.sales s on s.id = se.sale_id where s.source = 'pharmafly'),
                              'returns', (select count(*) from ph.sale_return_employees re join ph.sale_returns r on r.id = re.return_id where r.source = 'pharmafly'),
                              'new', n1 + n2,
                              'unknown', (select count(*) from stage.sales x where x.pin_code is not null
                                          and not exists (select 1 from ph.employees e where e.pf_code = x.pin_code)));
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('sale_pins', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_sale_pins() from public, anon, authenticated;

-- + فلتر employee_id («كروت الموظفين ← متابعة المبيعات»)، واسم الموظف صاحب رقم التعريف (emp) في كل سطر. الباقي زي 202612109500
create or replace function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_boy  integer := nullif(p ->> 'boy_id', '')::integer;
  v_emp  integer := nullif(p ->> 'employee_id', '')::integer;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 2000), 1), 5000);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'open', 'delivery', 'return') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.subtotal, s.total, s.paid + coalesce(o.got, 0) as paid, s.on_credit, s.discount, null::text as refund, s.by_user, s.note,
           s.open_name, case when s.open_kind = 'delivery' then 0 else s.unpaid - coalesce(o.got, 0) end as open_left,
           x.deliv, s.delivery_boy_id, s.delivered_at, case when s.open_kind = 'delivery' then s.unpaid - coalesce(o.got, 0) else 0 end as deliv_left,
           (select se.employee_id from ph.sale_employees se where se.sale_id = s.id) as employee_id
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    cross join lateral (select s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) as deliv) x
    where s.status = 'posted' and v_kind <> 'return'
      and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or (not x.deliv and s.on_credit = 0 and s.unpaid - coalesce(o.got, 0) = 0))
      and (v_kind <> 'open' or (not x.deliv and s.unpaid - coalesce(o.got, 0) > 0))
      and (v_kind <> 'credit' or s.on_credit > 0)
      and (v_kind <> 'delivery' or x.deliv)
      and (v_cust is null or s.customer_id = v_cust)
      and (v_boy is null or s.delivery_boy_id = v_boy)
      and (v_emp is null or exists (select 1 from ph.sale_employees se where se.sale_id = s.id and se.employee_id = v_emp))
      and (v_item is null or exists (select 1 from ph.sale_lines l where l.sale_id = s.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(s.no), v_q) > 0 or s.legacy_no = v_q)
    union all
    select 'return', r.id, r.no, r.legacy_no, r.at, r.business_day, r.customer_id,
           r.total, r.total, 0, 0, 0, r.refund, r.by_user, r.note, null, 0, false, null, null, 0,
           (select re.employee_id from ph.sale_return_employees re where re.return_id = r.id)
    from ph.sale_returns r
    where v_kind in ('all', 'return') and v_boy is null
      and r.business_day between v_from and v_to
      and (v_cust is null or r.customer_id = v_cust)
      and (v_emp is null or exists (select 1 from ph.sale_return_employees re where re.return_id = r.id and re.employee_id = v_emp))
      and (v_item is null or exists (select 1 from ph.sale_return_lines l where l.return_id = r.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(r.no), v_q) > 0 or r.legacy_no = v_q)
  ),
  cut as (
    select m.* from m order by m.at desc, m.id desc limit v_lim
  ),
  top as (
    select c.kind, c.id, c.no, c.legacy_no, c.at, c.day, c.customer_id, cu.name as customer, c.subtotal, c.total, c.paid, c.on_credit,
           c.discount, coalesce(x.items_discount, 0) as items_discount, c.refund, c.note, st.name as by_name, c.open_name, c.open_left,
           c.deliv as delivery, e.name as boy, c.delivered_at, c.deliv_left, em.name as emp
    from cut c
    left join ph.customers cu on cu.id = c.customer_id
    left join ph.staff st on st.user_id = c.by_user
    left join ph.employees e on e.id = c.delivery_boy_id
    left join ph.employees em on em.id = c.employee_id
    left join lateral (
      -- سعر السطر بعد العرض متخزن (unit_price = line_total / الكمية)، فقيمته قبل العرض = line_total / (1 − النسبة)
      select sum(greatest(round(l.line_total / (1 - l.offer_pct / 100), 2) - l.line_total, 0)) as items_discount
      from ph.sale_lines l
      where c.kind = 'sale' and l.sale_id = c.id and l.offer_pct > 0 and l.offer_pct < 100
    ) x on true
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_to, 'kind', v_kind, 'limit', v_lim,
    'n', count(*),
    'sales_n', count(*) filter (where m.kind = 'sale'),
    'sales_total', coalesce(sum(m.total) filter (where m.kind = 'sale'), 0),
    'on_credit', coalesce(sum(m.on_credit) filter (where m.kind = 'sale'), 0),
    'open_left', coalesce(sum(m.open_left) filter (where m.kind = 'sale'), 0),
    'deliv_left', coalesce(sum(m.deliv_left) filter (where m.kind = 'sale'), 0),
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at, t.id) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;

-- + pin_in_sales. الباقي زي 202612110200
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric; v_pmin integer; v_start integer; v_end integer;
begin
  perform ph.require_role(array['owner']);
  if char_length(btrim(coalesce(p ->> 'pharmacy_name', ''))) < 2 then raise exception 'اكتب اسم المنشأة'; end if;
  if coalesce((p ->> 'day_starts_at')::integer, 6) not between 0 and 12 then raise exception 'بداية اليوم من 0 لـ 12 الصبح'; end if;
  v_start := coalesce((p ->> 'day_starts_at')::integer, (select s.day_starts_at from ph.settings s where s.id = 1));
  if p ? 'day_ends_at' then
    if coalesce(p ->> 'day_ends_at', '') <> '' and (p ->> 'day_ends_at') !~ '^\d{1,2}$' then raise exception '«نهاية الشغل» ساعة بس'; end if;
    v_end := nullif(p ->> 'day_ends_at', '')::integer;
  else
    v_end := (select s.day_ends_at from ph.settings s where s.id = 1);
  end if;
  if v_end is not null and v_end - v_start > 24 then raise exception 'عدد ساعات العمل تعدت 24 ساعة يجب انقاصها'; end if;
  if v_end is not null and v_end <= v_start then raise exception '«نهاية الشغل» لازم تبقى بعد «بداية الشغل»'; end if;
  if coalesce(p ->> 'currency', 'EGP') not in ('EGP', 'SAR', 'AED') then raise exception 'العملة مش معروفة'; end if;
  select coalesce(array_agg(btrim(d) order by n), '{}') into v_dirs
  from jsonb_array_elements_text(coalesce(p -> 'backup_dirs', '[]'::jsonb)) with ordinality x (d, n) where btrim(d) <> '';
  if cardinality(v_dirs) not between 1 and 3 then raise exception 'مكان النسخ الاحتياطية: من مكان لـ 3'; end if;
  if exists (select 1 from unnest(v_dirs) d where d !~ '^[A-Za-z]:\\' or d ~ '[<>"|?*]' or char_length(d) > 200) then
    raise exception 'مكان النسخ لازم يبقى فولدر على الجهاز، زي D:\AgzaBackups';
  end if;
  select coalesce(array_agg(left(btrim(coalesce(x.l, '')), 60) order by x.n), '{}') into v_lines
  from jsonb_array_elements_text(coalesce(p -> 'receipt_lines', '[]'::jsonb)) with ordinality x (l, n) where x.n <= 5;
  if coalesce(p ->> 'receipt_order', 'sale') not in ('sale', 'abc', 'abc_grouped') then raise exception 'ترتيب الأصناف في الإيصال مش معروف'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) < 0 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) < 0 then
    raise exception 'نسبة الخصم مابتبقاش بالسالب';
  end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) > 100 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) > 100 then
    raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%';
  end if;
  v_keep := round(coalesce(nullif(p ->> 'drawer_keep', '')::numeric, 0), 2);
  if p ? 'drawer_keep' and (v_keep < 0 or v_keep >= 1000000) then raise exception 'المبلغ الذى سيبقى بالخزينة: من صفر لأقل من مليون'; end if;
  if p ? 'password_min' then
    if coalesce(p ->> 'password_min', '') !~ '^\d{1,2}$' or (p ->> 'password_min')::integer not between 4 and 32 then
      raise exception 'أقل عدد حروف لكلمة السر: من 4 لـ 32';
    end if;
    v_pmin := (p ->> 'password_min')::integer;
  end if;
  -- «استخدام رقم التعريف فى المبيعات» من غير ولا كارت موظف عليه رقم: البيع هيقف
  if coalesce((p ->> 'pin_in_sales')::boolean, false)
     and not exists (select 1 from ph.employees e where e.kind = 'employee' and e.active and e.pin is not null
                     and (e.left_on is null or e.left_on > ph.business_day())) then
    raise exception 'مفيش موظف ليه «رقم التعريف الشخصى»: اكتبه في «كروت الموظفين» الأول';
  end if;
  update ph.settings set
    pharmacy_name = left(btrim(p ->> 'pharmacy_name'), 120),
    name_en = nullif(left(btrim(coalesce(p ->> 'name_en', '')), 120), ''),
    address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    city = nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''),
    tel = nullif(left(btrim(coalesce(p ->> 'tel', '')), 40), ''),
    tel2 = nullif(left(btrim(coalesce(p ->> 'tel2', '')), 40), ''),
    cashier_name = coalesce(nullif(left(btrim(coalesce(p ->> 'cashier_name', '')), 40), ''), 'POS'),
    day_starts_at = v_start,
    day_ends_at = v_end,
    currency = coalesce(nullif(p ->> 'currency', ''), currency),
    backup_dirs = v_dirs,
    backup_every_hours = least(greatest(coalesce((p ->> 'backup_every_hours')::integer, 0), 0), 24),
    backup_keep = least(greatest(coalesce((p ->> 'backup_keep')::integer, 8), 1), 60),
    receipt_lines = case when p ? 'receipt_lines' then v_lines else receipt_lines end,
    receipt_after_cash = coalesce((p ->> 'receipt_after_cash')::boolean, receipt_after_cash),
    receipt_after_credit = coalesce((p ->> 'receipt_after_credit')::boolean, receipt_after_credit),
    receipt_copies = least(greatest(coalesce((p ->> 'receipt_copies')::integer, receipt_copies), 1), 5),
    receipt_order = coalesce(p ->> 'receipt_order', receipt_order),
    max_discount = case when p ? 'max_discount' then nullif(round(coalesce(nullif(p ->> 'max_discount', '')::numeric, 0), 2), 0) else max_discount end,
    hd_max_discount = case when p ? 'hd_max_discount' then nullif(round(coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0), 2), 0) else hd_max_discount end,
    drawer_keep = case when p ? 'drawer_keep' then v_keep else drawer_keep end,
    backup_on_exit = coalesce((p ->> 'backup_on_exit')::boolean, backup_on_exit),
    backup_idle_minutes = case when p ? 'backup_idle_minutes' then least(greatest(coalesce(nullif(p ->> 'backup_idle_minutes', '')::integer, 0), 0), 600) else backup_idle_minutes end,
    use_cash_customers = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers),
    -- «لازم يتختار» من غير «استخدام العملاء النقدى» مالوش معنى: بيتقفل معاه
    cash_customer_must = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers) and coalesce((p ->> 'cash_customer_must')::boolean, cash_customer_must),
    deferred_count = coalesce((p ->> 'deferred_count')::boolean, deferred_count),
    password_min = coalesce(v_pmin, password_min),
    pin_in_sales = coalesce((p ->> 'pin_in_sales')::boolean, pin_in_sales),
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

-- + pin_in_sales (شاشة البيع بتسأل عن رقم التعريف قبل الحفظ). الباقي زي 202612109500
create or replace function ph.receipt_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy_name', s.pharmacy_name, 'address', s.address, 'tel', s.tel, 'tel2', s.tel2,
           'cashier_name', s.cashier_name, 'lines', to_jsonb(s.receipt_lines), 'after_cash', s.receipt_after_cash,
           'after_credit', s.receipt_after_credit, 'copies', s.receipt_copies, 'order', s.receipt_order, 'max_discount', s.max_discount,
           'hd_max_discount', s.hd_max_discount,
           'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['card', 'wallet', 'instapay'], m.code))
                                    from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id
                                    where m.code not in ('cash', 'credit') and a.active), '[]'::jsonb),
           -- فيه كوبونات عليها رصيد: شباك الدفع بيعرض سطر «كوبون»
           'coupons', exists (select 1 from ph.gift_cards g where g.balance > 0 and (g.expires_on is null or g.expires_on >= ph.business_day())),
           'cash_customers', s.use_cash_customers, 'cash_customer_must', s.cash_customer_must, 'pin_in_sales', s.pin_in_sales)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- نقل فارما فلاي: نفس 202612110500 + «الوزن» (Items.Weight)
create or replace function ph.import_item_card() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i
  set rack = case when s.rack between 1 and 100000 then s.rack end,
      drawer = case when s.drawer between 1 and 100000 then s.drawer end,
      max_stock = least(100000, greatest(0, round(coalesce(s.max_stock, 0), 2))),
      order_size = least(100000, greatest(0, round(coalesce(s.order_size, 0), 2))),
      expiry_alert_months = case when s.expiry_alert_months between 1 and 60 then s.expiry_alert_months end,
      sale_blocked = s.sale_blocked,
      -- الاسم القديم لو مختلف عن الحالي بس (فارما فلاي ساعات بيكتبه زي الاسم)
      name_old = case when char_length(btrim(coalesce(s.name_old, ''))) between 2 and 250
                       and lower(btrim(s.name_old)) <> lower(i.name_en) then btrim(s.name_old) end
  from stage.items s
  where s.code = i.id
    and (coalesce(s.rack, 0) <> 0 or coalesce(s.drawer, 0) <> 0 or coalesce(s.max_stock, 0) <> 0 or coalesce(s.order_size, 0) <> 0
         or coalesce(s.expiry_alert_months, 0) <> 0 or s.sale_blocked or btrim(coalesce(s.name_old, '')) <> '');
  -- «تطبيق تاريخ للصلاحية» (Items.expiry) لكل الأصناف
  update ph.items i set has_expiry = s.has_expiry
  from stage.items s
  where s.code = i.id and s.has_expiry is not null and i.has_expiry is distinct from s.has_expiry;
  -- «ملاحظات» (Items.xMemo)
  update ph.items i set notes = left(btrim(s.notes), 4000)
  from stage.items s
  where s.code = i.id and btrim(coalesce(s.notes, '')) <> '' and i.notes is distinct from left(btrim(s.notes), 4000);
  -- «حساب الارباح» (Items.ProfitMethod/ProfitValue)
  update ph.items i set profit_method = s.profit_method, profit_value = round(s.profit_value, 2)
  from stage.items s
  where s.code = i.id and i.profit_method is null
    and ((s.profit_method = 'fixed' and s.profit_value between 0 and 100000) or (s.profit_method = 'pct' and s.profit_value between 0 and 100));
  -- «صنف له رقم متسلسل» و«صنف له ضمان» ومعلوماته
  update ph.items i set has_serial = coalesce(s.has_serial, false), has_guaranty = coalesce(s.has_guaranty, false),
                        guaranty_info = nullif(left(btrim(coalesce(s.guaranty_info, '')), 500), '')
  from stage.items s
  where s.code = i.id and (coalesce(s.has_serial, false) or coalesce(s.has_guaranty, false) or btrim(coalesce(s.guaranty_info, '')) <> '');
  -- «ارقام متسلسلة» (SerialNumbers): الرقم بعميله، ومرة واحدة (legacy_id)
  insert into ph.item_serials (item_id, serial, sold, customer_id, legacy_id)
  select distinct on (x.item_code, lower(btrim(x.serial))) x.item_code, left(btrim(x.serial), 25), x.sold, c.id, x.legacy_id
  from stage.item_serials x
  join ph.items i on i.id = x.item_code
  left join ph.customers c on c.legacy_id = x.customer_code
  where btrim(x.serial) <> ''
    and not exists (select 1 from ph.item_serials y where y.legacy_id = x.legacy_id
                    or (y.item_id = x.item_code and lower(y.serial) = lower(left(btrim(x.serial), 25))))
  order by x.item_code, lower(btrim(x.serial)), x.legacy_id;
  -- «الوزن» (Items.Weight): الموجب بس
  update ph.items i set weight = round(s.weight, 3)
  from stage.items s
  where s.code = i.id and s.weight > 0 and s.weight <= 100000 and i.weight is distinct from round(s.weight, 3);
  select jsonb_build_object('rack', (select count(*) from ph.items where rack is not null or drawer is not null),
                            'no_expiry', (select count(*) from ph.items where has_expiry = false),
                            'max_stock', (select count(*) from ph.items where max_stock > 0),
                            'order_size', (select count(*) from ph.items where order_size > 0),
                            'expiry_alert', (select count(*) from ph.items where expiry_alert_months is not null),
                            'sale_blocked', (select count(*) from ph.items where sale_blocked),
                            'name_old', (select count(*) from ph.items where name_old is not null),
                            'notes', (select count(*) from ph.items where notes is not null),
                            'profit_method', (select count(*) from ph.items where profit_method is not null),
                            'serial_items', (select count(*) from ph.items where has_serial),
                            'guaranty_items', (select count(*) from ph.items where has_guaranty),
                            'serials', (select count(*) from ph.item_serials where legacy_id is not null),
                            'weight', (select count(*) from ph.items where weight > 0)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_card() from public, anon, authenticated;

revoke all on function ph.sale_pin_check(text), ph.post_sale_pin(jsonb), ph.post_sale_return_pin(jsonb) from public, anon;
grant execute on function ph.sale_pin_check(text), ph.post_sale_pin(jsonb), ph.post_sale_return_pin(jsonb) to authenticated;
