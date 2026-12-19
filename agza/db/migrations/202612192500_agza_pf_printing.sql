-- «أجزا» (2026-12-19): ورق فارما فلاي الكبير (فاتورة نص A4، مطالبة العميل) محتاج رأس المنشأة واللوجو (mylogo.bmp في فارما فلاي).
-- اللوجو صورة صغيرة (data URL) في الإعدادات، المالك بس اللي بيغيره من «اعدادات فلاى ← بيانات المنشأة».
-- الرجوع: drop function ph.firm_head(); drop function ph.save_logo(text); delete from ph.menu_rpcs where path = 'rpc/save_logo';
--         alter table ph.settings drop column logo;

alter table ph.settings add column logo text;
alter table ph.settings add constraint settings_logo_small check (logo is null or (logo like 'data:image/%;base64,%' and char_length(logo) <= 400000));

create function ph.firm_head() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.pharmacy_name, 'name_en', s.name_en, 'address', s.address, 'city', s.city,
           'tel', s.tel, 'tel2', s.tel2, 'logo', s.logo)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
revoke all on function ph.firm_head() from public, anon;
grant execute on function ph.firm_head() to authenticated;

create function ph.save_logo(p_logo text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner']);
  if nullif(p_logo, '') is not null then
    if p_logo not like 'data:image/%;base64,%' then raise exception 'اللوجو لازم يبقى صورة'; end if;
    if char_length(p_logo) > 400000 then raise exception 'صورة اللوجو كبيرة: صغّرها شوية'; end if;
  end if;
  update ph.settings set logo = nullif(p_logo, '') where id = 1;
  return ph.firm_head();
end $$;
revoke all on function ph.save_logo(text) from public, anon;
grant execute on function ph.save_logo(text) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/save_logo', '{settings}') on conflict (path) do nothing;

-- «إيصال تقفيل الوردية» 80 مم (قالب فارما فلاي ShiftCloseReceipt): المبيعات النقدية والتوصيل والآجل (الإجمالي والمدفوع)، سطر لكل
-- عميل آجل، المصروفات/الإيرادات، المعدود والفارق، وإجمالي المرتجعات. p_shift فاضي = آخر وردية سلّمها المستخدم ده (بعد التسليم).
-- الفارق للمالك والمدير بس زي «تسليم خزينة النقدية»
create function ph.shift_receipt(p_shift bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_boss boolean := ph.has_role(array['owner', 'manager']);
  sh     ph.shifts;
  v_end  timestamptz;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if p_shift is null then
    select * into sh from ph.shifts where status = 'closed' and closed_by = auth.uid() order by closed_at desc, id desc limit 1;
  else
    if not v_boss then raise exception 'مش مسموح'; end if;
    select * into sh from ph.shifts where id = p_shift;
  end if;
  if sh.id is null then raise exception 'مفيش وردية مقفولة'; end if;
  v_end := coalesce(sh.closed_at, now() + interval '1 minute');
  with s as (
    select case when x.open_kind = 'delivery' then 'delivery' when x.on_credit > 0 then 'credit' else 'cash' end as k,
           x.total, case when x.open_kind = 'delivery' then x.total - x.unpaid else x.paid end as paid, x.customer_id
    from ph.sales x where x.status = 'posted' and x.at >= sh.opened_at and x.at < v_end
  ),
  e as (
    select coalesce(sum(mm.amount), 0) as net from ph.money_moves mm
    where mm.account_id = sh.account_id and mm.doc_type in ('expense', 'other') and mm.at >= sh.opened_at and mm.at < v_end
  )
  select jsonb_build_object(
    'shift_no', coalesce(sh.legacy_id, sh.id), 'from', sh.opened_at, 'to', sh.closed_at, 'machine', sh.machine,
    'user', (select st.name from ph.staff st where st.user_id = coalesce(sh.closed_by, sh.opened_by)),
    'kinds', (select jsonb_object_agg(k.k, jsonb_build_object('total', coalesce((select sum(total) from s where s.k = k.k), 0),
                                                              'paid', coalesce((select sum(paid) from s where s.k = k.k), 0)))
              from (values ('cash'), ('delivery'), ('credit')) as k (k)),
    'customers', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'total', g.total, 'paid', g.paid) order by c.name), '[]'::jsonb)
                  from (select customer_id, sum(total) as total, sum(paid) as paid from s where s.k = 'credit' group by customer_id) g
                  join ph.customers c on c.id = g.customer_id),
    'total', coalesce((select sum(total) from s), 0), 'paid', coalesce((select sum(paid) from s), 0),
    'expenses', (select net from e), 'after', coalesce((select sum(paid) from s), 0) + (select net from e),
    'returns', coalesce((select sum(r.total) from ph.sale_returns r where r.at >= sh.opened_at and r.at < v_end), 0),
    'counted', sh.counted_cash, 'left', sh.left_cash, 'diff', case when v_boss then sh.counted_cash - sh.expected_cash end)
  into v_res;
  return v_res;
end $$;
revoke all on function ph.shift_receipt(bigint) from public, anon;
grant execute on function ph.shift_receipt(bigint) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/shift_receipt', '{handover,cashfollow}') on conflict (path) do nothing;

-- «عرض الأسعار»: عنوان العميل على الورقة
create or replace function ph.quote_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q ph.quotes;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into q from ph.quotes x where x.id = p_id;
  if not found then raise exception 'العرض ده مش موجود'; end if;
  return jsonb_build_object('id', q.id, 'no', q.no, 'date', q.quote_date, 'customer_id', q.customer_id,
    'customer', coalesce((select c.name from ph.customers c where c.id = q.customer_id), q.customer_name),
    'address', (select nullif(concat_ws(' - ', c.address, c.area), '') from ph.customers c where c.id = q.customer_id),
    'customer_name', q.customer_name, 'subtotal', q.subtotal, 'discount', q.discount, 'total', q.total, 'note', q.note,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts,
               'unit_name', i.unit_name, 'variable', i.variable_price or i.public_price is null, 'packs', l.packs, 'units', l.units,
               'price', l.price, 'line_total', l.line_total) order by l.line_no)
      from ph.quote_lines l join ph.items i on i.id = l.item_id where l.quote_id = q.id), '[]'::jsonb));
end $$;
