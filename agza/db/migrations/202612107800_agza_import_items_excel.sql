-- 202612107800_agza_import_items_excel — أجزا (2026-12-10): «ادخال اصناف من ملف اكسل» (ادوات ادارية للصيانة) زي فارما فلاي.
--   الشاشة بتقرا الملف (xlsx / xls / csv) وبتعرف الأعمدة من أسمائها، وبتبعت السطور هنا:
--   p = {dry, rows: [{name, name_ar, price, barcode, code, parts, company}]}.
--   dry = true: نفس الشغل بالظبط وبعدين بيرجع في كل حاجة (المعاينة: هيتضاف كام، موجود كام، فيه مشكلة كام).
--   الصنف الموجود (نفس الباركود، أو نفس الاسم ونفس سعر البيع زي سؤال «مسجل بالبرنامج من قبل بنفس الاسم والسعر») مابيتكررش،
--   والشركة اللي مش موجودة بتتعمل. الأرصدة مش من هنا: بتتدخل من «جرد المخزون». للمالك بس.
-- الرجوع: drop function ph.import_items(jsonb); delete from ph.menu_rpcs where path = 'rpc/import_items'.

create function ph.import_items(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dry    boolean := coalesce((p ->> 'dry')::boolean, true);
  r        jsonb;
  n        integer := 0;
  v_name   text; v_ar text; v_bar text; v_comp text; v_key text; v_reason text;
  v_price  numeric; v_parts numeric; v_code numeric;
  v_mid    integer; v_id bigint; v_hit bigint; v_at integer;
  v_new    bigint[] := '{}';
  v_new_n  integer[] := '{}';
  v_added  integer := 0; v_exist integer := 0; v_bad integer := 0;
  v_rows   jsonb := '[]'::jsonb; v_probs jsonb := '[]'::jsonb; v_row jsonb;
begin
  perform ph.require_role(array['owner']);
  if jsonb_typeof(p -> 'rows') is distinct from 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'مفيش أصناف في الملف'; end if;
  if jsonb_array_length(p -> 'rows') > 20000 then raise exception 'الملف فيه أكتر من 20,000 سطر: قسمه على أكتر من ملف'; end if;
  -- الأسماء والأسعار الموجودة في جدول مؤقت بفهرس (البحث سطر سطر على ph.items كان هيبقى بطيء في الملفات الكبيرة)
  create temp table if not exists ph_import_keys (k text, id bigint) on commit drop;   -- في pg_temp
  truncate pg_temp.ph_import_keys;
  insert into pg_temp.ph_import_keys select lower(btrim(i.name_en)) || '|' || coalesce(i.public_price::text, ''), i.id from ph.items i;
  create index if not exists ph_import_keys_k on pg_temp.ph_import_keys (k);
  analyze pg_temp.ph_import_keys;

  begin
    for r in select x from jsonb_array_elements(p -> 'rows') x loop
      n := n + 1; v_reason := null; v_id := null; v_hit := null;
      v_name := nullif(btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g')), '');
      v_ar   := nullif(btrim(regexp_replace(coalesce(r ->> 'name_ar', ''), '\s+', ' ', 'g')), '');
      v_bar  := nullif(regexp_replace(coalesce(r ->> 'barcode', ''), '\s', '', 'g'), '');
      v_comp := nullif(btrim(regexp_replace(coalesce(r ->> 'company', ''), '\s+', ' ', 'g')), '');
      begin
        v_price := round(nullif(btrim(coalesce(r ->> 'price', '')), '')::numeric, 2);
        v_parts := coalesce(nullif(btrim(coalesce(r ->> 'parts', '')), '')::numeric, 1);
        v_code  := nullif(btrim(coalesce(r ->> 'code', '')), '')::numeric;
      exception when others then v_reason := 'رقم مش مظبوط في السعر أو الأجزاء أو الكود';
      end;
      v_reason := coalesce(v_reason, case
        when v_name is null or char_length(v_name) < 2 then 'اسم الصنف ناقص'
        when char_length(v_name) > 250 then 'اسم الصنف أطول من 250 حرف'
        when v_ar is not null and char_length(v_ar) > 250 then 'الاسم العربي أطول من 250 حرف'
        when v_price is not null and v_price <= 0 then 'سعر البيع لازم يبقى أكبر من صفر'
        when v_price >= 10000000000 then 'سعر البيع كبير قوي'
        when v_parts <> trunc(v_parts) or v_parts < 1 or v_parts > 10000 then 'عدد الأجزاء رقم صحيح من 1 لـ 10000'
        when v_code is not null and (v_code <> trunc(v_code) or v_code < 1 or v_code > 999999999) then 'كود الصنف رقم صحيح من 1 لـ 999999999'
        when v_bar is not null and v_bar !~ '^[0-9A-Za-z-]{4,40}$' then 'الباركود مش مظبوط (حروف وأرقام من 4 لـ 40)'
      end);
      if v_reason is null then
        -- موجود؟ نفس الباركود، أو نفس الاسم ونفس السعر
        if v_bar is not null then select b.item_id into v_hit from ph.item_barcodes b where b.barcode = v_bar; end if;
        v_key := lower(v_name) || '|' || coalesce(v_price::text, '');
        if v_hit is null then select k.id into v_hit from pg_temp.ph_import_keys k where k.k = v_key limit 1; end if;
        if v_hit is not null then
          v_at := array_position(v_new, v_hit);
          v_exist := v_exist + 1;
          v_row := case when v_at is null then jsonb_build_object('n', n, 'status', 'exists', 'id', v_hit, 'note', 'موجود (كود ' || v_hit || ')')
                        else jsonb_build_object('n', n, 'status', 'exists', 'id', v_hit, 'note', 'مكرر في الملف', 'dup_of', v_new_n[v_at]) end;
        elsif v_code is not null and exists (select 1 from ph.items i where i.id = v_code::bigint) then
          v_reason := 'الكود ' || v_code::bigint || ' لصنف تاني';
        else
          begin
            v_mid := null;
            if v_comp is not null and char_length(v_comp) between 2 and 120 then
              select m.id into v_mid from ph.manufacturers m where lower(m.name) = lower(v_comp) limit 1;
              if v_mid is null then insert into ph.manufacturers (name) values (v_comp) returning id into v_mid; end if;
            end if;
            if v_code is null then
              insert into ph.items (name_en, name_ar, public_price, pack_parts, manufacturer_id)
              values (v_name, v_ar, v_price, v_parts::integer, v_mid) returning id into v_id;
            else
              insert into ph.items (id, name_en, name_ar, public_price, pack_parts, manufacturer_id)
              values (v_code::bigint, v_name, v_ar, v_price, v_parts::integer, v_mid) returning id into v_id;
            end if;
            if v_bar is not null then insert into ph.item_barcodes (barcode, item_id) values (v_bar, v_id); end if;
            insert into pg_temp.ph_import_keys values (v_key, v_id);
            v_new := v_new || v_id; v_new_n := v_new_n || n;
            v_added := v_added + 1;
            v_row := jsonb_build_object('n', n, 'status', 'new', 'id', v_id);
          exception when others then
            v_reason := 'مااتضافش: ' || sqlerrm;
          end;
        end if;
      end if;
      if v_reason is not null then
        v_bad := v_bad + 1;
        v_row := jsonb_build_object('n', n, 'status', 'bad', 'note', v_reason);
        if jsonb_array_length(v_probs) < 500 then v_probs := v_probs || v_row; end if;
      end if;
      if n <= 200 then v_rows := v_rows || v_row; end if;
    end loop;
    if v_dry then raise exception 'agza-import-dry-run'; end if;
  exception when raise_exception then
    if sqlerrm <> 'agza-import-dry-run' then raise; end if;
  end;
  return jsonb_build_object('dry', v_dry, 'total', n, 'added', v_added, 'existing', v_exist, 'bad', v_bad, 'rows', v_rows, 'problems', v_probs);
end $$;

comment on function ph.import_items(jsonb) is '«ادخال اصناف من ملف اكسل» زي فارما فلاي: معاينة (dry) وبعدين الإدخال، الموجود مابيتكررش';
revoke all on function ph.import_items(jsonb) from public, anon;
grant execute on function ph.import_items(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/import_items', '{admintools}');
