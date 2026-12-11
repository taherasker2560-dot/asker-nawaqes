-- 202612110300_agza_item_notes_pics — أجزا (2026-12-11): تاب «أخرى [F6]» في كارت الصنف: «ملاحظات» و«صورة الصنف» زي فارما فلاي
--   (ItemData: Items.xMemo وجدول ItemsPics).
--   فارما فلاي بيحفظ مسار ملف الصورة (PicturePath) في فولدر لازم يتعمل له اعداد («لم تقم باعداد مكان حفظ صور الاصناف»)،
--   والجهاز التاني مابيشوفهاش لو الفولدر مش متشارك. أجزا بيحفظ الصورة نفسها جوه الدفتر (ph.item_pics): بتظهر على كل الأجهزة
--   وبتتنسخ مع النسخة الاحتياطية من غير فولدر. البرنامج بيصغّرها قبل الحفظ (أطول ضلع 1000 نقطة، JPEG)، فالصورة حوالي 100-200 ك.ب.
--   لمستنا: لحد 10 صور للصنف، وواحدة «الأساسية» هي اللي بتظهر في كل الشاشات بدل صورة السيستم (الأولى بتبقى الأساسية لوحدها،
--   ولو اتحذفت اللي بعدها بتاخد مكانها).
--   الملاحظات: ph.items.notes (لحد 4000 حرف زي xMemo)، وبتتنقل من فارما فلاي (ph.import_item_card).
--   الصلاحية: «يمكنه تعديل الاصناف» (change_item) زي حفظ الكارت؛ القراية لكل الموظفين.
-- الرجوع: drop function ph.item_pic_add(bigint, text), ph.item_pic_delete(bigint), ph.item_pic_main(bigint), ph.item_pics_stats();
--   drop table ph.item_pics; alter table ph.items drop column notes; alter table stage.items drop column notes;
--   delete from ph.menu_rpcs where path in ('rpc/item_pic_add', 'rpc/item_pic_delete', 'rpc/item_pic_main');
--   و ph.menu_gate من 202612108100 وph.import_item_card من 202612094900 تاني.

alter table ph.items add column notes text check (char_length(notes) <= 4000);
comment on column ph.items.notes is '«ملاحظات» في تاب «أخرى» بكارت الصنف (فارما فلاي Items.xMemo)';
alter table stage.items add column notes text;

