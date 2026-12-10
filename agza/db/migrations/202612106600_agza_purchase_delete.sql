-- 202612106600_agza_purchase_delete — أجزا (2026-12-10): «حذف» فاتورة مشتريات محفوظة بالكامل زي فارما فلاي (البند 239).
--   فارما فلاي: زرار «حذف» جنب «تعديل» في شاشة الفاتورة، «Are you sure to delete this Invoice»، وبيشيل الفاتورة وسطورها ويعدّل حساب
--   المورد، بنفس رسايل الصلاحية بتاعة التعديل («غير مسموح لك بتعديل فواتير المشتريات» / «بعد السداد» / «متاح فقط لمن له حق الاشراف»).
--   الدفاتر في أجزا مابتتمسحش، فالحذف = حركات عكسية:
--     1) ph.delete_purchase(p): كل سطر بيطلع من المخزون (على تشغيلته، في مخزن الفاتورة، بيوم حركة الشرا الأصلية)، والفاتورة بتطلع من
--        حساب المورد (بيوم الفاتورة في الحساب)، ونقط قانون التكلفة بتاعتها بتتشال وتكلفة البيع اللي بعدها لأصنافها بتتحسب تاني.
--        الرأس بيفضل (الأرقام تفضل مسلسلة) بحالة «deleted» وإجمالي صفر من غير سطور، ورقم فاتورة المورد بيتفضى (تتدخل تاني صح).
--        الفاتورة قبل الحذف في ph.purchase_edits (kind = delete_invoice).
--     2) مابتتمسحش: فاتورة اتباع أو اتنقل جزء منها (عدّلها وقلّل السطر على قد الموجود)، أو عليها اشعار مرتجع، أو اتسدد منها
--        للمورد (اتدفع وقت الحفظ أو اتقفلت في «سداد»)، والمنقولة من فارما فلاي (بتتمسح في فارما فلاي).
--     3) الفاتورة الممسوحة مابتظهرش في «بحث» ولا في التقارير (كلها على الفواتير المرحّلة)، ومقفولة زي المرحّلة.
-- الرجوع: drop function ph.delete_purchase(jsonb); ph.forbid_posted_header / ph.forbid_posted_lines / ph.purchase_edit_block من
--   202612106500؛ الحالة: check (status in ('draft', 'posted')) بعد ما مايبقاش فيه فاتورة ممسوحة؛
--   delete from ph.menu_rpcs where path = 'rpc/delete_purchase'.

-- -----------------------------------------------------------------------------------------------------
-- حالة «اتمسحت»
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'ph.purchase_invoices'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%draft%posted%';
  if c is not null then execute format('alter table ph.purchase_invoices drop constraint %I', c); end if;
end $$;
alter table ph.purchase_invoices add constraint purchase_invoices_status_check check (status in ('draft', 'posted', 'deleted'));

-- -----------------------------------------------------------------------------------------------------
-- القفل: المرحّلة والممسوحة مابيتعدلوش، إلا من ph.edit_purchase / ph.delete_purchase للفاتورة دي بس (جوه نفس العملية)
create or replace function ph.forbid_posted_header() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('posted', 'deleted') then
    if tg_table_name = 'purchase_invoices' and tg_op = 'UPDATE' and old.status = 'posted' and new.status in ('posted', 'deleted')
       and current_setting('ph.editing_purchase', true) = old.id::text then
      return new;
    end if;
    if old.status = 'deleted' then
      raise exception 'المستند % اتمسح: مابيتعدلش', coalesce(old.no, old.id::text) using errcode = '55000';
    end if;
    raise exception 'المستند % اترحّل: مابيتعدلش. اعمل مستند عكسي', coalesce(old.no, old.id::text) using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

create or replace function ph.forbid_posted_lines() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_id     bigint := (to_jsonb(coalesce(new, old)) ->> tg_argv[1])::bigint;
  v_status text;
begin
  if ph.importing() then return coalesce(new, old); end if;   -- النقل بيكتب المستند مرحّل من الأول
  if tg_argv[0] = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = v_id::text then
    return coalesce(new, old);                                 -- «تعديل» / «حذف» فاتورة مشتريات للفاتورة دي بس
  end if;
  execute format('select status from ph.%I where id = $1', tg_argv[0]) into v_status using v_id;
  if v_status in ('posted', 'deleted') then
    raise exception 'سطور مستند مرحّل مابتتعدلش (%)', tg_table_name using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- ليه الفاتورة دي ماتتعدلش (ولا تتمسح) للمستخدم ده؟ زي 202612106500، وزيادة «اتمسحت»
create or replace function ph.purchase_edit_block(p_id bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inv ph.purchase_invoices;
begin
  select * into v_inv from ph.purchase_invoices where id = p_id;
  if found and v_inv.status = 'deleted' then return 'فاتورة المشتريات دي اتمسحت'; end if;
  if not found or v_inv.status <> 'posted' then return 'الفاتورة دي مش موجودة'; end if;
  if not ph.has_role(array['owner', 'manager', 'pharmacist'])
     or (not ph.has_role(array['owner']) and (select s.perms ->> 'edit_purchases' from ph.staff s where s.user_id = auth.uid()) = 'false') then
    return 'غير مسموح لك بتعديل فواتير المشتريات';
  end if;
  if v_inv.source <> 'ph' then
    return 'الفاتورة دي منقولة من فارما فلاي: بتتعدل في فارما فلاي، والنسخة الليلية بتجيب التعديل';
  end if;
  if not ph.has_role(array['owner', 'manager'])
     and exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = p_id) then
    return 'غير مسموح لك بتعديل فواتير المشتريات بعد السداد: متاح بس للي له حق الاشراف';
  end if;
  return null;
