-- 202612122300_agza_update_backup_ask — أجزا (2026-12-12): بعد «تحديث البرنامج» زي فارما فلاي:
--   «بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية» / «هل تود عمل نسخة احتياطية الان؟» (exe 0x111930، 0x1119A0).
--   التحديث اللي فيه تعديلات في الدفتر (watch-books.ps1 بيعلّم book_changed لما عدد ph.schema_migrations يزيد) بيسأل المالك أو المدير
--   أول ما البرنامج يتفتح على الشاشة الرئيسية: «نعم» = طلب نسخة احتياطية كاملة (نفس طلب Shift+F9)، «لا» = مايسألش تاني على التحديث ده.
--   مابيسألش لو فيه نسخة اتطلبت بعد التحديث (بالطلب، أو كل كام ساعة، أو نهاية الشغل)، ولا على تحديث عدّى عليه أكتر من 7 أيام.
-- الرجوع: drop function ph.update_backup_due(), ph.update_backup_answer(bigint, boolean);
--   alter table ph.refresh_requests drop column book_changed, drop column backup_answer.

alter table ph.refresh_requests
  add column book_changed  boolean not null default false,
  add column backup_answer text check (backup_answer in ('yes', 'no'));
comment on column ph.refresh_requests.book_changed is 'تحديث البرنامج ده طبّق تعديلات في الدفتر (watch-books.ps1)';
comment on column ph.refresh_requests.backup_answer is 'رد المالك أو المدير على «هل تود عمل نسخة احتياطية الان؟» بعد التحديث';

-- آخر تحديث برنامج فيه تعديلات في الدفتر ولسه ماتسألش عنه (للمالك والمدير؛ للباقي null)
create function ph.update_backup_due() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'at', q.done_at, 'result', q.result)
  from ph.refresh_requests q
  where ph.has_role(array['owner', 'manager'])
    and q.kind = 'program' and q.book_changed and q.backup_answer is null and q.done_at is not null
    and q.result like 'تم%' and q.done_at > now() - interval '7 days'
    and not exists (select 1 from ph.refresh_requests b where b.kind = 'backup' and b.asked_at >= q.done_at)
  order by q.done_at desc, q.id desc
  limit 1
$$;
revoke all on function ph.update_backup_due() from public, anon;
grant execute on function ph.update_backup_due() to authenticated;

-- «نعم» / «لا»: الرد بيتسجل على التحديث (وعلى اللي قبله اللي لسه مستني، عشان مايسألش عليهم)؛ «نعم» بتطلب نسخة لو مفيش واحدة مستنية
create function ph.update_backup_answer(p_id bigint, p_yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_at  timestamptz;
  v_bk  ph.refresh_requests;
  v_new boolean := false;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_yes is null then raise exception 'الرد يا نعم يا لا'; end if;
  select q.done_at into v_at from ph.refresh_requests q where q.id = p_id and q.kind = 'program' and q.book_changed and q.done_at is not null;
  if v_at is null then raise exception 'التحديث ده مش موجود'; end if;
  update ph.refresh_requests set backup_answer = case when p_yes then 'yes' else 'no' end
  where kind = 'program' and book_changed and backup_answer is null and done_at <= v_at;
  if p_yes then
    select * into v_bk from ph.refresh_requests where kind = 'backup' and done_at is null order by id limit 1;
    if v_bk.id is null then
      insert into ph.refresh_requests (kind) values ('backup') returning * into v_bk;
      v_new := true;
    end if;
  end if;
  return jsonb_build_object('answer', case when p_yes then 'yes' else 'no' end, 'backup_id', v_bk.id, 'new', v_new);
end $$;
revoke all on function ph.update_backup_answer(bigint, boolean) from public, anon;
grant execute on function ph.update_backup_answer(bigint, boolean) to authenticated;