-- =====================================================================================================
-- ربط فارمافلاي ← stage (Postgres). بيقرا pf_raw (نسخة جداول فارمافلاي زي ما هي، import/copy.py) ويملا stage.*.
-- بعده: select ph.import_history('pharmafly <التاريخ>');
-- القواعد من MAPPING.md و profile.py (الجولة 1 و 2) على النسخة الحقيقية (13 نوفمبر 2026). مفيش داتا هنا، قواعد بس.
--   - التذكرة: SalesReturn 1 = بيع، 2 = مرتجع (الإجمالي والسطور بالسالب). Total قبل الخصم، Discount مبلغ،
--     PaidByCustomer = اللي اتدفع. رصيد العميل بعدها = اللي قبله + Total − Discount − PaidByCustomer.
--   - تذكرة Total = 0 = تحصيل (أو رد فلوس) مش بيع، وسطرها «أصناف متنوعة» (صنف 1) مايتنقلش.
--   - سطر البيع: السعر للعلبة، الكمية بالوحدة = Packs × iParts + Units، والقيمة = SalesPrice × (Packs + Units ÷ iParts).
--   - التحصيل قبل أغسطس 2021: CashFlow.Operation = 4 (من غير تذكرة). بعدها Operation 2 نسخة من التذكرة: مايتاخدش.
--     Operation 15 = خصم للعميل ساعة التحصيل (بينزّل رصيده بالمبلغ، مالوش خزنة، و NewBalance بتاعه مش رصيد حقيقي).
--   - «تحصيل الفواتير» القديم (Collected): الفاتورة اتباعت آجل ولما اتحصّلت PaidByCustomer اتكتب فيه صافيها، والتحصيل نفسه
--     على تذكرة صفر مدفوعها صفر أو Operation 4. المبلغين بيتاخدوا من سلسلة رصيد العميل (NewBalance)، شوف «سلسلة رصيد العميل» تحت.
--   - دفع المورد: CashFlow.Operation = 9 بس (بالسالب). رصيد المورد في فارما فلاي = Σ PurchaseInvoices.AmountAdjustment + Σ دول
--     (اتطابق على شاشة فارما فلاي 11-14)، فإجمالي الفاتورة = AmountAdjustment (stage.purchases.amount) مش مجموع السطور.
--   - التشغيلة = «رقم الصنف:الصلاحية» (yyyy-mm-dd) في البيع والشرا والرصيد. من غير صلاحية = من غير تشغيلة.
--   - التاريخ الغلط (قبل 2018 أو بعد وقت النسخة): أقرب تاريخ سليم قبله أو بعده بالترتيب (رقم التذكرة)، أو وقت الإدخال (ztime).
-- =====================================================================================================
\set ON_ERROR_STOP on
begin;

-- الباركود لكل صنف والسطر اللي اترجع في فاتورة المرتجع بيتدوّر عليهم صف صف: من غير فهرس الخطوتين دول لوحدهم بياخدوا دقايق
create index if not exists map_crossref_item on pf_raw."CrossRefrences" ("itemID");
create index if not exists map_purchase_inv on pf_raw."PurchaseItems" ("inv_id");

truncate stage.locations, stage.suppliers, stage.customers, stage.items, stage.batches, stage.purchases, stage.purchase_lines,
         stage.sales, stage.sale_lines, stage.payments, stage.adjustments, stage.current_stock, stage.current_balances;

-- وقت النسخة = آخر تذكرة. أي تاريخ بعده أو قبل 2018 غلط
create temp table t_lim on commit drop as
select timestamp '2018-01-01' as lo, (select max("ztime") from pf_raw."posTickets" where "ztime" < now() + interval '1 day') + interval '1 hour' as hi;

-- ---------------------------------------------------------------- المخازن
insert into stage.locations (code, name, kind, counts_as_stock, is_default_sale)
select s."ID"::text, coalesce(nullif(btrim(s."Name"), ''), 'مخزن ' || s."ID"),
       case when s."ID" = 1 then 'main' when s."ID" = 2 then 'damaged' when s."Name" like '%انتظار%' then 'waiting' else 'main' end,
       s."ID" <> 2, s."ID" = 1
from pf_raw."Stores" s;

-- ---------------------------------------------------------------- الموردين والعملاء (كلهم في Cards)
insert into stage.suppliers (code, name, kind, short, phones, building, street, district, flat, check_name, active)
select c."Id"::text, coalesce(nullif(btrim(c."Name"), ''), 'مورد ' || c."Id"), 'warehouse', c."ShortName",
       coalesce(array(select t."Tel" from pf_raw."Telephones" t where t."CustomerID" = c."Id" and t."Tel" is not null order by t."ID"), '{}'),
       c."BuildingNum", c."StreetName", c."District", c."Appartment", c."NameOnCheck", coalesce(c."IsActive", true)
from pf_raw."Cards" c
where coalesce(c."IsVendor", false) or c."Id" in (select "vendor_id" from pf_raw."PurchaseInvoices");

-- التليفون جوه الاسم (179 عميل) أو في Telephones
create temp table t_cust on commit drop as
select c."Id", c."Name", c."CreditLimit", c."District", c."AddressDetails", c."JoiningDate",
       c."CreditMaximumTicketVolume", c."CreditConditions", c."IsCreditCustomer", c."IsHDCustomer", c."IsActive", c."DiscountRule",
       c."IsCashCustomer", c."City", c."Email", c."MayHaveSub",
       c."CreditPercentToPayBeforeDiscount", c."CreditPercentToPayAfterDiscount", c."CreditAddOnFees", c."CreditPercentToPayIsVariable",
       c."Title", c."BuildingNum", c."StreetName", c."Floor", c."Appartment",
       -- «بيانات عميل مستشفى»: الأعمدة دي فارما فلاي بيضيفها لما الشاشة تتفتح (Alter Table Cards Add IsPatient)، فبنقراها من غير ما نوقع لو مش موجودة
       to_jsonb(c) ->> 'IsPatient' as pat_raw, to_jsonb(c) ->> 'BirthDate' as birth_raw, to_jsonb(c) ->> 'Nationality' as nat_raw,
       -- «بيانات عميل» الجملة (CustomersWholeSalesData): نفس الكلام، الأعمدة دي بتتضاف لما الشاشة تتفتح
       to_jsonb(c) ->> 'IsCustomer' as ws_raw, to_jsonb(c) ->> 'PricingID' as price_raw, to_jsonb(c) ->> 'LineDiscount' as ldisc_raw,
       to_jsonb(c) ->> 'Extra_Discount' as xdisc_raw, to_jsonb(c) ->> 'Extra_Charge' as xchg_raw, to_jsonb(c) ->> 'Taxable' as tax_raw,
       to_jsonb(c) ->> 'WholeSalesPreferLastSellingPrice' as plast_raw,
       array(select m[1] from regexp_matches(coalesce(c."Name", ''), '(01[0125][0-9]{8})', 'g') m) as name_phones
from pf_raw."Cards" c
where not coalesce(c."IsVendor", false) and c."Id" not in (select code::bigint from stage.suppliers);

insert into stage.customers (code, name, phones, credit_limit, area, address, created_at, max_ticket, terms, is_credit, is_delivery, active, discount_pct,
                             is_cash, city, email, has_subs, pay_before, pay_after, fixed_fee, pay_variable, title, building, street, floor, flat,
                             is_patient, birth_year, nationality, is_wholesale, pricing_type, line_discount, extra_discount, extra_charge, tax_enabled, prefer_last_price)
