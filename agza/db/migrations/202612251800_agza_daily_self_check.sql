-- 202612251800_agza_daily_self_check — أجزا (2026-12-25): الدفتر بيراجع نفسه كل يوم، ويقول للمالك لو لقى غلط.
-- قبل كده الفحص الذاتي (ph.health_run) كان بيشتغل مع تحديث الداتا بالليل بس، والتحديث واقف: محدش كان بيشغّله ولا بيشوف نتيجته.
--   ph.health_docs():  3 فحوص جديدة على المستندات اللي اتعملت في أجزا، مستند مستند:
--       «فلوس الخزن = المستندات»، «حساب العملاء والموردين = المستندات»، «حركة المخزن = المستندات».
--   ph.health_moves(): أنهي صنف في أنهي مستند حركته مش قد كميته. بالمكتوب في المستند وقتها (مش بعلامة «ليه رصيد» دلوقتي)، والصنف اللي
--       عدد أجزاء عبوته اتغيّر بيتقارن بالعلبة من غير تقريب. ph.health_check (فحص البيع) بيستعمله بدل ما كان بيقارن الفاتورة كلها على بعضها.
--   ph.health_run():   بيشغّل الفحوص القديمة والجديدة ويحفظ النتيجة (نفس الشكل). الفحص اللي يقف بيتكتب «ماكمّلش» مع السبب.
--   ph.health_daily(): مهمة اللاب كل دقيقتين (watch-books.ps1) بتناديها، وهي بتفحص مرة في اليوم: بين 3 و8 الصبح، أو بعد 30 ساعة من غير فحص أول ما
--       يعدّي 10 دقايق من غير بيع (وبعد 48 ساعة من غير ما تستنى).
--   ph.health_state(): آخر نتيجة للشاشة الرئيسية (المالك والمدير بس). «الورديات اتقفلت» تنبيه مش غلط حسابات، فمش بتتحسب.
-- الرجوع: drop function ph.health_docs(), ph.health_daily(), ph.health_state(); و ph.health_run و ph.health_check و ph.warm_sales_cache من اللي قبلها؛ drop function ph.health_moves(text).

