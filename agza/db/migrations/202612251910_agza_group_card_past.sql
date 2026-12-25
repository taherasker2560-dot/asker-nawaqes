-- 202612251910_agza_group_card_past — أجزا (2026-12-25): كروت المجموعة اللي اتباعت ورجعت قبل 202612251900 بتتعلّم مرة واحدة.
-- لوحده في ملف: الحارس والعلامات اشتغلوا في الملف اللي قبله، فالبيع مابيستناش، ومفيش بيعة بتقع بين الاتنين.
-- الرجوع: زي 202612251900.
select ph.group_lines_import();
-- «حساب الارباح في كارت الصنف»: طريقة الكارت حسبت الكارت كله فمكوناته بصفر، والمكوّن اللي كارته مالوش طريقة على آخر شرا
delete from ph.sale_line_item_costs i using ph.sale_lines k
 where k.id = i.sale_line_id and k.content_of is not null and not exists (select 1 from ph.sale_line_item_costs c where c.sale_line_id = k.content_of);
insert into ph.sale_line_item_costs as i (sale_line_id, method, item_cost)
select k.id, c.method, 0 from ph.sale_line_item_costs c join ph.sale_lines k on k.content_of = c.sale_line_id
on conflict (sale_line_id) do update set method = excluded.method, item_cost = 0;
select ph.warm_sales_cache();   -- الأيام اللي اتمسحت بتتحسب دلوقتي، عشان أول تقرير مايبطّأش
