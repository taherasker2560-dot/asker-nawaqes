-- 202612121600_agza_wholesale_quote — أجزا (2026-12-12): «عرض أسعار جملة» زي فارما فلاي (Quotation: نفس شاشة wholeSales2 بالظبط:
--   العميل، رقم العرض، التاريخ، المندوب المسئول، المخزن، نوع التسعير، طريقة الدفع، ضريبة المبيعات، رصيد المخزون للصنف، خصم اضافى
--   وتكاليف اضافية؛ و«تحويل الى فاتورة» LoadFromQuotation). العرض ورقة للعميل: مابيحرّكش رصيد ولا فلوس ولا حساب عميل.
--   الحساب نفس فاتورة الجملة (ph.post_sale p.wholesale): خصم السطر من نوع التسعير (ph.wholesale_disc) أو بالإيد («يمكنه اجراء خصم»)،
--   والخصم الاضافى والاضافة والدمغة من كارت العميل، والضريبة على (الاجمالي − الخصم + الاضافة). الدفتر بيحسب لوحده والشاشة بتعرض اللي رجع.
--   لمستنا: العرض اللي اتحوّل لفاتورة بيتعلّم عليه كود الفاتورة (ph.wholesale_quote_done) ومايتعدّلش تاني.
--   عروض الأسعار العادية (202612090100) زي ما هي: ph.quote_list بقت بتفرز بالنوع (من غير نوع = العادية).
-- الرجوع: drop function ph.save_wholesale_quote(jsonb), ph.wholesale_quote_get(bigint), ph.wholesale_quote_done(bigint, bigint);
--   ph.quote_list من 202612090100؛ alter table ph.quote_lines drop column disc_pct, drop column hand; alter table ph.quotes drop column kind,
--   drop column pricing_type, drop column pay_method, drop column sales_rep_id, drop column location_id, drop column tax_enabled,
--   drop column extra_disc_pct, drop column charge_pct, drop column charge, drop column tax_pct, drop column tax, drop column fixed_fee,
--   drop column sale_id; delete from ph.menu_rpcs where path in ('rpc/save_wholesale_quote', 'rpc/wholesale_quote_get', 'rpc/wholesale_quote_done');
--   update ph.menu_rpcs set keys = '{quotes}' where path = 'rpc/quote_list'; update ph.menu_rpcs set keys = '{wholesale}'
--   where path in ('rpc/wholesale_setup', 'rpc/wholesale_line').

alter table ph.quotes
  add column kind           text not null default 'retail' check (kind in ('retail', 'wholesale')),
  add column pricing_type   smallint check (pricing_type in (1, 2, 3)),
  add column pay_method     text references ph.payment_methods (code),
  add column sales_rep_id   integer references ph.employees (id),
  add column location_id    smallint references ph.locations (id),
  add column tax_enabled    boolean not null default false,
  add column extra_disc_pct numeric(5, 2) not null default 0,
  add column charge_pct     numeric(5, 2) not null default 0,
  add column charge         numeric(14, 2) not null default 0 check (charge >= 0),
  add column tax_pct        numeric(5, 2) not null default 0,
  add column tax            numeric(14, 2) not null default 0 check (tax >= 0),
  add column fixed_fee      numeric(14, 2) not null default 0,
  add column sale_id        bigint references ph.sales (id);
comment on column ph.quotes.kind is 'retail = «عرض أسعار» العادي؛ wholesale = «عرض أسعار جملة» (فارما فلاي Quotation)';
comment on column ph.quotes.sale_id is '«عرض أسعار جملة» اتحوّل لفاتورة الجملة دي';
alter table ph.quote_lines
  add column disc_pct numeric(5, 2) not null default 0 check (disc_pct between 0 and 100),
  add column hand     boolean not null default false;
comment on column ph.quote_lines.disc_pct is '«عرض أسعار جملة»: خصم السطر %؛ price = سعر الجمهور و line_total = القيمة بعد الخصم';

