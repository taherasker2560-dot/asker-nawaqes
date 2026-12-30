-- 202612300100_ar_laptop_silent_night (applied 2026-12-30 on the owner's «عدله», approved on his phone)
-- ASKER: since 2026-12-30 the laptop asks for no update at night (the owner: «وقف طلب التحديث بعد ١٢ فى الشتا و بعد ٢ فى الصيف»), so every
-- morning the phone would say «تنبيه: اللاب ما بعتش حاجة من 9 ساعة، شوف اللابتوب» about a healthy laptop (owner: «عدله»).
-- One condition of ar_sync_news, block 1, changes; the sentence, the 6 hours and everything else stay:
--   * the laptop itself is silent (no heartbeat in ar_hub_watch for 30 minutes, or none ever): said as before;
--   * the laptop is alive: the 6 hours are counted from the pharmacy's opening (9:00 in Cairo, Friday 15:00), so it is said
--     from 15:00 (Friday 21:00) when nothing was sent for 6 hours, and never because of the night.
-- The live function is read and only this line is replaced; it stops if the line is not there. Safe to apply twice.
-- Rollback: the same block with v_old and v_new swapped.

do $$
declare
  v_old constant text := $q$if v_last_ok is not null and v_last_ok < now() - interval '6 hours' then$q$;
  v_new constant text := $q$if v_last_ok is not null and v_last_ok < now() - interval '6 hours'
     -- a laptop that is alive sends nothing at night on purpose (2026-12-30): then the 6 hours start when the pharmacy opens
     and (coalesce(v_w.at, '-infinity'::timestamptz) < now() - interval '30 minutes'
          or now() >= (date_trunc('day', now() at time zone 'Africa/Cairo')
                       + case when extract(isodow from now() at time zone 'Africa/Cairo') = 5 then interval '21 hours' else interval '15 hours' end)
                      at time zone 'Africa/Cairo') then$q$;
  v_def text := pg_get_functiondef('public.ar_sync_news(text, boolean)'::regprocedure);
begin
  if position(v_new in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'ar_sync_news no longer has the 6 hours line once; stop and look';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
