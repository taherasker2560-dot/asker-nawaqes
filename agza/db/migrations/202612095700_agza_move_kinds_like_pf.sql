-- 202612095700_agza_move_kinds_like_pf — أجزا (2026-12-09): «تقرير حركة الأصناف» بنفس تقسيم فارما فلاي ونفس أسعاره.
-- 1) نوع الحركة المنقولة من كارت الصنف (ItemCards) بييجي من رقم العملية في فارما فلاي، بنفس القوايم اللي البرنامج بيبني بيها
--    التقرير (ReportItemOperation): «حركة تعديل المخزون» = 5 و6 و10، «حركة جرد الأصناف» = 11، «حركة الهادر» = 40،
--    «تحويلات ما بين المخازن» = 20 و21، «حركة التبادل» = 16 و17، المشتريات = 3 و4 و7 و9 و12 و13 و14 و15 و23 و24 و25 و26 و41،
--    مع المبيعات = 28 و31 و32، «تعديلات الأرصدة السالبة» = 18 و42 و43 و44، «حركة التصنيع» = 33 و34 و39، والباقي «متنوعات».
--    قبل كده 5 و6 كانوا بيتنقلوا «جرد»، و«تعديل المخزون» كان شايل كل العمليات التانية، فالإجمالي كان مختلف خالص.
--    النقل بيكتب رقم المستند IC<العملية>:<رقم الصف> (agza/import/pharmafly-to-stage.sql)، وph.move_kind بتقرا العملية منه.
-- 2) «سعر البيع» و«الأجمالى»: بسعر الصنف وقت الحركة (زي ItemCards.SalesPrice في فارما فلاي)، من سجل تغيير الأسعار ph.price_changes،
--    ولو مالوش سجل قبل الحركة: سعر الدفعة ثم سعر الصنف (زي الأول). ph.import_price_history بتملا السجل من كارت الصنف في فارما فلاي.
-- 3) نوعين زيادة في التقرير زي فارما فلاي: «تعديلات الأرصدة السالبة» (negative) و«حركة التصنيع» (manufacture).
-- الرجوع: ph.move_kind وph.move_op وph.report_moves من 202612094800، و drop function ph.import_price_history()،
--         و drop index ph.price_changes_item_at.

create index if not exists price_changes_item_at on ph.price_changes (item_id, changed_at);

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
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;
comment on function ph.move_kind(text, text, text) is 'نوع الحركة في «تقرير حركة الأصناف»، والمنقول من فارما فلاي برقم عمليته';

create or replace function ph.move_op(p_doc text, p_reason text, p_legacy text, p_qty numeric) returns text
language sql immutable set search_path = '' as $$
  select case ph.move_kind(p_doc, p_reason, p_legacy)
    when 'sales' then case when p_doc = 'sale' or (p_doc <> 'sale_return' and p_qty < 0) then 'مبيعات' else 'مرتجع مبيعات' end
    when 'purchases' then case when p_doc = 'purchase' or (p_doc <> 'purchase_return' and p_qty > 0) then 'مشتريات' else 'مرتجع مشتريات' end
    when 'exchange' then 'تبادل بضائع - ' || case when p_qty > 0 then 'استقبال' else 'صرف' end
    when 'counts' then 'جرد المخزون'
    when 'transfers' then 'تحويل بضائع بين المخازن - ' || case when p_qty > 0 then 'دخول' else 'خروج' end
    when 'waste' then 'خصم كميات الهادر'
    when 'adjust' then 'تعديل المخزون - ' || case when p_qty > 0 then 'زيادة' else 'نقصان' end
    when 'negative' then 'تعديل الأرصدة السالبة'
    when 'manufacture' then case when p_qty > 0 then 'امر تصنيع' else 'صنف مستخدم كمكون فى عملية تصنيع' end
    else case when p_doc = 'opening' or p_legacy = 'رصيد أول المدة' then 'رصيد بداية الفترة' else 'متنوعات' end end
$$;

