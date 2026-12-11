-- 202612110500_agza_item_serials — أجزا (2026-12-11): «صنف له رقم متسلسل» و«ارقام متسلسلة» و«صنف له ضمان» زي فارما فلاي
--   (ItemData: chkHasSerial / chkHasGuaranty / GuarantyInfo، وجدول SerialNumbers، والبيع: «ادخل الرقم المتسلسل للصنف»
--   و«اختيار رقم متسلسل»، وposItems.SerialNumberID).
--   ph.item_serials: أرقام الصنف (25 حرف زي فارما فلاي)، المباع منها وعميله وفاتورته. الإضافة والحذف من الكارت
--   (لمين يقدر يعدّل الأصناف)، والبيع بيسجّل الرقم بعد الحفظ (ph.sale_serials): لو الرقم مش متسجل بيتسجل ويتباع زي فارما فلاي.
--   لمستنا: مرتجع سطر عليه رقم بيرجّع الرقم «مش مباع» لوحده، والضمان والرقم بيطلعوا على الإيصال.
--   النقل من فارما فلاي (ph.import_item_card): العلامتين ومعلومات الضمان والأرقام بعملائها.
-- الرجوع: drop trigger sale_return_lines_serial on ph.sale_return_lines; drop function ph.sale_return_serial(), ph.sale_serials(jsonb),
--   ph.item_serial_add(bigint, text), ph.item_serial_delete(bigint); drop table ph.item_serials, stage.item_serials;
--   alter table ph.items drop column has_serial, drop column has_guaranty, drop column guaranty_info; ونفس الخانات من stage.items؛
--   delete from ph.menu_rpcs where path in ('rpc/item_serial_add', 'rpc/item_serial_delete', 'rpc/sale_serials');
--   وph.menu_gate وph.import_item_card من 202612110400 / 202612110300، وph.pos_item من 202612109700.

alter table ph.items add column has_serial boolean not null default false,
  add column has_guaranty boolean not null default false,
  add column guaranty_info text check (char_length(guaranty_info) <= 500);
comment on column ph.items.has_serial is '«صنف له رقم متسلسل»: البيع بيسأل عن الرقم';
comment on column ph.items.has_guaranty is '«صنف له ضمان»: معلومات الضمان بتطلع على الإيصال';
comment on column ph.items.guaranty_info is '«معلومات الضمان» (فارما فلاي Items.GuarantyInfo)';
alter table stage.items add column has_serial boolean, add column has_guaranty boolean, add column guaranty_info text;

create table ph.item_serials (
  id           bigint generated always as identity primary key,
  item_id      bigint not null references ph.items (id) on delete cascade,
  serial       text not null check (serial = btrim(serial) and char_length(serial) between 1 and 25),
  sold         boolean not null default false,
  customer_id  bigint references ph.customers (id),
  sale_id      bigint references ph.sales (id),
  sale_line_id bigint references ph.sale_lines (id),
  legacy_id    bigint unique,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);
comment on table ph.item_serials is '«ارقام متسلسلة» للصنف (فارما فلاي SerialNumbers): المباع وعميله وفاتورته';
create unique index item_serials_item_serial on ph.item_serials (item_id, lower(serial));
create index item_serials_sale on ph.item_serials (sale_id) where sale_id is not null;
alter table ph.item_serials enable row level security;
create policy staff_read on ph.item_serials for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.item_serials from public, anon, authenticated;
grant select on ph.item_serials to authenticated;
revoke all on sequence ph.item_serials_id_seq from public, anon, authenticated;

create table stage.item_serials (
  legacy_id     bigint primary key,
  item_code     bigint not null,
  serial        text not null,
  sold          boolean not null default false,
  customer_code text
);

