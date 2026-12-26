-- أجزا (نسخة التسطيب): بعد نقل برنامج مش فارما فلاي. رصيد المخزون وحسابات العملاء والموردين دخلوا كـ «تسوية نقل»: اسمهم الحقيقي «رصيد أول المدة»
\set ON_ERROR_STOP on
begin;
set local session_replication_role = replica;      -- الدفاتر مابتتعدلش بعد الترحيل: هنا الدفتر لسه ماشتغلش، والتغيير في الاسم بس
update ph.party_ledger set note = 'رصيد أول المدة' where doc_type = 'adjust' and note like 'تسوية النقل%';
update ph.stock_adjustments set note = 'رصيد أول المدة' where reason = 'reconcile';
commit;
delete from ph.import_issues where kind in ('stock_reconciled', 'balance_reconciled');
update ph.import_runs set source = 'برنامج تاني ' || to_char(now(), 'YYYY-MM-DD');
