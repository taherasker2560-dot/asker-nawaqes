-- 202612212200_agza_handover_mark — أجزا (2026-12-21): «جرد خزينة النقدية» مفتوح مع شاشات تانية (كل الشاشات بتفتح مع بعض).
-- المطلوب: ph.handover_info بيرجّع كمان mark = رقم آخر حركة على الدرج، فالشاشة تعرف إن في حركة اتسجلت بعد ما الدرج اتعد وتقول «عدّ تاني».
--   الكاشير والصيدلي مابيشوفوش المتوقع، فالمرتجع والتحصيل ماكانوش بيبانوا عندهم. الرقم مالوش علاقة بالمبالغ.
-- الرجوع: ph.handover_info من 202612093700_agza_pnl_drawer_backup_like_pf.

create or replace function ph.handover_info() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_drawer smallint := ph.cash_drawer_id();
  v_safe   smallint := ph.handover_target();
  sh       ph.shifts;
  v_since  timestamptz;
  v_boss   boolean := ph.has_role(array['owner', 'manager']);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_drawer is null then return jsonb_build_object('drawer', null); end if;
  select * into sh from ph.shifts where account_id = v_drawer and status = 'open' order by id desc limit 1;
  v_since := coalesce(sh.opened_at, (select max(closed_at) from ph.shifts where account_id = v_drawer));
  return jsonb_build_object(
    'drawer', (select name from ph.cash_accounts where id = v_drawer), 'drawer_id', v_drawer,
    'safe', (select name from ph.cash_accounts where id = v_safe),
    'shift_no', coalesce(sh.legacy_id, sh.id),
    'since', v_since,
    'sales', (select count(*) from ph.sales s where s.status = 'posted' and v_since is not null and s.at >= v_since),
    'keep', (select s.drawer_keep from ph.settings s where s.id = 1),
    'expected', case when v_boss then (select coalesce(sum(amount), 0) from ph.money_moves where account_id = v_drawer) end,
    'mark', (select max(m.id) from ph.money_moves m where m.account_id = v_drawer));
end $$;