-- -----------------------------------------------------------------------------------------------------
-- p = نفس شاشة الجملة: {id (تعديل عرض متحفظ), client_uuid, customer_id, location_id, note,
--   lines: [{item_id, packs, units, disc (بالإيد بس), price (سعر متغيّر بس)}], wholesale: {date, pricing_type, pay_method, sales_rep_id, tax}}
create function ph.save_wholesale_quote(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id    bigint := nullif(p ->> 'id', '')::bigint;
  v_ws    jsonb := coalesce(p -> 'wholesale', '{}'::jsonb);
  v_day   date := coalesce(nullif(p #>> '{wholesale,date}', '')::date, ph.business_day());
  v_note  text := nullif(left(btrim(coalesce(p ->> 'note', '')), 300), '');
  q       ph.quotes;
  c       ph.customers;
  i       ph.items;
  l       jsonb;
  v_price smallint;
  v_pm    text;
  v_rep   integer;
  v_loc   smallint;
  v_taxon boolean;
  v_taxp  numeric := 0;
  v_n     integer := 0;
  v_packs numeric;
  v_units numeric;
  v_pack  numeric;
  v_def   numeric;
  v_off   numeric;
  v_val   numeric;
  v_sub   numeric := 0;
  v_disc  numeric;
  v_chg   numeric;
  v_tax   numeric;
  v_fixed numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is not null then
    select * into q from ph.quotes x where x.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', q.id, 'no', q.no, 'total', q.total, 'repeat', true); end if;
  end if;
  if coalesce(jsonb_array_length(p -> 'lines'), 0) = 0 then raise exception 'مفيش أصناف في العرض'; end if;
  select * into c from ph.customers x where x.id = nullif(p ->> 'customer_id', '')::bigint;
  if c.id is null then raise exception 'يجب اختيار عميل أولا'; end if;
  if not c.is_wholesale then raise exception '«%» مش عميل جملة: اختاره من «كروت العملاء ← عملاء الجملة»', c.name; end if;
  if not c.active then raise exception 'العميل ده ملغى'; end if;
  -- نوع التسعير وطريقة الدفع والمندوب والضريبة من العرض (والفاضي من كارت العميل)، زي فاتورة الجملة
  v_price := coalesce(nullif(v_ws ->> 'pricing_type', '')::smallint, c.pricing_type);
  if v_price is null or v_price not in (1, 2, 3) then raise exception 'لم يتم اختيار نوع التسعير'; end if;
  if v_price <> c.pricing_type and not ph.has_role(array['owner', 'manager']) then
    raise exception 'تغيير نوع التسعير للمالك والمدير بس' using errcode = '42501';
  end if;
  v_pm := coalesce(nullif(v_ws ->> 'pay_method', ''), c.pay_method);
  if v_pm is null then raise exception 'لم يتم اختيار طريقة الدفع'; end if;
  if v_pm = 'coupon' or not exists (select 1 from ph.payment_methods m where m.code = v_pm) then raise exception 'طريقة الدفع مش معروفة'; end if;
  if v_ws ? 'sales_rep_id' then
    v_rep := nullif(v_ws ->> 'sales_rep_id', '')::integer;
    if v_rep is not null and not exists (select 1 from ph.employees e where e.id = v_rep and e.active) then
      raise exception 'المندوب مش موجود أو موقوف';
    end if;
  else
    v_rep := c.sales_rep_id;
  end if;
  v_loc := nullif(p ->> 'location_id', '')::smallint;
  if v_loc is not null and not exists (select 1 from ph.locations x where x.id = v_loc) then raise exception 'المخزن مش موجود'; end if;
  v_loc := coalesce(v_loc, (select x.id from ph.locations x where x.is_default_sale order by x.id limit 1));
  v_taxon := coalesce((v_ws ->> 'tax')::boolean, c.tax_enabled);
  if v_taxon then v_taxp := coalesce((select s.wholesale_tax_pct from ph.settings s where s.id = 1), 0); end if;
  if v_day < date '2000-01-01' or v_day > ph.business_day() + 366 then raise exception 'تاريخ العرض مش مظبوط'; end if;

  if v_id is null then
    insert into ph.quotes (no, branch_id, quote_date, customer_id, note, client_uuid, created_by, kind)
    values (ph.next_doc_no('QT', (select min(b.id) from ph.branches b), v_day), (select min(b.id) from ph.branches b), v_day, c.id,
            v_note, v_uuid, auth.uid(), 'wholesale')
    returning * into q;
  else
    select * into q from ph.quotes x where x.id = v_id for update;
    if q.id is null or q.kind <> 'wholesale' then raise exception 'العرض ده مش موجود'; end if;
    if q.sale_id is not null then raise exception 'العرض % اتحوّل لفاتورة جملة: اعمل عرض جديد', q.no; end if;
    update ph.quotes x set quote_date = v_day, customer_id = c.id, customer_name = null, note = v_note,
      client_uuid = coalesce(v_uuid, x.client_uuid), updated_at = now()
    where x.id = q.id returning * into q;
    delete from ph.quote_lines x where x.quote_id = q.id;
  end if;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    v_packs := round(coalesce(nullif(l ->> 'packs', '')::numeric, 0), 2);
    v_units := round(coalesce(nullif(l ->> 'units', '')::numeric, 0), 2);
    if v_packs < 0 or v_units < 0 or v_packs + v_units <= 0 then raise exception 'سطر %: «%» اكتب الكمية', v_n, i.name_en; end if;
    if v_units > 0 and not i.sell_by_unit then raise exception '% مابيتباعش بالـ%', i.name_en, i.unit_name; end if;
    -- السعر زي البيع: سعر الصنف، والشاشة تغيّره للصنف «سعر متغيّر» و«أصناف متنوعة» بس
    if (l ->> 'price') is not null and (i.variable_price or i.pass_through) then
      v_pack := (l ->> 'price')::numeric;
      if v_pack < 0 then raise exception 'سعر غلط في %', i.name_en; end if;
    else
      v_pack := i.public_price;
    end if;
    if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', i.name_en; end if;
    v_def := ph.wholesale_disc(c.id, i.id, v_price);
    v_off := coalesce(round(nullif(l ->> 'disc', '')::numeric, 2), v_def);
    if v_off < 0 or v_off > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
    if v_off <> v_def and exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.role <> 'owner' and s.perms ->> 'sales_discount' = 'false') then
      raise exception 'غير مصرح لك بعمل خصم' using errcode = '42501';
    end if;
    v_val := ph.offer_value(ph.line_value(v_pack, i.pack_parts, v_packs, v_units), v_off);
    insert into ph.quote_lines (quote_id, line_no, item_id, packs, units, price, line_total, disc_pct, hand)
    values (q.id, v_n, i.id, v_packs, v_units, v_pack, v_val, v_off, v_off <> v_def);
    v_sub := v_sub + v_val;
  end loop;

  v_disc := round(v_sub * coalesce(c.extra_discount, 0) / 100, 2);
  v_chg := round((v_sub - v_disc) * coalesce(c.extra_charge, 0) / 100, 2);
  v_tax := round((v_sub - v_disc + v_chg) * v_taxp / 100, 2);
  v_fixed := coalesce(c.fixed_fee, 0);
  update ph.quotes x set subtotal = v_sub, discount = v_disc, total = v_sub - v_disc + v_chg + v_tax + v_fixed,
    pricing_type = v_price, pay_method = v_pm, sales_rep_id = v_rep, location_id = v_loc, tax_enabled = v_taxon,
    extra_disc_pct = coalesce(c.extra_discount, 0), charge_pct = coalesce(c.extra_charge, 0), charge = v_chg,
    tax_pct = v_taxp, tax = v_tax, fixed_fee = v_fixed
  where x.id = q.id returning * into q;
  return jsonb_build_object('id', q.id, 'no', q.no, 'total', q.total, 'repeat', false);
end $$;
revoke all on function ph.save_wholesale_quote(jsonb) from public, anon;
grant execute on function ph.save_wholesale_quote(jsonb) to authenticated;

-- العرض بسطوره بنفس شكل ph.wholesale_get (الشاشة واحدة)
create function ph.wholesale_quote_get(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('quote_id', q.id, 'no', q.no, 'date', q.quote_date,
    'customer_id', c.id, 'customer', c.name, 'customer_code', coalesce(c.legacy_id, c.id::text), 'address', c.address, 'city', c.city, 'area', c.area,
    'pricing_type', q.pricing_type, 'pay_method', q.pay_method, 'pay_name', m.name_ar, 'rep_id', q.sales_rep_id, 'rep', e.name,
    'location_id', q.location_id, 'location', lo.name, 'tax_enabled', q.tax_enabled, 'tax_pct', q.tax_pct, 'tax', q.tax,
    'extra_disc_pct', q.extra_disc_pct, 'discount', q.discount, 'charge_pct', q.charge_pct, 'charge', q.charge, 'fixed_fee', q.fixed_fee,
    'subtotal', q.subtotal, 'total', q.total, 'note', q.note,
    'sale_id', q.sale_id, 'sale_code', (select w.invoice_code from ph.sale_wholesale w where w.sale_id = q.sale_id),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('n', x.line_no, 'item_id', x.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar,
                         'pack_parts', i.pack_parts, 'unit_name', i.unit_name, 'packs', x.packs, 'units', x.units, 'price', x.price,
                         'disc', x.disc_pct, 'hand', x.hand, 'variable', i.variable_price or i.pass_through, 'value', x.line_total,
                         'public_value', ph.line_value(x.price, i.pack_parts, x.packs, x.units)) order by x.line_no)
                       from ph.quote_lines x join ph.items i on i.id = x.item_id where x.quote_id = q.id), '[]'::jsonb))
  from ph.quotes q
  join ph.customers c on c.id = q.customer_id
  left join ph.payment_methods m on m.code = q.pay_method
  left join ph.employees e on e.id = q.sales_rep_id
  left join ph.locations lo on lo.id = q.location_id
  where q.id = p_id and q.kind = 'wholesale' and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