select c."Id"::text,
       coalesce(nullif(btrim(regexp_replace(regexp_replace(coalesce(c."Name", ''), '01[0125][0-9]{8}', '', 'g'), '^[\s\-_/.:,]+|[\s\-_/.:,]+$', '', 'g')), ''),
                nullif(btrim(c."Name"), ''), 'عميل ' || c."Id"),
       c.name_phones || coalesce(array(select t."Tel" from pf_raw."Telephones" t where t."CustomerID" = c."Id" and t."Tel" is not null order by t."ID"), '{}'),
       nullif(c."CreditLimit", 0), nullif(btrim(c."District"), ''), nullif(btrim(c."AddressDetails"), ''),
       case when c."JoiningDate" >= (select lo from t_lim) then c."JoiningDate" end,
       c."CreditMaximumTicketVolume", c."CreditConditions", coalesce(c."IsCreditCustomer", false), coalesce(c."IsHDCustomer", false),
       coalesce(c."IsActive", true), nullif(c."DiscountRule", 0),
       coalesce(c."IsCashCustomer"::boolean, false), nullif(btrim(c."City"), ''), nullif(btrim(c."Email"), ''),   -- «كروت العملاء - نقدا»
       coalesce(c."MayHaveSub", 0) <> 0,   -- «تطبيق أعضاء تابعون» (رقم في النسخة)
       -- «نسبة التحمل» قبل وبعد الخصم، «اضافة قيمة ثابتة لكل المبيعات» (الدمغة)، و«نسبة التحمل متغيرة» (Bit)
       nullif(c."CreditPercentToPayBeforeDiscount", 0), nullif(c."CreditPercentToPayAfterDiscount", 0), nullif(c."CreditAddOnFees", 0),
       coalesce(c."CreditPercentToPayIsVariable"::text, '') in ('t', 'true', '1'),
       -- كارت عميل التوصيل: «اللقب»، «رقم المبنى»، «إسم الشارع»، «رقم الدور»، «رقم الشقة»
       nullif(btrim(c."Title"), ''), nullif(btrim(c."BuildingNum"), ''), nullif(btrim(c."StreetName"), ''), nullif(btrim(c."Floor"), ''),
       nullif(btrim(c."Appartment"), ''),
       -- عميل المستشفى: سنة الميلاد من BirthDate (تاريخ)، والجنسية
       coalesce(c.pat_raw, '') in ('t', 'true', '1'),
       case when left(btrim(coalesce(c.birth_raw, '')), 4) ~ '^(19|20)[0-9][0-9]$' then left(btrim(c.birth_raw), 4)::integer end,
       nullif(btrim(c.nat_raw), ''),
       -- عميل الجملة: نوع التسعير والخصومات والضريبة (الأرقام الغلط بتتساب في ph.import_wholesale_customers)
       coalesce(c.ws_raw, '') in ('t', 'true', '1'),
       case when btrim(coalesce(c.price_raw, '')) ~ '^[0-9]{1,4}$' then btrim(c.price_raw)::integer end,
       case when btrim(coalesce(c.ldisc_raw, '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(c.ldisc_raw)::numeric end,
       case when btrim(coalesce(c.xdisc_raw, '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(c.xdisc_raw)::numeric end,
       case when btrim(coalesce(c.xchg_raw, '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(c.xchg_raw)::numeric end,
       coalesce(c.tax_raw, '') in ('t', 'true', '1'), coalesce(c.plast_raw, '') in ('t', 'true', '1')
from t_cust c;

-- «عملاء تابعون» (SubCustomers: رقم العامل واسمه لكل عميل). الجدول بيتنسخ مع كل جداول فارما فلاي؛ لو مش موجود (نسخة قديمة) بنعدّي
truncate stage.customer_subs;
do $$
begin
  if to_regclass('pf_raw."SubCustomers"') is not null then
    insert into stage.customer_subs (customer_code, ext_no, name)
    select s."CustomerID"::text, nullif(s."ExternalID", 0)::text, btrim(s."Name")
    from pf_raw."SubCustomers" s
    where s."CustomerID" > 0 and nullif(btrim(s."Name"), '') is not null;
  end if;
end $$;

-- «جدولة المديونية» (CreditInstallments: أقساط العميل الآجل). Collected بيت (boolean في النسخة)؛ لو الجدول مش موجود بنعدّي
truncate stage.customer_installments;
do $$
begin
  if to_regclass('pf_raw."CreditInstallments"') is not null then
    insert into stage.customer_installments (legacy_id, customer_code, due_on, amount, collected, paid_on)
    select i."ID"::text, i."CustomerID"::text, i."DueDate"::date, round(i."Amount"::numeric, 2),
           coalesce(i."Collected"::text, '') in ('t', 'true', '1'), i."PaidOn"::date
    from pf_raw."CreditInstallments" i
    where i."CustomerID" > 0;
  end if;
end $$;

-- ---------------------------------------------------------------- الأصناف (صنف 1 «أصناف متنوعة» مايتنقلش)
-- الباركود: CrossRefrences.ref + Items.barcode لو مش الرقم المتكرر على آلاف الأصناف
create temp table t_badbar on commit drop as
select "barcode" from pf_raw."Items" where "barcode" > 0 group by 1 having count(*) > 5;

insert into stage.items (code, name_en, name_ar, pack_parts, public_price, category, is_fridge, active, barcodes)
select i."ID", coalesce(nullif(btrim(i."name"), ''), 'ITEM ' || i."ID"),
       case when i."DESCRIPTION" ~ '[ء-ي]' then btrim(i."DESCRIPTION") when i."name" ~ '[ء-ي]' then btrim(i."name") end,
       -- السعر أقل من نص قرش بيتقرّب لصفر والقاعدة بترفضه: يتساب فاضي
       greatest(1, coalesce(i."Parts", 1)), case when i."SalesPrice" >= 0.005 then i."SalesPrice" end, cat."name",
       coalesce(i."FridgeItem", false),
       -- المحظور بيعه (FreezedItem) مش ملغى: بيفضل شغال وعليه «حظر بيع» (تحت، 2026-12-09)
       coalesce(i."IsActive", true) and not coalesce(i."Archived", false),
       array(select distinct b from (
               select btrim(x."ref") as b from pf_raw."CrossRefrences" x where x."itemID" = i."ID" and coalesce(x."IsActive", true)
               union all
               select i."barcode"::text where i."barcode" > 0 and i."barcode" <> 100000 + i."ID"
                                         and i."barcode" not in (select "barcode" from t_badbar)) z
             where b is not null and b <> '')
from pf_raw."Items" i
left join pf_raw."Categories" cat on cat."id" = i."form_id";
-- صنف 1 «أصناف متنوعة»: سطره في تذكرة الدفع (بصفر) مايتنقلش، بس فيه بيع حقيقي بسعر عليه (آلاف التذاكر، منها على
-- حسابات عملاء). من غيره إجمالي التذكرة وحساب العميل مايطابقوش فارمافلاي. فبيتنقل كصنف خدمة.
-- وربحه صفر (2026-12-07): ده حاجة اتشرت للعميل بنفس المبلغ، وصفحة «اليوم» في السيستم بتشيله من الربح. فتكلفته = سعره.
update stage.items set pass_through = true where code = 1;
-- الأصناف اللي فارما فلاي مابيشيلش ليها رصيد: كارت «بالقرص / بالقطعة» (ContainerItem، والماستر في Ingredients) والخدمة
-- (ServiceItem). كارت «بالقرص» بيطلّع من العلبة الأصلية على سطر المحتوى (بسعر صفر) في نفس التذكرة. «أصناف متنوعة» ليها رصيد
-- (البيع بكودها بيطلّع منه)، بس البيع بـ «/» مابيلمسوش: ده في دفتر الحركة تحت (2026-12-07)
-- «صنف (له رصيد) يصنع من المكونات التالية» (Manufactured، وفارما فلاي بيعلّمه ContainerItem كمان) ليه رصيد: بيدخل بأمر تصنيع
-- (2026-12-24) المكونات لوحدها مش علامة: كارت اتشالت منه «بالقرص» وفضلت مكوناته، وكارت مكوّنه هو نفسه (t_self)، فارما فلاي
-- شايل ليهم رصيد وبينقصه مع البيع. كانوا بيتنقلوا من غير رصيد، فالبيع منهم في أجزا ماكانش بينقصهم
create temp table t_self on commit drop as
select "MasterItemID" as item from pf_raw."Ingredients" group by 1 having bool_and("IngItemID" = "MasterItemID");
update stage.items set track_stock = false
where code in (select "ID" from pf_raw."Items" where coalesce("ContainerItem", false) or coalesce("ServiceItem", false))
  and code not in (select "ID" from pf_raw."Items" where coalesce("Manufactured", false) and not coalesce("ServiceItem", false))
  and (code not in (select item from t_self) or code in (select "ID" from pf_raw."Items" where coalesce("ServiceItem", false)));
-- «تنفيذ أمر تصنيع» (ph.import_manufacture): العلامة دي، و«مادة خام تستخدم لصناعة صنف» (ContentItem)
update stage.items s set manufactured = coalesce(i."Manufactured", false), raw_material = coalesce(i."ContentItem", false)
from pf_raw."Items" i where i."ID" = s.code and (coalesce(i."Manufactured", false) or coalesce(i."ContentItem", false));
-- «سعر متغيّر»: الكاشير يكتب سعر البيع (فارما فلاي بيسأل «أدخل سعر البيع للصنف»)
update stage.items set variable_price = true where code in (select "ID" from pf_raw."Items" where coalesce("VariableSalesPrice", false));
-- المورد المسجل في كارت الصنف («الأصناف المسجلة لهذا المورد»)
update stage.items s set supplier_code = i."vendor_id"::text from pf_raw."Items" i where i."ID" = s.code and i."vendor_id" > 0;
-- «نواقص عامة» (ReorderDifficult) وحد الطلب (Minimum): «تقرير النواقص»
update stage.items s set reorder_general = coalesce(i."ReorderDifficult", false), min_stock = greatest(0, coalesce(i."Minimum", 0))::numeric
from pf_raw."Items" i where i."ID" = s.code and (coalesce(i."ReorderDifficult", false) or coalesce(i."Minimum", 0) <> 0);
-- «نواقص كل الشركات» (ReOrderVisible) و«حقيبة مورد» (VendorIDBag، كارت مورد) و«ملاحظات» التقرير (ReOrderStatus: «طلب من AMG يوم 08-12»)
update stage.items s set reorder_visible = coalesce(i."ReOrderVisible", false),
       bag_code = case when coalesce(i."VendorIDBag", 0) > 0 then i."VendorIDBag"::text end,
       reorder_note = nullif(btrim(coalesce(i."ReOrderStatus", '')), '')
from pf_raw."Items" i
where i."ID" = s.code and (coalesce(i."ReOrderVisible", false) or coalesce(i."VendorIDBag", 0) > 0 or btrim(coalesce(i."ReOrderStatus", '')) <> '');
-- كارت الصنف (2026-12-09، ph.import_item_card): الرف والدرج، «اقصى حد للمخزون» و«حجم كل طلب»، «اظهار بتقرير انتهاء الصلاحية
-- قبل تاريخه بكام شهر»، «حظر بيع هذا الصنف»، والاسم القديم (NameOld)
update stage.items s set rack = case when i."Rack" > 0 then i."Rack" end, drawer = case when i."Drawer" > 0 then i."Drawer" end,
       max_stock = case when i."Maximum" > 0 then i."Maximum"::numeric end, order_size = case when i."OrderSize" > 0 then i."OrderSize"::numeric end,
       expiry_alert_months = case when i."BeforeExpired" between 1 and 60 then i."BeforeExpired"::integer end,
       sale_blocked = coalesce(i."FreezedItem", false), name_old = nullif(btrim(coalesce(i."NameOld", '')), '')
from pf_raw."Items" i
where i."ID" = s.code and (coalesce(i."Rack", 0) > 0 or coalesce(i."Drawer", 0) > 0 or coalesce(i."Maximum", 0) > 0 or coalesce(i."OrderSize", 0) > 0
                           or coalesce(i."BeforeExpired", 0) > 0 or coalesce(i."FreezedItem", false) or btrim(coalesce(i."NameOld", '')) <> '');
-- «تطبيق تاريخ للصلاحية» (Items.expiry: 1 = له صلاحية) لكل الأصناف، ph.import_item_card
update stage.items s set has_expiry = (i."expiry" = 1) from pf_raw."Items" i where i."ID" = s.code and i."expiry" is not null;
-- «ملاحظات» (Items.xMemo، تاب «أخرى» في كارت الصنف)، ph.import_item_card
update stage.items s set notes = left(btrim(i."xMemo"), 4000) from pf_raw."Items" i where i."ID" = s.code and btrim(coalesce(i."xMemo", '')) <> '';
-- «حساب الارباح» (Items.ProfitMethod: 0 متوسط، 1 آخر سعر للشراء، 2 قيمة ثابتة، 3 نسبة): الاتنين الأولانيين = القانون، فبيتنقل 2 و3 بس
update stage.items s set profit_method = case i."ProfitMethod" when 2 then 'fixed' else 'pct' end, profit_value = i."ProfitValue"
from pf_raw."Items" i where i."ID" = s.code and i."ProfitMethod" in (2, 3);
-- «مبيعات الجملة» (Items.Discount1 خصم الجملة / Discount2 خصم الموزع)، ph.import_item_wholesale (بـ to_jsonb: نسخة من غير العمودين ماتقعش)
update stage.items s set wholesale_disc = nullif(to_jsonb(i) ->> 'Discount1', '')::numeric, dist_disc = nullif(to_jsonb(i) ->> 'Discount2', '')::numeric
from pf_raw."Items" i where i."ID" = s.code
  and (coalesce(nullif(to_jsonb(i) ->> 'Discount1', '')::numeric, 0) <> 0 or coalesce(nullif(to_jsonb(i) ->> 'Discount2', '')::numeric, 0) <> 0);
-- «صنف له رقم متسلسل» و«صنف له ضمان» ومعلوماته (Items.HasSerialNumber / HasGuarantyInfo / GuarantyInfo)
update stage.items s set has_serial = coalesce(i."HasSerialNumber", false), has_guaranty = coalesce(i."HasGuarantyInfo", false),
                         guaranty_info = nullif(btrim(coalesce(i."GuarantyInfo", '')), '')
from pf_raw."Items" i where i."ID" = s.code
  and (coalesce(i."HasSerialNumber", false) or coalesce(i."HasGuarantyInfo", false) or btrim(coalesce(i."GuarantyInfo", '')) <> '');
-- «الوزن» (Items.Weight)، ph.import_item_card
update stage.items s set weight = i."Weight" from pf_raw."Items" i where i."ID" = s.code and coalesce(i."Weight", 0) > 0;
-- «ناقص من» (ReOrderDateRank = آخر بيع) و«آخر وقت طلب» (LastOrderTime) لتقرير النواقص، ph.import_reorder_dates
update stage.items s set reorder_at = i."ReOrderDateRank", last_order_at = i."LastOrderTime" from pf_raw."Items" i
where i."ID" = s.code and (i."ReOrderDateRank" is not null or i."LastOrderTime" is not null);
-- «ارقام متسلسلة» (SerialNumbers): الرقم والمباع وعميله (ph.import_item_card)
truncate stage.item_serials;
insert into stage.item_serials (legacy_id, item_code, serial, sold, customer_code)
select n."ID", n."ItemID", btrim(n."SerialNumber"), coalesce(n."Sold", false), n."CustomerID"::text
from pf_raw."SerialNumbers" n where n."ItemID" in (select code from stage.items) and btrim(coalesce(n."SerialNumber", '')) <> '';
-- «التصنيف الأساسي» (MainCategories) و«الفرعي» (Categories) بأرقامهم، ونسبة الخصم والإضافى والضريبة من كارت الصنف،
-- و«آخر جرد» (LastCounted: «جرد الأصناف التى لم يتم جردها منذ»، ph.import_last_counted)
insert into stage.main_categories (code, name, active) select "ID", "Name", coalesce("IsActive", true) from pf_raw."MainCategories";
insert into stage.categories (code, name, active) select "id", "name", coalesce("IsActive", true) from pf_raw."Categories";
update stage.items s set main_category_code = i."MainCategoryID", buy_discount = i."trade_discount"::numeric,
       buy_extra_discount = i."ExtraDiscount"::numeric, buy_tax = i."tax"::numeric, last_counted = i."LastCounted",
       -- «تطبيق ضريبة القيمة المضافة» (IsVatEnabled) ونوعها (VatID)، ph.import_vat
       vat_code = case when coalesce(i."IsVatEnabled"::text, '') in ('t', 'true', '1') and i."VatID" > 0 then i."VatID" end
from pf_raw."Items" i where i."ID" = s.code;
-- أنواع «ضريبة القيمة المضافة» (VatTypes)؛ لو الجدول مش في النسخة بنعدّي
truncate stage.vat_types;
do $$
begin
  if to_regclass('pf_raw."VatTypes"') is not null then
    insert into stage.vat_types (code, name, pct, active, on_purchases, on_sales)
    select v."ID", btrim(v."VatName"), v."VatPercent"::numeric, coalesce(v."IsActive"::text, 't') in ('t', 'true', '1'),
           coalesce(v."OnPurchases"::text, '') in ('t', 'true', '1'), coalesce(v."OnSales"::text, '') in ('t', 'true', '1')
    from pf_raw."VatTypes" v where v."ID" > 0;
  end if;
end $$;
-- قايمة «أدوات» (ph.import_tools): مفكرة الأحوال (المفتوحة)، ملاحظات تقرير النواقص، قائمة المهام، دليل التليفونات
insert into stage.notes (kind, code, body, at)
select 'shift', r."ID", r."Remark", r."zTime" from pf_raw."Remarks" r where not coalesce(r."Settled"::boolean, false);
insert into stage.notes (kind, code, body) select 'reorder', r."ID", r."Name" from pf_raw."ReorderRemarks" r;
-- العمليات 2..5 (صلاحية/بيع بالسالب) رقمها رقم صنف
insert into stage.tasks (code, body, done, operation, item_code, started_at, ended_at)
select t."ID", t."Description", coalesce(t."Completed"::boolean, false), t."Operation",
       case when t."Operation" between 2 and 5 then t."ItemOrTicketID" end, t."StartingTime", t."EndTime"
from pf_raw."TaskList" t;
insert into stage.phone_kinds (code, name) select k."ID", k."TypeName" from pf_raw."yTelTypes" k;
insert into stage.phone_people (code, name) select p."ID", p."Name" from pf_raw."yPersons" p;
insert into stage.phone_numbers (person_code, kind_code, tel) select n."PersonID", n."TypeID", n."Tel" from pf_raw."yTels" n;
-- قايمة «ملفات» (ph.import_staff_cards): «أنواع الوظائف» (JobsType)، و«كروت الموظفين» و«مندوبين التوصيل» (Cards IsEmployee / IsDeliveryBoy).
-- الوظيفة في كارت الموظف = EmploymentStatus (رقمها في JobsType: مفيش عمود تاني فيه رقم لكروت الموظفين)
insert into stage.job_types (code, name) select j."ID", j."Name" from pf_raw."JobsType" j;
-- المدينة خانة لوحدها، ورقم التعريف (PinNumber)، وأرقام التليفون من Telephones (CustomerID = Cards.Id زي العملاء)
insert into stage.staff_cards (code, kind, name, job_code, joined_on, salary, id_card, insurance_no, birth_date, nationality, married, address,
                               email, start_time, work_hours, weekly_off, left_on, active, city, pin, phones)
select c."Id", case when coalesce(c."IsEmployee"::boolean, false) then 'employee' else 'delivery' end, c."Name", c."EmploymentStatus",
       c."JoiningDate", c."BasicSalary", c."IDCard", c."InsuranceNo", c."BirthDate", c."Nationality", c."Married"::boolean,
       nullif(concat_ws(' ', nullif(btrim(c."District"), ''), nullif(btrim(c."StreetName"), ''),
                        nullif(btrim(c."BuildingNum"), ''), nullif(btrim(c."Floor"), ''), nullif(btrim(c."Appartment"), ''),
                        nullif(btrim(c."AddressDetails"), '')), ''),
       c."Email", c."StartingTime", c."WorkingHours", c."WeeklyVacation", c."FiringDate", coalesce(c."IsActive"::boolean, true),
       nullif(btrim(c."City"), ''), c."PinNumber",
       coalesce(array(select t."Tel" from pf_raw."Telephones" t where t."CustomerID" = c."Id" and t."Tel" is not null order by t."ID"), '{}')
from pf_raw."Cards" c where coalesce(c."IsEmployee"::boolean, false) or coalesce(c."IsDeliveryBoy"::boolean, false);
-- «الأصناف سريعة البيع»: أسامي الفئات (HandItemsCats 1..6) والزراير (HandyItems: Division من 0 = الفئة الأولى)
truncate stage.quick_pages, stage.quick_items;
insert into stage.quick_pages (page, name) select c."ID"::integer, c."Name" from pf_raw."HandItemsCats" c;
insert into stage.quick_items (page, grid_row, grid_col, item_code, label)
select h."Division"::integer + 1, h."GridRow"::integer, h."GridCol"::integer, h."ItemID", h."Name"
from pf_raw."HandyItems" h where h."ItemID" > 0;
-- «بدائل الأصناف»: الأسامي العلمية (GenericNames) وأصناف كل اسم بتركيزها (GenericWorks)
truncate stage.sci_names, stage.item_sci;
insert into stage.sci_names (code, name) select g."Id", g."Name" from pf_raw."GenericNames" g;
insert into stage.item_sci (sci_code, item_code, concentration) select w."GenericNameID", w."ItemID", w."Concentration" from pf_raw."GenericWorks" w where w."ItemID" > 0;
-- «عمليات تبادل البضائع» (ph.import_exchanges، للعرض بس): Exchange، وتذاكرها في posTicketsX (SalesReturn 1 = خروج، 2 = دخول
-- بالسالب) وسطورها في posItemsX. حركتها في المخزن جاية خلاص من ItemCards (العمليات 16/17)
truncate stage.exchanges, stage.exchange_docs, stage.exchange_lines;
insert into stage.exchanges (code, name, settled, in_discount, out_discount)
select x."ID", x."Name", coalesce(x."Settled", false), x."InDiscount", x."OutDiscount" from pf_raw."Exchange" x;
insert into stage.exchange_docs (code, exchange_code, direction, at, total)
select t."ID", t."ExchangeID", case t."SalesReturn" when 1 then 'out' when 2 then 'in' end, t."zTime", t."Total"
from pf_raw."posTicketsX" t where t."ExchangeID" is not null and t."SalesReturn" in (1, 2);
insert into stage.exchange_lines (doc_code, line_no, item_code, packs, units, price, expiry)
select i."TicketID", row_number() over (partition by i."TicketID" order by i."ID")::integer, i."ItemID", i."Packs", i."Units", i."SalesPrice", i."ExpDate"::date
from pf_raw."posItemsX" i where i."TicketID" in (select code from stage.exchange_docs);

-- عدد الوحدات في العلبة لكل صنف (للتحويل)
create temp table t_parts on commit drop as
select code as id, pack_parts as parts from stage.items;

-- محتوى الكارت «بالقرص» (ph.import_sale_rules): وحدة من الكارت = Packs علبة + Units وحدة من الصنف الأصلي،
-- والكمية في فارما فلاي لعلبة كاملة من الكارت: لو الكارت نفسه متقسّم وحدات، بتتقسم على وحداته
-- (2026-12-26) كارت «بالقرص» متعلّم «صنف خدمة» (ServiceItem) زي غيره: بيسحب من العلبة (قاعدة المالك)، مع إن فارما فلاي بيبطّل يسحب منه
truncate stage.item_contents;
insert into stage.item_contents (master_code, item_code, qty_units)
select g."MasterItemID", g."IngItemID", sum(coalesce(g."Packs", 0) * coalesce(pt.parts, 1) + coalesce(g."Units", 0))::numeric / greatest(max(mt.parts), 1)
from pf_raw."Ingredients" g
join pf_raw."Items" m on m."ID" = g."MasterItemID" and coalesce(m."ContainerItem", false) and not coalesce(m."Manufactured", false)
join t_parts mt on mt.id = g."MasterItemID"
join t_parts pt on pt.id = g."IngItemID"
where g."MasterItemID" <> g."IngItemID"
group by 1, 2
having sum(coalesce(g."Packs", 0) * coalesce(pt.parts, 1) + coalesce(g."Units", 0)) > 0;
-- وصفة الصنف المصنّع (ph.import_manufacture): لكل عبوة من الصنف = Packs علبة + Units وحدة من المكوّن
truncate stage.item_recipes;
insert into stage.item_recipes (master_code, item_code, qty_units)
select g."MasterItemID", g."IngItemID", sum(coalesce(g."Packs", 0) * coalesce(pt.parts, 1) + coalesce(g."Units", 0))
from pf_raw."Ingredients" g
join pf_raw."Items" m on m."ID" = g."MasterItemID" and coalesce(m."Manufactured", false)
join t_parts pt on pt.id = g."IngItemID"
where g."MasterItemID" <> g."IngItemID"
group by 1, 2
having sum(coalesce(g."Packs", 0) * coalesce(pt.parts, 1) + coalesce(g."Units", 0)) > 0;
-- أوامر التصنيع وسطورها للعرض (Manufact / ManufactItems، Qnt = عبوات)
truncate stage.manufacture_orders, stage.manufacture_lines;
insert into stage.manufacture_orders (code, no, run_day, memo)
select "ID", nullif(btrim("DocumentNumber"), ''), "DocumentDate", nullif(btrim("DocumentMemo"), '') from pf_raw."Manufact";
insert into stage.manufacture_lines (order_code, line_no, item_code, price, packs, memo)
select "TicketID", row_number() over (partition by "TicketID" order by "ID"), "ItemID", "SalesPrice", "Qnt", nullif(btrim("LineMemo"), '')
from pf_raw."ManufactItems" where "TicketID" in (select "ID" from pf_raw."Manufact");

-- ---------------------------------------------------------------- التذاكر: تاريخ مظبوط لكل تذكرة
create temp table t_tk on commit drop as
with x as (
  select t.*, case when t."ztime" >= l.lo and t."ztime" <= l.hi then t."ztime" end as ok_t
  from pf_raw."posTickets" t cross join t_lim l
)
select x.*, coalesce(x.ok_t,
         (select y."ztime" from pf_raw."posTickets" y, t_lim l where y."ID" < x."ID" and y."ztime" between l.lo and l.hi order by y."ID" desc limit 1),
         (select y."ztime" from pf_raw."posTickets" y, t_lim l where y."ID" > x."ID" and y."ztime" between l.lo and l.hi order by y."ID" limit 1)) as at_ok
from x;
create index on t_tk ("ID");

-- «فجوات الترقيم» (ph.import_ticket_gaps، 2026-12-08): فارما فلاي بيدّي رقم واحد متسلسل لكل تذكرة (بيع ومرتجع وتحصيل وتذكرة صفر)
-- ومابيمسحش، فالرقم الناقص = تذكرة اتاخد رقمها وماتحفظتش (غالبًا الكهربا قطعت). من كل الأرقام، مش من اللي بيتنقل بس.
truncate stage.ticket_gaps;
insert into stage.ticket_gaps (gap_from, gap_to, before_at, after_at)
select prev + 1, id - 1, prev_at, at_ok
from (select "ID"::bigint as id, at_ok, lag("ID"::bigint) over (order by "ID") as prev, lag(at_ok) over (order by "ID") as prev_at from t_tk) g
where id - prev > 1;

-- ---------------------------------------------------------------- سلسلة رصيد العميل (2026-12-07)
-- فارما فلاي بيكتب رصيد العميل بعد كل تذكرة ليه وكل تحصيل قديم (Operation 4): NewBalance. خطوة الرصيد = الفرق عن اللي قبله.
-- في «تحصيل الفواتير» القديم الفاتورة اتباعت آجل (الرصيد زاد بصافيها)، ولما اتحصّلت اتعلّم عليها Collected واتكتب في PaidByCustomer
-- صافيها كأنها اتدفعت كاش؛ والتحصيل نفسه اتكتب على تذكرة صفر PaidByCustomer بتاعها صفر (أو Operation 4). فاللي اتدفع بجد:
--   فاتورة أو مرتجع Collected: الصافي − خطوة الرصيد (المرتجع اترد على الحساب مش كاش)
--   تذكرة صفر من غير مدفوع والرصيد اتحرك: تحصيل بالخطوة (أو رد فلوس لو الرصيد زاد)
-- غير كده PaidByCustomer زي ما هو. سطر من غير NewBalance مايدخلش السلسلة.
create temp table t_cb on commit drop as
select id, step from (
  select src, id, nb - coalesce(lag(nb) over w, 0) as step
  from (select "CustomerID" as c, at_ok as at, 1 as src, "ID" as id, "NewBalance"::numeric as nb
        from t_tk where "CustomerID" > 0 and at_ok is not null and "NewBalance" is not null
        union all
        select f."DealerID", f."ztime", 2, f."ID", f."NewBalance"::numeric
        from pf_raw."CashFlow" f cross join t_lim l
        where f."Operation" = 4 and f."DealerID" > 0 and f."NewBalance" is not null and f."ztime" between l.lo and l.hi) e
  window w as (partition by c order by at, src, id)) s
where src = 1;
create index on t_cb (id);
alter table t_tk add column paid_eff numeric;
update t_tk set paid_eff = coalesce("PaidByCustomer", 0)::numeric;
update t_tk t set paid_eff = case when t."Total" <> 0 then (t."Total" - coalesce(t."Discount", 0))::numeric - c.step else -c.step end
from t_cb c
where c.id = t."ID" and t."CustomerID" > 0
  and ((coalesce(t."Collected", false) and t."Total" <> 0) or (t."Total" = 0 and abs(coalesce(t."PaidByCustomer", 0)) < 0.005));

-- ---------------------------------------------------------------- عدد الوحدات في العلبة وقت كل سطر (2026-12-07، واتغيّرت الطريقة 2026-12-28)
-- فارما فلاي بيكتب على سطر البيع iParts = عدد الوحدات في العلبة. السطور القديمة (2018-2022) اتكتب عليها العدد اللي الصنف اتغير له
-- بعدين، مش اللي كان وقتها، فالكمية وقيمة السطر كانوا بيطلعوا غلط والفرق بيروح في الخصم. الحَكَم حاجتين فارما فلاي كاتبهم وقتها:
--   أ) إجمالي التذكرة = مجموع السطور (سعر العلبة × (علب + وحدات ÷ العدد)) متقرّب لفوق لأقرب 5 قروش، على كل السنين. فالتذكرة اللي
--      مجموعها بـ iParts راكب على إجماليها عددها صح.
--   ب) رصيد الصنف بعد كل حركة (StoreNewPacks / StoreNewUnits): لما بيع الوحدات يفتح علبة، الفرق بين رصيدين ورا بعض بيقول العلبة كام وحدة.
-- التذكرة اللي مش راكبة: كل سطر وحدات فيها بياخد العدد المعروف قبلها، أو بعدها، أو الأكتر حواليها، أو عدد النهارده: أول واحد إجماليها يركب بيه.
-- لو ولا واحد: سطر واحد بس بيتغيّر عدده لرقم يركّبها (من أعداد الصنف المعروفة الأول). ولو برضه لأ: الأقرب لإجماليها.
-- الكمية بتتحول لوحدات الصنف النهارده: (علب + وحدات ÷ العدد وقتها) × العدد النهارده (العلبة علبة، والوحدة جزء منها وقتها).
-- سطر المحتوى (IsContent: العلبة الأصلية تحت كارت «بالقرص» أو مجموعة، بسعر صفر): وحداته بوحدات الصنف وقتها، وعلبه علب. وiParts عليه = 1
--   (إلا سطور معدودة)، فالعدد وقتها من t_seg تحت.
create temp table t_pl on commit drop as
select p."ID" as id, p."TicketID" as tk, p."ItemID" as item, p."Packs"::numeric as pk, p."Units"::numeric as u,
       p."SalesPrice"::numeric as sp, coalesce(nullif(p."iParts", 0), pt.parts, 1)::numeric as ip, coalesce(pt.parts, 1)::numeric as pnow,
       coalesce(p."IsContent"::boolean, false) as isc,
       case when p."ExpDate" is not null then p."ItemID" || ':' || to_char(p."ExpDate", 'YYYY-MM-DD') end as batch_key
from pf_raw."posItems" p
left join t_parts pt on pt.id = p."ItemID"
where p."ItemID" <> 1 or p."SalesPrice" <> 0;   -- صنف 1 بصفر (سطر تذكرة الدفع) مايتنقلش
create index on t_pl (tk);
create index on t_pl (id);
analyze t_pl;
-- راكبة = الإجمالي أكبر من المجموع بحاجة من صفر لـ5 قروش (وقرش سماح لكسور الأرقام)
create or replace function pg_temp.t_fits(v numeric, total numeric) returns boolean language sql immutable as
$$ select abs(total) - abs(v) between -0.01 and 0.06 and sign(v) = sign(total) $$;

-- التذاكر اللي فيها وحدات ومجموع سطورها (بالعدد المكتوب) مش راكب على إجماليها
create temp table t_bad on commit drop as
select c.tk, t."Total"::numeric as total, c.v, t.at_ok
from (select l.tk, sum(l.sp * (l.pk + l.u / l.ip)) as v
      from t_pl l group by l.tk having count(*) filter (where l.u <> 0 and not l.isc) > 0) c
join t_tk t on t."ID" = c.tk
where t."Total" <> 0 and not pg_temp.t_fits(c.v, t."Total"::numeric);
create index on t_bad (tk);
analyze t_bad;

-- العدد المعروف للصنف على الزمن: من الرصيد المكتوب بعد كل حركة (سطر بيع أو صف في كارت الصنف)، ومن سطور الوحدات في التذاكر الراكبة.
-- رصيدين ورا بعض في نفس المخزن: علب وع × العدد + وحدات. لو العلب اتغيّرت بغير اللي اتباع علب، العدد = (فرق الوحدات) ÷ (العلب اللي اتفتحت).
-- صف من غير رصيد مكتوب (سطر المحتوى) بيقطع السلسلة، واللي مايطلعش رقم صحيح مش دليل
create temp table t_known on commit drop as
with m as (
  select 2 as src, p."ID" as rid, p."ItemID" as item, coalesce(p."StoreID", 1) as st, coalesce(t.at_ok, t."ztime") as at,
         p."Packs"::numeric as pk, p."Units"::numeric as u, p."StoreNewPacks"::numeric as np, coalesce(p."StoreNewUnits", 0)::numeric as nu
  from pf_raw."posItems" p join t_tk t on t."ID" = p."TicketID" where p."ItemID" <> 1
  union all
  select 1, k."ID", k."ItemID", coalesce(k."StoreID", 1), k."ztime", -coalesce(k."Packs", 0)::numeric, -coalesce(k."Units", 0)::numeric,
         k."StoreNewPacks"::numeric, coalesce(k."StoreNewUnits", 0)::numeric
  from pf_raw."ItemCards" k where k."ItemID" <> 1
), s as (
  select m.*, lag(m.np) over w - m.pk - m.np as opened, m.nu + m.u - lag(m.nu) over w as got
  from m window w as (partition by m.item, m.st order by m.at, m.src, m.rid)
)
select s.item, s.at, s.src, s.rid, s.got / s.opened as p from s
where s.at is not null and s.u <> 0 and s.opened <> 0 and s.got % s.opened = 0 and s.got / s.opened between 2 and 1000
  and not (s.src = 2 and exists (select 1 from t_pl l where l.id = s.rid and not l.isc and l.u <> 0 and not exists (select 1 from t_bad b where b.tk = l.tk)))
union all
select l.item, t.at_ok, 2, l.id, l.ip from t_pl l join t_tk t on t."ID" = l.tk
where l.u <> 0 and not l.isc and t.at_ok is not null and t."Total" <> 0 and not exists (select 1 from t_bad b where b.tk = l.tk);
create index on t_known (item, at, src, rid);
analyze t_known;

-- الحل على دورتين: التذكرة اللي اتحلت في الأولى بتبقى دليل في التانية (لو فارما فلاي مش كاتب أرصدة، الدليل كله من التذاكر)
create temp table t_try (id bigint, tk bigint, item bigint, u numeric, sp numeric, ip numeric, total numeric, boxes numeric, sure boolean, ps numeric[]) on commit drop;
create temp table t_pick (tk bigint, total numeric, k int, v numeric, fits boolean) on commit drop;
create temp table t_fix (tk bigint, id bigint, p numeric) on commit drop;
do $$
begin
  for pass in 1..2 loop
    truncate t_try, t_pick, t_fix;
    -- سطور الوحدات في التذاكر دي: العدد المعروف قبل السطر (وهو معاه)، وبعده، والأكتر في 90 يوم حواليه
    insert into t_try
    select l.id, l.tk, l.item, l.u, l.sp, l.ip, b.total, b.v - sum(l.sp * l.u / l.ip) over (partition by l.tk), x.p1 is not distinct from x.p2,
           array[coalesce(x.p1, x.p2, l.ip), coalesce(x.p2, x.p1, l.ip), coalesce(x.p3, x.p1, x.p2, l.ip), l.pnow, l.ip]
    from t_bad b join t_pl l on l.tk = b.tk and l.u <> 0 and not l.isc
    cross join lateral (select
      (select k.p from t_known k where k.item = l.item and (k.at, k.src, k.rid) <= (b.at_ok, 2, l.id) order by k.at desc, k.src desc, k.rid desc limit 1) as p1,
      (select k.p from t_known k where k.item = l.item and (k.at, k.src, k.rid) > (b.at_ok, 2, l.id) order by k.at, k.src, k.rid limit 1) as p2,
      (select k.p from t_known k where k.item = l.item and k.at between b.at_ok - interval '90 days' and b.at_ok + interval '90 days'
       group by k.p order by count(*) desc, min(abs(extract(epoch from k.at - b.at_ok))), k.p limit 1) as p3) x;
    insert into t_pick
    select distinct on (z.tk) z.tk, z.total, z.k, z.v, pg_temp.t_fits(z.v, z.total)
    from (select r.tk, r.total, n.k, min(r.boxes) + sum(r.sp * r.u / r.ps[n.k]) as v
          from t_try r cross join generate_series(1, 5) n(k) group by r.tk, r.total, n.k) z
    order by z.tk, pg_temp.t_fits(z.v, z.total) desc, abs(abs(z.total) - abs(z.v)), z.k;
    -- ولا واحد ركّبها: سطر واحد عدده بيتغيّر (المعروف للصنف الأول، وبعده السطر اللي عدده مش أكيد، والأقرب)
    insert into t_fix
    select distinct on (r.tk) r.tk, r.id, n.p
    from t_pick c join t_try r on r.tk = c.tk
    cross join lateral (select g.p::numeric as p, exists (select 1 from t_known k where k.item = r.item and k.p = g.p) or g.p in (r.ip, r.ps[4]) as known
                        from generate_series(1, 400) g(p)) n
    where not c.fits and pg_temp.t_fits(c.v - r.sp * r.u / r.ps[c.k] + r.sp * r.u / n.p, c.total)
    order by r.tk, n.known desc, r.sure, abs(n.p - r.ps[c.k]), r.id;
    if pass = 1 then
      -- سطر اتغيّر عدده في تذكرة فيها أكتر من سطر وحدات مش دليل كفاية: ممكن يكون السطر التاني هو الغلط
      insert into t_known
      select r.item, b.at_ok, 2, r.id, coalesce(f.p, r.ps[c.k])
      from t_try r join t_pick c on c.tk = r.tk join t_bad b on b.tk = r.tk left join t_fix f on f.id = r.id
      where b.at_ok is not null and (c.fits or (f.id is not null and not exists (select 1 from t_try o where o.tk = r.tk and o.id <> r.id)))
        and not exists (select 1 from t_known k where k.item = r.item and k.src = 2 and k.rid = r.id);
      analyze t_known;
    end if;
  end loop;
end $$;

-- العدد اللي هيتحسب بيه كل سطر
create temp table t_lp on commit drop as
select l.id, coalesce(f.p, r.ps[c.k], l.ip) as p, b.tk is null or c.fits or x.tk is not null as proved
from t_pl l left join t_bad b on b.tk = l.tk
left join t_try r on r.id = l.id left join t_pick c on c.tk = l.tk left join t_fix f on f.id = l.id left join t_fix x on x.tk = l.tk;
create index on t_lp (id);

-- العدد المعروف لكل صنف متلخّص لحتت (كل ما العدد يتغير)، من سطور الوحدات في كل تذكرة ركبت على إجماليها.
--   وسطر بالعلب بس عدده بيتاخد بعد آخر تذكرة غلط: قبلها iParts نفسه مش مضمون.
--   والحتة الجديدة بتبدأ من يوم التغيير نفسه مش من أول بيعة بعده: العدد في العادة بيتغيّر والرصيد صفر (مش دايمًا)، فالرصيد بيبقى صفر الأول (بيعة خلّصته،
--   أو صف في كارت الصنف صفّره) ويرجع بالعدد الجديد. فآخر مرة الرصيد بقى صفر بين البيعتين = وقت التغيير، ولو مفيش: أول بيعة بالعدد الجديد
-- (الحركة اللي صفّرت الرصيد نفسها بالعدد القديم، والتغيير بعدها: فالوقت بعدها بجزء من الثانية)
create temp table t_zero on commit drop as
select k."ItemID" as item, k."ztime" + interval '1 millisecond' as at from pf_raw."ItemCards" k
where k."StoreNewPacks" = 0 and coalesce(k."StoreNewUnits", 0) = 0 and coalesce(k."StoreID", 1) = 1
union all
select p."ItemID", t.at_ok + interval '1 millisecond' from pf_raw."posItems" p join t_tk t on t."ID" = p."TicketID"
where p."StoreNewPacks" = 0 and coalesce(p."StoreNewUnits", 0) = 0 and coalesce(p."StoreID", 1) = 1
  and not coalesce(p."IsContent"::boolean, false) and t.at_ok is not null;
create index on t_zero (item, at);
create temp table t_seg on commit drop as
select x.item, coalesce((select max(z.at) from t_zero z where z.item = x.item and z.at > x.prev_at and z.at <= x.at), x.at) as at, x.p
from (select o.*, lag(o.p) over w as prev, lag(o.at) over w as prev_at
      from (select l.id, l.item, t.at_ok as at, f.p
            from t_pl l join t_lp f on f.id = l.id and f.proved join t_tk t on t."ID" = l.tk
            where not l.isc and t.at_ok is not null and t."Total" <> 0
              and (l.u <> 0 or t.at_ok > (select coalesce(max(b.at_ok), '-infinity') from t_bad b))) o
      window w as (partition by o.item order by o.at, o.id)) x
where x.prev is distinct from x.p;
create index on t_seg (item, at);

-- سطر المحتوى اللي بالوحدات: العدد وقتها من t_seg (آخر حتة قبله، أو أول حتة، أو العدد النهارده). كان بيتحسب بالعدد النهارده:
-- صنف اتغيّر من 20 وحدة لـ2 كانت الوحدة القديمة بتطلع نص علبة، فتكلفة «بالقرص» القديمة تطلع 10 أضعاف. ورصيد فارما فلاي بعد السطور دي بيأكد العدد وقتها
update t_lp f set p = coalesce((select g.p from t_seg g where g.item = l.item and g.at <= t.at_ok order by g.at desc limit 1),
                               (select g.p from t_seg g where g.item = l.item order by g.at limit 1), l.pnow)
from t_pl l join t_tk t on t."ID" = l.tk where l.id = f.id and l.isc and l.u <> 0;

-- السطور بالوحدة (وحدات الصنف النهارده) والقيمة
create temp table t_ln on commit drop as
select x."ID", x."TicketID", x."ItemID", x.batch_key, x.value,
       case when round(x.q, 2) = 0 and x.q <> 0 then sign(x.q) * 0.01 else round(x.q, 2) end as qty_units
from (select l.id as "ID", l.tk as "TicketID", l.item as "ItemID", l.batch_key,
             (l.pk + l.u / f.p) * l.pnow as q, l.sp * (l.pk + l.u / f.p) as value
      from t_pl l join t_lp f on f.id = l.id) x;

-- كارت مكوّنه هو نفسه (t_self): فارما فلاي بيكتب مع سطره سطر محتوى لنفس العلبة بسعر صفر، ومابينقصش الرصيد غير مرة (زي دفتر الحركة تحت).
-- السطر التاني لو اتنقل، الكمية والتكلفة بتتحسب مرتين في التقارير
create temp table t_twin on commit drop as
select p."ID" as id from pf_raw."posItems" p
where coalesce(p."IsContent"::boolean, false) and p."ItemID" in (select item from t_self) and coalesce(p."SalesPrice", 0) = 0
  and exists (select 1 from pf_raw."posItems" q where q."TicketID" = p."TicketID" and q."ItemID" = p."ItemID"
              and not coalesce(q."IsContent"::boolean, false) and q."Packs" = p."Packs" and q."Units" = p."Units");

-- البيع والمرتجع (التذاكر اللي إجماليها مش صفر)
-- المرتجع: كل حاجة بالموجب في stage (النوع هو اللي بيحدد الاتجاه). paid للمرتجع = اللي رجع كاش
-- السطور بالقرش (زي ما import_history بيقرّبها)
insert into stage.sale_lines (doc_key, line_no, item_code, batch_key, qty_units, unit_price, line_total)
select 'T' || l."TicketID", row_number() over (partition by l."TicketID" order by l."ID"), l."ItemID", l.batch_key,
       case when t."Total" < 0 then -l.qty_units else l.qty_units end,
       case when l.qty_units <> 0 then round(abs(l.value / l.qty_units), 4) end,
       round((case when t."Total" < 0 then -l.value else l.value end)::numeric, 2)
from t_ln l join t_tk t on t."ID" = l."TicketID"
where t."Total" <> 0 and t.at_ok is not null and l."ID" not in (select id from t_twin);

-- صافي التذكرة = فارمافلاي بالظبط (Total − Discount، بالموجب للمرتجع). مجموع السطور مش دايمًا = Total
-- (إجمالي فارما فلاي متقرّب لفوق لأقرب 5 قروش): الفرق بيتحسب خصم، عشان الصافي وحساب العميل يطابقوا فارمافلاي
-- السطور أقل من صافي التذكرة:
--   أقل من جنيه = كسور قروش (تقريب إجمالي التذكرة لأقرب 5 قروش): الفرق بيتحط على آخر سطر.
--   جنيه أو أكتر (سعر اتعدّل أو سطر اتمسح في فارمافلاي): سطر «أصناف متنوعة» (صنف 1) بالفرق، عشان العميل يتحاسب
--   على اللي فارمافلاي حاسبه عليه من غير ما سعر صنف حقيقي يتغير.
create temp table t_gap on commit drop as
select 'T' || t."ID" as doc_key, s.last_no,
       round(abs(t."Total" - coalesce(t."Discount", 0))::numeric, 2) - coalesce(s.st, 0) as gap
from t_tk t
left join (select doc_key, sum(line_total) as st, max(line_no) as last_no from stage.sale_lines
           where qty_units > 0 and line_total >= 0 group by 1) s on s.doc_key = 'T' || t."ID"
where t."Total" <> 0 and t.at_ok is not null;
update stage.sale_lines l set line_total = l.line_total + d.gap
from t_gap d where l.doc_key = d.doc_key and l.line_no = d.last_no and d.gap > 0 and d.gap < 1;
insert into stage.sale_lines (doc_key, line_no, item_code, batch_key, qty_units, unit_price, line_total)
select d.doc_key, (select coalesce(max(line_no), 0) + 1 from stage.sale_lines l where l.doc_key = d.doc_key), 1, null, 1, d.gap, d.gap
from t_gap d where d.gap >= 1 or (d.gap > 0 and d.last_no is null);

create temp table t_st on commit drop as
select doc_key, sum(line_total) as st from stage.sale_lines where qty_units > 0 and line_total >= 0 group by 1;

-- collected = «اتحصلت» (Collected) ماتظهرش في «تصفية مبيعات أجلة»، و sale_type = CustomerType (1 نقدية، 2 أجلة، 3 توصيل طلبات)
insert into stage.sales (doc_key, legacy_no, at, location_code, customer_code, kind, discount, paid, collected, sale_type, sub_no, sub_name, pin_code)
select 'T' || t."ID", t."ID"::text, t.at_ok, coalesce(t."StoreID", 1)::text,
       case when t."CustomerID" > 0 then t."CustomerID"::text end,
       case when t."Total" < 0 then 'return' else 'sale' end,
       greatest(coalesce(s.st, 0) - round(abs(t."Total" - coalesce(t."Discount", 0))::numeric, 2), 0),
       round((case when t."Total" < 0 then -t.paid_eff else t.paid_eff end)::numeric, 2),
       coalesce(t."Collected", false), t."CustomerType"::smallint,
       nullif(btrim(t."SubCustomerX"), ''), nullif(btrim(t."subCustomer"), ''),   -- «رقم الموظف» و«اسم الموظف» (عميل تابع لشركة)
       nullif(t."PinNumber", 0)::bigint   -- «رقم التعريف» = كارت الموظف اللي باع (ph.import_sale_pins)
from t_tk t
left join t_st s on s.doc_key = 'T' || t."ID"
where t."Total" <> 0 and t.at_ok is not null;

-- ---------------------------------------------------------------- التحصيل
-- المدفوع = paid_eff (PaidByCustomer، أو اللي سلسلة رصيد العميل بتقوله في «تحصيل الفواتير» القديم)
-- (أ) تذكرة الصفر: موجب = تحصيل، سالب = رد فلوس للعميل
insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount)
select 'T' || t."ID", t."ID"::text, t.at_ok,
       case when t.paid_eff > 0 then 'from_customer' else 'to_customer' end,
       t."CustomerID"::text, round(abs(t.paid_eff), 2)
from t_tk t
where t."Total" = 0 and t."CustomerID" > 0 and abs(t.paid_eff) >= 0.005 and t.at_ok is not null;
-- (ب) العميل دفع في تذكرة البيع أكتر من صافيها: الزيادة تحصيل من حسابه
insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount)
select 'T' || t."ID" || 'X', t."ID"::text, t.at_ok, 'from_customer', t."CustomerID"::text,
       round(t.paid_eff - (t."Total" - coalesce(t."Discount", 0))::numeric, 2)
from t_tk t
where t."Total" > 0 and t."CustomerID" > 0 and t.at_ok is not null
  and t.paid_eff - (t."Total" - coalesce(t."Discount", 0))::numeric >= 0.005;
-- (ب2) مرتجع رجعله كاش أكتر من قيمة المرتجع: الزيادة رد فلوس للعميل
insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount)
select 'T' || t."ID" || 'X', t."ID"::text, t.at_ok, 'to_customer', t."CustomerID"::text,
       round(-t.paid_eff - abs(t."Total" - coalesce(t."Discount", 0))::numeric, 2)
from t_tk t
where t."Total" < 0 and t."CustomerID" > 0 and t.at_ok is not null
  and -t.paid_eff - abs(t."Total" - coalesce(t."Discount", 0))::numeric >= 0.005;
-- (ج) قبل أغسطس 2021: Operation 4 في الخزنة
insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount)
select 'C' || f."ID", 'C' || f."ID", f."ztime", case when f."Amount" > 0 then 'from_customer' else 'to_customer' end,
       f."DealerID"::text, round(abs(f."Amount")::numeric, 2)
