-- 202612242000_agza_stock_flag
-- المطلوب: الصنف اللي فارما فلاي شايل ليه رصيد وبينقصه مع البيع، ينقص في أجزا كمان.
-- السبب: النقل كان بيعتبر أي كارت له مكونات «مالوش رصيد»، حتى لو علامة «بالقرص» اتشالت من الكارت أو مكوّنه هو نفسه. فالبيع
-- كان بيتسجل بفلوسه مظبوطة والرصيد ثابت. النقل اتصلّح في agza/import/pharmafly-to-stage.sql، والملف ده بيصلّح الدفتر الموجود:
-- كارت «مالوش رصيد»، ومالوش محتوى بيتخصم، ومع كده رصيده مش صفر وليه حركة بيع. الكروت التانية زي ما هي.
-- الرجوع: update ph.items set track_stock = false للأصناف اللي اتغيرت.
update ph.items i set track_stock = true
where not i.track_stock and not i.pass_through
  and not exists (select 1 from ph.item_contents c where c.master_item_id = i.id)
  and exists (select 1 from ph.stock_balances b where b.item_id = i.id and b.qty_units <> 0)
  and exists (select 1 from ph.stock_moves m where m.item_id = i.id and m.doc_type = 'sale');
