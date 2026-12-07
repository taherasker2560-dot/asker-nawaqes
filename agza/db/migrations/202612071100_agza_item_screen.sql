-- أجزا المرحلة 3 (2026-12-07): شاشة «برنامج تعريف الأصناف» (Ctrl+I): كارت الصنف بيمسح الباركود اللي اتشال منه.
-- الباركود كان إضافة وتعديل بس؛ المسح للمالك والمدير والصيدلي (زي الإضافة)، والكاشير لأ.
grant delete on ph.item_barcodes to authenticated;
create policy managers_delete on ph.item_barcodes for delete to authenticated using (ph.has_role(array['owner', 'manager']));
create policy pharmacist_delete on ph.item_barcodes for delete to authenticated using (ph.has_role(array['pharmacist']));
