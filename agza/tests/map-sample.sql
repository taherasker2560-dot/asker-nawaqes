-- عينة صغيرة متألّفة لملف الربط نفسه (import/pharmafly-to-stage.sql): جداول فارما فلاي الخام بالأعمدة اللي الربط بيقراها بس.
-- علبة عددها كان 20 وحدة وبقى 2، وكارت «بالقرص» منها، وكارت مكوّنه هو نفسه. مش داتا الصيدلية.
\set ON_ERROR_STOP on
create schema pf_raw;
create table pf_raw."Cards" ("AddressDetails" text, "Appartment" text, "BasicSalary" double precision, "BirthDate" timestamp without time zone, "BuildingNum" text, "City" text, "CreditAddOnFees" double precision, "CreditConditions" text, "CreditLimit" double precision, "CreditMaximumTicketVolume" double precision, "CreditPercentToPayAfterDiscount" double precision, "CreditPercentToPayBeforeDiscount" double precision, "DiscountRule" double precision, "District" text, "EmploymentStatus" bigint, "Extra_Charge" double precision, "Extra_Discount" double precision, "FiringDate" timestamp without time zone, "Floor" text, "Id" bigint, "IDCard" text, "InsuranceNo" text, "IsCreditCustomer" boolean, "IsCustomer" boolean, "IsDeliveryBoy" boolean, "IsEmployee" boolean, "IsHDCustomer" boolean, "IsVendor" boolean, "JoiningDate" timestamp without time zone, "LineDiscount" double precision, "Married" boolean, "MayHaveSub" bigint, "Name" text, "NameOnCheck" text, "PricingID" bigint, "ShortName" text, "StreetName" text, "Title" text, "PinNumber" bigint, "IsCashCustomer" boolean, "IsActive" boolean, "IsPatient" boolean, "Nationality" text, "Taxable" boolean, "Email" text, "StartingTime" timestamp without time zone, "WorkingHours" double precision, "WeeklyVacation" text, "CreditPercentToPayIsVariable" boolean, "WholeSalesPreferLastSellingPrice" boolean);
create table pf_raw."CashAccounts" ("Balance" double precision, "ID" bigint, "Name" text, "Type" bigint);
create table pf_raw."CashAccountsOthers" ("DebitCredit" bigint, "ID" bigint, "Name" text, "Postable" boolean);
create table pf_raw."CashFlow" ("AccountID" bigint, "Amount" double precision, "DealerID" bigint, "ID" bigint, "NewBalance" double precision, "Operation" bigint, "UserID" bigint, "ztime" timestamp without time zone, "zMemo" text);
create table pf_raw."Categories" ("id" bigint, "name" text, "IsActive" boolean);
create table pf_raw."CreditInstallments" ("Amount" double precision, "Collected" boolean, "CustomerID" bigint, "DueDate" timestamp without time zone, "ID" bigint, "PaidOn" timestamp without time zone);
create table pf_raw."CrossRefrences" ("itemID" bigint, "ref" text, "Id" bigint, "IsActive" boolean);
create table pf_raw."EndOfPeriod" ("EndingStock" double precision, "EndTime" timestamp without time zone, "Expenses" double precision, "ID" bigint, "NetSales" double precision, "Purchases" double precision, "Revenues" double precision, "StartingStock" double precision, "StartTime" timestamp without time zone);
create table pf_raw."Exchange" ("AccountID" bigint, "ID" bigint, "InDiscount" double precision, "Name" text, "OutDiscount" double precision, "Settled" boolean);
create table pf_raw."GenericNames" ("Id" bigint, "Name" text);
create table pf_raw."GenericWorks" ("Concentration" double precision, "GenericNameID" bigint, "Id" bigint, "ItemID" bigint);
create table pf_raw."HandItemsCats" ("ID" bigint, "Name" text);
create table pf_raw."HandyItems" ("Division" bigint, "GridCol" bigint, "GridRow" bigint, "ID" bigint, "ItemID" bigint, "Name" text);
create table pf_raw."Ingredients" ("IngItemID" bigint, "MasterItemID" bigint, "Packs" double precision, "Units" double precision);
create table pf_raw."ItemCards" ("CostPrice" double precision, "ExpiryDate" timestamp without time zone, "ID" bigint, "ItemID" bigint, "Operation" bigint, "Packs" bigint, "SalesPrice" double precision, "Units" bigint, "ztime" timestamp without time zone, "CardID" bigint, "StoreID" bigint, "StoreNewPacks" bigint, "StoreNewUnits" bigint, "MachineName" text, "UserID" bigint);
create table pf_raw."Items" ("barcode" bigint, "ContainerItem" boolean, "ContentItem" boolean, "CostPrice" double precision, "Discount1" double precision, "Discount2" double precision, "expiry" bigint, "ExtraDiscount" double precision, "form_id" bigint, "Maximum" double precision, "Minimum" double precision, "name" text, "OrderSize" bigint, "Parts" bigint, "ReorderDifficult" boolean, "ReOrderStatus" text, "ReOrderVisible" boolean, "SalesPrice" double precision, "ServiceItem" boolean, "tax" double precision, "trade_discount" double precision, "vendor_id" bigint, "VendorIDBag" bigint, "xMemo" text, "VariableSalesPrice" boolean, "FreezedItem" boolean, "BeforeExpired" bigint, "LastCounted" timestamp without time zone, "ReOrderDateRank" timestamp without time zone, "HasSerialNumber" boolean, "HasGuarantyInfo" boolean, "GuarantyInfo" text, "Manufactured" boolean, "Taxable" boolean, "FridgeItem" boolean, "Archived" boolean, "ProfitMethod" bigint, "ProfitValue" double precision, "MainCategoryID" bigint, "LastOrderTime" timestamp without time zone, "DESCRIPTION" text, "NameOld" text, "IsActive" boolean, "Rack" bigint, "Drawer" bigint, "IsVatEnabled" boolean, "VatID" bigint, "ID" bigint, "Weight" double precision);
create table pf_raw."JobsType" ("ID" bigint, "Name" text);
create table pf_raw."MainCategories" ("ID" bigint, "Name" text, "IsActive" boolean);
create table pf_raw."Manufact" ("ID" bigint, "DocumentNumber" text, "DocumentDate" timestamp without time zone, "DocumentMemo" text);
create table pf_raw."ManufactItems" ("ID" bigint, "ItemID" bigint, "TicketID" bigint, "SalesPrice" double precision, "Qnt" bigint, "LineMemo" text);
create table pf_raw."PurchaseInvoices" ("AmountAdjustment" double precision, "applyonepercent" bigint, "Discount" double precision, "extracharge" double precision, "extradiscount" double precision, "ID" bigint, "inv_code" text, "inv_date" timestamp without time zone, "InvoiceType" bigint, "OnePercentValue" double precision, "SalesReturn" bigint, "Settled" bigint, "total" double precision, "vendor_id" bigint, "ztime" timestamp without time zone, "xMemo" text, "StoreID" bigint, "InvoiceRef2" text, "VatValue" double precision);
create table pf_raw."PurchaseItems" ("bonus" bigint, "CostPrice" double precision, "expirydate" timestamp without time zone, "ExtraDiscount" double precision, "ID" bigint, "inv_id" bigint, "item_id" bigint, "packs" bigint, "Returned" bigint, "sprice" double precision, "tax" double precision, "trade_discount" double precision, "units" bigint, "VatPercent" double precision, "PatchNumber" text);
create table pf_raw."Remarks" ("ID" bigint, "Remark" text, "Settled" boolean, "zTime" timestamp without time zone);
create table pf_raw."ReorderRemarks" ("ID" bigint, "Name" text);
create table pf_raw."SerialNumbers" ("ID" bigint, "ItemID" bigint, "SerialNumber" text, "Sold" boolean, "CustomerID" bigint);
create table pf_raw."Shifts" ("Cash" double precision, "Counted" double precision, "ID" bigint, "MachineName" text, "zEndTime" timestamp without time zone, "zStartTime" timestamp without time zone, "UserID" bigint);
create table pf_raw."Stores" ("ID" bigint, "Name" text);
create table pf_raw."SubCustomers" ("CustomerID" bigint, "ExternalID" bigint, "ID" bigint, "Name" text);
create table pf_raw."TaskList" ("Completed" boolean, "Description" text, "EndTime" timestamp without time zone, "ID" bigint, "ItemOrTicketID" bigint, "Operation" bigint, "StartingTime" timestamp without time zone);
create table pf_raw."Telephones" ("CustomerID" bigint, "ID" bigint, "Tel" text);
create table pf_raw."Users" ("ID" bigint, "login" text, "IsActive" boolean);
create table pf_raw."VatTypes" ("ID" bigint, "VatName" text, "VatPercent" double precision, "IsActive" boolean, "OnPurchases" boolean, "OnSales" boolean);
create table pf_raw."Work" ("exp_date" timestamp without time zone, "ID" bigint, "item_id" bigint, "Packs" bigint, "StoreID" bigint, "Units" bigint);
create table pf_raw."posItems" ("Discount" double precision, "ExpDate" timestamp without time zone, "ExtraDiscount" double precision, "ID" bigint, "IsContent" boolean, "ItemID" bigint, "Packs" bigint, "SalesPrice" double precision, "TicketID" bigint, "Units" bigint, "LineMemo" text, "CardID" bigint, "StoreID" bigint, "StoreNewPacks" bigint, "StoreNewUnits" bigint, "VatPercent" double precision, "iParts" bigint, "Parts" bigint);
create table pf_raw."posItemsX" ("Discount" double precision, "ExpDate" timestamp without time zone, "ID" bigint, "ItemID" bigint, "Packs" bigint, "SalesPrice" double precision, "TicketID" bigint, "Units" bigint, "ExtraDiscount" double precision, "IsContent" boolean, "LineMemo" text, "CardID" bigint, "StoreID" bigint, "StoreNewPacks" bigint, "StoreNewUnits" bigint, "VatPercent" double precision, "iParts" bigint);
create table pf_raw."posTickets" ("Collected" boolean, "CustomerID" bigint, "CustomerType" bigint, "Discount" double precision, "ID" bigint, "MachineName" text, "PaidByCustomer" double precision, "SalesReturn" bigint, "subCustomer" text, "SubCustomerX" text, "Total" double precision, "zEndTime" timestamp without time zone, "ztime" timestamp without time zone, "PinNumber" bigint, "NewBalance" double precision, "xMemo" text, "StoreID" bigint, "Taxable" boolean, "VatValue" double precision);
create table pf_raw."posTicketsX" ("Collected" bigint, "CustomerID" bigint, "CustomerType" bigint, "Discount" double precision, "ExchangeID" bigint, "ID" bigint, "MachineName" text, "PaidByCustomer" double precision, "SalesReturn" bigint, "subCustomer" text, "Total" double precision, "zTime" timestamp without time zone, "NewBalance" double precision, "PinNumber" bigint, "SubCustomerX" text, "xMemo" text, "VatValue" double precision);
create table pf_raw."yPersons" ("ID" bigint, "Name" text);
create table pf_raw."yTelTypes" ("ID" bigint, "TypeName" text);
create table pf_raw."yTels" ("PersonID" bigint, "Tel" text, "TypeID" bigint);