from pf_raw."CashFlow" f cross join t_lim l
where f."Operation" = 4 and f."DealerID" > 0 and abs(f."Amount") >= 0.005 and f."ztime" between l.lo and l.hi
  and f."DealerID"::text in (select code from stage.customers);
-- (ج2) Operation 15: خصم للعميل ساعة التحصيل، بينزّل حسابه بالمبلغ (مش فلوس: مالوش خزنة)
truncate stage.party_adjustments;
insert into stage.party_adjustments (doc_key, at, party_type, party_code, amount, note)
select 'C' || f."ID", f."ztime", 'customer', f."DealerID"::text, round(-f."Amount"::numeric, 2), 'خصم تحصيل (فارما فلاي C' || f."ID" || ')'
from pf_raw."CashFlow" f cross join t_lim l
where f."Operation" = 15 and f."DealerID" > 0 and abs(f."Amount") >= 0.005 and f."ztime" between l.lo and l.hi
  and f."DealerID"::text in (select code from stage.customers);
-- (د) الدفع للمورد: Operation 9 بالسالب (قاعدة رصيد المورد في فارما فلاي؛ Operation 55 مش منها)
insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount)
select 'C' || f."ID", 'C' || f."ID", f."ztime", 'to_supplier', f."DealerID"::text, round(-f."Amount"::numeric, 2)
from pf_raw."CashFlow" f cross join t_lim l
where f."Operation" = 9 and f."DealerID" > 0 and f."Amount" <= -0.005 and f."ztime" between l.lo and l.hi
  and f."DealerID"::text in (select code from stage.suppliers);

