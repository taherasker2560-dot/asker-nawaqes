-- 202612106000_agza_user_perms_gate — أجزا (2026-12-10): صلاحيات «برنامج المستخدمين» زي فارما فلاي (شباك UserData، Users.Can*).
--   الشاشة بقى فيها مربعات الصلاحيات (فوق: «له حق الاشراف» و«يمكنه تعديل الاصناف»، وتحتهم تابات «المبيعات / المشتريات / اخرى»)،
--   وبتتحفظ في ph.staff.perms (ph.save_user من 202612081700 زي ما هي). هنا الدفتر نفسه بيرفض الطلبات اللي ليها صلاحية واضحة،
--   زي «تحديد القوائم»، فمحدش يعدّيها من برا الشاشة:
--     «يمكنه تعديل الاصناف» (change_item): كتابة على items و item_barcodes.
--     «يمكنه اجراء عمليات تبادل» (exchange): حفظ / حذف / مستند / انهاء عملية تبادل البضائع.
--     «يمكنه الاطلاع على حركة الحسابات النقدية والبنوك» (show_money_moves): «الحركة» في «حسابات الأموال».
--     «يمكنه الاطلاع على حركة المصروفات والمقبوضات» (show_account_moves): «تقرير الإيرادات والمصروفات».
--   مفتاح ناقص = مسموح، والمالك مسموحله كل حاجة. صلاحيات البيع (نقدي، آجل، خصم، حفظ، إلغاء، من غير رصيد) بتتمنع في شاشة البيع زي ما هي.
-- الرجوع: ph.menu_gate من 202612092500 تاني.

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
    when v_path in ('items', 'item_barcodes') then 'change_item'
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
