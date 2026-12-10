-- 202612107400_agza_item_offers — أجزا (2026-12-10): عروض الصنف من كارته زي فارما فلاي (تاب «أخرى» وشباك «عروض خصم سعر» ItemsPriceDiscount).
--   ph.item_offers(p_item): العروض اللي عليها الصنف (الشغالة واللي لسه هتبدأ، واللي خلصت أو اتوقفت في آخر سنة) بنسبتها ومن / الى
--     والحالة و«المستخدم:» وعدد أصنافها.
--   ph.item_offer_drop(p): «متأكد من حذف هذا العرض؟». فارما فلاي بيقفل سطر الصنف في العرض (DiscountOffersItems.Enabled = 0). هنا:
--     عرض الصنف لوحده = العرض بيقف من دلوقتي (زي «إيقاف العرض»)، وعرض فيه أصناف تانية = الصنف بس بيخرج منه والباقي شغال
--     (زي تعديل أصناف عرض شغال في ph.save_offer). اللي اتباع بالعرض قبل كده يفضل زي ما اتباع (النسبة على سطر البيع).
--     العرض اللي خلص أو اتوقف مايتلمسش.
--   «عروض خصم سعر» نفسه بيستعمل ph.save_offer (عرض بصنف واحد). للمالك والمدير («يجب ان تكون مشرف…» في فارما فلاي).
--   «الماكينة:» لسه: الدفتر مابيسجلش الجهاز.
-- الرجوع: drop function ph.item_offers(bigint), ph.item_offer_drop(jsonb);
--   delete from ph.menu_rpcs where path in ('rpc/item_offers', 'rpc/item_offer_drop').

create function ph.item_offers(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'pct', o.pct,
             'from', to_char(o.starts_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'to', to_char(o.ends_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
             'state', ph.offer_state(o), 'items', (select count(*) from ph.offer_items x where x.offer_id = o.id),
             'user', (select st.name from ph.staff st where st.user_id = o.created_by))
             order by o.starts_at desc, o.id desc)
    from ph.offers o
    where o.id in (select oi.offer_id from ph.offer_items oi where oi.item_id = p_item)
      and ((o.stopped_at is null and o.ends_at >= now()) or o.starts_at > now() - interval '1 year')), '[]'::jsonb);
end $$;
comment on function ph.item_offers(bigint) is 'كارت الصنف تاب «أخرى»: العروض اللي عليها الصنف (زي فارما فلاي DiscountOffersItems)';

-- {"offer_id": 5, "item_id": 600}
create function ph.item_offer_drop(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  o      ph.offers;
  v_n    int;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into o from ph.offers y where y.id = nullif(p ->> 'offer_id', '')::bigint for update;
  if not found then raise exception 'العرض ده مش موجود'; end if;
  if not exists (select 1 from ph.offer_items oi where oi.offer_id = o.id and oi.item_id = v_item) then
    raise exception 'الصنف ده مش في العرض «%»', o.name;
  end if;
  if o.stopped_at is not null then raise exception 'العرض «%» اتوقف قبل كده', o.name; end if;
  if o.ends_at < now() then raise exception 'العرض «%» خلص لوحده', o.name; end if;
  select count(*) into v_n from ph.offer_items oi where oi.offer_id = o.id;
  if v_n = 1 then
    update ph.offers y set stopped_at = now(), stopped_by = auth.uid() where y.id = o.id;
  else
    delete from ph.offer_items oi where oi.offer_id = o.id and oi.item_id = v_item;
    update ph.offers y set updated_at = now() where y.id = o.id;
  end if;
  return jsonb_build_object('id', o.id, 'name', o.name, 'stopped', v_n = 1);
end $$;
comment on function ph.item_offer_drop(jsonb) is '«متأكد من حذف هذا العرض؟» من كارت الصنف: عرضه لوحده بيقف، وعرض فيه أصناف تانية الصنف بس بيخرج منه';

revoke all on function ph.item_offers(bigint), ph.item_offer_drop(jsonb) from public, anon;
grant execute on function ph.item_offers(bigint), ph.item_offer_drop(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/item_offers', '{items}'), ('rpc/item_offer_drop', '{items}');
