-- 202612108100_agza_item_contents_edit — أجزا (2026-12-10): تاب «مكونات [F5]» في كارت الصنف بيتعدّل زي فارما فلاي (ItemData):
--   مربع «صنف (ليس له رصيد) وله مكونات تخصم مع كل عملية بيع»، «اضافة» (شباك «اضافة مكونات»: اسم الصنف، العبوات، الأجزاء)،
--   «حذف» («متأكد من حذف هذا المكون؟»)، و«تحميل المكونات من صنف آخر» («الصنف الذى قمت باختياره ليس له مكونات»).
--   ph.item_contents_set(p): قايمة المكونات كلها مرة واحدة (فاضية = الصنف رجع صنف عادي). البيع بيطلّعها زي ما هو (202612070900).
--   الحراسة (اسم المربع نفسه بيقولها): الصنف اللي له مكونات مالوش رصيد، فالصنف اللي عليه رصيد مايبقاش له مكونات (رصيده كان
--   هيفضل واقف لأن البيع بيطلّع من المكونات)، والمكوّن مايبقاش صنف بمكونات، ولا الصنف اللي بمكونات يبقى مكوّن لصنف تاني.
--   فارما فلاي بيرفض المكوّن اللي عليه تاريخ صلاحية («قمت باختيار صنف يطبق عليه تاريخ الصلاحية كمكون لصنف آخر وهذا غير مقبول»)
--   لأن بيعه مابيختارش صلاحية للمكوّن. أجزا بيطلّع المكوّن من أقرب صلاحية، فمسموح.
--   «مادة خام تستخدم لصناعة صنف» و«صنف (له رصيد) يصنع من المكونات التالية» = التصنيع (Manufact): مش هنا.
--   الصلاحية: «يمكنه تعديل الاصناف» (change_item) زي حفظ الكارت، وكمان الكتابة المباشرة على item_contents.
-- الرجوع: drop function ph.item_contents_set(jsonb); delete from ph.menu_rpcs where path = 'rpc/item_contents_set';
--   و ph.menu_gate من 202612106000 تاني.

-- {"item_id": 80, "lines": [{"item_id": 500, "qty_units": 1}]}
create function ph.item_contents_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id    bigint := nullif(p ->> 'item_id', '')::bigint;
  v_lines jsonb := coalesce(p -> 'lines', '[]'::jsonb);
  v_have  numeric;
  v_name  text;
  x       record;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_id is null then raise exception 'الصنف ده مش موجود'; end if;
  perform 1 from ph.items i where i.id = v_id for update;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  if jsonb_typeof(v_lines) <> 'array' then raise exception 'المكونات مش مظبوطة'; end if;
  if jsonb_array_length(v_lines) > 50 then raise exception 'المكونات كتير: 50 مكوّن بالكتير'; end if;
  if jsonb_array_length(v_lines) > 0 then
    select coalesce(sum(s.qty_units), 0) into v_have from ph.v_stock s where s.item_id = v_id;
    if v_have <> 0 then
      raise exception 'الصنف ده عليه رصيد: الصنف اللي له مكونات مالوش رصيد (المكونات هي اللي بتتخصم مع كل عملية بيع)';
    end if;
    select i.name_en into v_name from ph.item_contents ic join ph.items i on i.id = ic.master_item_id where ic.item_id = v_id limit 1;
    if v_name is not null then raise exception 'الصنف ده مكوّن في «%»، فمايبقاش له مكونات', v_name; end if;
  end if;
  for x in
    select nullif(e ->> 'item_id', '')::bigint as item_id, nullif(e ->> 'qty_units', '')::numeric as q, t.ord
      from jsonb_array_elements(v_lines) with ordinality t (e, ord)
  loop
    select i.name_en into v_name from ph.items i where i.id = x.item_id;
    if not found then raise exception 'المكوّن رقم % مش موجود', x.ord; end if;
    if x.item_id = v_id then raise exception 'الصنف مايبقاش مكوّن لنفسه'; end if;
    if x.q is null or x.q <= 0 or x.q > 100000 then raise exception 'كمية «%» مش مظبوطة', v_name; end if;
    if exists (select 1 from ph.item_contents ic where ic.master_item_id = x.item_id) then
      raise exception '«%» صنف له مكونات، فمايبقاش مكوّن', v_name;
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(v_lines)) <> (select count(distinct e ->> 'item_id') from jsonb_array_elements(v_lines) e) then
    raise exception 'فيه مكوّن متكرر';
  end if;
  delete from ph.item_contents ic where ic.master_item_id = v_id;
  insert into ph.item_contents (master_item_id, item_id, qty_units)
  select v_id, (e ->> 'item_id')::bigint, round((e ->> 'qty_units')::numeric, 4) from jsonb_array_elements(v_lines) e;
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', ic.item_id, 'qty_units', ic.qty_units, 'name', i.name_en, 'parts', i.pack_parts) order by ic.item_id)
      from ph.item_contents ic join ph.items i on i.id = ic.item_id
     where ic.master_item_id = v_id), '[]'::jsonb);
end $$;
comment on function ph.item_contents_set(jsonb) is 'تاب «مكونات» في كارت الصنف: القايمة كلها مرة واحدة (فاضية = صنف عادي)، والصنف اللي له مكونات مالوش رصيد';
revoke all on function ph.item_contents_set(jsonb) from public, anon;
grant execute on function ph.item_contents_set(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/item_contents_set', '{items}');

-- «يمكنه تعديل الاصناف» بيشمل مكونات الصنف (الدالة والكتابة المباشرة على الجدول)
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
    when v_path in ('items', 'item_barcodes', 'item_contents', 'rpc/item_contents_set') then 'change_item'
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