create or replace function ph.report_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_kinds text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'kinds') x), '{}');
  v_item  bigint := nullif(p ->> 'item_id', '')::bigint;
  v_res   jsonb;
  v_n     bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into r from ph.report_range(p);
  if not (v_kinds && '{sales,purchases,counts,adjust,waste,transfers,exchange,other,negative,manufacture}'::text[]) then
    raise exception 'علّم على نوع حركة واحد على الأقل';
  end if;

  select count(*) into v_n
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
   where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to and (v_item is null or m.item_id = v_item)
     and ph.move_kind(m.doc_type, a.reason, a.legacy_no) = any (v_kinds);
  if v_n > 20000 then raise exception 'الفترة دي فيها % حركة: صغّر الفترة أو شيل «حركة المبيعات»', v_n; end if;
  -- لكل صنف ليه حركة من الأنواع المطلوبة: كل حركاته من أول الفترة (بفهرس الصنف) في سلسلة واحدة، فالرصيد بعد كل حركة =
  -- رصيده دلوقتي ناقص اللي حصل بعدها (للصنف كله، وللمخزن بتاع الحركة لوحده)
  with picked as materialized (
    select x.item_id, coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = x.item_id), 0) as now_units
    from (select distinct s.item_id
          from ph.stock_moves s left join ph.stock_adjustments a on s.doc_type = 'adjust' and a.id = s.doc_id
          where s.business_day between r.d_from - 1 and r.d_to + 1 and s.at >= r.t_from and s.at < r.t_to
            and (v_item is null or s.item_id = v_item) and ph.move_kind(s.doc_type, a.reason, a.legacy_no) = any (v_kinds)) x
  ),
  loc_now as materialized (
    select sb.item_id, sb.location_id, sum(sb.qty_units) as units
    from ph.stock_balances sb where sb.item_id in (select picked.item_id from picked)
    group by sb.item_id, sb.location_id
  ),
  chain as materialized (
    select c.*, p.now_units - (sum(c.qty_units) over (partition by c.item_id order by c.at desc, c.id desc
                                                      rows between unbounded preceding and current row) - c.qty_units) as balance,
           coalesce(ln.units, 0) - (sum(c.qty_units) over (partition by c.item_id, c.location_id order by c.at desc, c.id desc
                                                          rows between unbounded preceding and current row) - c.qty_units) as loc_balance
    from picked p
    cross join lateral (select s.id, s.at, s.business_day, s.item_id, s.batch_id, s.location_id, s.qty_units, s.doc_type, s.doc_id, s.by_user
                        from ph.stock_moves s where s.item_id = p.item_id and s.at >= r.t_from) c
    left join loc_now ln on ln.item_id = c.item_id and ln.location_id = c.location_id
  ),
  m as (
    select c.*, ph.move_kind(c.doc_type, a.reason, a.legacy_no) as kind, ph.move_op(c.doc_type, a.reason, a.legacy_no, c.qty_units) as op
    from chain c left join ph.stock_adjustments a on c.doc_type = 'adjust' and a.id = c.doc_id
    where c.business_day between r.d_from - 1 and r.d_to + 1 and c.at < r.t_to
      and ph.move_kind(c.doc_type, a.reason, a.legacy_no) = any (v_kinds)
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'packs', trunc(m.qty_units / i.pack_parts), 'units', m.qty_units - trunc(m.qty_units / i.pack_parts) * i.pack_parts,
           'price', pr.price,
           'total', round(m.qty_units / i.pack_parts * coalesce(pr.price, 0), 2), 'expiry', b.expiry,
           'op', m.op,
           'balance_packs', trunc(m.balance / i.pack_parts),
           'balance_units', m.balance - trunc(m.balance / i.pack_parts) * i.pack_parts,
           'store_packs', trunc(m.loc_balance / i.pack_parts),
           'store_units', m.loc_balance - trunc(m.loc_balance / i.pack_parts) * i.pack_parts,
           'party', case when m.doc_type = 'sale' then (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'sale_return' then (select c.name from ph.sale_returns s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase' then (select u.name from ph.purchase_invoices s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase_return' then (select u.name from ph.purchase_returns s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'exchange' then (select e.name from ph.exchange_docs d join ph.exchanges e on e.id = d.exchange_id where d.id = m.doc_id)
                    end,
           'seller', st.name,
           'store', lo.name) order by m.at desc, m.id desc), '[]'::jsonb))
  into v_res
  from m
  join ph.items i on i.id = m.item_id
  join ph.locations lo on lo.id = m.location_id
  left join ph.batches b on b.id = m.batch_id
  -- سعر الصنف وقت الحركة: آخر تغيير سعر قبلها، وإلا سعر الدفعة ثم سعر الصنف
  cross join lateral (select coalesce((select pc.new_price from ph.price_changes pc
                                       where pc.item_id = m.item_id and pc.changed_at <= m.at and pc.new_price is not null
                                       order by pc.changed_at desc, pc.id desc limit 1),
                                      b.public_price, i.public_price) as price) pr
  left join ph.staff st on st.user_id = m.by_user;
  return v_res;
end $$;

-- سجل تغيير الأسعار من كارت الصنف في فارما فلاي: كل صف بيكتب سعر البيع وقتها (SalesPrice)، فالتغيير = صف سعره غير اللي قبله.
-- بتشتغل في تحديث الدفتر بعد ph.import_history وpf_raw لسه موجودة. مرة واحدة: لو السجل المنقول موجود مابتكررش.
create function ph.import_price_history() returns jsonb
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
        where k."SalesPrice" > 0 and k."ztime" is not null
          and exists (select 1 from ph.items i where i.id = k."ItemID")) x
  where x.prev is distinct from x.price;
  get diagnostics v_n = row_count;
  return jsonb_build_object('changes', v_n);
end $$;
comment on function ph.import_price_history() is 'سجل تغيير الأسعار من كارت الصنف في فارما فلاي (لـ «سعر البيع» وقت الحركة في التقارير)';
revoke all on function ph.import_price_history() from public, anon, authenticated;
