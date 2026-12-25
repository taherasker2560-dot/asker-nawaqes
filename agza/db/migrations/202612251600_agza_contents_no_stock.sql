-- 202612251600_agza_contents_no_stock — أجزا (2026-12-25): الصنف اللي له مكونات مالوش رصيد هو نفسه.
-- السبب: تاب «مكونات» كان بيحفظ المكونات وبيسيب الصنف «ليه رصيد»، فبيع صنف بمكونات اتعمل من أجزا كان بينقص رصيد المكونات ورصيد
--   الصنف نفسه كمان (بالسالب)، وتكلفة السطر بتتاخد من الاتنين. الكروت المنقولة من فارما فلاي مظبوطة من الأول.
-- ph.item_contents_set: مع أول مكوّن الصنف «ليس له رصيد»، ولما المكونات تتشال كلها يرجع صنف عادي ليه رصيد.
-- وحارس على الكارت: حفظ كارت كان مفتوح من قبلها مايرجّعوش «ليه رصيد» وهو له مكونات.
-- الرجوع: drop trigger items_contents_stock on ph.items; drop function ph.items_contents_stock(); و ph.item_contents_set من 202612108100.
CREATE OR REPLACE FUNCTION ph.item_contents_set(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id    bigint := nullif(p ->> 'item_id', '')::bigint;
  v_lines jsonb := coalesce(p -> 'lines', '[]'::jsonb);
  v_have  numeric;
  v_low   numeric;
  v_name  text;
  v_had   boolean;
  v_old   jsonb;   -- الكميات قبل الحفظ
  x       record;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_id is null then raise exception 'الصنف ده مش موجود'; end if;
  perform 1 from ph.items i where i.id = v_id for update;
  if not found then raise exception 'الصنف ده مش موجود'; end if;
  if jsonb_typeof(v_lines) <> 'array' then raise exception 'المكونات مش مظبوطة'; end if;
  if jsonb_array_length(v_lines) > 50 then raise exception 'المكونات كتير: 50 مكوّن بالكتير'; end if;
  if jsonb_array_length(v_lines) > 0 then
    select coalesce(sum(s.qty_units), 0), coalesce(min(s.qty_units), 0) into v_have, v_low from ph.v_stock s where s.item_id = v_id;
    if v_have < 0 then
      raise exception 'رصيد الصنف ده بالسالب (%): ظبّطه لحد صفر من «تعديل المخزون»، وبعدها احفظ المكونات', trim_scale(v_have);
    end if;
    if v_have <> 0 then
      raise exception 'الصنف ده عليه رصيد: الصنف اللي له مكونات مالوش رصيد (المكونات هي اللي بتتخصم مع كل عملية بيع)';
    end if;
    -- الإجمالي صفر بس صلاحية بالزيادة وصلاحية بالسالب
    if v_low < 0 then
      raise exception 'رصيد الصنف ده صفر على بعضه، بس عليه صلاحية بالسالب (%): ظبّط صلاحياته كلها لحد صفر من «تعديل المخزون»، وبعدها احفظ المكونات', trim_scale(v_low);
    end if;
    select i.name_en into v_name from ph.item_contents ic join ph.items i on i.id = ic.master_item_id where ic.item_id = v_id limit 1;
    if v_name is not null then raise exception 'الصنف ده مكوّن في «%»، فمايبقاش له مكونات', v_name; end if;
  end if;
  for x in
    select nullif(e ->> 'item_id', '')::bigint as item_id, nullif(e ->> 'qty_units', '')::numeric as q, t.ord
      from jsonb_array_elements(v_lines) with ordinality t (e, ord)
  loop
    select i.name_en into v_name from ph.items i where i.id = x.item_id;
    if not found then raise exception 'المكوّن رقم % مش موجود', x.ord; end if;
    if x.item_id = v_id then raise exception 'الصنف مايبقاش مكوّن لنفسه'; end if;
    if x.q is null or x.q <= 0 or x.q > 100000 then raise exception 'كمية «%» مش مظبوطة', v_name; end if;
    if exists (select 1 from ph.item_contents ic where ic.master_item_id = x.item_id) then
      raise exception '«%» صنف له مكونات، فمايبقاش مكوّن', v_name;
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(v_lines)) <> (select count(distinct e ->> 'item_id') from jsonb_array_elements(v_lines) e) then
    raise exception 'فيه مكوّن متكرر';
  end if;
  v_had := exists (select 1 from ph.item_contents ic where ic.master_item_id = v_id);
  select jsonb_object_agg(ic.item_id, ic.qty_units) into v_old from ph.item_contents ic where ic.master_item_id = v_id;
  delete from ph.item_contents ic where ic.master_item_id = v_id;
  insert into ph.item_contents (master_item_id, item_id, qty_units)
  -- الشاشة بتقرّب الكمية لـ4 كسور: اللي ماتغيّرش بيفضل بكسوره كلها
  select v_id, (e ->> 'item_id')::bigint, case when round((v_old ->> (e ->> 'item_id'))::numeric, 4) = round((e ->> 'qty_units')::numeric, 4)
                                                then (v_old ->> (e ->> 'item_id'))::numeric else round((e ->> 'qty_units')::numeric, 8) end
    from jsonb_array_elements(v_lines) e;
  -- «صنف (ليس له رصيد) وله مكونات»: بيعه بيخصم المكونات بس. والقايمة اللي اتفضّت: الصنف رجع صنف عادي ليه رصيد
  if jsonb_array_length(v_lines) > 0 then
    update ph.items set track_stock = false where id = v_id and track_stock;
  elsif v_had then
    update ph.items set track_stock = true where id = v_id and not track_stock;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', ic.item_id, 'qty_units', ic.qty_units, 'name', i.name_en, 'parts', i.pack_parts) order by ic.item_id)
      from ph.item_contents ic join ph.items i on i.id = ic.item_id
     where ic.master_item_id = v_id), '[]'::jsonb);
end $function$;

create function ph.items_contents_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.track_stock and exists (select 1 from ph.item_contents c where c.master_item_id = new.id) then
    new.track_stock := false;
  end if;
  return new;
end $$;
revoke all on function ph.items_contents_stock() from public, anon, authenticated;
create trigger items_contents_stock before update of track_stock on ph.items for each row when (new.track_stock) execute function ph.items_contents_stock();

-- الكروت الموجودة: له مكونات ومكتوب «ليه رصيد»، ومفيش عليه رصيد. (اللي رصيده اتسحب بالسالب قبل كده بيفضل زي ما هو لحد ما رصيده يتظبط:
-- «تعديل المخزون» لحد صفر، وبعدها حفظ المكونات)
update ph.items i set track_stock = false
where i.track_stock and exists (select 1 from ph.item_contents c where c.master_item_id = i.id)
  and not exists (select 1 from ph.stock_balances b where b.item_id = i.id and b.qty_units <> 0);
