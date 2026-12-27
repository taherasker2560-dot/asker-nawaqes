-- أجزا: تليفونات الكروت اللي مش موبايل، بعد ph.import_history (النقل من فارما فلاي ومن أي برنامج تاني)
\set ON_ERROR_STOP on
begin;
set local session_replication_role = replica;
-- الأرضي وأي رقم مش موبايل: النقل بيسجّل الموبايلات بس، والكارت نفسه بيقبل الباقي
update ph.customers c set other_phones = c.other_phones || k.l
  from (select s.code::text as code, array_agg(distinct x) as l from stage.customers s, unnest(s.phones) x where ph.norm_phone(x) is null and x ~ '^\+?[0-9]{5,15}$' group by 1) k
  where c.legacy_id = k.code and c.source = 'import' and not c.other_phones && k.l;
update ph.suppliers p set phones = array[s.phone] from stage.suppliers s where p.legacy_id = s.code::text and p.phones = '{}' and s.phone ~ '^\+?[0-9]{5,15}$';
commit;
