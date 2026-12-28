-- 202612281800_agza_misc_return_links — أجزا (2026-12-28): المرتجع للمورد اللي كل سطوره «أصناف متنوعة» بيتربط هو كمان بفاتورته.
-- ليه: مقارنة النقل بفارما فلاي ورقة ورقة طلّعت مرتجعات من غير فاتورة أصلية، مع إن فارما فلاي معلّم على السطر اللي رجع
--   (PurchaseItems.Returned). العلامة كانت بتتاخد من stage.purchase_lines، وسطر «أصناف متنوعة» (صنف 1) مابيتنقلش كسطر، فكانت بتضيع معاه.
--   المالك وافق على تصليحها (2026-12-28).
-- دلوقتي: رقم الفاتورة الأصلية على المرتجع نفسه (stage.purchases.original_legacy، من كل سطورها)، وph.import_return_links بتقرا منه.
-- دفتر منقول قبل كده مابيتغيّرش: الربط بيتعمل مع النقل الجاي (العلامة بتتقري من جداول فارما فلاي الخام، ودي بتتمسح بعد كل نقل).
-- الرجوع: ph.import_return_links زي 202612122700؛ alter table stage.purchase_lines add column returned_legacy text؛
--   alter table stage.purchases drop column original_legacy؛ والربط (pharmafly-to-stage.sql) زي ما كان.

alter table stage.purchases add column original_legacy text;   -- للمرتجع بس: رقم فاتورة الشرا اللي سطورها رجعت فيه
alter table stage.purchase_lines drop column returned_legacy;

create or replace function ph.import_return_links() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  -- المرتجع المرحّل مقفول (purchase_returns_locked): الربط بس، والتريجر بيرجع شغال في آخرها
  alter table ph.purchase_returns disable trigger purchase_returns_locked;
  update ph.purchase_returns r set purchase_id = i.id
  from stage.purchases h
  join ph.purchase_invoices i on i.legacy_no = h.original_legacy and i.source = 'pharmafly'
  where h.is_return and r.legacy_no = h.legacy_no and r.source = 'pharmafly' and r.purchase_id is distinct from i.id;
  alter table ph.purchase_returns enable trigger purchase_returns_locked;
  return jsonb_build_object(
    'linked', (select count(*) from ph.purchase_returns where source = 'pharmafly' and purchase_id is not null),
    'returns', (select count(*) from ph.purchase_returns where source = 'pharmafly'));
end $$;

revoke all on function ph.import_return_links() from public, anon, authenticated;