insert into pf_raw."Stores" ("ID", "Name") values (1, 'المخزن الرئيسي');
insert into pf_raw."Cards" ("Id", "Name", "IsVendor") values (10, 'مخزن تجربة', true);
insert into pf_raw."Items" ("ID", "name", "Parts", "SalesPrice", "ContainerItem", "IsActive") values
  (501, 'DEMO BOX', 2, 40, false, true), (502, 'DEMO BY TABLET', 1, 3, true, true), (503, 'DEMO SELF', 1, 10, true, true), (504, 'DEMO NEVER LOOSE', 10, 50, false, true),
  (505, 'DEMO EMPTIED', 4, 8, false, true), (506, 'DEMO OLD SPLIT', 10, 10, false, true), (507, 'DEMO OTHER', 4, 10, false, true),
  (509, 'DEMO STRIPS OF FIFTY', 2, 50, false, true), (510, 'DEMO TEN', 10, 20, false, true), (511, 'DEMO TWENTY', 2, 31.3, false, true), (512, 'DEMO CHEAP HALF', 1, 0.9, false, true),
  (513, 'DEMO NEVER SEEN', 3, 52.7, false, true), (514, 'DEMO SOLVED ALONE', 5, 41.3, false, true);
insert into pf_raw."Items" ("ID", "name", "Parts", "SalesPrice", "ContainerItem", "ServiceItem", "IsActive") values (508, 'DEMO BY TABLET, SERVICE', 1, 3, true, true, true);
insert into pf_raw."Ingredients" ("MasterItemID", "IngItemID", "Packs", "Units") values (502, 501, 0, 1), (503, 503, 1, 0), (508, 501, 0, 1);