-- حركة المخزن لكل صنف في كل مستند اتعمل في أجزا = كميته في سطوره. بيرجّع المختلف بس.
-- الكمية بالعلبة: الصنف اللي أجزاؤه اتغيّرت بعد المستند من غير تقريب (ph.item_parts_exact)، والباقي بالمكتوب.
-- مستند من غير حركة خالص للصنف: غلط، إلا لو السطر «من غير مخزون» (في البيع مكتوبة على السطر؛ وفي المرتجع الصنف مالوش رصيد دلوقتي،
-- أو السطر على التشغيلة العامة اللي من غير تاريخ: دي اللي بتتكتب لصنف كان مالوش رصيد وقتها)
create function ph.health_moves(p_kind text) returns table (doc_id bigint, item_id bigint)
language sql stable security definer set search_path = '' as $$
  with chg as (select distinct c.item_id from ph.item_parts_changes c),
  l as (
    select s.id as doc, x.item_id, x.id::text as k, x.qty_units as q, not x.no_stock and i.track_stock as must
    from ph.sales s join ph.sale_lines x on x.sale_id = s.id join ph.items i on i.id = x.item_id
    where p_kind = 'sale' and s.source <> 'pharmafly' and s.status = 'posted' and not x.no_stock
    union all
    select r.id, x.item_id, x.id::text, x.qty_units, i.track_stock and not i.pass_through and not (b.source = 'unbatched' and b.expiry is null)
    from ph.sale_returns r join ph.sale_return_lines x on x.return_id = r.id join ph.items i on i.id = x.item_id join ph.batches b on b.id = x.batch_id
    left join ph.sale_lines sl on sl.id = x.sale_line_id
    where p_kind = 'sale_return' and r.source = 'ph' and not coalesce(sl.no_stock, false)
    union all
    select p.id, x.item_id, null, round((x.packs + x.bonus_packs) * i.pack_parts, 2), true
    from ph.purchase_invoices p join ph.purchase_invoice_lines x on x.invoice_id = p.id join ph.items i on i.id = x.item_id
    where p_kind = 'purchase' and p.source = 'ph' and p.status = 'posted' and x.batch_id is not null
      and not exists (select 1 from ph.batches b where b.id = x.batch_id and b.source = 'unbatched')   -- سطر «بالقيمة» راجع: مالوش مخزون
    union all
    select r.id, b.item_id, x.return_id || ':' || x.batch_id, x.qty_units, i.track_stock and not i.pass_through and not (b.source = 'unbatched' and b.expiry is null)
    from ph.purchase_returns r join ph.purchase_return_lines x on x.return_id = r.id join ph.batches b on b.id = x.batch_id join ph.items i on i.id = b.item_id
    where p_kind = 'purchase_return' and r.source = 'ph' and r.status = 'posted'
  ),
  docs as (
    select s.id from ph.sales s where p_kind = 'sale' and s.source <> 'pharmafly' and s.status = 'posted'
    union all select r.id from ph.sale_returns r where p_kind = 'sale_return' and r.source = 'ph'
    union all select p.id from ph.purchase_invoices p where p_kind = 'purchase' and p.source = 'ph' and p.status in ('posted', 'deleted')
    union all select r.id from ph.purchase_returns r where p_kind = 'purchase_return' and r.source = 'ph' and r.status in ('posted', 'deleted')
  ),
  ls as (
    select l.doc, l.item_id, bool_or(l.must) as must, count(*) as n,
           sum(case when c.item_id is null then l.q else coalesce(e.exact * i.pack_parts, l.q) end) as q
    from l left join chg c on c.item_id = l.item_id left join ph.items i on i.id = c.item_id
    left join ph.item_parts_exact e on c.item_id is not null and e.col = p_kind || '_lines.qty_units' and e.k = l.k and e.written = l.q
    group by 1, 2
  ),
  ms as (
    select m.doc_id as doc, m.item_id, count(*) as n,
           sum(case when c.item_id is null then m.qty_units else coalesce(e.exact * i.pack_parts, m.qty_units) end)
             * case when p_kind in ('sale', 'purchase_return') then -1 else 1 end as q
    from ph.stock_moves m join docs d on d.id = m.doc_id
    left join chg c on c.item_id = m.item_id left join ph.items i on i.id = c.item_id
    left join ph.item_parts_exact e on c.item_id is not null and e.col = 'stock_moves.qty_units' and e.k = m.id::text and e.written = m.qty_units
    where m.doc_type = p_kind group by 1, 2
  )
  select coalesce(ls.doc, ms.doc), coalesce(ls.item_id, ms.item_id)
  from ls full join ms on ms.doc = ls.doc and ms.item_id = ls.item_id
  where case when ms.doc is null then ls.must and ls.q <> 0
             else abs(coalesce(ls.q, 0) - ms.q) > case when exists (select 1 from chg c where c.item_id = coalesce(ls.item_id, ms.item_id)) then 0.02 * (coalesce(ls.n, 0) + ms.n) else 0 end end