-- ---------------------------------------------------------------- الشرا والمرتجع للمورد
-- التاريخ: المكتوب على الفاتورة (inv_date) زي فارما فلاي ولو قديم. بعد يوم كتابتها (أو قبل 2018) = غلط كتابة ← ztime (زي قانون التكلفة)
-- الإجمالي = AmountAdjustment (بعد الخصم والإضافات، وفيه سطور القيمة على «أصناف متنوعة» اللي مابتتنقلش كسطور)، موجب للاتنين
-- الساعة 12 الظهر: تاريخ الفاتورة يوم من غير ساعة، والدفتر بياخد يومه بعد طرح ساعة بداية اليوم (6 الصبح)، فـ 00:00 كان بيسجّلها
-- باليوم اللي قبله (2026-12-07: فاتورة أول الشهر كانت بتتحسب على الشهر اللي قبله في «المشتريات بالنسبة للمبيعات»)
-- entered_at = وقت كتابتها (ztime): المكسب والخسارة بيحسب المشتريات بيه زي فارما فلاي
-- «ضريبة» الفاتورة (VatValue) و«1% ضريبة» (applyonepercent / OnePercentValue): للشرا بس، ph.import_vat
-- «رقم المنشأة للفاتورة» (InvoiceRef2) و«خصم اضافى» / «تكاليف اضافية» (extradiscount / extracharge) و«نوع الفاتورة» (InvoiceType:
-- 1 = بحساب سعر التكلفة لكل صنف): ph.import_purchase_extras
-- original_legacy (للمرتجع): الفاتورة اللي سطورها عليها Returned = رقم المرتجع ده، وسطور «أصناف متنوعة» كمان: ph.import_return_links
insert into stage.purchases (doc_key, legacy_no, supplier_code, supplier_doc_no, at, location_code, is_return, paid, amount, settled, entered_at,
                             vat_total, one_pct, one_pct_value, ref2, extra_discount, extra_charge, invoice_type, original_legacy)