-- «ادخل الرقم المتسلسل الجديد»
create function ph.item_serial_add(p_item bigint, p_serial text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_s  text := btrim(coalesce(p_serial, ''));
  v_id bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  perform 1 from ph.items i where i.id = p_item;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  if v_s = '' then raise exception 'اكتب الرقم المتسلسل'; end if;
  if char_length(v_s) > 25 then raise exception 'الرقم المتسلسل لحد 25 حرف'; end if;
  if exists (select 1 from ph.item_serials x where x.item_id = p_item and lower(x.serial) = lower(v_s)) then
    raise exception 'الرقم المتسلسل ده متسجل للصنف قبل كده';
  end if;
  insert into ph.item_serials (item_id, serial) values (p_item, v_s) returning id into v_id;
  return jsonb_build_object('id', v_id, 'serial', v_s);
end $$;
comment on function ph.item_serial_add(bigint, text) is '«ارقام متسلسلة» في كارت الصنف: رقم جديد (مش مباع)';

-- «متأكد من حذف الرقم المتسلسل؟»: المباع مايتمسحش (عليه فاتورة)
create function ph.item_serial_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select x.id, x.sold into r from ph.item_serials x where x.id = p_id for update;
  if not found then raise exception 'الرقم ده مش موجود (اتحذف قبل كده؟)'; end if;
  if r.sold then raise exception 'الرقم ده اتباع: مايتمسحش'; end if;
  delete from ph.item_serials where id = p_id;
  return jsonb_build_object('deleted', p_id);
end $$;

-- البيع: {"sale_id": 5, "serials": [{"item_id": 7, "serial": "SN-1"}]} بعد ph.post_sale على طول. الرقم بيتربط بأول سطر للصنف
-- في الفاتورة مالوش رقم، ولو مش متسجل بيتسجل (زي فارما فلاي). تاني مرة لنفس الفاتورة: نفس النتيجة
create function ph.sale_serials(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sale bigint := nullif(p ->> 'sale_id', '')::bigint;
  s      record;
  e      record;
  v_line bigint;
  v_id   bigint;
  v_n    integer := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select x.id, x.customer_id, x.status into s from ph.sales x where x.id = v_sale;
  if not found then raise exception 'الفاتورة دي مش موجودة'; end if;
  if s.status <> 'posted' then raise exception 'الفاتورة دي مش محفوظة'; end if;
  if jsonb_typeof(p -> 'serials') is distinct from 'array' or jsonb_array_length(p -> 'serials') > 300 then
    raise exception 'الأرقام المتسلسلة مش مبعوتة';
  end if;
  for e in select (x ->> 'item_id')::bigint as item_id, btrim(coalesce(x ->> 'serial', '')) as serial
           from jsonb_array_elements(p -> 'serials') x loop
    if e.serial = '' or char_length(e.serial) > 25 then raise exception 'الرقم المتسلسل من 1 لـ 25 حرف'; end if;
    -- اتسجل لنفس الفاتورة قبل كده (الطلب اتبعت مرتين)
    if exists (select 1 from ph.item_serials x where x.item_id = e.item_id and lower(x.serial) = lower(e.serial) and x.sale_id = v_sale) then
      continue;
    end if;
    select l.id into v_line from ph.sale_lines l
    where l.sale_id = v_sale and l.item_id = e.item_id
      and not exists (select 1 from ph.item_serials x where x.sale_line_id = l.id)
    order by l.id limit 1;
    if v_line is null then raise exception 'الصنف % مش في الفاتورة دي (أو كل سطوره ليها رقم)', e.item_id; end if;
    select x.id into v_id from ph.item_serials x where x.item_id = e.item_id and lower(x.serial) = lower(e.serial) for update;
    if v_id is null then
      insert into ph.item_serials (item_id, serial, sold, customer_id, sale_id, sale_line_id)
      values (e.item_id, e.serial, true, s.customer_id, v_sale, v_line);
    else
      if (select x.sold from ph.item_serials x where x.id = v_id) then
        raise exception 'الرقم المتسلسل % اتباع قبل كده', e.serial;
      end if;
      update ph.item_serials set sold = true, customer_id = s.customer_id, sale_id = v_sale, sale_line_id = v_line where id = v_id;
    end if;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('sale_id', v_sale, 'saved', v_n);
end $$;
comment on function ph.sale_serials(jsonb) is 'البيع: الأرقام المتسلسلة لأصناف الفاتورة بعد الحفظ (بتتباع، واللي مش متسجل بيتسجل)';

-- مرتجع سطر عليه رقم: الرقم بيرجع «مش مباع» (لمستنا)
create function ph.sale_return_serial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.sale_line_id is not null then
    update ph.item_serials set sold = false, customer_id = null, sale_id = null, sale_line_id = null
    where sale_line_id = new.sale_line_id;
  end if;
  return null;
end $$;
create trigger sale_return_lines_serial after insert on ph.sale_return_lines for each row execute function ph.sale_return_serial();

-- الصنف في شاشة البيع: نفس 202612109700 + الرقم المتسلسل ومعلومات الضمان
create or replace function ph.pos_item(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select x.v || jsonb_build_object('vat', ph.sale_vat_pct((x.v ->> 'id')::bigint),
                                   'has_serial', coalesce(i.has_serial, false),
                                   'guaranty', case when i.has_guaranty then coalesce(nullif(btrim(i.guaranty_info), ''), 'له ضمان') end)
  from (select ph.pos_item_core(q) as v) x
  left join ph.items i on i.id = (x.v ->> 'id')::bigint
  where x.v is not null
$$;

-- القوايم: الكارت من «الأصناف» (ومن غير «يمكنه تعديل الاصناف» لأ)، والبيع من «المبيعات»
insert into ph.menu_rpcs (path, keys) values ('rpc/item_serial_add', '{items}'), ('rpc/item_serial_delete', '{items}'), ('rpc/sale_serials', '{sales}');

create or replace function ph.menu_gate() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_path   text := ltrim(coalesce(current_setting('request.path', true), ''), '/');
  v_method text := coalesce(current_setting('request.method', true), 'GET');
  v_keys   text[];
  v_menus  text[];
  v_role   text;
  v_perms  jsonb;
  v_perm   text;
begin
  if v_path = '' or (v_path not like 'rpc/%' and v_method in ('GET', 'HEAD')) then return; end if;
  select s.menus, s.role, s.perms into v_menus, v_role, v_perms from ph.staff s where s.user_id = auth.uid() and s.active;
  v_perm := case
    when v_path in ('items', 'item_barcodes', 'item_contents', 'rpc/item_contents_set',
                    'rpc/item_pic_add', 'rpc/item_pic_delete', 'rpc/item_pic_main',
                    'rpc/item_serial_add', 'rpc/item_serial_delete') then 'change_item'
    when v_path in ('rpc/save_exchange', 'rpc/delete_exchange', 'rpc/save_exchange_doc', 'rpc/finish_exchange') then 'exchange'
    when v_path = 'rpc/account_moves_last' then 'show_money_moves'
    when v_path = 'rpc/report_money' then 'show_account_moves'
  end;
  if v_perm is not null and v_role is distinct from 'owner' and v_perms ->> v_perm = 'false' then
    raise exception '%', case v_perm
      when 'change_item' then 'صلاحياتك كمستخدم لا تمكنك من اجراء اى تعديلات على الاصناف'
      when 'exchange' then 'غير مسموح لك اجراء تبادل'
      else 'ليس لديك الصلاحية لاتمام العملية' end using errcode = '42501';
  end if;
  select m.keys into v_keys from ph.menu_rpcs m where m.path = v_path;
  if v_keys is null then return; end if;
  if v_menus is null or v_role in ('owner', 'manager') then return; end if;   -- المالك والمشرف بيدخلوا كل القوايم
  if not (v_keys && v_menus) then
    raise exception 'مش مسموح: الشاشة دي مش من القوايم بتاعتك' using errcode = '42501';
  end if;
end $$;
revoke all on function ph.menu_gate() from public, anon, authenticated;

-- نقل فارما فلاي: نفس 202612110400 + الرقم المتسلسل والضمان (Items.HasSerialNumber / HasGuarantyInfo / GuarantyInfo) والأرقام (SerialNumbers)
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
                            'serials', (select count(*) from ph.item_serials where legacy_id is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_card() from public, anon, authenticated;

revoke all on function ph.item_serial_add(bigint, text), ph.item_serial_delete(bigint), ph.sale_serials(jsonb), ph.sale_return_serial()
  from public, anon;
revoke all on function ph.sale_return_serial() from authenticated;
grant execute on function ph.item_serial_add(bigint, text), ph.item_serial_delete(bigint), ph.sale_serials(jsonb) to authenticated;