create table ph.item_pics (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references ph.items (id) on delete cascade,
  data        text not null check (data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' and char_length(data) <= 1500000),
  is_main     boolean not null default false,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
comment on table ph.item_pics is '«صورة الصنف» (فارما فلاي ItemsPics): الصورة نفسها جوه الدفتر، والأساسية بتظهر في كل الشاشات';
create unique index item_pics_main on ph.item_pics (item_id) where is_main;
create index item_pics_item on ph.item_pics (item_id);
alter table ph.item_pics enable row level security;
create policy staff_read on ph.item_pics for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.item_pics from public, anon, authenticated;
grant select on ph.item_pics to authenticated;
revoke all on sequence ph.item_pics_id_seq from public, anon, authenticated;

-- «إضافة صورة»: الأولى بتبقى الأساسية
create function ph.item_pic_add(p_item bigint, p_data text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_n  integer;
  v_id bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  perform 1 from ph.items i where i.id = p_item for update;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  if p_data is null or p_data !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then
    raise exception 'الملف ده مش صورة: اختار صورة (JPG أو PNG أو BMP أو GIF)';
  end if;
  if char_length(p_data) > 1500000 then raise exception 'الصورة كبيرة: اختار صورة أصغر'; end if;
  select count(*) into v_n from ph.item_pics where item_id = p_item;
  if v_n >= 10 then raise exception 'للصنف 10 صور: احذف صورة الأول'; end if;
  insert into ph.item_pics (item_id, data, is_main) values (p_item, p_data, v_n = 0) returning id into v_id;
  return jsonb_build_object('id', v_id, 'main', v_n = 0, 'count', v_n + 1);
end $$;
comment on function ph.item_pic_add(bigint, text) is '«صورة الصنف»: صورة جديدة (data:image/…;base64)، لحد 10 للصنف، والأولى الأساسية';

-- «حذف» الصورة: لو كانت الأساسية، اللي بعدها (الأقدم) بتاخد مكانها
create function ph.item_pic_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item bigint;
  v_main boolean;
  v_next bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  delete from ph.item_pics where id = p_id returning item_id, is_main into v_item, v_main;
  if v_item is null then raise exception 'الصورة دي مش موجودة (اتحذفت قبل كده؟)'; end if;
  if v_main then
    select p.id into v_next from ph.item_pics p where p.item_id = v_item order by p.id limit 1;
    if v_next is not null then update ph.item_pics set is_main = true where id = v_next; end if;
  end if;
  return jsonb_build_object('item_id', v_item, 'main', coalesce(v_next, (select p.id from ph.item_pics p where p.item_id = v_item and p.is_main)),
                            'count', (select count(*) from ph.item_pics p where p.item_id = v_item));
end $$;
comment on function ph.item_pic_delete(bigint) is '«صورة الصنف»: حذف صورة (والأساسية بتروح للي بعدها)';

-- «خليها الأساسية»
create function ph.item_pic_main(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_item bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select p.item_id into v_item from ph.item_pics p where p.id = p_id;
  if v_item is null then raise exception 'الصورة دي مش موجودة (اتحذفت قبل كده؟)'; end if;
  perform 1 from ph.items i where i.id = v_item for update;
  update ph.item_pics set is_main = false where item_id = v_item and is_main and id <> p_id;
  update ph.item_pics set is_main = true where id = p_id;
  return jsonb_build_object('item_id', v_item, 'main', p_id);
end $$;
comment on function ph.item_pic_main(bigint) is '«صورة الصنف»: الصورة دي بقت الأساسية (اللي بتظهر في كل الشاشات)';

-- «اعدادات فلاى ← خيارات التشغيل ← صور الأصناف»: كام صنف ليه صور وحجمها جوه الدفتر (المالك والمدير)
create function ph.item_pics_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager']) then
    (select jsonb_build_object('items', count(distinct p.item_id), 'pics', count(*), 'bytes', coalesce(sum(char_length(p.data)), 0) * 3 / 4)
       from ph.item_pics p) end;
$$;
comment on function ph.item_pics_stats() is 'صور الأصناف جوه الدفتر: عدد الأصناف والصور والحجم بالبايت (للمالك والمدير، وغيرهم null)';

revoke all on function ph.item_pic_add(bigint, text), ph.item_pic_delete(bigint), ph.item_pic_main(bigint), ph.item_pics_stats()
  from public, anon;
grant execute on function ph.item_pic_add(bigint, text), ph.item_pic_delete(bigint), ph.item_pic_main(bigint), ph.item_pics_stats()
  to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/item_pic_add', '{items}'), ('rpc/item_pic_delete', '{items}'), ('rpc/item_pic_main', '{items}');

-- «يمكنه تعديل الاصناف» بيشمل صور الصنف (نفس 202612108100 + item_pic_*)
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
                    'rpc/item_pic_add', 'rpc/item_pic_delete', 'rpc/item_pic_main') then 'change_item'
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

-- نقل فارما فلاي: نفس 202612094900 + «ملاحظات» (Items.xMemo)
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
  select jsonb_build_object('rack', (select count(*) from ph.items where rack is not null or drawer is not null),
                            'no_expiry', (select count(*) from ph.items where has_expiry = false),
                            'max_stock', (select count(*) from ph.items where max_stock > 0),
                            'order_size', (select count(*) from ph.items where order_size > 0),
                            'expiry_alert', (select count(*) from ph.items where expiry_alert_months is not null),
                            'sale_blocked', (select count(*) from ph.items where sale_blocked),
                            'name_old', (select count(*) from ph.items where name_old is not null),
                            'notes', (select count(*) from ph.items where notes is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_card() from public, anon, authenticated;