$$;
revoke all on function ph.health_moves(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION ph.health_check()
 RETURNS TABLE(check_name text, ok boolean, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '64MB'
 SET jit TO 'off'
AS $function$
declare
  n     bigint;
  n5    bigint;
  v_txt text;
begin
  -- من البرنامج: المالك والمدير بس. من اتصال مباشر بالقاعدة (سكريبتات اللاب): مسموح
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager']); end if;

  -- 1) رصيد كل تشغيلة = مجموع دفتر الحركة
  select count(*) into n from (
    select m.item_id from (select item_id, location_id, batch_id, sum(qty_units) q from ph.stock_moves group by 1, 2, 3) m
    full join ph.stock_balances b using (item_id, location_id, batch_id)
    where coalesce(m.q, 0) <> coalesce(b.qty_units, 0)) d;
  return query select 'الرصيد = دفتر الحركة', n = 0, n || ' تشغيلة مختلفة';

  -- 2) مفيش رصيد بالسالب (إلا لو الإعداد سامح)
  select count(*) into n from ph.stock_balances where qty_units < 0;
  return query select 'مفيش رصيد بالسالب',
    n = 0 or coalesce((select allow_negative_stock from ph.settings where id = 1), false), n || ' تشغيلة بالسالب';

  -- 3) حساب كل عميل ومورد = مجموع دفتره
  select count(*) into n from (
    select l.party_id from (select party_type, party_id, sum(amount) a from ph.party_ledger group by 1, 2) l
    full join ph.party_balances b using (party_type, party_id)
    where coalesce(l.a, 0) <> coalesce(b.balance, 0)) d;
  return query select 'الحسابات = دفتر الحسابات', n = 0, n || ' حساب مختلف';

  -- 4) حساب كل فاتورة بيع
  select count(*) filter (where s.subtotal <> coalesce(l.st, 0)
                             or s.total <> s.subtotal - s.discount + s.fee + s.vat
                             or s.vat <> coalesce(v.vt, 0)
                             or s.paid + s.on_credit + s.unpaid <> s.total
                             or s.paid <> coalesce(p.a, 0))
  into n
  from ph.sales s
  left join (select x.sale_id, sum(x.line_total) as st from ph.sale_lines x group by 1) l on l.sale_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_payments group by 1) p on p.sale_id = s.id
  left join (select x.sale_id, sum(v.vat) as vt from ph.sale_line_vat v join ph.sale_lines x on x.id = v.line_id group by 1) v on v.sale_id = s.id
  where s.status = 'posted';
  -- والمرتجع: ضريبته = مجموع ضريبة سطوره
  n := n + (select count(*) from ph.sale_returns r
            left join (select l.return_id, sum(v.vat) as vt from ph.sale_return_line_vat v join ph.sale_return_lines l on l.id = v.line_id group by 1) v on v.return_id = r.id
            where r.vat <> coalesce(v.vt, 0));
  -- 4) كل فاتورة بيع: الإجمالي = السطور − الخصم + الدمغة + الضريبة (والضريبة = مجموع ضريبة السطور، والمرتجع كمان)، والمدفوع + الآجل + الغير مسدد = الإجمالي، والدفع = المدفوع
  return query select 'حساب فواتير البيع مظبوط', n = 0, n || ' فاتورة';
  -- 5) كل سطر بيع ليه حركة مخزون بنفس الكمية (اللي مالوش رصيد أو «/» مالوش حركة)، صنف صنف (ph.health_moves). على البيع اللي اتعمل في أجزا بس:
  --    حركة تاريخ فارما فلاي من سلسلة أرصدته (سطر ما حرّكش الرصيد هناك مالوش حركة هنا)، وبتتراجع بالمقارنة مع فارما فلاي
  select count(distinct h.doc_id) into n5 from ph.health_moves('sale') h;
  return query select 'البيع طلّع من المخزون نفس الكمية', n5 = 0, n5 || ' فاتورة';

  -- 6) كل فاتورة شرا: الإجمالي = تكلفة السطور + اللي على الفاتورة كلها (header_adjust)
  select count(*) into n from ph.purchase_invoices i
  left join (select invoice_id, sum(cost_total) as c from ph.purchase_invoice_lines group by 1) l on l.invoice_id = i.id
  where i.status = 'posted' and i.total <> coalesce(l.c, 0) + i.header_adjust;
  return query select 'حساب فواتير الشرا مظبوط', n = 0, n || ' فاتورة';

  -- 7) أرقام المستندات مسلسلة من غير فراغات ولا تكرار (لكل نوع وسنة). الرقم فريد في كل جدول، فبيتعد في جدوله
  select string_agg(k || ' ناقص ' || gap, '، ') into v_txt from (
    select k, max(mx) - sum(c) as gap from (
      select split_part(no, '-', 1) || '-' || split_part(no, '-', 2) as k, max(split_part(no, '-', 3)::integer) as mx, count(*) as c
      from (select no from ph.sales union all select no from ph.sale_returns union all select no from ph.purchase_invoices
            union all select no from ph.purchase_returns union all select no from ph.payments union all select no from ph.expenses
            union all select no from ph.stock_adjustments union all select no from ph.transfers union all select no from ph.stock_counts) x
      where no ~ '^[A-Z]+-[0-9]{4}-[0-9]+$'
      group by 1) t
    group by k) g
  where gap <> 0;
  return query select 'الأرقام مسلسلة', v_txt is null, coalesce(v_txt, '');

  -- 8) مفيش بيع من تشغيلة منتهية (بعد البرنامج ما اشتغل، مش تاريخ فارمافلاي)
  select count(*) into n from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.batches b on b.id = l.batch_id
  where s.source = 'ph' and b.expiry is not null and b.expiry < s.business_day;
  return query select 'مفيش بيع منتهي', n = 0, n || ' سطر';

  -- 9) وضع النقل مقفول
  return query select 'وضع النقل مقفول', not coalesce((select import_mode from ph.settings where id = 1), false), '';

  -- 11) المبيعات الغير مسددة: اللي اتحصّل مايعدّيش الباقي، وكل تحصيل ليه حركة فلوس بنفس المبلغ (التوصيل في 12)
  select count(*) into n from (
    select s.id from ph.sales s join ph.sale_collections c on c.sale_id = s.id group by s.id, s.unpaid having sum(c.amount) > s.unpaid
    union all
    select c.id from ph.sale_collections c join ph.sales s on s.id = c.sale_id
    left join ph.money_moves mm on mm.doc_type = 'sale_rest' and mm.doc_id = c.id
    where s.open_kind is distinct from 'delivery' and mm.amount is distinct from c.amount) d;
  return query select 'تحصيل المبيعات الغير مسددة مظبوط', n = 0, n || ' فاتورة';

  -- 12) بيع التوصيل: الباقي المنصرف = المتوقع − الإجمالي، وفلوسه في الدرج = − الباقي المنصرف لحد التسليم و= الإجمالي بعده،
  --     والتحصيل = الإجمالي بعد التسليم بس
  select count(*) into n
  from ph.sales s
  left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'delivery' group by 1) m on m.doc_id = s.id
  left join (select sale_id, sum(amount) as a from ph.sale_collections group by 1) c on c.sale_id = s.id
  where s.status = 'posted' and s.open_kind = 'delivery'
    and (s.change_out <> s.expected - s.total
         or coalesce(m.a, 0) <> case when s.delivered_at is null then -s.change_out else s.total end
         or coalesce(c.a, 0) <> case when s.delivered_at is null then 0 else s.unpaid end);
  return query select 'حساب مبيعات التوصيل مظبوط', n = 0, n || ' فاتورة';

  -- 10) مفيش وردية مفتوحة من أكتر من يوم (تنبيه)
  select count(*) into n from ph.shifts where status = 'open' and opened_at < now() - interval '24 hours';
  return query select 'الورديات اتقفلت', n = 0, n || ' وردية مفتوحة من أكتر من يوم';