insert into pf_raw."posTickets" ("ID", "SalesReturn", "Total", "Discount", "PaidByCustomer", "ztime", "StoreID") values
  (1, 1, 10, 0, 10, '2024-01-05 12:00', 1),   -- 5 وحدات من علبة 20
  (2, 1, 30, 0, 30, '2024-02-05 12:00', 1),   -- 10 أقراص: نص علبة
  (3, 1, 20, 0, 20, '2025-03-05 12:00', 1),   -- وحدة من علبة 2
  (4, 1, 3, 0, 3, '2025-04-05 12:00', 1),     -- «بالقرص» بعد التغيير: نص علبة
  (5, 1, 20, 0, 20, '2025-04-06 12:00', 1),   -- الكارت اللي مكوّنه هو نفسه
  (6, 1, 3, 0, 3, '2025-04-07 12:00', 1),     -- محتوى بعلبة كاملة
  (7, 1, 3, 0, 3, '2023-12-01 12:00', 1),     -- محتوى قبل أول بيعة عادية: بأول عدد اتعرف (20)
  (8, 1, 3, 0, 3, '2025-04-08 12:00', 1),     -- محتوى لصنف عمره ما اتباع بالوحدة: العدد النهارده
  (9, 1, 3, 0, 3, '2024-05-01 12:00', 1),     -- قبل يوم التغيير (2024-05-02): نص علبة من 20
  (11, 1, 8, 0, 8, '2025-01-04 12:00', 1),    -- علبة خلّصت الرصيد، والعدد اتغيّر بعدها من 1 لـ4
  (12, 1, 6, 0, 6, '2025-03-08 12:00', 1),
  (13, 1, 5, 0, 5, '2022-01-01 12:00', 1), (14, 1, 2.5, 0, 2.5, '2022-01-01 12:05', 1),
  (15, 1, 7.5, 0, 7.5, '2022-01-03 12:00', 1),  -- العدد المكتوب عليها غلط، وإجماليها بيطلع بالعدد القديم رغم إن الرصيد اتصفّر قبلها
  (16, 1, 1, 0, 1, '2022-01-10 12:00', 1),
  (17, 1, 4, 0, 4, '2019-01-05 12:00', 1),      -- سطرين وحدات: عدد 509 وقتها (50) من الرصيد المكتوب بس (5 علب ← 4 علب و48)
  (18, 1, 1.6, 0, 1.6, '2019-01-06 12:00', 1),  -- 1.565 متقرّبة لفوق = 1.60: العلبة 20 (من الرصيد) مش 19
  (19, 1, 0.45, 0, 0.45, '2019-01-07 12:00', 1),  -- الفرق نص جنيه بس: برضه العدد 2 مش 1
  (20, 1, 26.35, 0, 26.35, '2019-01-08 12:00', 1),    -- مالوش أي دليل غير إجمالي التذكرة: 52.7 ÷ 2
  (21, 1, 36.7, 0, 36.7, '2019-01-09 12:00', 1),  -- صنفين عددهم مش معروف: بيتحلوا في الدورة التانية من التذكرة اللي قبلها واللي بعدها
  (22, 1, 10.35, 0, 10.35, '2019-01-10 12:00', 1),  -- 41.3 ÷ 4 = 10.325 متقرّبة لفوق
  (23, 1, 50, 0, 50, '2019-01-06 15:00', 1),    -- علبة كاملة، والرصيد بعدها 3 علب و48 من 50: العدد المكتوب على السطر (2) غلط
  (10, 1, 3, 0, 3, '2024-05-03 12:00', 1);    -- بعد التغيير وقبل أول بيعة عادية بالعدد الجديد: نص علبة من 2
