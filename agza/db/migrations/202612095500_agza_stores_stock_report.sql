-- 202612095500_agza_stores_stock_report — أجزا (2026-12-09): «تقرير قيمة المخزون» في «بيانات المخازن» بيوصل لـ«تقرير المخزون» بالأصناف
-- زي فارما فلاي (ReportStockValue: 3 أسس، وجدول بالأصناف، طباعة واكسل). المستخدم اللي قوايمه فيها «بيانات المخازن» يفتحه من هناك.
-- الرجوع: update ph.menu_rpcs set keys = array_remove(keys, 'stores') where path = 'rpc/report_stock';
update ph.menu_rpcs set keys = array_append(keys, 'stores') where path = 'rpc/report_stock' and not ('stores' = any (keys));
