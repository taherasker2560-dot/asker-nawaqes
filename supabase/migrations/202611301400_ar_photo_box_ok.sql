-- 202611301400_ar_photo_box_ok (owner 2026-11-30, a new item's box a user photographed seemed to vanish: «لا ابنيها معلش الصورة ما ظهرتش اصلا انا كنت فاكرها هتظهر بعد الادخال»; applied only with his approval)
--   A NEW item's box photo taken by a user waits in «مستنية موافقتك» from the moment it arrives, before the item has a card. His answer is kept on the reading itself:
--   ar_item_reads.owner_ok: null = not answered; true = the photo goes on the card as soon as it exists (his own page puts it there, as his own); false = not this photo: the line is wanted again.
--   The reading itself (the name read from the box) stays either way. Only ar_photo_box_decide (him only) writes owner_ok: no page has an update right on the column (only on status).
--   The cleaning of finished invoice cards no longer keeps a card only for a photo he refused.
-- Idempotent. Rollback: drop function public.ar_photo_box_decide(bigint, boolean); re-run the function ar_invoice_reviews_clean() of 202611271700_ar_photo_new.sql;
--   then alter table public.ar_item_reads drop column owner_ok;

alter table public.ar_item_reads add column if not exists owner_ok boolean;

create or replace function public.ar_photo_box_decide(p_read bigint, p_ok boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v record;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then raise exception 'owner only' using errcode = '42501'; end if;
  if p_ok is null then return jsonb_build_object('ok', false, 'error', 'no_answer'); end if;
  select id, status into v from public.ar_item_reads where id = p_read and kind = 'new_item' for update;
  -- «applied» = already on its card or moved to ar_photo_pending; «cancelled» = another photo replaced it
  if not found or v.status in ('applied', 'cancelled') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  update public.ar_item_reads set owner_ok = p_ok where id = v.id;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.ar_photo_box_decide(bigint, boolean) from public, anon;
grant execute on function public.ar_photo_box_decide(bigint, boolean) to authenticated;

create or replace function public.ar_invoice_reviews_clean()
returns integer
language sql
security definer
set search_path to ''
as $function$
  with gone as (
    delete from public.ar_invoice_reviews v
    where v.status in ('entered', 'cancelled')
      and coalesce(v.done_at, v.approved_at, v.created_at) < now() - interval '12 hours'
      and not exists (select 1 from public.ar_item_reads r where r.review_id = v.id and r.status in ('pending', 'reading', 'done') and r.owner_ok is distinct from false)
      and not exists (select 1 from public.ar_photo_new p where p.review_id = v.id and p.removed_at is null and not p.gone and p.added_at > now() - interval '30 days'
        and not exists (select 1 from public.ar_item_reads a where a.review_id = p.review_id and a.line_n = p.line_n and a.kind = 'new_item' and a.status = 'applied'))
    returning 1
  )
  select count(*)::integer from gone;
$function$;
revoke all on function public.ar_invoice_reviews_clean() from public, anon, authenticated;