select 'P' || i."ID", i."ID"::text, i."vendor_id"::text, nullif(btrim(i."inv_code"), ''),
       date_trunc('day', case when i."inv_date" between l.lo and l.hi and i."inv_date"::date <= coalesce(i."ztime", i."inv_date")::date then i."inv_date"
            else i."ztime" end) + interval '12 hours',
       coalesce(i."StoreID", 1)::text, i."SalesReturn" = 2, 0,
       round((case when i."SalesReturn" = 2 then -1 else 1 end * coalesce(i."AmountAdjustment", 0))::numeric, 2),
       coalesce(i."Settled", 0) <> 0,
       case when i."ztime" between l.lo and l.hi then i."ztime" end,
       case when i."SalesReturn" <> 2 and i."VatValue" > 0 then round(i."VatValue"::numeric, 2) end,
       i."SalesReturn" <> 2 and coalesce(i."applyonepercent", 0) <> 0,
       case when i."SalesReturn" <> 2 and i."OnePercentValue" > 0 then round(i."OnePercentValue"::numeric, 2) end,
       nullif(btrim(i."InvoiceRef2"), ''),
       case when i."SalesReturn" <> 2 and i."extradiscount" > 0 then round(i."extradiscount"::numeric, 2) end,
       case when i."SalesReturn" <> 2 and i."extracharge" > 0 then round(i."extracharge"::numeric, 2) end,
       case when i."SalesReturn" <> 2 then i."InvoiceType" end, o.inv::text
