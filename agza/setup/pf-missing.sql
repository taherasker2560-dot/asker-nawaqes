-- أجزا (نسخة التسطيب): إصدار فارما فلاي بيفرق من صيدلية للتانية. ده كل جدول وخانة النقل بيقراهم (الأسماء بس):
--   ناقص من الجداول الأساسية = النقل بيقف بسبب واضح (أرقام غلط من غير كلمة أسوأ من الوقفة)
--   ناقص من الباقي = بيتعمل فاضي والنقل بيكمّل. بيرجع: '' = مفيش ناقص، '!…' = وقف، وإلا اللي اتعمل فاضي
create function pg_temp.pf_missing() returns text language plpgsql as $f$
declare r record; v_stop text := ''; v_made text := ''; v_has boolean;
begin
  for r in
    select w.t, w.core, split_part(x, ':', 1) as c, split_part(x, ':', 2) as y
    from (values
  ('Cards', true, 'AddressDetails:text|Appartment:text|BasicSalary:double precision|BirthDate:timestamp|BuildingNum:text|City:text|CreditAddOnFees:double precision|CreditConditions:text|CreditLimit:double precision|CreditMaximumTicketVolume:double precision|CreditPercentToPayAfterDiscount:double precision|CreditPercentToPayBeforeDiscount:double precision|DiscountRule:double precision|District:text|EmploymentStatus:bigint|FiringDate:timestamp|Floor:text|Id:bigint|IDCard:text|InsuranceNo:text|IsCreditCustomer:boolean|IsDeliveryBoy:boolean|IsEmployee:boolean|IsHDCustomer:boolean|IsVendor:boolean|JoiningDate:timestamp|Married:boolean|MayHaveSub:bigint|Name:text|NameOnCheck:text|ShortName:text|StreetName:text|Title:text|PinNumber:bigint|IsCashCustomer:boolean|IsActive:boolean|Nationality:text|Email:text|StartingTime:timestamp|WorkingHours:double precision|WeeklyVacation:text|CreditPercentToPayIsVariable:boolean'),
  ('CashAccounts', false, 'Balance:double precision|ID:bigint|Name:text|Type:bigint'),
  ('CashAccountsOthers', false, 'DebitCredit:bigint|ID:bigint|Name:text|Postable:boolean'),
  ('CashFlow', true, 'AccountID:bigint|Amount:double precision|DealerID:bigint|ID:bigint|NewBalance:double precision|Operation:bigint|UserID:bigint|ztime:timestamp|zMemo:text'),
  ('Categories', false, 'id:bigint|name:text|IsActive:boolean'),
  ('CreditInstallments', false, 'Amount:double precision|Collected:boolean|CustomerID:bigint|DueDate:timestamp|ID:bigint|PaidOn:timestamp'),
  ('CrossRefrences', false, 'itemID:bigint|ref:text|Id:bigint|IsActive:boolean'),
  ('EndOfPeriod', false, 'EndingStock:double precision|EndTime:timestamp|Expenses:double precision|ID:bigint|NetSales:double precision|Purchases:double precision|Revenues:double precision|StartingStock:double precision|StartTime:timestamp'),
  ('Exchange', false, 'AccountID:bigint|ID:bigint|InDiscount:double precision|Name:text|OutDiscount:double precision|Settled:boolean'),
  ('GenericNames', false, 'Id:bigint|Name:text'),
  ('GenericWorks', false, 'Concentration:double precision|GenericNameID:bigint|Id:bigint|ItemID:bigint'),
  ('HandItemsCats', false, 'ID:bigint|Name:text'),
  ('HandyItems', false, 'Division:bigint|GridCol:bigint|GridRow:bigint|ID:bigint|ItemID:bigint|Name:text'),
  ('Ingredients', false, 'IngItemID:bigint|MasterItemID:bigint|Packs:double precision|Units:double precision'),
  ('ItemCards', true, 'CostPrice:double precision|ExpiryDate:timestamp|ID:bigint|ItemID:bigint|Operation:bigint|Packs:bigint|SalesPrice:double precision|Units:bigint|ztime:timestamp|CardID:bigint|StoreID:bigint|StoreNewPacks:bigint|StoreNewUnits:bigint|MachineName:text|UserID:bigint'),
  ('Items', true, 'barcode:bigint|ContainerItem:boolean|ContentItem:boolean|CostPrice:double precision|expiry:bigint|ExtraDiscount:double precision|form_id:bigint|Maximum:double precision|Minimum:double precision|name:text|OrderSize:bigint|Parts:bigint|ReorderDifficult:boolean|ReOrderStatus:text|ReOrderVisible:boolean|SalesPrice:double precision|ServiceItem:boolean|tax:double precision|trade_discount:double precision|vendor_id:bigint|VendorIDBag:bigint|xMemo:text|VariableSalesPrice:boolean|FreezedItem:boolean|BeforeExpired:bigint|LastCounted:timestamp|ReOrderDateRank:timestamp|HasSerialNumber:boolean|HasGuarantyInfo:boolean|GuarantyInfo:text|Manufactured:boolean|FridgeItem:boolean|Archived:boolean|ProfitMethod:bigint|ProfitValue:double precision|MainCategoryID:bigint|LastOrderTime:timestamp|DESCRIPTION:text|NameOld:text|IsActive:boolean|Rack:bigint|Drawer:bigint|IsVatEnabled:boolean|VatID:bigint|ID:bigint|Weight:double precision'),
  ('JobsType', false, 'ID:bigint|Name:text'),
  ('MainCategories', false, 'ID:bigint|Name:text|IsActive:boolean'),
  ('Manufact', false, 'ID:bigint|DocumentNumber:text|DocumentDate:timestamp|DocumentMemo:text'),
  ('ManufactItems', false, 'ID:bigint|ItemID:bigint|TicketID:bigint|SalesPrice:double precision|Qnt:bigint|LineMemo:text'),
  ('posItems', true, 'Discount:double precision|ExpDate:timestamp|ExtraDiscount:double precision|ID:bigint|IsContent:boolean|ItemID:bigint|Packs:bigint|SalesPrice:double precision|TicketID:bigint|Units:bigint|LineMemo:text|CardID:bigint|StoreID:bigint|StoreNewPacks:bigint|StoreNewUnits:bigint|VatPercent:double precision|iParts:bigint|Parts:bigint'),
  ('posItemsX', false, 'Discount:double precision|ExpDate:timestamp|ID:bigint|ItemID:bigint|Packs:bigint|SalesPrice:double precision|TicketID:bigint|Units:bigint|ExtraDiscount:double precision|IsContent:boolean|LineMemo:text|CardID:bigint|StoreID:bigint|StoreNewPacks:bigint|StoreNewUnits:bigint|VatPercent:double precision|iParts:bigint'),
  ('posTickets', true, 'Collected:boolean|CustomerID:bigint|CustomerType:bigint|Discount:double precision|ID:bigint|MachineName:text|PaidByCustomer:double precision|SalesReturn:bigint|subCustomer:text|SubCustomerX:text|Total:double precision|zEndTime:timestamp|ztime:timestamp|PinNumber:bigint|NewBalance:double precision|xMemo:text|StoreID:bigint|VatValue:double precision'),
  ('posTicketsX', false, 'Collected:bigint|CustomerID:bigint|CustomerType:bigint|Discount:double precision|ExchangeID:bigint|ID:bigint|MachineName:text|PaidByCustomer:double precision|SalesReturn:bigint|subCustomer:text|Total:double precision|zTime:timestamp|NewBalance:double precision|PinNumber:bigint|SubCustomerX:text|xMemo:text|VatValue:double precision'),
  ('PurchaseInvoices', true, 'AmountAdjustment:double precision|applyonepercent:bigint|Discount:double precision|extracharge:double precision|extradiscount:double precision|ID:bigint|inv_code:text|inv_date:timestamp|InvoiceType:bigint|OnePercentValue:double precision|SalesReturn:bigint|Settled:bigint|total:double precision|vendor_id:bigint|ztime:timestamp|xMemo:text|StoreID:bigint|InvoiceRef2:text|VatValue:double precision'),
  ('PurchaseItems', true, 'bonus:bigint|CostPrice:double precision|expirydate:timestamp|ExtraDiscount:double precision|ID:bigint|inv_id:bigint|item_id:bigint|packs:bigint|Returned:bigint|sprice:double precision|tax:double precision|trade_discount:double precision|units:bigint|VatPercent:double precision|PatchNumber:text'),
  ('Remarks', false, 'ID:bigint|Remark:text|Settled:boolean|zTime:timestamp'),
  ('ReorderRemarks', false, 'ID:bigint|Name:text'),
  ('SerialNumbers', false, 'ID:bigint|ItemID:bigint|SerialNumber:text|Sold:boolean|CustomerID:bigint'),
  ('Shifts', false, 'Cash:double precision|Counted:double precision|ID:bigint|MachineName:text|zEndTime:timestamp|zStartTime:timestamp|UserID:bigint'),
  ('Stores', true, 'ID:bigint|Name:text'),
  ('SubCustomers', false, 'CustomerID:bigint|ExternalID:bigint|ID:bigint|Name:text'),
  ('TaskList', false, 'Completed:boolean|Description:text|EndTime:timestamp|ID:bigint|ItemOrTicketID:bigint|Operation:bigint|StartingTime:timestamp'),
  ('Telephones', false, 'CustomerID:bigint|ID:bigint|Tel:text'),
  ('Users', false, 'ID:bigint|login:text|IsActive:boolean'),
  ('VatTypes', false, 'ID:bigint|VatName:text|VatPercent:double precision|IsActive:boolean|OnPurchases:boolean|OnSales:boolean'),
  ('Work', false, 'exp_date:timestamp|ID:bigint|item_id:bigint|Packs:bigint|StoreID:bigint|Units:bigint'),
  ('yPersons', false, 'ID:bigint|Name:text'),
  ('yTels', false, 'PersonID:bigint|Tel:text|TypeID:bigint'),
  ('yTelTypes', false, 'ID:bigint|TypeName:text')
    ) w(t, core, cols), unnest(string_to_array(w.cols, '|')) with ordinality u(x, o)
    order by w.t, u.o
  loop
    v_has := to_regclass(format('pf_raw.%I', r.t)) is not null;
    if v_has and exists (select 1 from information_schema.columns where table_schema = 'pf_raw' and table_name = r.t and column_name = r.c) then continue; end if;
    if r.core then v_stop := v_stop || case when v_stop = '' then '' else '، ' end || r.t || '.' || r.c; continue; end if;
    if not v_has then execute format('create table pf_raw.%I ()', r.t); end if;
    execute format('alter table pf_raw.%I add column %I %s', r.t, r.c, r.y);
    v_made := v_made || case when v_made = '' then '' else '، ' end || r.t || '.' || r.c;
  end loop;
  return case when v_stop <> '' then '!' || left(v_stop, 600) else left(v_made, 1500) end;
end $f$;
select pg_temp.pf_missing();
