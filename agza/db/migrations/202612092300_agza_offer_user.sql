-- 202612092300_agza_offer_user — أجزا (2026-12-09): «عروض وتخفيضات» بتقول مين عمل العرض («المستخدم:» زي فارما فلاي).
--   ph.offer_list بيرجّع user (اسم الموظف من ph.staff). «الماكينة» لسه: الدفتر مابيسجلش الجهاز.
-- الرجوع: ph.offer_list من 202612090700 تاني.

create or replace function ph.offer_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_old boolean := coalesce((p ->> 'old')::boolean, false);
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'pct', o.pct,
             'from', to_char(o.starts_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'to', to_char(o.ends_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
             'items', (select count(*) from ph.offer_items oi where oi.offer_id = o.id), 'state', ph.offer_state(o),
             'user', (select st.name from ph.staff st where st.user_id = o.created_by))
             order by o.starts_at desc, o.id desc)
    from ph.offers o
    where case when v_old then (o.stopped_at is not null or o.ends_at < now()) and o.starts_at > now() - interval '1 year'
               else o.stopped_at is null and o.ends_at >= now() end), '[]'::jsonb);
end $$;