-- 202612240300_agza_free_purchase_stock_value
-- المطلوب: فاتورة مشتريات كلها هدايا (خصم 100%، إجماليها صفر) تتحفظ عادي: البضاعة بتدخل المخزون، ومفيش حركة على حساب المورد.
-- السبب: الترحيل كان بيكتب حركة بصفر في دفتر الحسابات، والدفتر بيرفضها (party_ledger_amount_check) فالفاتورة ماكانتش بتتحفظ.
-- وقيمة المخزون بمتوسط الشرا وبآخر الفواتير: وحدات السطر بتتقرّب الأول (20 وحدة من علبة 7 متسجلة 2.857143 علبة = 20.000001)، وكانت بتفرق قرش.
-- الرجوع: ph.post_purchase_invoice و ph.report_stock و ph.item_stock_cost من آخر ملف قبل ده عرّفهم.

CREATE OR REPLACE FUNCTION ph.post_purchase_invoice(p_id bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  inv     ph.purchase_invoices;
  l       ph.purchase_invoice_lines;
  it      ph.items;
  v_units numeric;
  v_batch bigint;
  v_total numeric := 0;
  v_branch smallint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into strict inv from ph.purchase_invoices where id = p_id for update;
  if inv.status <> 'draft' then raise exception 'الفاتورة دي اترحّلت قبل كده (%)', inv.no; end if;
  if not exists (select 1 from ph.purchase_invoice_lines where invoice_id = p_id) and inv.header_adjust = 0 then
    raise exception 'الفاتورة فاضية';
  end if;
  perform set_config('ph.price_source', 'purchase', true);

  for l in select * from ph.purchase_invoice_lines where invoice_id = p_id order by id loop
    select * into strict it from ph.items where id = l.item_id;
    -- «فاتورة بالقيمة» زي فارما فلاي (2026-12-17): صنف مالوش مخزون (pass_through أو track_stock = false، زي كود 1 «أصناف متنوعة»):
    -- سطره من غير تشغيلة ولا حركة مخزون، وقيمته في إجمالي الفاتورة وحساب المورد زي أي سطر
    if not (it.pass_through or not it.track_stock) then
      v_units := (l.packs + l.bonus_packs) * it.pack_parts;
      insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
      values (it.id, l.expiry, l.public_price, round(l.cost_total / v_units, 4), 'purchase')
      returning id into v_batch;
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (it.id, v_batch, inv.location_id, v_units, round(l.cost_total / v_units, 4), 'purchase', p_id);
      -- السطر بيتربط بالتشغيلة (التريجر بيسمح لأن الرأس لسه مسودة)
      update ph.purchase_invoice_lines set batch_id = v_batch where id = l.id;
    end if;
    -- السعر الرسمي بيزيد بس (التشغيلة القديمة بتفضل بسعرها)
    if it.public_price is null or l.public_price > it.public_price then
      update ph.items set public_price = l.public_price where id = it.id;
    end if;
    v_total := v_total + l.cost_total;
  end loop;

  -- اللي على الفاتورة كلها (خصم بالسالب، إضافة أو قيمة من غير صنف بالموجب)
  v_total := v_total + inv.header_adjust;
  if v_total < 0 then raise exception 'إجمالي الفاتورة بالسالب (%)', v_total; end if;
  if inv.paid_amount > v_total then raise exception 'المدفوع (%) أكتر من الفاتورة (%)', inv.paid_amount, v_total; end if;
  if v_total <> 0 then   -- فاتورة كلها هدايا (خصم 100%): مفيش حركة على حساب المورد
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('supplier', inv.supplier_id, v_total, 'purchase', p_id);
  end if;
  if inv.paid_amount > 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id) values (inv.paid_account_id, -inv.paid_amount, 'purchase', p_id);
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('supplier', inv.supplier_id, -inv.paid_amount, 'payment', p_id);
  end if;

  select branch_id into v_branch from ph.locations where id = inv.location_id;
  update ph.purchase_invoices
     set status = 'posted', posted_at = now(), total = v_total, no = ph.next_doc_no('PI', v_branch, inv.invoice_date)
   where id = p_id
  returning no into inv.no;
  update ph.purchase_orders set status = 'received' where id = inv.order_id and status = 'sent';
  return inv.no;