revoke all on function ph.wholesale_quote_get(bigint) from public, anon;
grant execute on function ph.wholesale_quote_get(bigint) to authenticated;

-- «تحويل الى فاتورة»: فاتورة الجملة اتحفظت من العرض ده (نفس العميل) ← العرض بيتعلّم عليه كودها
create function ph.wholesale_quote_done(p_quote bigint, p_sale bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q ph.quotes;
  w ph.sale_wholesale;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into q from ph.quotes x where x.id = p_quote and x.kind = 'wholesale' for update;
  if q.id is null then raise exception 'العرض ده مش موجود'; end if;
  select * into w from ph.sale_wholesale x where x.sale_id = p_sale;
  if w.sale_id is null then raise exception 'دي مش فاتورة جملة'; end if;
  if w.customer_id <> q.customer_id then raise exception 'الفاتورة لعميل غير عميل العرض'; end if;
  if q.sale_id is not null and q.sale_id <> p_sale then
    raise exception 'العرض % اتحوّل قبل كده لفاتورة %', q.no, (select x.invoice_code from ph.sale_wholesale x where x.sale_id = q.sale_id);
  end if;
  update ph.quotes x set sale_id = p_sale, updated_at = now() where x.id = q.id;
  return jsonb_build_object('quote_id', q.id, 'no', q.no, 'sale_id', p_sale, 'code', w.invoice_code);
end $$;
revoke all on function ph.wholesale_quote_done(bigint, bigint) from public, anon;
grant execute on function ph.wholesale_quote_done(bigint, bigint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- ph.quote_list: نفس 202612090100 + النوع (kind: من غير = «عرض أسعار» العادي) وكود الفاتورة اللي العرض اتحوّل لها
create or replace function ph.quote_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day() - 90);
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, ph.business_day());
  v_q    text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'retail');
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.no, 'date', x.quote_date, 'customer', x.customer, 'lines', x.lines, 'total', x.total,
                                        'sale_code', x.sale_code)
             order by x.quote_date desc, x.id desc)
    from (select q.id, q.no, q.quote_date, coalesce(c.name, q.customer_name) as customer, q.total,
                 (select count(*) from ph.quote_lines l where l.quote_id = q.id) as lines,
                 (select w.invoice_code from ph.sale_wholesale w where w.sale_id = q.sale_id) as sale_code
          from ph.quotes q left join ph.customers c on c.id = q.customer_id
          where q.kind = v_kind
            and ((v_q is not null and (q.no ilike '%' || v_q || '%' or coalesce(c.name, q.customer_name, '') ilike '%' || v_q || '%'))
              or (v_q is null and q.quote_date between v_from and v_to))
          order by q.quote_date desc, q.id desc limit 500) x), '[]'::jsonb);
end $$;

-- القوايم: «عرض أسعار جملة» (wsquote) بيستعمل إعدادات الجملة والصنف بخصمه، و«مبيعات الجملة» بتعلّم على العرض اللي اتحوّل
update ph.menu_rpcs set keys = '{quotes,wsquote}' where path = 'rpc/quote_list';
update ph.menu_rpcs set keys = '{wholesale,wsquote}' where path in ('rpc/wholesale_setup', 'rpc/wholesale_line');
insert into ph.menu_rpcs (path, keys) values
  ('rpc/save_wholesale_quote', '{wsquote}'), ('rpc/wholesale_quote_get', '{wsquote,wholesale}'), ('rpc/wholesale_quote_done', '{wholesale}');
