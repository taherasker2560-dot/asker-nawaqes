-- 202612242300_agza_content_per_unit
-- المطلوب: الكارت «بالقرص» المتقسّم وحدات يطلّع من الصنف الأصلي نفس اللي فارما فلاي بيطلّعه.
-- السبب: كمية المحتوى في فارما فلاي لعلبة كاملة من الكارت، وفي أجزا لوحدة منه. النقل كان بينقل الرقم زي ما هو، فكارت فيه 10 وحدات
-- كان بيطلّع 10 أضعاف. النقل اتصلّح في agza/import/pharmafly-to-stage.sql، والملف ده بيصلّح الدفتر الموجود.
-- بيتغيّر بس المحتوى اللي لسه زي ما اتنقل (اللي اتعدّل من شاشة الصنف في أجزا بيفضل زي ما هو)، وللكارت المتقسّم بس.
-- الرجوع: qty_units × pack_parts لنفس السطور.
update ph.item_contents c set qty_units = round(c.qty_units / i.pack_parts, 4)
from ph.items i, stage.item_contents s
where i.id = c.master_item_id and i.pack_parts > 1
  and s.master_code = c.master_item_id and s.item_code = c.item_id and round(s.qty_units, 4) = c.qty_units
  and round(c.qty_units / i.pack_parts, 4) > 0;
