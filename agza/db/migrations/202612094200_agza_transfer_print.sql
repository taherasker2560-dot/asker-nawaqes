-- 202612094200_agza_transfer_print — أجزا (2026-12-09): «طباعة» في «تحويل بضائع من مخزن الى آخر» زي فارما فلاي:
--   الشاشة فاضية ← «اختار العملية المراد طباعتها» من التحويلات المحفوظة (الأحدث الأول، وبحث بالرقم أو الملاحظات) ← ورقة التحويل بسطوره.
-- الرجوع: drop function ph.transfer_list(text), ph.transfer_view(bigint);

create function ph.transfer_list(p_q text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.no, 'at', x.at, 'from', x.from_name, 'to', x.to_name, 'lines', x.n, 'note', x.note)
                     order by x.at desc, x.id desc)
    from (select t.id, t.no, coalesce(t.posted_at, t.created_at) as at, t.note, lf.name as from_name, lt.name as to_name,
                 (select count(*) from ph.transfer_lines tl where tl.transfer_id = t.id) as n
          from ph.transfers t
          join ph.locations lf on lf.id = t.from_location
          join ph.locations lt on lt.id = t.to_location
          where t.status = 'posted'
            and (v_q is null or t.no ilike '%' || v_q || '%' or coalesce(t.note, '') ilike '%' || v_q || '%')
          order by coalesce(t.posted_at, t.created_at) desc, t.id desc
          limit 200) x), '[]'::jsonb);
end $$;
comment on function ph.transfer_list(text) is '«اختار العملية المراد طباعتها»: التحويلات المحفوظة، الأحدث الأول (آخر 200)';

create function ph.transfer_view(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t ph.transfers;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into t from ph.transfers x where x.id = p_id and x.status = 'posted';
  if not found then raise exception 'التحويل ده مش موجود'; end if;
  return jsonb_build_object(
    'id', t.id, 'no', t.no, 'at', coalesce(t.posted_at, t.created_at), 'from', t.from_location, 'to', t.to_location,
    'from_name', (select l.name from ph.locations l where l.id = t.from_location),
    'to_name', (select l.name from ph.locations l where l.id = t.to_location), 'note', t.note,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', tl.item_id, 'name', i.name_en, 'price', i.public_price, 'parts', i.pack_parts,
               'expiry', tl.expiry_month, 'units', tl.qty_units, 'memo', tl.memo) order by tl.line_no)
      from ph.transfer_lines tl join ph.items i on i.id = tl.item_id
      where tl.transfer_id = t.id), '[]'::jsonb));
end $$;
comment on function ph.transfer_view(bigint) is 'تحويل محفوظ بسطوره: لورقة «طباعة»';

revoke all on function ph.transfer_list(text), ph.transfer_view(bigint) from public, anon;
grant execute on function ph.transfer_list(text), ph.transfer_view(bigint) to authenticated;
