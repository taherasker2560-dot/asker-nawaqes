-- 202612107900_agza_restore_backup — أجزا (2026-12-10): «استرجاع نسخة احتياطية» زي فارما فلاي (BackupRestore).
--   فارما فلاي بيرجّع النسخة من إعدادات خادم القاعدة. هنا: زرار «استرجاع نسخة» في شاشة «عمل نسخة احتياطية»، للمالك بس:
--   ph.restore_info() = النسخ اللي أجزا عملها (آخر «كام نسخة» اللي بتفضل في أماكن النسخ) + حالة الاسترجاع،
--   ph.request_restore(file) = طلب «restore» في ph.refresh_requests باسم الملف (عمود arg الجديد).
--   watch-books.ps1 بيشغّل restore-books.ps1: النسخة في قاعدة جديدة + تعديلات البرنامج اللي نزلت بعدها، وبعدين تبديل زي
--   تحديث الداتا (الدفتر اللي كان شغال بيفضل asker_prev لحد التحديث الجاي). لو حاجة وقفت قبل التبديل، الدفتر زي ما هو.
-- الرجوع: drop function ph.restore_info(), ph.request_restore(text);
--         delete from ph.menu_rpcs where path in ('rpc/restore_info', 'rpc/request_restore');
--         delete from ph.refresh_requests where kind = 'restore'; alter table ph.refresh_requests drop column arg;
--         والـ check يرجع ('data', 'program', 'backup').

alter table ph.refresh_requests add column arg text check (arg is null or char_length(arg) <= 200);
alter table ph.refresh_requests drop constraint refresh_requests_kind_check;
alter table ph.refresh_requests add constraint refresh_requests_kind_check check (kind in ('data', 'program', 'backup', 'restore'));

-- اسم ملف النسخة زي ما backup-books.ps1 بيعمله: Agza_yyyy-MM-dd_HHmm.dump
create function ph.backup_file_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p, '') ~ '^Agza_\d{4}-\d{2}-\d{2}_\d{4}\.dump$'
$$;
revoke all on function ph.backup_file_ok(text) from public, anon, authenticated;

create function ph.restore_info() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_keep integer;
begin
  perform ph.require_role(array['owner']);
  select backup_keep into v_keep from ph.settings where id = 1;
  return jsonb_build_object(
    -- نتيجة النسخة: «تم: Agza_….dump (1.5 ميجا) في D:\AgzaBackups، E:\Copy» (وبعدها «؛ ماتعملتش في: …» لو مكان فشل)
    'files', coalesce((select jsonb_agg(to_jsonb(f) order by f.file desc) from (
               select distinct on (m[1]) m[1] as file, q.done_at as at, replace(m[2], ',', '.')::numeric as mb, btrim(m[3]) as dirs
               from ph.refresh_requests q
               cross join lateral regexp_match(q.result, '^تم: (Agza_\d{4}-\d{2}-\d{2}_\d{4}\.dump) \(([0-9.,]+) ميجا\) في ([^؛]*)') m
               where q.kind = 'backup' and q.done_at is not null and m is not null
               order by m[1] desc, q.done_at desc
               limit coalesce(v_keep, 8)) f), '[]'::jsonb),
    'pending', (select jsonb_build_object('id', q.id, 'file', q.arg, 'asked_at', q.asked_at, 'state', q.result)
                from ph.refresh_requests q where q.kind = 'restore' and q.done_at is null order by q.id limit 1),
    'last', (select jsonb_build_object('file', q.arg, 'done_at', q.done_at, 'result', q.result)
             from ph.refresh_requests q where q.kind = 'restore' and q.done_at is not null order by q.done_at desc, q.id desc limit 1));
end $$;

create function ph.request_restore(p_file text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform ph.require_role(array['owner']);
  if not ph.backup_file_ok(p_file) then raise exception 'اختار نسخة من القايمة'; end if;
  lock table ph.refresh_requests in share row exclusive mode;
  if exists (select 1 from ph.refresh_requests where kind = 'restore' and done_at is null) then
    raise exception 'فيه استرجاع مستني أو شغال دلوقتي: استنى لما يخلص';
  end if;
  if not exists (select 1 from ph.refresh_requests q where q.kind = 'backup' and q.done_at is not null and starts_with(q.result, 'تم: ' || p_file || ' ')) then
    raise exception 'لم يتم العثور على ملف النسخة الاحتياطية: %', p_file;
  end if;
  insert into ph.refresh_requests (kind, arg) values ('restore', p_file) returning id into v_id;
  return jsonb_build_object('id', v_id, 'file', p_file);
end $$;

comment on function ph.restore_info() is '«استرجاع نسخة احتياطية»: النسخ اللي أجزا عملها وحالة الاسترجاع (المالك بس)';
comment on function ph.request_restore(text) is '«استرجاع نسخة احتياطية»: طلب للجهاز (watch-books.ps1 ← restore-books.ps1)، المالك بس';
revoke all on function ph.restore_info(), ph.request_restore(text) from public, anon;
grant execute on function ph.restore_info(), ph.request_restore(text) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/restore_info', '{backup}'), ('rpc/request_restore', '{backup}');