end $function$
;
revoke all on function ph.health_check() from public, anon;
grant execute on function ph.health_check() to authenticated;

create function ph.health_docs() returns table (check_name text, ok boolean, detail text)
language plpgsql stable security definer set search_path = '' as $$
declare v text; n bigint;
begin
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager']); end if;

  -- الفلوس: حركة الخزنة لكل مستند = اللي مكتوب فيه
  with d as (
    select 'بيع ' || s.no as t from ph.sales s
    left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'sale' group by 1) m on m.doc_id = s.id
    left join (select sale_id, sum(amount) as a from ph.sale_payments where account_id is not null group by 1) p on p.sale_id = s.id
    where s.source = 'ph' and s.open_kind is distinct from 'delivery' and coalesce(m.a, 0) <> case when s.status = 'posted' then coalesce(p.a, 0) else 0 end
    union all
    select 'مرتجع ' || r.no from ph.sale_returns r     -- نقدي من الخزنة أو على حساب العميل: الاتنين مع بعض = الإجمالي
    left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'sale_return' group by 1) m on m.doc_id = r.id
    left join (select doc_id, sum(amount) as a from ph.party_ledger where doc_type = 'sale_return' group by 1) g on g.doc_id = r.id
    where r.source = 'ph' and coalesce(m.a, 0) + coalesce(g.a, 0) <> -r.total
    union all
    select 'سداد ' || y.no from ph.payments y          -- الشيك: بقيمته هو (ممكن تتعدّل قبل الصرف)، واللي لسه مااتصرفش أو اتلغى مالوش حركة خزنة
    left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'payment' group by 1) m on m.doc_id = y.id
    left join (select c.payment_id, coalesce(sum(c.amount) filter (where c.status = 'collected'), 0) as a from ph.cheques c group by 1) c on c.payment_id = y.id
    where y.source = 'ph' and coalesce(m.a, 0) <> coalesce(c.a, y.amount) * case when y.kind = 'from_customer' then 1 else -1 end
    union all
    select 'مصروف ' || e.no from ph.expenses e
    left join (select doc_id, sum(amount) as a from ph.money_moves where doc_type = 'expense' group by 1) m on m.doc_id = e.id
    where e.legacy_no is null and coalesce(m.a, 0) <> -e.amount)
  select count(*), string_agg(d.t, '، ') filter (where d.rn <= 5) into n, v from (select d.t, row_number() over () as rn from d) d;
  return query select 'فلوس الخزن = المستندات', n = 0, case when n = 0 then '0 مستند' else n || ' مستند: ' || v end;

  -- الحسابات: اللي على العميل أو للمورد من كل مستند = اللي مكتوب فيه (والممسوح صفر)
  with d as (
    select 'بيع ' || s.no as t from ph.sales s
    left join (select doc_id, sum(amount) as a from ph.party_ledger where doc_type = 'sale' group by 1) g on g.doc_id = s.id
    where s.source = 'ph' and s.status = 'posted' and coalesce(g.a, 0) <> s.on_credit
    union all
    select 'شرا ' || i.no from ph.purchase_invoices i
    left join (select doc_id, sum(amount) as a from ph.party_ledger where doc_type = 'purchase' group by 1) g on g.doc_id = i.id
    where i.source = 'ph' and i.status in ('posted', 'deleted') and coalesce(g.a, 0) <> case when i.status = 'posted' then i.total else 0 end
    union all
    select 'مرتجع شرا ' || r.no from ph.purchase_returns r
    left join (select doc_id, sum(amount) as a from ph.party_ledger where doc_type = 'purchase_return' group by 1) g on g.doc_id = r.id
    left join (select l.return_id, sum(coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2))) as v
               from ph.purchase_return_lines l left join ph.batches b on b.id = l.batch_id group by 1) l on l.return_id = r.id
    where r.source = 'ph' and r.status in ('posted', 'deleted')
      and (coalesce(g.a, 0) <> case when r.status = 'posted' then -r.total else 0 end or (r.status = 'posted' and r.total <> coalesce(l.v, 0) + coalesce(r.header_adjust, 0)))
    union all
    select 'سداد ' || y.no from ph.payments y
    left join (select doc_id, sum(amount) as a from ph.party_ledger where doc_type = 'payment' group by 1) g on g.doc_id = y.id
    where y.source = 'ph' and coalesce(g.a, 0) <> y.amount * case when y.kind = 'to_customer' then 1 else -1 end)
  select count(*), string_agg(d.t, '، ') filter (where d.rn <= 5) into n, v from (select d.t, row_number() over () as rn from d) d;
  return query select 'حساب العملاء والموردين = المستندات', n = 0, case when n = 0 then '0 مستند' else n || ' مستند: ' || v end;

  -- المخزن: اللي دخل أو طلع بالمستند = كميته، صنف صنف
  with d as (
    select distinct 'شرا ' || i.no as t from ph.health_moves('purchase') h join ph.purchase_invoices i on i.id = h.doc_id
    union all
    select distinct 'مرتجع شرا ' || r.no from ph.health_moves('purchase_return') h join ph.purchase_returns r on r.id = h.doc_id
    union all
    select distinct 'مرتجع ' || r.no from ph.health_moves('sale_return') h join ph.sale_returns r on r.id = h.doc_id)
  select count(*), string_agg(d.t, '، ') filter (where d.rn <= 5) into n, v from (select d.t, row_number() over () as rn from d) d;
  return query select 'حركة المخزن = المستندات', n = 0, case when n = 0 then '0 مستند' else n || ' مستند: ' || v end;
