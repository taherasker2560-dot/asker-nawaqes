-- 202612106300_agza_negative_expiry_fix — أجزا (2026-12-10): «محاولة تعديل الأرصدة السالبة آليا» زي فارما فلاي.
--   فارما فلاي (إعداد NegativeItemsAdjustmentOnExit، شغال عند الصيدلية) بيدوّر عند الخروج على تواريخ الصلاحية اللي رصيدها سالب
--   («عدد المدخلات ولها أرصدة سالبة»)، ويخلّي كل واحد فيهم صفر ويشيل النقص من آخر تاريخ صلاحية للصنف في نفس المخزن
--   («عدد المدخلات التى تم ضبطها»). إجمالي الصنف في المخزن مابيتغيرش. القاعدة دي اتشافت من داتا الصيدلية نفسها (صنف بتاريخ سالب
--   بعد البيع، وبعد القفل التاريخ السالب بقى صفر والنقص اتشال من أبعد تاريخ)، والأرقام في سجل المشروع على اللاب بس.
--   في أجزا ده اللي بيعمل علامة [X] في «جرد المخزون»؛ الصنف بيفضل عليه [X] لحد ما يتجرد بالتواريخ.
--   ph.fix_negative_expiry_run(item, at, source): الشغل نفسه، من غير صلاحيات (للنقل الليلي بعد المطابقة مع فارما فلاي).
--   ph.fix_negative_batches(item): من الشاشات (الخروج Ctrl+Q لكل الأصناف، وزرار كارت الصنف لصنف واحد)، لأي يوزر شغال زي فارما فلاي.
--   المستند: «تعديل المخزون» بسبب 'negative' لكل مخزن، فبيظهر في «تقرير حركة الأصناف» و«كارت الصنف» «تعديل الأرصدة السالبة».
-- الرجوع: drop function ph.fix_negative_batches(bigint), ph.fix_negative_expiry_run(bigint, timestamptz, text);
--   وph.move_kind من 202612096000؛ وقيد السبب يرجع من غير 'negative' (بعد ما المستندات دي تتشال في تحديث الداتا).

alter table ph.stock_adjustments drop constraint if exists stock_adjustments_reason_check;
alter table ph.stock_adjustments add constraint stock_adjustments_reason_check
  check (reason in ('damaged', 'expired', 'count', 'transfer', 'reconcile', 'negative', 'other'));

create function ph.fix_negative_expiry_run(p_item bigint default null, p_at timestamptz default null, p_source text default 'ph')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_at    timestamptz := coalesce(p_at, now());
  v_day   date := ph.business_day(coalesce(p_at, now()));
  v_allow boolean := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);
  g       record;
  n       record;
  p       record;
  v_loc   ph.locations;
  v_docs  jsonb := '{}';
  v_nos   jsonb := '[]';
  v_adj   bigint;
  v_need  numeric;
  v_have  numeric;
  v_take  numeric;
  v_neg   integer := 0;
  v_fixed integer := 0;
begin
  for g in select sb.item_id, sb.location_id
           from ph.stock_balances sb
           where (p_item is null or sb.item_id = p_item) and sb.qty_units < 0
           group by sb.item_id, sb.location_id
           order by sb.item_id, sb.location_id loop
    perform 1 from ph.stock_balances sb where sb.item_id = g.item_id and sb.location_id = g.location_id for update;
    select * into v_loc from ph.locations l where l.id = g.location_id;
    -- كل تاريخ سالب (الأقدم الأول)
    for n in select sb.batch_id, sb.qty_units from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
             where sb.item_id = g.item_id and sb.location_id = g.location_id and sb.qty_units < 0
             order by bt.expiry nulls first, bt.id loop
      v_neg := v_neg + 1;
      v_need := -n.qty_units;
      -- اللي يكفي من التواريخ الموجبة (الرصيد بيتحدث مع كل سطر حركة، فده الموجود دلوقتي)
      select coalesce(sum(sb.qty_units), 0) into v_have
      from ph.stock_balances sb where sb.item_id = g.item_id and sb.location_id = g.location_id and sb.qty_units > 0;
      -- البيع بالسالب مقفول: مانسيبش التاريخ سالب بنص تسوية (التريجر مابيقبلش رصيد سالب)
      continue when v_have <= 0 or (v_have < v_need and not v_allow);
      v_adj := (v_docs ->> g.location_id::text)::bigint;
      if v_adj is null then
        insert into ph.stock_adjustments (no, location_id, reason, at, note, source)
        values (ph.next_doc_no('ADJ', v_loc.branch_id, v_day), v_loc.id, 'negative', v_at, 'محاولة تعديل الأرصدة السالبة آليا',
                case when p_source = 'pharmafly' then 'pharmafly' else 'ph' end)
        returning id into v_adj;
        v_docs := v_docs || jsonb_build_object(g.location_id::text, v_adj);
        v_nos := v_nos || to_jsonb((select a.no from ph.stock_adjustments a where a.id = v_adj));
      end if;
      v_take := least(v_need, v_have);
      insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      select v_at, v_day, g.item_id, n.batch_id, g.location_id, v_take, bt.unit_cost, 'adjust', v_adj from ph.batches bt where bt.id = n.batch_id;
      -- آخر تاريخ الأول، وبعدها اللي من غير تاريخ (الأحدث الأول)
      for p in select sb.batch_id, sb.qty_units as q, bt.unit_cost
               from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
               where sb.item_id = g.item_id and sb.location_id = g.location_id and sb.qty_units > 0
               order by bt.expiry desc nulls last, bt.id desc loop
        exit when v_take <= 0;
        continue when p.q <= 0;
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_day, g.item_id, p.batch_id, g.location_id, -least(v_take, p.q), p.unit_cost, 'adjust', v_adj);
        v_take := v_take - least(v_take, p.q);
      end loop;
      if v_have >= v_need then v_fixed := v_fixed + 1; end if;
    end loop;
  end loop;
  return jsonb_build_object('negative', v_neg, 'fixed', v_fixed, 'nos', v_nos);
end $$;
comment on function ph.fix_negative_expiry_run(bigint, timestamptz, text) is
  'محاولة تعديل الأرصدة السالبة آليا زي فارما فلاي: التاريخ السالب صفر والنقص من آخر تاريخ للصنف في نفس المخزن';
revoke all on function ph.fix_negative_expiry_run(bigint, timestamptz, text) from public, anon, authenticated;

-- من الشاشات: الخروج (كل الأصناف) وكارت الصنف (صنف واحد). أي يوزر شغال، زي فارما فلاي عند الخروج
create function ph.fix_negative_batches(p_item bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return ph.fix_negative_expiry_run(p_item, null, 'ph');
end $$;
revoke all on function ph.fix_negative_batches(bigint) from public, anon;
grant execute on function ph.fix_negative_batches(bigint) to authenticated;

-- «تقرير حركة الأصناف» و«كارت الصنف»: المستند ده «تعديل الأرصدة السالبة» (نفس نوع عمليات فارما فلاي 18 و42 و43 و44)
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
    when p_reason = 'negative' then 'negative'
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;