end $function$;

CREATE OR REPLACE FUNCTION ph.report_stock(p_method text, p_store integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; v_loc integer; v_name text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_method not in ('card', 'average', 'invoices') then raise exception 'طريقة الحساب مش معروفة: %', p_method; end if;
  if p_store is null then
    select l.id, l.name into v_loc, v_name from ph.locations l where l.is_default_sale order by l.id limit 1;
    if v_loc is null then raise exception 'مفيش مخزن افتراضى: اختاره من «بيانات المخازن»'; end if;
  else
    select l.id, l.name into v_loc, v_name from ph.locations l where l.id = p_store;
    if v_loc is null then raise exception 'المخزن مش موجود'; end if;
  end if;

  with o as (   -- رصيد المخزن ده بس
    select sb.item_id, sum(sb.qty_units) as units,
           sum(case when b.unit_cost > 0 then sb.qty_units * b.unit_cost else 0 end) as batch_cost,
           sum(case when b.unit_cost > 0 then 0 else sb.qty_units end) as no_cost_units,
           sum(sb.qty_units * coalesce(it.public_price, b.public_price, 0)) as pub_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id join ph.items it on it.id = sb.item_id
    where sb.location_id = v_loc
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  back as (   -- اللي رجع للمورد من كل فاتورة (المرتجع المربوط بيها)، بالوحدات لكل صنف
    select r.purchase_id as invoice_id, b.item_id, sum(abs(rl.qty_units)) as units
    from ph.purchase_returns r
    join ph.purchase_return_lines rl on rl.return_id = r.id
    join ph.batches b on b.id = rl.batch_id
    join o on o.item_id = b.item_id
    where p_method <> 'card' and r.status = 'posted' and r.purchase_id is not null
    group by r.purchase_id, b.item_id
  ),
  pl as (   -- سطور الشرا، وكام وحدة من الصنف في نفس الفاتورة لحد السطر ده
    select l.id, l.item_id, l.invoice_id, v.invoice_date, l.cost_total, round((l.packs + l.bonus_packs) * i.pack_parts, 3) as units,
           sum(round((l.packs + l.bonus_packs) * i.pack_parts, 3)) over (partition by l.invoice_id, l.item_id order by l.id) as upto_inv
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    join ph.items i on i.id = l.item_id
    join o on o.item_id = l.item_id
    where p_method <> 'card'
  ),
  kept as (   -- اللي فضل من كل سطر بعد المرتجع (بيتطرح من أول سطر للصنف في الفاتورة): السطر اللي رجع كله مش شرا
    select pl.id, pl.item_id, pl.invoice_date, pl.units, pl.cost_total,
           pl.units - least(pl.units, greatest(coalesce(bk.units, 0) - (pl.upto_inv - pl.units), 0)) as left_units
    from pl left join back bk on bk.invoice_id = pl.invoice_id and bk.item_id = pl.item_id
  ),
  buys as (   -- سطور الشرا من الأحدث، وكام وحدة اتغطت قبل السطر ده
    select k.item_id, k.cost_total * k.left_units / k.units as cost_total, k.left_units as units,
           sum(k.left_units) over (partition by k.item_id order by k.invoice_date desc, k.id desc) as upto
    from kept k
    where k.left_units > 0
  ),
  avg_c as (select item_id, sum(cost_total) / nullif(sum(units), 0) as unit_cost from buys where p_method = 'average' group by item_id),
  cover as (   -- الكمية الموجودة في المخزن بتتقيّم من آخر فاتورة لورا لحد ما تتغطى
    select b.item_id,
           sum(b.cost_total / nullif(b.units, 0) * least(b.units, o.units - (b.upto - b.units))) as value,
           sum(least(b.units, o.units - (b.upto - b.units))) as covered
    from buys b join o on o.item_id = b.item_id
    where p_method = 'invoices' and b.upto - b.units < o.units
    group by b.item_id
  ),
  r as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.supplier_id, i.category_id, o.units, o.pub_units,
           round(case p_method   -- 8 خانات الأول: القسمة بتقطع آخر الكسر (461.7599999)، ونص القرش كان بيضيع في التقريب
             when 'card' then o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0)
             when 'average' then coalesce(a.unit_cost * o.units, o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0))
             else coalesce(c.value, 0) + (o.units - coalesce(c.covered, 0))
                    * coalesce(ph.law_unit_cost(i.id, ph.business_day()), o.batch_cost / nullif(o.units - o.no_cost_units, 0), 0)
           end, 8) as cost
    from o join ph.items i on i.id = o.item_id
    left join avg_c a on a.item_id = o.item_id
    left join cover c on c.item_id = o.item_id
    where i.track_stock
  )
  select jsonb_build_object('method', p_method, 'store_id', v_loc, 'store', v_name, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', r.id, 'name', r.name_en, 'price', r.public_price,
           'packs', trunc(r.units / r.pack_parts), 'units', r.units - trunc(r.units / r.pack_parts) * r.pack_parts,
           'value', round(r.pub_units / r.pack_parts, 2), 'cost', round(r.cost, 2),
           'profit', round(r.pub_units / r.pack_parts - r.cost, 2),
           'margin', case when r.pub_units > 0 then round((r.pub_units / r.pack_parts - r.cost) / (r.pub_units / r.pack_parts) * 100, 2) end,
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص'),
           'last_supplier', (select su.name from ph.purchase_invoice_lines pl
                             join ph.purchase_invoices pv on pv.id = pl.invoice_id and pv.status = 'posted'
                             join ph.suppliers su on su.id = pv.supplier_id
                             where pl.item_id = r.id order by pv.invoice_date desc, pl.id desc limit 1),
           'store', v_name) order by r.name_en), '[]'::jsonb))
  into v_res
  from r left join ph.suppliers s on s.id = r.supplier_id left join ph.categories c on c.id = r.category_id;
  return v_res;