from pf_raw."PurchaseInvoices" i cross join t_lim l
left join (select p."Returned" as ret, min(p."inv_id") as inv from pf_raw."PurchaseItems" p where p."Returned" > 0 group by 1) o
  on o.ret = i."ID" and i."SalesReturn" = 2
where i."vendor_id" > 0
  and (i."inv_date" between l.lo and l.hi or i."ztime" between l.lo and l.hi);

-- «ضريبة» السطر: قيمة في العلبة (PurchaseItems.tax) ونسبتها (VatPercent)، ph.import_vat؛ «رقم التشغيلة» (PatchNumber)، ph.import_purchase_extras
-- الكمية علب + «أجزاء» بالظبط (الدفتر بيشيل 6 أرقام بعد العلامة من 202612109800)، والأجزاء بعدد وحدات العلبة وقت كتابة الفاتورة (t_seg، زي صف الكارت
--   تحت): بالعدد النهارده فواتير صنف عدده اتغيّر كان مجموع سطورها مايساويش إجماليها
insert into stage.purchase_lines (doc_key, line_no, item_code, batch_key, packs, bonus_packs, public_price, cost_total, expiry, tax, vat_pct, patch_no)
select 'P' || p."inv_id", row_number() over (partition by p."inv_id" order by p."ID"), p."item_id",
       case when p."expirydate" is not null then p."item_id" || ':' || to_char(p."expirydate", 'YYYY-MM-DD') end,
       abs(p."packs" + p."units"::numeric / coalesce(g.p, pt.parts, 1)), greatest(coalesce(p."bonus", 0), 0),
       case when p."sprice" >= 0.005 then p."sprice" end,
       -- تكلفة العلبة = CostPrice، ولو فاضية: sprice × (1 − trade_discount ÷ 100)
       -- بالقرش: إجمالي الفاتورة = مجموع السطور زي ما هي متسجلة (فحص health_check)
       round(abs(coalesce(p."CostPrice", p."sprice" * (1 - coalesce(p."trade_discount", 0) / 100), 0)
           * (p."packs" + p."units"::numeric / coalesce(g.p, pt.parts, 1)))::numeric, 2),
       p."expirydate"::date,
       case when p."tax" > 0 then abs(p."tax")::numeric end, case when p."VatPercent" between 0 and 100 then p."VatPercent"::numeric end,
       nullif(btrim(p."PatchNumber"), '')
from pf_raw."PurchaseItems" p
join stage.purchases h on h.doc_key = 'P' || p."inv_id"
left join t_parts pt on pt.id = p."item_id"
join pf_raw."PurchaseInvoices" i on i."ID" = p."inv_id"
left join lateral (select coalesce(
         (select s.p from t_seg s where s.item = p."item_id" and s.at <= i."ztime" order by s.at desc limit 1),
         (select s.p from t_seg s where s.item = p."item_id" order by s.at limit 1)) as p) g on coalesce(p."units", 0) <> 0
where p."item_id" <> 1;

