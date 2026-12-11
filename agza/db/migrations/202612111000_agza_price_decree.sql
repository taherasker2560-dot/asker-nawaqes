-- 202612111000_agza_price_decree — أجزا (2026-12-11): «تعديل سعر بيع الاصناف حسب القرار» (أدوات) زي فارما فلاي
--   (PriceChangeForm2016، «تعديل سعر بيع الاصنافة حسب قرار مايو 2016»). عندهم زرارين:
--   * «تغيير اسعار الاصناف اللتي يقل سعرها او يساوى 30 جنيه بنسبة 20 في المية او 2 جنيه حسب القرار من غير اعتبار لسعر الشريط»
--   * «تحديث الاسعار بنائا على التعليمات الجديدة والمنشورة على موقع الوزارة» (ملف 921 / 949_Pricing_Full_List)،
--     و«الاصناف الموجودة فى المنشور ولم يستطيع فارمافلاي ايجاد مثيل لها فى البيانات المسجلة».
--   عندنا الاتنين، بس القرار بأرقامه (حد السعر، النسبة، أقل زيادة، التقريب، التصنيف الرئيسى) والقيم الافتراضية بتاعة مايو 2016؛
--   والزيادة = النسبة أو أقل زيادة، الأكبر فيهم (غالبًا ده معنى «20 في المية او 2 جنيه»). ولمستنا:
--   * معاينة قبل أي تغيير (الصنف، السعر القديم والجديد، الرصيد)، والتنفيذ بالسطور اللي فضلت متعلّمة بس.
--   * المنشور: الباركود الأول، وبعدين الاسم بالظبط (من غير مسافات وعلامات)، ولو الاسم لأكتر من صنف السعر القديم بيفرّق.
--     اللي مالقاش مثيل بيطلع بأقرب اسم كاقتراح، ومابيتعدلش غير لو علّمت عليه.
--   * كل تعديل «عملية» ليها رقم (ph.price_runs) وسطورها في سجل الأسعار (ph.price_changes.run_id)، و«رجوع» بيرجّع الأسعار القديمة
--     للأصناف اللي سعرها لسه زي ما العملية سابته.
--   المالك والمشرف.
-- الرجوع: drop function ph.price_decree_preview(jsonb), ph.price_list_match(jsonb), ph.price_apply(jsonb), ph.price_runs(), ph.price_run_undo(jsonb);
--   الدالة ph.log_price_change ترجع زي 02-catalog.sql؛ alter table ph.price_changes drop column run_id; drop table ph.price_runs;
--   ورجّع قيد source؛ delete from ph.menu_rpcs where keys = '{pricedecree}'.

create table ph.price_runs (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('decree', 'list', 'undo')),
  note      text check (char_length(note) <= 300),
  items     integer not null default 0,
  at        timestamptz not null default now(),
  by_user   uuid default auth.uid(),
  undone_by bigint references ph.price_runs (id)
);
alter table ph.price_runs enable row level security;
revoke all on ph.price_runs from anon, authenticated;

alter table ph.price_changes add column run_id bigint references ph.price_runs (id);
create index price_changes_run on ph.price_changes (run_id) where run_id is not null;
alter table ph.price_changes drop constraint price_changes_source_check;
alter table ph.price_changes add constraint price_changes_source_check check (source in ('manual', 'purchase', 'import', 'decree', 'list', 'undo'));

create or replace function ph.log_price_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.public_price is distinct from old.public_price then
    insert into ph.price_changes (item_id, old_price, new_price, source, run_id)
    values (new.id, old.public_price, new.public_price,
            coalesce(nullif(current_setting('ph.price_source', true), ''), 'manual'),
            nullif(current_setting('ph.price_run', true), '')::bigint);
  end if;
  new.updated_at := now();
  return new;
end $$;