end $function$;

CREATE OR REPLACE FUNCTION ph.item_stock_cost(p_item bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then (
    with i as (
      select x.id, x.name_en, x.public_price, greatest(x.pack_parts, 1) as pack_parts,
             ph.law_unit_cost(x.id, ph.business_day()) as law_u
      from ph.items x where x.id = p_item
    ),
    avg_c as (   -- متوسط تكلفة الوحدة من كل سطور الشرا المرحّلة (العبوات + البونص)
      select sum(l.cost_total) / nullif(sum(round((l.packs + l.bonus_packs) * i.pack_parts, 3)), 0) as u
      from ph.purchase_invoice_lines l
      join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
      join i on i.id = l.item_id
    ),
    r as (
      select lo.name as store, b.expiry, sb.qty_units as units,
             sb.qty_units * coalesce(i.public_price, b.public_price, 0) / i.pack_parts as sale,
             sb.qty_units * coalesce(i.law_u, case when b.unit_cost > 0 then b.unit_cost end, 0) as cost,
             sb.location_id, b.id as batch_id
      from ph.stock_balances sb
      join ph.batches b on b.id = sb.batch_id
      join ph.locations lo on lo.id = sb.location_id
      join i on i.id = sb.item_id
      where sb.qty_units <> 0
    )
    select jsonb_build_object(
             'name', i.name_en, 'pack_parts', i.pack_parts, 'price', i.public_price,
             'units', coalesce((select sum(r.units) from r), 0),
             'sale', round(coalesce((select sum(r.sale) from r), 0), 2),
             'cost', round(coalesce((select sum(r.cost) from r), 0), 2),
             'average', round((select sum(r.units) from r) * (select a.u from avg_c a), 2),
             'last_cost', round(i.law_u * i.pack_parts, 2),
             'avg_cost', round((select a.u from avg_c a) * i.pack_parts, 2),
             'law_missing', i.law_u is null,
             'rows', coalesce((select jsonb_agg(jsonb_build_object('store', r.store, 'expiry', r.expiry, 'units', r.units,
                                                                   'sale', round(r.sale, 2), 'cost', round(r.cost, 2))
                                                order by r.location_id, r.expiry nulls first, r.batch_id) from r), '[]'::jsonb))
    from i) end
$function$;
