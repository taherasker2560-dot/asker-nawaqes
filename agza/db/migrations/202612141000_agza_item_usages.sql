-- 202612141000_agza_item_usages
-- المطلوب: «استخدام الأدوية» من فاتورة البيع (Ctrl+L، طلب المالك 2026-12-14): الصيدلي بيكتب استخدام كل صنف في الفاتورة وبيطبعه على
--   طابعة الباركود، والجملة اللي اتطبعت بتتحفظ للصنف ده، وتطلع اقتراح له بعد كده (الأكتر استخدامًا الأول). الجمل جمله هو كاملة
--   (قاعدته 2026-11-28: «انا بكتب الاستخدام جاهز بالفعل بايدى كامل»)، مفيش جمل جاهزة ولا تركيب أجزاء.
--   مفيش ربط بـ ph.items (الكود = كود فارما فلاي، ثابت): التحديث الليلي بيبني الدفتر من جديد وبينقل الجدول ده مع اليوزرات قبل الأصناف.
-- الرجوع: drop function ph.usage_list(bigint[]), ph.usage_save(jsonb), ph.usage_drop(bigint, text); drop table ph.item_usages;

create table ph.item_usages (
  item_id    bigint not null,
  body       text not null check (char_length(body) between 1 and 160 and body = btrim(body)),
  uses       integer not null default 1 check (uses >= 1),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  created_by uuid,
  primary key (item_id, body)
);
alter table ph.item_usages enable row level security;
revoke all on ph.item_usages from public, anon, authenticated;

-- الجملة زي ما هتتحفظ وتتقارن: من غير مسافات زيادة، ولحد 160 حرف
create function ph.usage_text(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), 160), '')
$$;

-- الاقتراحات لأصناف الفاتورة: {"<كود الصنف>": [{"text", "uses"}]}، لحد 8 لكل صنف، الأكتر استخدامًا وبعدها الأحدث
create function ph.usage_list(p_items bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return coalesce((
    select jsonb_object_agg(g.item_id::text, g.list)
    from (select r.item_id, jsonb_agg(jsonb_build_object('text', r.body, 'uses', r.uses) order by r.rn) as list
          from (select u.item_id, u.body, u.uses,
                       row_number() over (partition by u.item_id order by u.uses desc, u.last_at desc, u.body) as rn
                from ph.item_usages u where u.item_id = any (coalesce(p_items, '{}'))) r
          where r.rn <= 8
          group by r.item_id) g), '{}'::jsonb);
end $$;

-- اللي اتطبع: {"lines": [{"item_id": 5, "text": "قرص مرة يوميا"}]}. الجملة الموجودة للصنف بيزيد عدّها، والجديدة بتتضاف.
-- الصنف اللي مش في الدفتر والجملة الفاضية بيتعدّوا. نفس الجملة لنفس الصنف مرتين في نفس النداء = مرة واحدة
create function ph.usage_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l jsonb;
  v_item bigint;
  v_text text;
  v_seen text[] := '{}';
  v_n integer := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  for l in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_item := case when l ->> 'item_id' ~ '^[0-9]{1,18}$' then (l ->> 'item_id')::bigint end;
    v_text := ph.usage_text(l ->> 'text');
    continue when v_item is null or v_text is null or not exists (select 1 from ph.items i where i.id = v_item);
    continue when (v_item || '|' || v_text) = any (v_seen);
    v_seen := v_seen || (v_item || '|' || v_text);
    insert into ph.item_usages as u (item_id, body, created_by) values (v_item, v_text, auth.uid())
    on conflict (item_id, body) do update set uses = u.uses + 1, last_at = now();
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('saved', v_n);
end $$;

-- Delete على اقتراح غلط: الجملة دي ماتطلعش للصنف ده تاني (المالك والمدير والصيدلي)
create function ph.usage_drop(p_item bigint, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  delete from ph.item_usages where item_id = p_item and body = ph.usage_text(p_text);
  get diagnostics v_n = row_count;
  return jsonb_build_object('removed', v_n);
end $$;

revoke all on function ph.usage_text(text), ph.usage_list(bigint[]), ph.usage_save(jsonb), ph.usage_drop(bigint, text) from public, anon;
grant execute on function ph.usage_list(bigint[]), ph.usage_save(jsonb), ph.usage_drop(bigint, text) to authenticated;
