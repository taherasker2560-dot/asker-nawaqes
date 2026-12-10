-- 202612106200_agza_count_by_expiry — أجزا (2026-12-10): «جدول تعديل الكمية» في «جرد المخزون» زي فارما فلاي (frmCountUpdate):
--   كمية لكل تاريخ صلاحية للصنف في المخزن، و«إضافة تاريخ» («ادخل تاريخ صلاحية مناسب على هيئة …» و«التاريخ المدخل موجود، يجب اختيار تاريخ مختلف»).
--   ph.count_months(item, store): صلاحيات الصنف في المخزن اللي رصيدها مش صفر (الشهر، المجموع، وفيها سالب ولا لأ).
--   ph.save_stock_count: السطر ممكن ييجي معاه "months": [{"month": "YYYY-MM" أو null, "units"}] ومجموعها = «الكمية بعد».
--     الشهر: التشغيلات السالبة بتبقى صفر، والنقص من التشغيلات الموجبة (الأقدم الأول)، والزيادة على آخر تشغيلة للشهر ده
--     (أو تشغيلة الصنف بالشهر ده من مخزن تاني، أو تشغيلة جديدة «من غير فاتورة» بآخر تكلفة معروفة).
--     كده الصنف اللي عليه [X] بيتصلح من الجرد نفسه؛ من غير "months" الحفظ زي الأول ([X] مرفوض).
-- الرجوع: delete from ph.menu_rpcs where path = 'rpc/count_months'; drop function ph.count_months(bigint, integer);
--   وبعدها ph.save_stock_count ترجع زي 202612081400_agza_stock_screens.sql (نفس الصلاحيات: authenticated بس).

create function ph.count_months(p_item bigint, p_store integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('month', x.m, 'units', x.u, 'neg', x.neg) order by x.m nulls first)
    from (select to_char(bt.expiry, 'YYYY-MM') as m, sum(sb.qty_units) as u, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where sb.item_id = p_item and sb.location_id = p_store
          group by 1
          having bool_or(sb.qty_units <> 0)) x), '[]'::jsonb);
end $$;

