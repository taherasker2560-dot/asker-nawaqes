-- 202612095600_agza_item_next_code — أجزا (2026-12-09): كود الصنف الجديد زي فارما فلاي (GetItemsNextCode).
-- كارت الصنف الجديد بيبيّن الكود اللي جاي بدل «تلقائي»، ويتعدّل قبل الحفظ («كود الصنف المدخل غير صالح» / «لا يمكن استخدام هذا الكود»).
-- كود مكتوب أكبر من اللي جاي بيزق العدّاد بعده، فالصنف الجديد اللي بعده مابيخبطش فيه. الكود الصغير الفاضي (زي أكواد فارما فلاي) مابيغيّرش العدّاد.
-- تغيير كود صنف متسجل مش هنا (محتاج قرار).
-- الرجوع: drop trigger items_keep_next_code on ph.items; drop function ph.items_keep_next_code(); drop function ph.item_next_code();
--   delete from ph.menu_rpcs where path = 'rpc/item_next_code';

create function ph.item_next_code() returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (select case when s.is_called then s.last_value + 1 else s.last_value end from ph.items_id_seq s);
end $$;

create function ph.items_keep_next_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id >= (select case when s.is_called then s.last_value + 1 else s.last_value end from ph.items_id_seq s) then
    perform setval('ph.items_id_seq', new.id);
  end if;
  return null;
end $$;
create trigger items_keep_next_code after insert on ph.items for each row execute function ph.items_keep_next_code();

revoke all on function ph.item_next_code() from public, anon;
grant execute on function ph.item_next_code() to authenticated;
revoke all on function ph.items_keep_next_code() from public, anon, authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/item_next_code', '{items}');
