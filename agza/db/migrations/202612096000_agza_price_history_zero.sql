-- 202612096000_agza_price_history_zero — أجزا (2026-12-10)، تكملة 202612095700 («حركة تعديل المخزون» 2026 قصاد فارما فلاي):
--   بعد ما الدفتر اتنقل تاني، إجمالي «تعديل المخزون» للسنة كان لسه مختلف عن فارما فلاي (الأرقام في سجل المشروع على اللاب بس).
--   الفرق كله تقريبًا صنف واحد سعره في كارت فارما فلاي صفر طول السنة، وph.import_price_history كانت بتسيب صفوف الصفر،
--   فالتقرير حسبه بآخر سعر قبلها (من السنة اللي فاتت).
--   1) ph.import_price_history: الصفر بيتنقل سعر (إلا من صفوف المشتريات). السجل المنقول مابيتمسحش هنا (ph.price_changes دفتر مقفول
--      قدام التعديل والمسح): تحديث الداتا بيبني الدفتر في قاعدة جديدة (refresh-books.ps1) فبينقله من الأول بالقاعدة دي.
--   2) ph.move_kind: سطر تذكرة مااتنقلتش فاتورة بيع (legacy 'T<رقم>'، زي تذكرة إجماليها صفر) = «حركة المبيعات» زي فارما فلاي،
--      مش «تعديل المخزون».
-- الرجوع: ph.move_kind وph.import_price_history من 202612095700 (والسجل المنقول بيرجع مع تحديث الداتا).

create or replace function ph.move_kind(p_doc text, p_reason text, p_legacy text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_doc in ('sale', 'sale_return') then 'sales'
    when p_doc in ('purchase', 'purchase_return') then 'purchases'
    when p_doc = 'exchange' then 'exchange'
    -- (case بسيطة من غير FROM: الدالة تفضل بتتحط جوه الاستعلام، وبتتنادى على كل حركة)
    when p_legacy ~ '^IC[0-9]{1,6}:' then case substring(p_legacy from '^IC([0-9]{1,6}):')::integer
      when 5 then 'adjust' when 6 then 'adjust' when 10 then 'adjust'
      when 11 then 'counts'
      when 40 then 'waste'
      when 20 then 'transfers' when 21 then 'transfers'
      when 16 then 'exchange' when 17 then 'exchange'
      when 3 then 'purchases' when 4 then 'purchases' when 7 then 'purchases' when 9 then 'purchases' when 12 then 'purchases' when 13 then 'purchases' when 14 then 'purchases' when 15 then 'purchases' when 23 then 'purchases' when 24 then 'purchases' when 25 then 'purchases' when 26 then 'purchases' when 41 then 'purchases'
      when 28 then 'sales' when 31 then 'sales' when 32 then 'sales'
      when 18 then 'negative' when 42 then 'negative' when 43 then 'negative' when 44 then 'negative'
      when 33 then 'manufacture' when 34 then 'manufacture' when 39 then 'manufacture'
      else 'other' end
    -- سطر تذكرة بيع مااتنقلتش فاتورة (زي تذكرة إجماليها صفر): فارما فلاي بيعدّها في المبيعات (posItems)، مش في تعديل المخزون
    when p_legacy ~ '^T[0-9]+$' then 'sales'
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;

create or replace function ph.import_price_history() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_n  bigint;
begin
  if to_regclass('pf_raw."ItemCards"') is null then return jsonb_build_object('changes', 0, 'skipped', 'no ItemCards'); end if;
  if exists (select 1 from ph.price_changes where source = 'import') then return jsonb_build_object('changes', 0, 'skipped', 'done before'); end if;
  insert into ph.price_changes (item_id, old_price, new_price, changed_at, source, by_user)
  select x.item_id, x.prev, x.price, x.at, 'import', null
  from (select k."ItemID"::bigint as item_id, round(k."SalesPrice"::numeric, 2) as price,
               lag(round(k."SalesPrice"::numeric, 2)) over (partition by k."ItemID" order by k."ztime", k."ID") as prev,
               k."ztime"::timestamp at time zone v_tz as at
        from pf_raw."ItemCards" k
        -- الصفر سعر برضه (صنف من غير سعر وقتها، وتقرير فارما فلاي بيحسبه بصفر)، إلا في صفوف المشتريات: بتكتب صفر
        -- مكان سعر البيع أحيانًا (عمليات 3 و7 و24 على أصناف ليها سعر)
        where (k."SalesPrice" > 0 or (k."SalesPrice" = 0 and k."Operation" not in (3, 4, 7, 9, 12, 13, 14, 15, 23, 24, 25, 26, 41)))
          and k."ztime" is not null
          and exists (select 1 from ph.items i where i.id = k."ItemID")) x
  where x.prev is distinct from x.price;
  get diagnostics v_n = row_count;
  return jsonb_build_object('changes', v_n);
end $$;

