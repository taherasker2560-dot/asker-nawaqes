-- أجزا (نسخة التسطيب): اللي أي دفتر جديد محتاجه عشان الصيدلية تشتغل من أول دقيقة، من غير أي داتا.
-- بيتشغّل على دفتر من غير نقل (بداية فاضية)، وعلى نقل من برنامج مش فارما فلاي (stage-other.sql بيبني على نفس المخازن).
\set ON_ERROR_STOP on
begin;
insert into ph.locations (branch_id, name, kind, counts_as_stock, is_default_sale, legacy_id) values
  (1, 'المخزن الرئيسي', 'main', true, true, '1'),
  (1, 'مخزن الهالك ومنتهي الصلاحية', 'damaged', false, false, '2')
on conflict do nothing;
insert into ph.main_categories (no, name) values (1, 'أدوية'), (2, 'مستحضرات تجميل'), (3, 'مستلزمات') on conflict do nothing;
insert into ph.items (id, name_en, name_ar, pack_parts, public_price, track_stock, pass_through)
select 1, 'أصناف متنوعة', 'أصناف متنوعة', 1, 1, false, true where not exists (select 1 from ph.items where id = 1);
-- أكواد الأصناف الجديدة تبدأ من 1001 (ستيكر الباركود = 100000 + الكود: 6 أرقام)
select setval(pg_get_serial_sequence('ph.items', 'id'), greatest(1001, (select max(id) + 1 from ph.items)), false);
update ph.cash_accounts set tab = 'bank' where kind in ('bank', 'wallet');
update ph.settings set handover_account = (select id from ph.cash_accounts where kind = 'safe' order by id limit 1) where id = 1 and handover_account is null;
insert into ph.expense_categories (name, kind)
select n, 'out' from unnest(array['مرتبات وأجور', 'إيجار', 'كهرباء', 'مياه', 'تليفون وإنترنت', 'أدوات تغليف وأكياس', 'أدوات مكتبية', 'نظافة',
                                  'صيانة وإصلاحات', 'انتقالات', 'دعاية وإعلان', 'ضرائب', 'تأمينات', 'بوفيه']) n
where not exists (select 1 from ph.expense_categories c where c.name = n);
insert into ph.vat_types (name, pct, active, on_purchases, on_sales)
select 'ضريبة القيمة المضافة 14%', 14, true, true, false where not exists (select 1 from ph.vat_types);
commit;
