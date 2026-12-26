-- 202612260300_agza_tablet_link_back — أجزا (2026-12-26): دفتر اتنقل وقت 202612260100 يرجع له ربط كارت «بالقرص» المتعلّم «صنف خدمة» بالعلبة.
-- المطلوب (قاعدة المالك 2026-12-26): القرص بيسحب من العلبة دايمًا. 202612260200 رجّع القاعدة للنقل الجاي بس.
-- ليه: اللي حدّث الداتا بين الملفين (قبل ما 202612260200 ينزل) كارته اتنقل من غير مكونات، فبيعه مابينقصش من العلبة.
-- بيرجع بس كارت مالوش أي مكونات في الدفتر وله مكونات في اللي اتنقل، وفي دفتر آخر نقل ليه بين الملفين. أي دفتر تاني مابيتغيّرش.
-- واللي اتعدّل في أجزا بعد النقل مايتلمسش: كارت بقى له رصيد لنفسه أو بيتصنّع، أو اتغيّر تقسيمه أو تقسيم العلبة.
-- الرجوع: مسح نفس السطور من ph.item_contents.
insert into ph.item_contents (master_item_id, item_id, qty_units)
select s.master_code, s.item_code, round(s.qty_units, 8)
from stage.item_contents s
join ph.items i on i.id = s.master_code and not i.track_stock and not i.manufactured
join ph.items b on b.id = s.item_code
join stage.items si on si.code = i.id and greatest(coalesce(si.pack_parts, 1), 1) = i.pack_parts
join stage.items sb on sb.code = b.id and greatest(coalesce(sb.pack_parts, 1), 1) = b.pack_parts
where s.qty_units > 0 and s.master_code <> s.item_code
  and not exists (select 1 from ph.item_contents c where c.master_item_id = s.master_code)
  and (select max(r.started_at) from ph.import_runs r)
      between (select m.applied_at from ph.schema_migrations m where m.version = '202612260100_agza_service_card_contents')
          and (select m.applied_at from ph.schema_migrations m where m.version = '202612260200_agza_tablet_card_draws_box');