-- قانون التكلفة (ph.import_cost_points): تكلفة العلبة من كل سطر شرا بتاريخه، بنفس قاعدة السيستم (Hub\day\BUILD_DAY.ps1):
-- فاتورة إجماليها موجب، CostPrice > 0، السطر اللي اترجع كله للمورد (Returned = فاتورة المرتجع) مش شرا،
-- والتاريخ inv_date إلا لو بعد وقت الكتابة (ztime): ده غلط كتابة والوقت هو اللي بيتاخد
-- وسطر كميته صفر (صنف اتكتب مرتين، أو اتصفّر في تعديل الفاتورة) مش شرا: مادخلش منه حاجة، فسعره مش «آخر شرا»
truncate stage.cost_points;
insert into stage.cost_points (item_code, day, seq, pack_cost)
select p."item_id", (case when i."inv_date" > i."ztime" then i."ztime" else i."inv_date" end)::date, p."ID", p."CostPrice"::numeric
from pf_raw."PurchaseItems" p
join pf_raw."PurchaseInvoices" i on i."ID" = p."inv_id"
where i."total" > 0 and p."CostPrice" > 0 and p."item_id" <> 1
  and (coalesce(p."packs", 0) <> 0 or coalesce(p."units", 0) <> 0 or coalesce(p."bonus", 0) <> 0)
  and coalesce(i."inv_date", i."ztime") is not null
  and p."item_id" in (select code from stage.items)
  and not (coalesce(p."Returned", 0) > 0 and exists (
        select 1 from pf_raw."PurchaseItems" r
        where r."inv_id" = p."Returned" and r."item_id" = p."item_id" and abs(r."packs") >= p."packs" and abs(r."units") >= p."units"));

-- ---------------------------------------------------------------- دفتر حركة المخزون زي فارما فلاي (2026-12-07)
-- فارما فلاي بيكتب بعد كل حركة (سطر بيع، أو صف في كارت الصنف ItemCards) رصيد الصنف في المخزن: StoreNewPacks / StoreNewUnits.
-- فرق الرصيد عن الحركة اللي قبلها = اللي الحركة دي حرّكته فعلًا. ItemCards فيه 28 نوع عملية من غير أسامي، فبدل ما نخمّن معنى
-- كل عملية، الدفتر بيمشي ورا السلسلة دي:
--   1) الحركة اللي حرّكت الرصيد بتتسجل بكميتها هي (سطر البيع بكميته، صف الكارت بكميته). اللي ما حرّكش الرصيد خالص
--      (كارت «بالقرص»، «/»، صف مكرر، صنف اتحول لكارت سحب بعد ما كان صنف عادي): مالوش حركة.
--   2) لو الرصيد اتحرك بغير كمية الحركة: الفرق «فرق رصيد فارما فلاي» في يومه. وأول حركة لكل صنف في كل مخزن: اللي كان قبلها
--      «رصيد أول المدة» (الصنف كان موجود قبل فارما فلاي).
--   فمجموع حركات الصنف = آخر رصيد في السلسلة، ورصيد الدفتر في أي وقت = رصيد فارما فلاي وقتها. اللي يفضل للمطابقة في الآخر
--   هو بس لو فارما فلاي نفسه شايل في جدول Work رقم غير آخر رصيد في سلسلته.
-- سطر البيع بيتسجل على فاتورته (stage.stock_ledger). صف الكارت اللي ليه فاتورة مورد منقولة (نفس المورد، والصنف فيها، وأقرب وقت
-- في حدود يوم) بيتسجل على الفاتورة؛ والباقي مستند تسوية لكل (عملية، ثانية، مخزن). سطر تذكرة مش منقولة (إجماليها صفر) مستند
-- لوحده. الوحدات بعدد العلبة وقتها (من سطور البيع، فوق)، محوّلة لوحدات الصنف النهارده.
truncate stage.stock_ledger;
-- الأصناف اللي فارما فلاي مابيشيلش ليها رصيد في البيع: بيكتب رصيدها بعد البيعة = سالب الكمية من صفر كل مرة.
-- كارت «بالقرص» (ContainerItem) والخدمة (ServiceItem)، زي track_stock فوق؛ وتحت (t_fz2) أي صنف رصيده اتكتب من صفر
-- وهو كان مش صفر قبلها (كارت اتلغى مثلًا)
-- و«أصناف متنوعة» (صنف 1): سطر «/» رصيده من صفر كده، والبيع بكودها والشرا بيمشوا مع السلسلة
create temp table t_fz on commit drop as
select code as item from stage.items where not track_stock or code = 1;
create index on t_fz (item);
create temp table t_mv on commit drop as
select 2 as src, p."ID" as rid, p."TicketID" as tk, p."ItemID" as item, coalesce(p."StoreID", 1) as st,
       coalesce(t.at_ok, t."ztime") as t_order,
       least(greatest(coalesce(t.at_ok, t."ztime"), l.lo), l.hi) as at,
       case when p."ExpDate" is not null then p."ItemID" || ':' || to_char(p."ExpDate", 'YYYY-MM-DD') end as batch_key,
       -coalesce(n.qty_units, p."Packs" * coalesce(pt.parts, 1) + p."Units")::numeric as e,
       -- سطر المحتوى مابيكتبش رصيد (فاضي): رصيده بيتحسب من اللي قبله + كميته (تحت)
       round(case when p."StoreNewPacks" is null then null
                  when coalesce(p."StoreNewUnits", 0) = 0 then p."StoreNewPacks" * coalesce(pt.parts, 1)
                  else (p."StoreNewPacks" + p."StoreNewUnits"::numeric / coalesce(g.p, f.p, pt.parts, 1)) * coalesce(pt.parts, 1) end, 2) as bal,
       case when t."Total" <> 0 and t.at_ok is not null then 'T' || p."TicketID" end as doc_key,
       null::bigint as op, null::bigint as card,
       coalesce(p."IsContent"::boolean, false) as isc, p."ItemID" in (select item from t_fz) as flagged
from pf_raw."posItems" p
join t_tk t on t."ID" = p."TicketID"
cross join t_lim l
join t_parts pt on pt.id = p."ItemID"
left join t_ln n on n."ID" = p."ID"
left join t_lp f on f.id = p."ID"
-- سطر بالعلب بس ورصيده فيه وحدات: العدد المكتوب عليه (iParts) مش مضمون في السطور القديمة، فالعدد وقتها من t_seg زي صف الكارت تحت.
-- كان بيطلّع «فرق رصيد فارما فلاي» مش موجود، ويرجع عكسه مع حركة بعدها (في العادة اللي بعدها على طول).
-- الحد المعروف: صنف عدده اتغيّر لـ1 ولسه ليه رصيد مالوش سطور وحدات بعدها، فt_seg بتعرف التغيير متأخر، ورصيد الأيام اللي بينهم بيطلع ناقص
left join lateral (select coalesce(
         (select s.p from t_seg s where s.item = p."ItemID" and s.at <= t.at_ok order by s.at desc limit 1),
         (select s.p from t_seg s where s.item = p."ItemID" order by s.at limit 1)) as p) g
  on p."Units" = 0 and coalesce(p."StoreNewUnits", 0) <> 0
-- سطر «أصناف متنوعة» في تذكرة التحصيل (إجماليها صفر): فارما فلاي بيكتب عليه الرصيد ناقص كميته، بس رصيده (Work) مابيتغيرش
where not (p."ItemID" = 1 and t."Total" = 0)
-- سطر المحتوى بتاع كارت مكوّنه هو نفسه: فارما فلاي بينقص الصنف مرة واحدة (على السطر نفسه)، والمحتوى مابيحرّكش حاجة
  and not (coalesce(p."IsContent"::boolean, false) and p."ItemID" in (select item from t_self)
           and exists (select 1 from pf_raw."posItems" q where q."TicketID" = p."TicketID" and q."ItemID" = p."ItemID"
                       and not coalesce(q."IsContent"::boolean, false) and q."Packs" = p."Packs" and q."Units" = p."Units"))
union all
select 1, k."ID", null, k."ItemID", coalesce(k."StoreID", 1), k."ztime", least(greatest(k."ztime", l.lo), l.hi),
       case when k."ExpiryDate" is not null then k."ItemID" || ':' || to_char(k."ExpiryDate", 'YYYY-MM-DD') end,
       case when coalesce(k."Units", 0) = 0 then coalesce(k."Packs", 0) * coalesce(pt.parts, 1)
            else round((k."Packs" + k."Units"::numeric / coalesce(g.p, pt.parts, 1)) * coalesce(pt.parts, 1), 2) end,
       round(case when coalesce(k."StoreNewUnits", 0) = 0 then coalesce(k."StoreNewPacks", 0) * coalesce(pt.parts, 1)
                  else (k."StoreNewPacks" + k."StoreNewUnits"::numeric / coalesce(g.p, pt.parts, 1)) * coalesce(pt.parts, 1) end, 2),
       null, k."Operation", k."CardID", false, false
from pf_raw."ItemCards" k
cross join t_lim l
join t_parts pt on pt.id = k."ItemID"
left join lateral (select coalesce(
         (select s.p from t_seg s where s.item = k."ItemID" and s.at <= k."ztime" order by s.at desc limit 1),
         (select s.p from t_seg s where s.item = k."ItemID" and s.at > k."ztime" order by s.at limit 1)) as p) g
  on coalesce(k."Units", 0) <> 0 or coalesce(k."StoreNewUnits", 0) <> 0;

-- الرصيد الفعّال لكل صف: المكتوب، ولو مش مكتوب (سطر محتوى) = آخر رصيد مكتوب + كميات الصفوف اللي من غير رصيد بعده.
-- سطر بيع (مش محتوى) رصيده = كميته من صفر، لصنف من t_fz أو من t_fz2: مش من السلسلة ومالوش حركة (لو الكارت كان صنف عادي
-- زمان، سطوره وقتها ماشية مع السلسلة عادي وبتتحسب)
create temp table t_fz2 on commit drop as
select distinct x.item
from (select m.item, m.src, m.isc, m.bal, m.e, lag(m.bal) over (partition by m.item, m.st order by m.t_order, m.src, m.rid) as pb
      from t_mv m) x
where x.src = 2 and not x.isc and x.bal is not null and abs(x.bal - x.e) < 0.005 and abs(x.pb) >= 0.005;
create temp table t_mvb on commit drop as
select m.*, case when skip then null else m.bal end as bal_k, case when skip then 0 else m.e end as e_k
from (select m.*, m.src = 2 and not m.isc and (m.flagged or m.item in (select item from t_fz2))
                  and m.bal is not null and abs(m.bal - m.e) < 0.005 as skip
      from t_mv m) m;
create temp table t_mvg on commit drop as
select m.*, count(m.bal_k) over w as grp from t_mvb m window w as (partition by m.item, m.st order by m.t_order, m.src, m.rid);
create temp table t_mve on commit drop as
select m.*, coalesce(m.bal_k, coalesce(max(m.bal_k) over g, 0) + sum(case when m.bal_k is null then m.e_k else 0 end) over gw) as bal_eff
from t_mvg m
window g as (partition by m.item, m.st, m.grp), gw as (partition by m.item, m.st, m.grp order by m.t_order, m.src, m.rid);

-- الفرق في السلسلة (delta) والكمية اللي هتتسجل (mq): الحركة بكميتها لو الرصيد اتحرك، وصفر لو ما اتحركش
create temp table t_mv2 on commit drop as
select m.*, case when abs(m.delta) < 0.005 then 0 else m.e_k end as mq
from (select m.*, m.bal_eff - coalesce(lag(m.bal_eff) over w, 0) as delta, lag(m.bal_eff) over w is null as first_row
      from t_mve m window w as (partition by m.item, m.st order by m.t_order, m.src, m.rid)) m;