insert into pf_raw."posItems" ("ID", "TicketID", "ItemID", "Packs", "Units", "iParts", "SalesPrice", "IsContent", "StoreID") values
  (1, 1, 501, 0, 5, 20, 40, false, 1),
  (2, 2, 502, 10, 0, 1, 3, false, 1), (3, 2, 501, 0, 10, 1, 0, true, 1),
  (4, 3, 501, 0, 1, 2, 40, false, 1),
  (5, 4, 502, 1, 0, 1, 3, false, 1), (6, 4, 501, 0, 1, 1, 0, true, 1),
  (7, 5, 503, 2, 0, 1, 10, false, 1), (8, 5, 503, 2, 0, 1, 0, true, 1),
  (9, 6, 502, 1, 0, 1, 3, false, 1), (10, 6, 501, 1, 0, 1, 0, true, 1),
  (11, 7, 502, 1, 0, 1, 3, false, 1), (12, 7, 501, 0, 10, 1, 0, true, 1),
  (13, 8, 502, 1, 0, 1, 3, false, 1), (14, 8, 504, 0, 5, 1, 0, true, 1),
  (15, 9, 502, 1, 0, 1, 3, false, 1), (16, 9, 501, 0, 10, 1, 0, true, 1),
  (17, 10, 502, 1, 0, 1, 3, false, 1), (18, 10, 501, 0, 1, 1, 0, true, 1),
  (20, 12, 505, 0, 3, 4, 8, false, 1), (21, 13, 506, 0, 1, 2, 10, false, 1), (22, 14, 507, 0, 1, 4, 10, false, 1),
  (23, 15, 506, 0, 1, 5, 10, false, 1), (24, 15, 507, 0, 1, 5, 10, false, 1), (25, 16, 506, 0, 1, 10, 10, false, 1), (30, 20, 513, 0, 1, 3, 52.7, false, 1),
  (31, 21, 513, 0, 1, 3, 52.7, false, 1), (32, 21, 514, 0, 1, 5, 41.3, false, 1), (33, 22, 514, 0, 1, 5, 41.3, false, 1);
