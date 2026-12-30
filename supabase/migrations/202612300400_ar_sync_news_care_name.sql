-- 202612300400_ar_sync_news_care_name (applied 2026-12-30 on the owner's yes in chat: «أيوه، غيّر جملة الصوت»)
-- ASKER: «خدمة العملاء» became «رسايل العملاء» (a tab of «المبيعات») on 2026-12-29; the owner's yes to the spoken sentence: 2026-12-30.
-- One sentence of ar_sync_news changes, the one said when two or more customers wrote:
--   before «3 عملاء كتبولك في الرسايل، شوف خدمة العملاء», after «3 عملاء كتبولك، شوف رسايل العملاء».
-- The live function is read and only this text is replaced; it stops if the text is not there once. Safe to apply twice.
-- Rollback: the same block with v_old and v_new swapped.

do $$
declare
  v_old constant text := $q$' عملاء كتبولك في الرسايل، شوف خدمة العملاء'$q$;
  v_new constant text := $q$' عملاء كتبولك، شوف رسايل العملاء'$q$;
  v_def text := pg_get_functiondef('public.ar_sync_news(text, boolean)'::regprocedure);
begin
  if position(v_new in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'ar_sync_news no longer has the customers sentence once; stop and look';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