-- صف الكارت وفاتورة المورد بتاعته
create temp table t_pinv on commit drop as
select i."ID" as id, i."vendor_id" as vendor, i."ztime" as zt
from pf_raw."PurchaseInvoices" i where 'P' || i."ID" in (select doc_key from stage.purchases);
create index on t_pinv (vendor, zt);
create temp table t_pitm on commit drop as select distinct "inv_id" as inv, "item_id" as item from pf_raw."PurchaseItems";
create index on t_pitm (inv, item);
create temp table t_cm on commit drop as
select distinct on (m.rid) m.rid, 'P' || i.id as doc_key
from t_mv2 m
join t_pinv i on i.vendor = m.card and i.zt between m.t_order - interval '1 day' and m.t_order + interval '1 day'
join t_pitm x on x.inv = i.id and x.item = m.item
where m.src = 1 and m.card > 0 and m.mq <> 0
order by m.rid, abs(extract(epoch from (i.zt - m.t_order)));

insert into stage.stock_ledger (seq, at, location_code, item_code, batch_key, qty_units, doc_key)
select row_number() over (order by m.t_order, m.src, m.rid), m.at, m.st::text, m.item, m.batch_key, m.mq, coalesce(m.doc_key, c.doc_key)
from t_mv2 m left join t_cm c on m.src = 1 and c.rid = m.rid
where m.mq <> 0 and ((m.src = 2 and m.doc_key is not null) or c.doc_key is not null);

insert into stage.adjustments (doc_key, line_no, legacy_no, at, location_code, item_code, batch_key, qty_units, reason)
select a.doc_key, row_number() over (partition by a.doc_key order by a.t_order, a.src, a.rid), a.legacy_no, a.at, a.st::text, a.item,
       a.batch_key, a.q, a.reason
from (
  -- صف كارت مالوش فاتورة مورد، وسطر تذكرة مش منقولة
  select m.t_order, m.src, m.rid, m.at, m.st, m.item, m.batch_key, m.mq as q,
         case when m.src = 1 then 'IC' || m.op || ':' || to_char(m.t_order, 'YYYYMMDDHH24MISS') || ':' || m.st else 'TX:' || m.tk end as doc_key,
         -- IC<العملية>:<الصف>: ph.move_kind بتعرف منه نوع الحركة بقوايم «تقرير حركة الأصناف» في فارما فلاي
         -- (5 و6 و10 «تعديل المخزون»، 11 «جرد»، 40 «هادر»، 20 و21 «تحويل»، والباقي بنوعه، شوف 202612095700)
         case when m.src = 1 then 'IC' || m.op || ':' || m.rid else 'T' || m.tk end as legacy_no,
         case when m.op = 11 then 'count' when m.op = 40 then 'damaged' when m.op in (20, 21) then 'transfer' else 'other' end as reason
  from t_mv2 m left join t_cm c on m.src = 1 and c.rid = m.rid
  where m.mq <> 0 and not ((m.src = 2 and m.doc_key is not null) or c.doc_key is not null)
  union all
  -- رصيد أول المدة وفرق رصيد فارما فلاي: مستند لكل يوم ومخزن
  select m.t_order, m.src, m.rid, m.at, m.st, m.item, m.batch_key, m.delta - m.mq,
         case when m.first_row then 'OPEN:' else 'FX:' end || to_char(m.at, 'YYYYMMDD') || ':' || m.st,
         case when m.first_row then 'رصيد أول المدة' else 'فرق رصيد فارما فلاي' end, 'other'
  from t_mv2 m where abs(m.delta - m.mq) >= 0.005
) a;

-- ---------------------------------------------------------------- الرصيد النهارده (للمطابقة)
insert into stage.current_stock (location_code, item_code, batch_key, qty_units)
select w."StoreID"::text, w."item_id",
       case when w."exp_date" is not null then w."item_id" || ':' || to_char(w."exp_date", 'YYYY-MM-DD') end,
       w."Packs" * coalesce(pt.parts, 1) + w."Units"
from pf_raw."Work" w left join t_parts pt on pt.id = w."item_id"
where w."Packs" * coalesce(pt.parts, 1) + w."Units" <> 0;

-- العميل: NewBalance في آخر حركة (تذكرة أو Operation 4)، أيهم أحدث
insert into stage.current_balances (party_type, party_code, balance)
select 'customer', x.cid::text, round(x.bal::numeric, 2)   -- بالقرش (زي باقي الفلوس)
from (
  select distinct on (cid) cid, bal
  from (select "CustomerID" as cid, "NewBalance" as bal, "ztime" as t, "ID" as id, 1 as src from pf_raw."posTickets" where "CustomerID" > 0
        union all
        select "DealerID", "NewBalance", "ztime", "ID", 2 from pf_raw."CashFlow" where "Operation" = 4 and "DealerID" > 0) m
  order by cid, t desc, src, id desc
) x
where x.cid::text in (select code from stage.customers) and abs(x.bal) >= 0.005;

-- ---------------------------------------------------------------- التشغيلات (كل مفتاح اتذكر، بسعر وتكلفة آخر شرا ليه)
insert into stage.batches (batch_key, item_code, expiry, public_price, unit_cost)
select k.batch_key, k.item_code, k.expiry, lp.public_price, lp.unit_cost
from (select batch_key, min(item_code) as item_code, min(expiry) as expiry from (
        select batch_key, item_code, expiry from stage.purchase_lines
        union all select batch_key, item_code, split_part(batch_key, ':', 2)::date from stage.sale_lines
        union all select batch_key, item_code, split_part(batch_key, ':', 2)::date from stage.current_stock
        union all select batch_key, item_code, split_part(batch_key, ':', 2)::date from stage.adjustments) a
      where batch_key is not null group by batch_key) k
left join (
  select distinct on (l.batch_key) l.batch_key, l.public_price,
         case when l.packs + l.bonus_packs > 0 then l.cost_total / ((l.packs + l.bonus_packs) * coalesce(pt.parts, 1)) end as unit_cost
  from stage.purchase_lines l join stage.purchases h on h.doc_key = l.doc_key and not h.is_return
  left join t_parts pt on pt.id = l.item_code
  where l.batch_key is not null
  order by l.batch_key, h.at desc) lp on lp.batch_key = k.batch_key
where k.item_code in (select code from stage.items);

-- ---------------------------------------------------------------- الخزن والمصروفات (ph.import_cash_history)
-- الخزنة = CashAccounts (Balance = رصيدها دلوقتي، للمطابقة). اللي فيها بيع الكاش (Operation 1) = درج، والمحافظ والبنوك بالاسم.
-- الحركة = كل صف في CashFlow على خزنة معروفة بمبلغه زي ما هو (موجب = دخل). الصفوف من غير خزنة (AccountID فاضي/صفر) مش فلوس في خزنة.
-- بنود المصروفات = CashAccountsOthers، والمصروف حركته Operation = 1000 + رقم البند. DebitCredit −1 = مدفوعات، +1 = مقبوضات.
-- تبويبة الخزنة: Type 0 = «النقدية»، 1 = «البنوك». البيان (zMemo) واسم المستخدم مع كل حركة.
-- الورديات = Shifts (المتوقع Cash، والعد Counted)؛ حركات التسليم (5 و6) وقتها = نهاية الوردية بالظبط.
truncate stage.cash_accounts, stage.expense_categories, stage.cash_moves, stage.shifts;
insert into stage.cash_accounts (code, name, kind, balance, tab)
select a."ID"::text, coalesce(nullif(btrim(a."Name"), ''), 'خزنة ' || a."ID"),
       case when exists (select 1 from pf_raw."CashFlow" f where f."AccountID" = a."ID" and f."Operation" = 1) then 'drawer'
            when a."Name" ~* '(محفظ|wallet|فوري|fawry|انستا|insta)' then 'wallet'
            when a."Name" ~* '(visa|فيزا|بنك|bank|credit)' then 'bank'
            else 'safe' end,
       round(coalesce(a."Balance", 0)::numeric, 2),
       case when a."Type" = 1 then 'bank' else 'cash' end
from pf_raw."CashAccounts" a;
-- «حساب ربح وخسارة» = Postable (فاضي = بيدخل)
insert into stage.expense_categories (code, name, kind, in_pnl)
select o."ID"::text, coalesce(nullif(btrim(o."Name"), ''), 'بند ' || o."ID"), case when o."DebitCredit" > 0 then 'in' else 'out' end, coalesce(o."Postable", true)
from pf_raw."CashAccountsOthers" o;
insert into stage.cash_moves (id, at, account_code, op, amount, party_code, memo, user_login)
select f."ID", least(greatest(f."ztime", l.lo), l.hi), f."AccountID"::text, f."Operation", round(f."Amount"::numeric, 2),
       nullif(f."DealerID", 0)::text, nullif(btrim(f."zMemo"), ''), u."login"
from pf_raw."CashFlow" f cross join t_lim l
left join pf_raw."Users" u on u."ID" = f."UserID"
where f."AccountID"::text in (select code from stage.cash_accounts) and abs(f."Amount") >= 0.005 and f."ztime" is not null;
insert into stage.shifts (id, start_at, end_at, expected, counted, user_login, machine)
select s."ID", least(greatest(s."zStartTime", l.lo), l.hi), case when s."zEndTime" is not null then least(greatest(s."zEndTime", l.lo), l.hi) end,
       round(s."Cash"::numeric, 2), round(s."Counted"::numeric, 2), u."login", nullif(btrim(s."MachineName"), '')
from pf_raw."Shifts" s cross join t_lim l
left join pf_raw."Users" u on u."ID" = s."UserID"
where s."zStartTime" is not null;


-- ---------------------------------------------------------------- الفترات المالية (ph.import_pnl_extras)
-- EndOfPeriod: كل «انهاء الفترة المالية» بيقفل الشغالة (EndTime) ويفتح اللي بعدها. «حساب المكسب والخسارة» بيفتح من أول الشغالة
truncate stage.fiscal_periods;
insert into stage.fiscal_periods (code, start_at, end_at, starting_stock, ending_stock, net_sales, purchases, expenses, revenues)
select e."ID", e."StartTime", e."EndTime", e."StartingStock", e."EndingStock", e."NetSales", e."Purchases", e."Expenses", e."Revenues"
from pf_raw."EndOfPeriod" e where e."StartTime" is not null;

commit;

select 'locations' t, count(*) from stage.locations union all select 'suppliers', count(*) from stage.suppliers
union all select 'customers', count(*) from stage.customers union all select 'items', count(*) from stage.items
union all select 'batches', count(*) from stage.batches union all select 'sales', count(*) from stage.sales
union all select 'sale_lines', count(*) from stage.sale_lines union all select 'payments', count(*) from stage.payments
union all select 'purchases', count(*) from stage.purchases union all select 'purchase_lines', count(*) from stage.purchase_lines
union all select 'current_stock', count(*) from stage.current_stock union all select 'current_balances', count(*) from stage.current_balances
union all select 'adjustments', count(*) from stage.adjustments
union all select 'cash_accounts', count(*) from stage.cash_accounts union all select 'cash_moves', count(*) from stage.cash_moves
union all select 'shifts', count(*) from stage.shifts
union all select 'expense_categories', count(*) from stage.expense_categories
union all select 'cost_points', count(*) from stage.cost_points
union all select 'party_adjustments', count(*) from stage.party_adjustments;