-- التقريب: 0 = من غير، وإلا لأقرب خطوة لفوق (0.25، 0.5، 1)
create function ph.price_round(v numeric, step numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when coalesce(step, 0) <= 0 then round(v, 2) else round(ceil(round(v, 4) / step) * step, 2) end
$$;
revoke all on function ph.price_round(numeric, numeric) from public, anon, authenticated;

-- معاينة القرار: p {limit 30, pct 20, min_inc 2, round 0, main_category_id, stock_only}
create function ph.price_decree_preview(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit numeric; v_pct numeric; v_min numeric; v_round numeric; v_main smallint; v_stock boolean;
  v_rows jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  begin
    v_limit := coalesce(nullif(p ->> 'limit', '')::numeric, 30);
    v_pct   := coalesce(nullif(p ->> 'pct', '')::numeric, 20);
    v_min   := coalesce(nullif(p ->> 'min_inc', '')::numeric, 2);
    v_round := coalesce(nullif(p ->> 'round', '')::numeric, 0);
    v_main  := nullif(p ->> 'main_category_id', '')::smallint;
    v_stock := coalesce((p ->> 'stock_only')::boolean, false);
  exception when others then raise exception 'الأرقام مش مظبوطة';
  end;
  if v_limit <= 0 or v_limit > 100000 then raise exception 'حد السعر من أكبر من صفر لـ 100,000'; end if;
  if v_pct < 0 or v_pct > 500 then raise exception 'النسبة من 0 لـ 500%%'; end if;
  if v_min < 0 or v_min > 10000 then raise exception 'أقل زيادة من 0 لـ 10,000'; end if;
  if v_pct = 0 and v_min = 0 then raise exception 'اكتب النسبة أو أقل زيادة'; end if;
  if v_round not in (0, 0.05, 0.1, 0.25, 0.5, 1) then raise exception 'التقريب مش من الاختيارات'; end if;
  with s as (
    select sb.item_id, sum(sb.qty_units) as units
    from ph.stock_balances sb join ph.locations l on l.id = sb.location_id
    where l.counts_as_stock and l.kind <> 'damaged' group by 1
  ),
  c as (
    select i.id, i.name_en, i.public_price as old, i.pack_parts, coalesce(s.units, 0) as units,
           ph.price_round(i.public_price + greatest(i.public_price * v_pct / 100, v_min), v_round) as new
    from ph.items i left join s on s.item_id = i.id
    where i.active and i.track_stock and not i.pass_through and not i.variable_price
      and i.public_price is not null and i.public_price <= v_limit
      and (v_main is null or i.main_category_id = v_main)
      and (not v_stock or coalesce(s.units, 0) > 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name_en, 'old', c.old, 'new', c.new,
           'stock', round(c.units / c.pack_parts, 2)) order by c.name_en, c.id), '[]'::jsonb)
  into v_rows from c where c.new <> c.old;
  return jsonb_build_object('limit', v_limit, 'pct', v_pct, 'min_inc', v_min, 'round', v_round, 'rows', v_rows);
end $$;

-- مطابقة المنشور: p {rows: [{name, price, old_price, barcode}]} → سطر لكل سطر في الملف بالترتيب
--   status: change (اتلاقى وسعره هيتغير) / same (اتلاقى وسعره زي ما هو) / guess (مالقاش، وده أقرب اسم) / none / bad
create function ph.price_list_match(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb; n integer := 0;
  v_name text; v_key text; v_bar text; v_price numeric; v_old numeric; v_hit bigint; v_bad text;
  v_out jsonb := '[]'::jsonb; v_row jsonb; c record;
  k_change integer := 0; k_same integer := 0; k_guess integer := 0; k_none integer := 0; k_bad integer := 0;
begin
  perform ph.require_role(array['owner', 'manager']);
  if jsonb_typeof(p -> 'rows') is distinct from 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'مفيش أصناف في الملف'; end if;
  if jsonb_array_length(p -> 'rows') > 30000 then raise exception 'الملف فيه أكتر من 30,000 سطر: قسمه على أكتر من ملف'; end if;
  for r in select x from jsonb_array_elements(p -> 'rows') x loop
    n := n + 1; v_hit := null; v_bad := null; v_old := null; v_price := null;
    v_name := nullif(btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g')), '');
    v_key  := lower(regexp_replace(coalesce(v_name, ''), '[^[:alnum:]]+', '', 'g'));
    v_bar  := nullif(regexp_replace(coalesce(r ->> 'barcode', ''), '\s', '', 'g'), '');
    begin
      v_price := round(nullif(btrim(coalesce(r ->> 'price', '')), '')::numeric, 2);
      v_old   := round(nullif(btrim(coalesce(r ->> 'old_price', '')), '')::numeric, 2);
    exception when others then v_bad := 'السعر مش رقم';
    end;
    v_bad := coalesce(v_bad, case when v_name is null and v_bar is null then 'مفيش اسم ولا باركود'
                                  when v_price is null then 'مفيش سعر جديد'
                                  when v_price <= 0 or v_price >= 10000000000 then 'السعر الجديد مش مظبوط' end);
    if v_bad is not null then
      k_bad := k_bad + 1;
      v_row := jsonb_build_object('n', n, 'status', 'bad', 'note', v_bad);
    else
      if v_bar is not null then select b.item_id into v_hit from ph.item_barcodes b join ph.items i on i.id = b.item_id where b.barcode = v_bar and i.active; end if;
      if v_hit is null and v_key <> '' then
        select i.id into v_hit from ph.items i
        where i.active and lower(regexp_replace(i.name_en, '[^[:alnum:]]+', '', 'g')) = v_key
        order by (v_old is not null and i.public_price = v_old) desc, (i.public_price = v_price) desc, i.id
        limit 1;
      end if;
      if v_hit is not null then
        select i.id, i.name_en, i.public_price into c from ph.items i where i.id = v_hit;
        if c.public_price is not distinct from v_price then
          k_same := k_same + 1;
          v_row := jsonb_build_object('n', n, 'status', 'same', 'id', c.id, 'item', c.name_en, 'old', c.public_price, 'new', v_price);
        else
          k_change := k_change + 1;
          v_row := jsonb_build_object('n', n, 'status', 'change', 'id', c.id, 'item', c.name_en, 'old', c.public_price, 'new', v_price);
        end if;
      else
        select i.id, i.name_en, i.public_price, extensions.similarity(i.name_en, v_name) as sim into c
        from ph.items i
        where v_name is not null and i.active and i.name_en operator(extensions.%) v_name
        order by extensions.similarity(i.name_en, v_name) desc, i.id limit 1;
        if found and c.sim >= 0.5 then
          k_guess := k_guess + 1;
          v_row := jsonb_build_object('n', n, 'status', 'guess', 'id', c.id, 'item', c.name_en, 'old', c.public_price, 'new', v_price, 'sim', round(c.sim::numeric, 2));
        else
          k_none := k_none + 1;
          v_row := jsonb_build_object('n', n, 'status', 'none');
        end if;
      end if;
    end if;
    v_out := v_out || v_row;
  end loop;
  return jsonb_build_object('total', n, 'change', k_change, 'same', k_same, 'guess', k_guess, 'none', k_none, 'bad', k_bad, 'rows', v_out);
end $$;

-- التنفيذ: p {kind: decree | list, note, rows: [{id, price}]} → عملية واحدة؛ الصنف اللي سعره زي الجديد بيتساب
create function ph.price_apply(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := p ->> 'kind';
  v_run bigint; v_n integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_kind is null or v_kind not in ('decree', 'list') then raise exception 'نوع التعديل مش معروف'; end if;
  if jsonb_typeof(p -> 'rows') is distinct from 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'مفيش أصناف متعلّمة'; end if;
  if jsonb_array_length(p -> 'rows') > 30000 then raise exception 'أكتر من 30,000 صنف في مرة واحدة'; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'rows') x
             where jsonb_typeof(x -> 'price') <> 'number' or (x ->> 'price')::numeric <= 0 or (x ->> 'price')::numeric >= 10000000000
                or jsonb_typeof(x -> 'id') <> 'number') then
    raise exception 'فيه سعر مش مظبوط في السطور';
  end if;
  if (select count(*) from jsonb_array_elements(p -> 'rows') x) <> (select count(distinct x ->> 'id') from jsonb_array_elements(p -> 'rows') x) then
    raise exception 'فيه صنف متكرر في السطور';
  end if;
  insert into ph.price_runs (kind, note) values (v_kind, nullif(btrim(left(coalesce(p ->> 'note', ''), 300)), '')) returning id into v_run;
  perform set_config('ph.price_source', v_kind, true);
  perform set_config('ph.price_run', v_run::text, true);
  update ph.items i set public_price = round((x ->> 'price')::numeric, 2)
  from jsonb_array_elements(p -> 'rows') x
  where i.id = (x ->> 'id')::bigint and i.public_price is distinct from round((x ->> 'price')::numeric, 2);
  get diagnostics v_n = row_count;
  perform set_config('ph.price_source', '', true);
  perform set_config('ph.price_run', '', true);
  if v_n = 0 then raise exception 'مفيش صنف سعره اتغير: الأسعار زي ما هي'; end if;
  update ph.price_runs set items = v_n where id = v_run;
  return jsonb_build_object('run', v_run, 'n', v_n);
end $$;

-- العمليات (الأحدث فوق)
create function ph.price_runs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager']) then coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'kind', r.kind, 'note', r.note, 'items', r.items, 'at', r.at,
           'by', (select s.name from ph.staff s where s.user_id = r.by_user limit 1),
           'undone', r.undone_by is not null, 'undo_of', (select u.id from ph.price_runs u where u.undone_by = r.id))
         order by r.id desc), '[]'::jsonb) else '[]'::jsonb end
  from (select * from ph.price_runs order by id desc limit 50) r