insert into pf_raw."posItems" ("ID", "TicketID", "ItemID", "Packs", "Units", "iParts", "SalesPrice", "IsContent", "StoreID", "StoreNewPacks", "StoreNewUnits") values
  (19, 11, 505, 1, 0, 1, 8, false, 1, 0, 0),
  (26, 17, 509, 0, 2, 2, 50, false, 1, 4, 48), (27, 17, 510, 0, 1, 10, 20, false, 1, null, null), (28, 18, 511, 0, 1, 2, 31.3, false, 1, 2, 19), (29, 19, 512, 0, 1, 1, 0.9, false, 1, 8, 1),
  (34, 23, 509, 1, 0, 2, 50, false, 1, 3, 48);
-- تغيير عدد الوحدات: الرصيد اتصفّر (5 علب ونص و15 وحدة من 20)، واتغيّر العدد، ورجع بالعدد الجديد. وتصفير في مخزن تاني مالوش دعوة
insert into pf_raw."ItemCards" ("ID", "ItemID", "Operation", "Packs", "Units", "StoreNewPacks", "StoreNewUnits", "ztime", "StoreID") values
  (1, 501, 11, -5, -5, 0, 0, '2024-05-02 10:00', 1), (2, 501, 11, 5, 1, 5, 1, '2024-05-02 10:05', 1), (3, 501, 21, 0, 0, 0, 0, '2024-07-01 10:00', 2),
  (4, 501, 11, 5, 5, 5, 5, '2024-05-02 09:00', 1), (5, 506, 11, 0, 0, 0, 0, '2022-01-02 10:00', 1),
  (6, 509, 11, 5, 0, 5, 0, '2019-01-01 10:00', 1), (7, 511, 11, 3, 0, 3, 0, '2019-01-01 10:00', 1), (8, 512, 11, 9, 0, 9, 0, '2019-01-01 10:00', 1);

insert into pf_raw."PurchaseInvoices" ("ID", "vendor_id", "inv_code", "inv_date", "ztime", "SalesReturn", "total", "AmountAdjustment", "StoreID") values
  (1, 10, 'M-1', '2024-01-03', '2024-01-03 10:00', 1, 165, 165, 1), (2, 10, 'M-2', '2025-03-10', '2025-03-10 10:00', 1, 75, 75, 1), (3, 10, 'M-3', '2025-03-11', '2025-03-11 10:00', 1, 100, 100, 1),
  (4, 10, 'M-4', '2025-03-03', '2025-03-03 10:00', 1, 4.5, 4.5, 1),
  (5, 10, 'M-5', '2025-03-20', '2025-03-20 10:00', 1, 3, 3, 1), (6, 10, '~M-5', '2025-03-21', '2025-03-21 10:00', 2, -3, -3, 1);   -- فاتورة ومرتجعها، سطورهم «أصناف متنوعة» بس
insert into pf_raw."PurchaseItems" ("ID", "inv_id", "item_id", "packs", "units", "bonus", "CostPrice", "sprice", "Returned") values (6, 5, 1, 1, 0, 0, 3, 3, 6), (7, 6, 1, -1, 0, 0, 3, 3, 0);
insert into pf_raw."PurchaseItems" ("ID", "inv_id", "item_id", "packs", "units", "bonus", "CostPrice", "sprice") values
  (1, 1, 501, 5, 10, 0, 30, 40),    -- 5 علب ونص (العلبة وقتها 20)
  (2, 2, 501, 2, 1, 0, 30, 40),     -- علبتين ونص (العلبة وقتها 2)
  (3, 3, 504, 2, 5, 0, 40, 50),     -- عمره ما اتباع بالوحدة: العدد النهارده (10)
  (5, 4, 505, 0, 3, 0, 6, 8),       -- بعد ما الرصيد خلص وقبل أول بيعة بالعدد الجديد: 3 من 4
  (4, 3, 503, 0, 0, 0, 7, 10);      -- كمية صفر: مش شرا
