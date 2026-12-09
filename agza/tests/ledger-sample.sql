-- عينة صغيرة لدفتر حركة المخزون من سلسلة أرصدة فارما فلاي (stage.stock_ledger). مش داتا الصيدلية.
-- فاتورة المورد سطرها 10 علب + علبة بونص (33 وحدة)، بس فارما فلاي اتعدلت بعدها وسلسلة رصيده بتقول 30 بس اللي دخلوا:
-- الدفتر لازم يمشي ورا السلسلة مش ورا سطور الفاتورة. وكارت السحب اتباع من غير ما يحرّك الرصيد.
\set ON_ERROR_STOP on

insert into ph.settings (pharmacy_name) values ('صيدلية تجربة');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('credit', 'آجل', null);
insert into auth.users (id, username, password_hash) values ('00000000-0000-0000-0000-0000000000a1', 'owner', '-');
insert into ph.staff (user_id, branch_id, name, role) values ('00000000-0000-0000-0000-0000000000a1', 1, 'المالك', 'owner');

insert into stage.locations (code, name, kind, supplier_code, counts_as_stock, is_default_sale) values
  ('S1', 'المخزن الرئيسي', 'main', null, true, true);
insert into stage.suppliers (code, name, kind) values ('V1', 'مخزن تجربة', 'warehouse');
insert into stage.items (code, name_en, pack_parts, public_price) values (1259, 'PANADOL EXTRA 24 TAB', 3, 95), (3001, 'TEST DRAW CARD', 1, 5);
insert into stage.batches (batch_key, item_code, expiry, public_price, unit_cost) values ('W1', 1259, '2027-12-31', 95, 20);

insert into stage.purchases (doc_key, legacy_no, supplier_code, supplier_doc_no, at, location_code, is_return, paid, amount) values
  ('P1', '501', 'V1', 'A-1', '2018-03-01 10:00', 'S1', false, 0, null);
insert into stage.purchase_lines (doc_key, line_no, item_code, batch_key, packs, bonus_packs, public_price, cost_total, expiry) values
  ('P1', 1, 1259, 'W1', 10, 1, 95, 600, '2027-12-31');

insert into stage.sales (doc_key, legacy_no, at, location_code, customer_code, kind, ref_doc_key, discount, paid) values
  ('T1', '1001', '2018-03-02 12:00', 'S1', null, 'sale', null, 0, 40),
  ('T2', '1002', '2018-03-03 12:00', 'S1', null, 'sale', null, 0, 10);
insert into stage.sale_lines (doc_key, line_no, item_code, batch_key, qty_units, unit_price, line_total) values
  ('T1', 1, 1259, 'W1', 4, 10, 40),
  ('T2', 1, 3001, null, 2, 5, 10);

-- سلسلة فارما فلاي: الشرا +30 على فاتورته، والبيعة −4 على فاتورتها. كارت السحب ماحرّكش الرصيد: مالوش صف
insert into stage.stock_ledger (seq, at, location_code, item_code, batch_key, qty_units, doc_key) values
  (1, '2018-03-01 10:05', 'S1', 1259, 'W1', 30, 'P1'),
  (2, '2018-03-02 12:00', 'S1', 1259, 'W1', -4, 'T1');
-- باقي الكارت في stage.adjustments: «تعديل المخزون - نقصان» 2 (عملية 5)، و«فرق رصيد فارما فلاي» +1
insert into stage.adjustments (doc_key, line_no, legacy_no, at, location_code, item_code, batch_key, qty_units, reason) values
  ('IC5:20180310120000:S1', 1, 'IC5:77', '2018-03-10 12:00', 'S1', 1259, 'W1', -2, 'other'),
  ('FX:20180311:S1', 1, 'فرق رصيد فارما فلاي', '2018-03-11 09:00', 'S1', 1259, 'W1', 1, 'other');

-- فارما فلاي النهارده = 30 − 4 − 2 + 1
insert into stage.current_stock (location_code, item_code, batch_key, qty_units) values ('S1', 1259, 'W1', 25);