end $$;
revoke all on function ph.health_docs() from public, anon, authenticated;

create or replace function ph.health_run() returns table (check_name text, ok boolean, detail text, checked_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare
  t0   timestamptz := clock_timestamp();
  v    jsonb;
  v_docs jsonb;
  v_err jsonb := '[]';
  v_at timestamptz;
begin
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager']); end if;
  -- الترتيب (n) بيتخزن جوه كل عنصر عشان القراية بعدين من غير with ordinality. الفحص اللي وقف نتيجته «ماكمّلش»: كان بيسيب آخر «سليم» مكتوب
  begin
    select jsonb_agg(jsonb_build_object('n', a.n, 'check_name', a.check_name, 'ok', a.ok, 'detail', a.detail) order by a.n) into v
    from ph.health_check() with ordinality as a(check_name, ok, detail, n);
  exception when others then v_err := v_err || jsonb_build_object('n', 91, 'check_name', 'فحص الأرصدة ماكمّلش', 'ok', false, 'detail', left(sqlerrm, 200));
  end;
  begin
    select jsonb_agg(jsonb_build_object('n', 100 + b.n, 'check_name', b.check_name, 'ok', b.ok, 'detail', b.detail) order by b.n) into v_docs
    from ph.health_docs() with ordinality as b(check_name, ok, detail, n);
  exception when others then v_err := v_err || jsonb_build_object('n', 104, 'check_name', 'فحص المستندات ماكمّلش', 'ok', false, 'detail', left(sqlerrm, 200));
  end;
  -- بعد الفحوص مش قبلها: التجهيز بياخد قفل على أيام التكلفة المحفوظة لحد آخر النداء ده، والفحوص ثواني طويلة
  begin
    perform ph.warm_sales_cache();
  exception when others then v_err := v_err || jsonb_build_object('n', 90, 'check_name', 'تجهيز تقارير المبيعات ماكمّلش', 'ok', false, 'detail', left(sqlerrm, 200));
  end;
  v := coalesce(v, '[]') || coalesce(v_docs, '[]') || v_err;
  insert into ph.health_runs (at, ms, bad, rows)
  values (clock_timestamp(), extract(epoch from clock_timestamp() - t0) * 1000,
          (select count(*) from jsonb_array_elements(v) e where not (e ->> 'ok')::boolean), v)
  returning at into v_at;
  delete from ph.health_runs where at < now() - interval '30 days';
  return query select r.check_name, r.ok, r.detail, v_at
               from jsonb_to_recordset(v) as r(n bigint, check_name text, ok boolean, detail text) order by r.n;
end $$;

-- تكلفة أيام البيع المحفوظة (تقارير الربح): فاتورة شرا بتاريخ قديم بتمسح الأيام اللي بعدها عشان تتحسب تاني. لو اتحفظت والتجهيز شغال كان ممكن
-- يوم يتحفظ بتكلفته القديمة بعد المسح. القفل بيخلّي واحد منهم يستنى التاني، فالمسح دايمًا بيشوف اللي اتجهّز، والتجهيز بيشوف الفاتورة
create or replace function ph.warm_sales_cache() returns integer
language plpgsql security definer set search_path to '' as $$
declare n integer;
begin
  if auth.uid() is not null then perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']); end if;
  lock table ph.sales_day_cost in share row exclusive mode;
  with d as (
    select x.business_day, count(*) as invoices, sum(x.total) as total
    from ph.sales x where x.status = 'posted' and x.business_day < ph.business_day() group by 1
  ), need as (
    select d.* from d left join ph.sales_day_cost k on k.business_day = d.business_day
    where k.business_day is null or k.invoices <> d.invoices or k.total <> d.total
  )
  insert into ph.sales_day_cost as k (business_day, invoices, total, cost, batch_cost, no_law_lines)
  select n.business_day, n.invoices, n.total, coalesce(c.law, 0), coalesce(c.batch, 0), coalesce(c.missing, 0)
  from need n
  cross join lateral (
    select sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(lc.law_cost, l.unit_cost, 0), 2) end) as law,
           sum(case when i.pass_through then l.line_total else round(l.qty_units * coalesce(l.unit_cost, 0), 2) end) as batch,
           count(*) filter (where lc.sale_line_id is null and (coalesce(l.unit_cost, 0) > 0 or eb.b)) as missing
    from ph.sales x join ph.sale_lines l on l.sale_id = x.id join ph.items i on i.id = l.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = l.id
    left join lateral (select true as b from ph.item_cost_points p where p.item_id = l.item_id limit 1) eb on lc.sale_line_id is null
    where x.status = 'posted' and x.business_day = n.business_day) c
  on conflict (business_day) do update set invoices = excluded.invoices, total = excluded.total, cost = excluded.cost,
    batch_cost = excluded.batch_cost, no_law_lines = excluded.no_law_lines, at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- بترجّع null لو مش وقته، «سليم» لو كله تمام، أو اللي لقاه (بيتكتب في لوج اللاب)
