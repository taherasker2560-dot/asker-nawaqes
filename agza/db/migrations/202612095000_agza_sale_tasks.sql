-- 202612095000_agza_sale_tasks — أجزا (2026-12-09): البيع بيكتب في «قائمة المهام» زي فارما فلاي (TaskList، exe 0x9D194 / 0x9D25x):
--   «Negative sales for [الصنف]» (Operation 5): رصيد الصنف في مكان البيع بقى بالسالب بعد البيعة.
--   «Expired Item [الصنف]» (Operation 3) مش هنا: أجزا مابيبيعش من صلاحية فاتت أصلًا (ph.take_batch: «الصلاحية دي منتهية: مابتتباعش»).
--   زي داتا فارما فلاي: المهمة على رقم الصنف (ItemOrTicketID)، وبتتكتب مع كل بيعة (نفس الصنف ممكن يتكرر)، وبالإنجليزي زي عندهم.
--   التريجر على ترحيل البيعة (draft ← posted)، فكل طرق البيع (الكاشير، الحجز، العروض) بتكتبها؛ والنقل مابيكتبش (البيع بيدخل مرحّل).
--   «Expiry logic error» و«Non registered ExpiryDate» لسه: شرط الأولى مش باين، والتانية محتاجة كتابة الصلاحية في البيع.
-- الرجوع: drop trigger sales_tasks on ph.sales; drop function ph.sale_tasks();
create function ph.sale_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into ph.tasks (body, item_id, at)
  select left('Negative sales for [' || i.name_en || ']', 500), i.id, new.at
  from (select distinct l.item_id from ph.sale_lines l where l.sale_id = new.id and not l.no_stock) x
  join ph.items i on i.id = x.item_id
  where i.track_stock
    and (select coalesce(sum(sb.qty_units), 0) from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = new.location_id) < 0
  order by i.id;
  return null;
end $$;
revoke all on function ph.sale_tasks() from public, anon, authenticated;
create trigger sales_tasks after update of status on ph.sales for each row
  when (old.status = 'draft' and new.status = 'posted') execute function ph.sale_tasks();