-- «تعديل الكمية»: {"client_uuid", "rows": [{"item_id", "location_id", "units", "months"?}]} units = «الكمية بعد» بالوحدات.
-- مستند جرد لكل مخزن فيه فرق (CNT-…). من غير months: النقص من الأقرب صلاحية والزيادة على آخر تشغيلة. «آخر جرد» بيتكتب لكل الأصناف اللي اتجردت
create or replace function ph.save_stock_count(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid    uuid := nullif(p ->> 'client_uuid', '')::uuid;
  r         jsonb;
  m         jsonb;
  i         ph.items;
  v_loc     ph.locations;
  v_docs    jsonb := '{}';
  v_seen    text[] := '{}';
  v_key     text;
  v_cid     bigint;
  v_want    numeric;
  v_cur     numeric;
  v_diff    numeric;
  v_left    numeric;
  v_take    numeric;
  v_batch   bigint;
  v_bqty    numeric;
  v_cost    numeric;
  v_month   text;
  v_mu      numeric;
  v_mtot    numeric;
  v_mseen   text[];
  v_pos     numeric;
  v_plan    jsonb;
  v_any     boolean;
  e         record;
  b         record;
  v_n       integer := 0;
  v_changed integer := 0;
  v_nos     jsonb := '[]';
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null and exists (select 1 from ph.stock_counts c where c.client_uuid = v_uuid) then
    return jsonb_build_object('nos', (select jsonb_agg(c.no order by c.id) from ph.stock_counts c where c.client_uuid = v_uuid), 'repeat', true);
  end if;
  if coalesce(jsonb_array_length(p -> 'rows'), 0) = 0 then raise exception 'مفيش أصناف اتجردت'; end if;

  for r in select * from jsonb_array_elements(p -> 'rows') loop
    v_n := v_n + 1;
    select * into i from ph.items x where x.id = (r ->> 'item_id')::bigint;
    if not found then raise exception 'سطر %: الصنف مش موجود', v_n; end if;
    if not i.track_stock then raise exception 'سطر %: «%» مالوش رصيد في المخزن', v_n, i.name_en; end if;
    select * into v_loc from ph.locations x where x.id = (r ->> 'location_id')::smallint;
    if not found then raise exception 'سطر %: المخزن مش موجود', v_n; end if;
    v_key := i.id || ':' || v_loc.id;
    if v_key = any (v_seen) then raise exception 'سطر %: «%» متكرر في نفس المخزن', v_n, i.name_en; end if;
    v_seen := v_seen || v_key;
    v_want := round((r ->> 'units')::numeric, 2);
    if v_want is null or v_want < 0 then raise exception 'سطر %: «%» اكتب الكمية بعد', v_n, i.name_en; end if;

    perform 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id for update;

    -- ---------------------------------------------------------------- «جدول تعديل الكمية»: كمية لكل تاريخ صلاحية
    if jsonb_typeof(r -> 'months') = 'array' and jsonb_array_length(r -> 'months') > 0 then
      v_mtot := 0;
      v_mseen := '{}';
      for m in select * from jsonb_array_elements(r -> 'months') loop
        v_month := nullif(m ->> 'month', '');
        if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then
          raise exception 'سطر %: «%» تاريخ الصلاحية مش مظبوط', v_n, i.name_en;
        end if;
        if coalesce(v_month, '-') = any (v_mseen) then
          raise exception 'سطر %: «%» التاريخ المدخل موجود، يجب اختيار تاريخ مختلف', v_n, i.name_en;
        end if;
        v_mseen := v_mseen || coalesce(v_month, '-');
        v_mu := round((m ->> 'units')::numeric, 2);
        if v_mu is null or v_mu < 0 then raise exception 'سطر %: «%» اكتب الكمية لكل تاريخ', v_n, i.name_en; end if;
        v_mtot := v_mtot + v_mu;
      end loop;
      if v_mtot <> v_want then
        raise exception 'سطر %: «%» مجموع التواريخ (%) غير «الكمية بعد» (%)', v_n, i.name_en, v_mtot, v_want;
      end if;
      if exists (select 1 from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                 where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units <> 0
                   and coalesce(to_char(bt.expiry, 'YYYY-MM'), '-') <> all (v_mseen)) then
        raise exception 'سطر %: «%» صلاحياته في المخزن اتغيرت من ساعة ما اتفتح الجدول: افتح «جدول تعديل الكمية» تاني', v_n, i.name_en;
      end if;
      update ph.items set last_counted = now() where id = i.id;

      -- الخطة: {batch_id: الكمية بعد} للتشغيلات اللي هتتغير
      v_plan := '{}';
      for m in select * from jsonb_array_elements(r -> 'months') loop
        v_month := nullif(m ->> 'month', '');
        v_mu := round((m ->> 'units')::numeric, 2);
        v_pos := 0;
        for b in select sb.batch_id, sum(sb.qty_units) as q from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                 where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
                 group by sb.batch_id loop
          if b.q < 0 then v_plan := v_plan || jsonb_build_object(b.batch_id::text, 0);
          elsif b.q > 0 then v_pos := v_pos + b.q;
          end if;
        end loop;
        v_diff := v_mu - v_pos;
        if v_diff < 0 then
          v_left := -v_diff;
          for b in select sb.batch_id, sum(sb.qty_units) as q from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
                   where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
                   group by sb.batch_id having sum(sb.qty_units) > 0 order by sb.batch_id loop
            exit when v_left <= 0;
            v_take := least(v_left, b.q);
            v_plan := v_plan || jsonb_build_object(b.batch_id::text, b.q - v_take);
            v_left := v_left - v_take;
          end loop;
        elsif v_diff > 0 then
          -- آخر تشغيلة للشهر ده في المخزن، أو تشغيلة الصنف بالشهر ده، أو تشغيلة جديدة «من غير فاتورة» بآخر تكلفة معروفة
          select sb.batch_id, greatest(sum(sb.qty_units), 0) into v_batch, v_bqty
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where sb.item_id = i.id and sb.location_id = v_loc.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month
          group by sb.batch_id order by (sum(sb.qty_units) > 0) desc, sb.batch_id desc limit 1;
          if not found then
            v_bqty := 0;
            select bt.id into v_batch from ph.batches bt
            where bt.item_id = i.id and to_char(bt.expiry, 'YYYY-MM') is not distinct from v_month order by bt.id desc limit 1;
            if not found then
              select bt.unit_cost into v_cost from ph.batches bt where bt.item_id = i.id and bt.unit_cost is not null order by bt.id desc limit 1;
              insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
              values (i.id, case when v_month is null then null else (v_month || '-28')::date end, i.public_price, v_cost, 'unbatched')
              returning id into v_batch;
            end if;
          end if;
          v_plan := v_plan || jsonb_build_object(v_batch::text, v_bqty + v_diff);
        end if;
      end loop;

      -- السطور: التشغيلات اللي كميتها الجديدة غير رصيدها بس
      v_any := false;
      for e in select x.key::bigint as batch_id, x.value::numeric as units from jsonb_each_text(v_plan) x order by 1 loop
        select coalesce(sum(sb.qty_units), 0) into v_bqty from ph.stock_balances sb where sb.batch_id = e.batch_id and sb.location_id = v_loc.id;
        continue when v_bqty = e.units;
        if not v_any then
          v_any := true;
          v_changed := v_changed + 1;
          v_cid := (v_docs ->> v_loc.id::text)::bigint;
          if v_cid is null then
            insert into ph.stock_counts (location_id, scope, client_uuid)
            values (v_loc.id, left(coalesce(nullif(btrim(p ->> 'scope'), ''), 'جرد المخزون'), 120), v_uuid) returning id into v_cid;
            v_docs := v_docs || jsonb_build_object(v_loc.id::text, v_cid);
          end if;
        end if;
        insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, e.batch_id, e.units);
      end loop;
      continue;
    end if;

    -- ---------------------------------------------------------------- رقم واحد للمخزن
    if exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units < 0) then
      raise exception 'سطر %: «%» عليه تاريخ صلاحية رصيده سالب: عدّله من «جدول تعديل الكمية» (F2) أو «تعديل المخزون» (Ctrl+B)', v_n, i.name_en;
    end if;
    select coalesce(sum(sb.qty_units), 0) into v_cur from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = v_loc.id;
    update ph.items set last_counted = now() where id = i.id;
    v_diff := v_want - v_cur;
    continue when v_diff = 0;
    v_changed := v_changed + 1;

    v_cid := (v_docs ->> v_loc.id::text)::bigint;
    if v_cid is null then
      insert into ph.stock_counts (location_id, scope, client_uuid)
      values (v_loc.id, left(coalesce(nullif(btrim(p ->> 'scope'), ''), 'جرد المخزون'), 120), v_uuid) returning id into v_cid;
      v_docs := v_docs || jsonb_build_object(v_loc.id::text, v_cid);
    end if;

    if v_diff < 0 then
      v_left := -v_diff;
      for b in select sb.batch_id, sb.qty_units from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
               where sb.item_id = i.id and sb.location_id = v_loc.id and sb.qty_units > 0
               order by bt.expiry nulls last, bt.id loop
        exit when v_left <= 0;
        v_take := least(v_left, b.qty_units);
        insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, b.batch_id, b.qty_units - v_take);
        v_left := v_left - v_take;
      end loop;
    else
      -- آخر تشغيلة للصنف في المخزن، أو آخر تشغيلة ليه، أو تشغيلة «من غير فاتورة» بآخر تكلفة معروفة
      select sb.batch_id, sb.qty_units into v_batch, v_bqty from ph.stock_balances sb
      where sb.item_id = i.id and sb.location_id = v_loc.id order by sb.batch_id desc limit 1;
      if not found then
        v_bqty := 0;
        select bt.id into v_batch from ph.batches bt where bt.item_id = i.id order by bt.id desc limit 1;
        if not found then
          insert into ph.batches (item_id, public_price, source) values (i.id, i.public_price, 'unbatched') returning id into v_batch;
        end if;
      end if;
      insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units) values (v_cid, i.id, v_batch, v_bqty + v_diff);
    end if;
  end loop;

  for v_cid in select (e2.value)::bigint from jsonb_each_text(v_docs) e2 order by 1 loop
    v_nos := v_nos || to_jsonb(ph.post_stock_count(v_cid));
  end loop;
  return jsonb_build_object('nos', v_nos, 'counted', v_n, 'changed', v_changed, 'repeat', false);
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/count_months', '{stockcount}');

revoke all on function ph.count_months(bigint, integer) from public, anon;
grant execute on function ph.count_months(bigint, integer) to authenticated;
revoke all on function ph.save_stock_count(jsonb) from public, anon;
grant execute on function ph.save_stock_count(jsonb) to authenticated;