$$;

-- «رجوع»: الأصناف اللي سعرها لسه زي ما العملية سابته بترجع لسعرها القديم
create function ph.price_run_undo(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_run ph.price_runs;
  v_new bigint; v_n integer; v_total integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  begin v_id := (p ->> 'id')::bigint; exception when others then v_id := null; end;
  select * into v_run from ph.price_runs where id = v_id for update;
  if not found then raise exception 'العملية مش موجودة'; end if;
  if v_run.kind = 'undo' then raise exception 'دي عملية رجوع: مفيش رجوع عن الرجوع'; end if;
  if v_run.undone_by is not null then raise exception 'العملية دي اترجع فيها قبل كده'; end if;
  select count(*) into v_total from ph.price_changes where run_id = v_id;
  insert into ph.price_runs (kind, note) values ('undo', 'رجوع عن العملية ' || v_id) returning id into v_new;
  perform set_config('ph.price_source', 'undo', true);
  perform set_config('ph.price_run', v_new::text, true);
  update ph.items i set public_price = pc.old_price
  from ph.price_changes pc
  where pc.run_id = v_id and pc.item_id = i.id and pc.old_price is not null and i.public_price = pc.new_price;
  get diagnostics v_n = row_count;
  perform set_config('ph.price_source', '', true);
  perform set_config('ph.price_run', '', true);
  update ph.price_runs set items = v_n where id = v_new;
  update ph.price_runs set undone_by = v_new where id = v_id;
  return jsonb_build_object('run', v_new, 'n', v_n, 'skipped', v_total - v_n);
end $$;

revoke all on function ph.price_decree_preview(jsonb), ph.price_list_match(jsonb), ph.price_apply(jsonb), ph.price_runs(), ph.price_run_undo(jsonb) from public, anon;
grant execute on function ph.price_decree_preview(jsonb), ph.price_list_match(jsonb), ph.price_apply(jsonb), ph.price_runs(), ph.price_run_undo(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/price_decree_preview', '{pricedecree}'), ('rpc/price_list_match', '{pricedecree}'), ('rpc/price_apply', '{pricedecree}'),
  ('rpc/price_runs', '{pricedecree}'), ('rpc/price_run_undo', '{pricedecree}');
