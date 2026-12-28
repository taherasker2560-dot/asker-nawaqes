-- اختبار ملف الربط (pf_raw → stage) على map-sample.sql: الكمية بعدد وحدات العلبة وقت الحركة، مش النهارده
\set ON_ERROR_STOP on
\ir helpers.sql

select tst.eq((select string_agg(doc_key || ':' || item_code || '=' || qty_units, ' ' order by doc_key, line_no) from stage.sale_lines where item_code in (501, 504)),
  'T1:501=0.50 T10:501=1.00 T2:501=1.00 T3:501=1.00 T4:501=1.00 T6:501=2.00 T7:501=1.00 T8:504=5.00 T9:501=1.00', 'سطر البيع وسطر المحتوى بعدد العلبة وقتها');
select tst.eq((select string_agg(doc_key || ':' || qty_units || ':' || line_total, ' ' order by doc_key, line_no) from stage.sale_lines where item_code = 503),
  'T5:2.00:20.00', 'كارت مكوّنه هو نفسه: سطر واحد');
select tst.eq((select string_agg(s.doc_key || ':' || (select sum(l.line_total) from stage.sale_lines l where l.doc_key = s.doc_key), ' ' order by s.doc_key) from stage.sales s),
  'T1:10.00 T10:3.00 T11:8.00 T12:6.00 T13:5.00 T14:2.50 T15:7.50 T16:1.00 T17:4.00 T18:1.60 T19:0.45 T2:30.00 T20:26.35 T21:36.70 T22:10.35 T23:50.00 T3:20.00 T4:3.00 T5:20.00 T6:3.00 T7:3.00 T8:3.00 T9:3.00', 'مجموع السطور = إجمالي كل تذكرة');
select tst.eq((select string_agg(l.doc_key || ':' || l.item_code || '=' || round(l.packs, 4) || ':' || l.cost_total, ' ' order by l.doc_key, l.line_no) from stage.purchase_lines l where l.packs <> 0),
  'P1:501=5.5000:165.00 P2:501=2.5000:75.00 P3:504=2.5000:100.00 P4:505=0.7500:4.50', 'سطر الشرا بعدد العلبة وقت الفاتورة');
select tst.eq((select string_agg(legacy_no || '=' || qty_units, ' ' order by legacy_no) from stage.adjustments where doc_key like 'IC11:%'), 'IC11:1=-10.50 IC11:2=11.00 IC11:4=10.50 IC11:6=10 IC11:7=6 IC11:8=9', 'الصف اللي صفّر الرصيد بالعدد القديم، واللي بعده بالجديد');
select tst.eq((select string_agg(to_char(at, 'YYYYMMDD') || ':' || item_code, ' ' order by at) from stage.adjustments where doc_key like 'FX:%' and at::date = '2024-05-02' and at::time <> '09:00'), null, 'ومن غير فرق رصيد يوم التغيير');
select tst.eq((select string_agg(doc_key || ':' || item_code || '=' || qty_units, ' ' order by doc_key, line_no) from stage.sale_lines where item_code in (505, 506, 507)),
  'T11:505=4.00 T12:505=3.00 T13:506=5.00 T14:507=1.00 T15:506=5.00 T15:507=1.00 T16:506=1.00', 'تذكرة بين يوم التغيير وأول بيعة: إجماليها هو الحَكَم');
-- 2026-12-28: العدد وقتها من الرصيد اللي فارما فلاي كاتبه بعد البيعة (50 و20 و2)، والإجمالي متقرّب لفوق لأقرب 5 قروش، ولو مفيش دليل: من الإجمالي
select tst.eq((select string_agg(doc_key || ':' || item_code || '=' || qty_units, ' ' order by doc_key, line_no) from stage.sale_lines where item_code between 509 and 514),
  'T17:509=0.08 T17:510=1.00 T18:511=0.10 T19:512=0.50 T20:513=1.50 T21:513=1.50 T21:514=1.25 T22:514=1.25 T23:509=2.00', 'عدد العلبة من رصيد فارما فلاي بعد البيعة');
select tst.eq((select string_agg(doc_key || '>' || original_legacy, ' ' order by doc_key) from stage.purchases where original_legacy is not null), 'P6>5', 'مرتجع سطوره أصناف متنوعة بس: معروف فاتورته');
select tst.eq((select string_agg(doc_key || '=' || qty_units, ' ') from stage.adjustments where item_code = 509 and doc_key like 'FX:%'), null, 'رصيد فيه وحدات بعد بيعة بالعلبة: مفيش فرق رصيد من العدد المكتوب على السطر');
select tst.eq((select count(*) from stage.purchases p where p.amount <> (select sum(l.cost_total) from stage.purchase_lines l where l.doc_key = p.doc_key)), 0::bigint, 'مجموع سطور الشرا = إجمالي الفاتورة');
select tst.eq((select string_agg(item_code || ':' || pack_cost, ' ' order by item_code, day) from stage.cost_points), '501:30 501:30 504:40 505:6', 'سطر شرا كميته صفر مش «آخر شرا»');
-- كارت بالقرص متعلّم «صنف خدمة» في فارما فلاي: بيسحب من العلبة زي أي كارت بالقرص (قاعدة المالك)
select tst.eq((select string_agg(master_code || '>' || item_code || ':' || round(qty_units, 2), ' ' order by master_code) from stage.item_contents), '502>501:1.00 508>501:1.00', 'محتوى الكروت، والمتعلّم خدمة زيهم');
select tst.eq((select string_agg(code || ':' || track_stock, ' ' order by code) from stage.items where code in (502, 508)), '502:false 508:false', 'الاتنين من غير رصيد لنفسهم');
-- ولحد جوه الدفتر نفسه: ph.import_sale_rules بتدخّل المتعلّم خدمة بمكوّنه زي غيره، فبيعه بينقص من العلبة
begin;
insert into ph.import_runs default values;
insert into ph.items (id, name_en) overriding system value select code, 'DEMO ' || code from stage.items where code in (501, 502, 508);
select ph.import_sale_rules();
select tst.eq((select string_agg(master_item_id || '>' || item_id || ':' || round(qty_units, 2), ' ' order by master_item_id) from ph.item_contents), '502>501:1.00 508>501:1.00', 'والكارت المتعلّم خدمة داخل الدفتر بمكوّنه');
rollback;
