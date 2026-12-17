-- 202612171700_ar_photo_new_linked (owner 2026-12-17: «الاصناف اللى عدلناها دى لسه مطلوب صورها و مكتوب تحتها صنف جديد»; applied only with his approval)
--   A line of a prepared invoice that had NO card was listed in «صور مطلوبة» as a NEW item (ar_photo_new, 202611271700). When the same invoice is published again with that line now
--   linked to an existing PharmaFly card (the preparation had missed the card; the helper links it), ar_photo_new_sync only skipped the line: its old row stayed gone = false and the
--   item kept asking for a box photo as «صنف جديد». Now a row is gone when its line has a card in the invoice, or when the line is no longer in the invoice; if the line loses its
--   card again the row comes back (the upsert below). Everything else is as before: rejected line / cancelled invoice = gone, his ✕ (removed_at) is never touched.
--   Also run once for every invoice already on the server, so rows left behind by earlier links go off the list.
-- Idempotent. Rollback: re-run the function definition of 202611271700_ar_photo_new.sql (create or replace function public.ar_photo_new_sync ...); rows set gone by this migration
--   come back by themselves the next time their invoice is published, or by hand: update public.ar_photo_new set gone = false where ...

create or replace function public.ar_photo_new_sync(p_review bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v record; l jsonb; v_n text; v_name text; v_gone boolean;
begin
  select id, supplier, status, lines, answers into v from public.ar_invoice_reviews where id = p_review;
  if not found or jsonb_typeof(v.lines) is distinct from 'array' then return; end if;
  for l in select value from jsonb_array_elements(v.lines) loop
    v_n := l ->> 'n';
    continue when v_n is null or char_length(v_n) not between 1 and 20;
    continue when case when coalesce(l ->> 'id', '') ~ '^[0-9]+$' then (l ->> 'id')::numeric > 0 else false end;
    v_name := btrim(left(btrim(coalesce(nullif(btrim(l ->> 'name'), ''), l ->> 'paper', '')), 250));
    continue when v_name = '';
    v_gone := v.status = 'cancelled' or coalesce(v.answers -> ('R' || v_n) ->> 'v', '') = 'reject';
    insert into public.ar_photo_new (review_id, line_n, name, supplier, gone) values (v.id, v_n, v_name, left(v.supplier, 120), v_gone)
    on conflict (review_id, line_n) do update set name = excluded.name, supplier = excluded.supplier, gone = excluded.gone;
  end loop;
  -- a line that now has a card (or is no longer in the invoice) is not a new item any more: its row leaves the list
  update public.ar_photo_new p set gone = true
   where p.review_id = v.id and not p.gone
     and not exists (
       select 1 from jsonb_array_elements(v.lines) x
        where x ->> 'n' = p.line_n
          and not (case when coalesce(x ->> 'id', '') ~ '^[0-9]+$' then (x ->> 'id')::numeric > 0 else false end));
  -- a cancelled invoice takes all its lines off, also one that is no longer in it
  if v.status = 'cancelled' then update public.ar_photo_new set gone = true where review_id = v.id; end if;
end $function$;
revoke all on function public.ar_photo_new_sync(bigint) from public, anon, authenticated;

-- the invoices already on the server
select public.ar_photo_new_sync(id) from public.ar_invoice_reviews;
