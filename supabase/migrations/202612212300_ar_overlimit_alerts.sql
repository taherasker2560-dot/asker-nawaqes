-- 202612212300_ar_overlimit_alerts (applied only with the owner's approval)
-- Owner 2026-12-21: «عاوز تنبيهات صوتيه عالموبايل بتعاملات الحسابات اللى معديه الحد افتح الاقى الحساب المتعامل و اخر عمليه», then «من غير اسم»
-- (the voice never says the customer's name; mockup overlimit_alert_2026-12-21).
--   A NEW movement (sale, return, payment, refund) of a credit account whose balance AFTER it is above its card limit (limit 0 = no limit;
--   delivery customers are apart, as on «عدّوا الحد»):
--     1) his phone's voice (Tasker reads ar_laptop_news through ar_sync_news): one sentence, no name and no money;
--     2) a notification to his phone (ar_work_alerts, pushed by the running ar_work_tick within a minute): the name and what happened, no money;
--        a tap opens that account (or «عدّوا الحد» when several moved).
--   One batch of the laptop's sync = one sentence and one notification. An edited movement is not new. A movement older than a day is not news
--   (a first full load). The alert never breaks the sync: an error here is a warning only.
-- Rollback: drop trigger ar_customer_moves_overlimit on public.ar_customer_moves; drop function public.ar_overlimit_moves();
--   put ar_work_what back to 202612011400's; delete from public.ar_work_alerts where kind = 'overlimit';
--   alter table public.ar_work_alerts drop column open_view, drop constraint ar_work_alerts_kind_check,
--   add constraint ar_work_alerts_kind_check check (kind in ('photos', 'expiry', 'prepared'));

alter table public.ar_work_alerts add column if not exists open_view text not null default '' check (char_length(open_view) <= 30);
alter table public.ar_work_alerts drop constraint if exists ar_work_alerts_kind_check;
alter table public.ar_work_alerts add constraint ar_work_alerts_kind_check check (kind in ('photos', 'expiry', 'prepared', 'overlimit'));

-- the push asks what it was about: now with where the tap goes inside the section
create or replace function public.ar_work_what(p_endpoint text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'tab', a.tab, 'view', a.open_view)
    from public.ar_chat_staff_push p
    join public.ar_work_alerts a on a.pushed_at > now() - interval '3 minutes'
     and ((a.for_owner and p.user_id = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid)
       or (not a.for_owner and exists (select 1 from public.ar_staff s where s.user_id = p.user_id and s.active and s.perms && a.perms)))
   where p.endpoint = p_endpoint
   order by a.pushed_at desc, a.id desc
   limit 1
$function$;
revoke all on function public.ar_work_what(text) from public, anon, authenticated;
grant execute on function public.ar_work_what(text) to service_role;

-- only the NEW rows of one insert (an edited movement goes to the update side and is not told again)
create or replace function public.ar_overlimit_moves()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_people int; v_moves int; v_names text; v_one bigint; v_kind text; v_max bigint; v_title text; v_body text;
begin
  begin
    with hit as (
      select n.id, n.customer_id, n.kind, n.at, c.name
        from new_moves n
        join public.ar_customers c on c.id = n.customer_id
       where c.credit_limit > 0 and n.balance > c.credit_limit and c.kind is distinct from 'pickup'
         and n.at >= (now() at time zone 'Africa/Cairo') - interval '24 hours'
    ), who as (
      select h.customer_id, min(h.name) as name, max(h.at) as at from hit h group by h.customer_id
    )
    select (select count(*) from who), (select count(*) from hit),
           (select string_agg(x.name, '، ' order by x.at desc, x.customer_id) from (select w.name, w.at, w.customer_id from who w order by w.at desc, w.customer_id limit 3) x),
           (select min(w.customer_id) from who w),
           (select h.kind from hit h order by h.at desc, h.id desc limit 1),
           (select max(h.id) from hit h)
      into v_people, v_moves, v_names, v_one, v_kind, v_max;
    if coalesce(v_people, 0) = 0 then return null; end if;

    if v_people = 1 then
      v_title := 'حساب معدّي الحد اتحرك';
      v_body := v_names || ': ' || case when v_moves > 1 then v_moves || ' حركات'
        else case v_kind when 'sale' then 'فاتورة بيع' when 'return' then 'مرتجع' when 'payment' then 'دفعة' else 'رجّعناله فلوس' end end;
    else
      v_title := 'حسابات معدّية الحد اتحركت';
      v_body := v_names || case when v_people > 3 then ' وكمان ' || (v_people - 3) else '' end;
    end if;

    -- say '' : the voice is his phone's own (below); an open page does not say it twice
    insert into public.ar_work_alerts (kind, for_owner, title, body, tab, open_view, dedupe)
    values ('overlimit', true, v_title, left(v_body, 200), 'customers', case when v_people = 1 then v_one::text else 'over' end, 'overlimit:' || v_max)
    on conflict (dedupe) do nothing;
    if found then
      -- never a name, never money (customers hear it); one waiting sentence is enough
      insert into public.ar_laptop_news (kind, body)
      select 'overlimit', v_title
       where not exists (select 1 from public.ar_laptop_news n where n.kind = 'overlimit' and n.body = v_title and n.said_at is null);
    end if;
  exception when others then
    raise warning 'ar_overlimit_moves: %', sqlerrm;
  end;
  return null;
end $function$;
revoke all on function public.ar_overlimit_moves() from public, anon, authenticated;

drop trigger if exists ar_customer_moves_overlimit on public.ar_customer_moves;
create trigger ar_customer_moves_overlimit after insert on public.ar_customer_moves
  referencing new table as new_moves
  for each statement execute function public.ar_overlimit_moves();