create function ph.health_daily() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_last timestamptz := (select max(h.at) from ph.health_runs h);
  v_hour integer := extract(hour from now() at time zone coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo'));
  v_bad  text;
begin
  if v_last > now() - (case when v_hour between 3 and 8 then interval '20 hours' else interval '30 hours' end) then return null; end if;
  -- بالنهار (اللاب كان مقفول بالليل): في وقت هادي، من غير ما يفضل مأجّل
  if v_hour not between 3 and 8 and v_last > now() - interval '48 hours'
     and exists (select 1 from ph.sales s where s.at > now() - interval '10 minutes') then return null; end if;
  if not pg_try_advisory_xact_lock(hashtext('ph.health_daily')) then return null; end if;   -- دورة تانية شغالة عليه
  select string_agg(r.check_name || ' (' || r.detail || ')', '، ') into v_bad from ph.health_run() r where not r.ok and r.check_name <> 'الورديات اتقفلت';
  return coalesce(v_bad, 'سليم');
end $$;
revoke all on function ph.health_daily() from public, anon, authenticated;

create function ph.health_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare h ph.health_runs;
begin
  if not ph.has_role(array['owner', 'manager']) then return null; end if;
  select * into h from ph.health_runs x order by x.at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('at', h.at, 'checks', jsonb_array_length(h.rows),
    'bad', coalesce((select jsonb_agg(jsonb_build_object('name', e ->> 'check_name', 'detail', e ->> 'detail') order by (e ->> 'n')::int)
                     from jsonb_array_elements(h.rows) e where not (e ->> 'ok')::boolean and e ->> 'check_name' <> 'الورديات اتقفلت'), '[]'::jsonb));
end $$;
revoke all on function ph.health_state() from public, anon;
grant execute on function ph.health_state() to authenticated;