end $$;
revoke all on function ph.purchase_edit_block(bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الحذف نفسه. {"client_uuid", "purchase_id"}
create function ph.delete_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'purchase_id')::bigint;
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_inv    ph.purchase_invoices;
  e        ph.purchase_edits;
  ol       ph.purchase_invoice_lines;
  it       ph.items;
  v_block  text;
  v_back   text;
  v_allow  boolean;
  v_before jsonb;
  v_day    date;
  v_lday   date;
  v_u0     numeric;
  v_bal    numeric;
  v_n      integer := 0;
  v_items  bigint[] := '{}';
  v_from   date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس الحذف اتبعت قبل كده (النت قطع بعد ما اتسجل): رجّع اللي اتسجل
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', e.purchase_id, 'no', (select x.no from ph.purchase_invoices x where x.id = e.purchase_id),
                              'code', e.before ->> 'code', 'old_total', e.old_total, 'deleted', true, 'repeat', true);
  end if;

  select * into v_inv from ph.purchase_invoices where id = v_id for update;
  v_block := ph.purchase_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  select coalesce(x.credit_note_no, x.no) into v_back from ph.purchase_returns x
  where x.purchase_id = v_id and x.status = 'posted' order by x.id limit 1;
  if v_back is not null then
    raise exception 'على الفاتورة اشعار مرتجع (%): مابتتمسحش. عدّل سطورها بدل الحذف', v_back;
  end if;
  if v_inv.paid_amount > 0 or exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = v_id) then
    raise exception 'الفاتورة دي اتسدد منها للمورد: مابتتمسحش. عدّلها أو اعمل مرتجع';
  end if;
  v_before := ph.purchase_edit_load(v_id);
  select coalesce(min(m.business_day), ph.business_day(v_inv.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
  v_allow := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);

  perform set_config('ph.editing_purchase', v_id::text, true);

  -- كل سطر: اللي دخل المخزون بيطلع (لو لسه موجود كله في مخزن الفاتورة)، والسطر بيتشال
  for ol in select * from ph.purchase_invoice_lines x where x.invoice_id = v_id order by x.id loop
    select * into it from ph.items where id = ol.item_id;
    select coalesce(sum(m.qty_units), 0) into v_u0
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
    if not v_allow then
      select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      if v_bal < v_u0 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): الفاتورة مابتتمسحش. عدّلها وقلّل السطر ده على قد الموجود', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u0 / greatest(it.pack_parts, 1), 2));
      end if;
    end if;
    if v_u0 <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, ol.item_id, ol.batch_id, v_inv.location_id, -v_u0, (select b.unit_cost from ph.batches b where b.id = ol.batch_id), 'purchase', v_id);
    end if;
    delete from ph.purchase_invoice_lines where id = ol.id;
    v_items := v_items || ol.item_id;
    v_n := v_n + 1;
  end loop;

  update ph.purchase_invoices set status = 'deleted', supplier_doc_no = null, header_adjust = 0, total = 0 where id = v_id;

  -- حساب المورد: الفاتورة بتطلع منه، بيوم الفاتورة في الحساب
  if coalesce(v_inv.total, 0) <> 0 then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_inv.supplier_id, -v_inv.total, 'purchase', v_id, 'حذف فاتورة مشتريات');
  end if;

  -- قانون التكلفة: نقط الفاتورة بتتشال، وتكلفة البيع من يومها لأصنافها بتتحسب تاني (من الفاتورة اللي قبلها)
  select min(c.day), v_items || coalesce(array_agg(distinct c.item_id), '{}') into v_from, v_items
  from ph.item_cost_points c where c.purchase_id = v_id;
  delete from ph.item_cost_points where purchase_id = v_id;
  if v_from is not null then
    v_items := array(select distinct u from unnest(v_items) u);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id join ph.items i on i.id = sl.item_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from and not i.pass_through;
    delete from ph.sales_day_cost where business_day >= v_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
  end if;

  insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, coalesce(v_inv.total, 0), 0,
          jsonb_build_array(jsonb_build_object('kind', 'delete_invoice', 'code', v_inv.supplier_doc_no, 'lines', v_n)), v_before);
  perform set_config('ph.editing_purchase', '', true);
  return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'code', v_inv.supplier_doc_no, 'old_total', coalesce(v_inv.total, 0),
                            'lines', v_n, 'deleted', true, 'repeat', false);
end $$;
comment on function ph.delete_purchase(jsonb) is '«حذف» فاتورة مشتريات محفوظة زي فارما فلاي: حركات عكسية في المخزون وحساب المورد، والرأس بيفضل «deleted»';

revoke all on function ph.delete_purchase(jsonb) from public, anon;
grant execute on function ph.delete_purchase(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/delete_purchase', '{purchases}');
