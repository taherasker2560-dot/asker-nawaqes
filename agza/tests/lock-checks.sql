-- أجزا (2026-12-30): كود التفعيل ويوزر الصيانة. الرد بيتطلّع من ملف السيرفر نفسه (supabase/migrations/…_ar_agza_codes.sql)، فالاتنين بيتجرّبوا على بعض.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

\ir helpers.sql

-- طلب من البرنامج: مين، وبينادي إيه
create function tst.req(p_user text, p_path text, p_method text default 'POST') returns text language plpgsql as $$
declare v auth.users;
begin
  select * into v from auth.users u where u.username = p_user;
  perform set_config('request.jwt.claims', case when v.id is null then '' else jsonb_build_object('sub', v.id, 'ver', v.token_version)::text end, false);
  perform set_config('request.path', '/' || p_path, false); perform set_config('request.method', p_method, false);
  perform auth.check_request();
  return 'ok';
exception when others then return sqlstate || ' ' || sqlerrm;
end $$;
create function tst.reply(p_tag text, p_purpose text default 'open') returns text language sql as $$
  select public.ar_agza_reply(a.code, p_tag) from auth.lic_asks a where a.purpose = p_purpose and a.done_at is null $$;
create function tst.skip(p interval) returns void language sql as $$ update auth.lic set eff = eff + p, seen = now() $$;   -- عدّى وقت
-- الإيد حرّكت الساعة p ثانية: اللي كان متشاف قبلها هو now() - p
create function tst.hand(p integer, p_note text default '') returns void language plpgsql as $$ begin
  update auth.lic set seen = now() - make_interval(secs => p); perform ph.lic_tick(jsonb_build_object('manual', p, 'note', p_note)); end $$;
create function tst.ask(k text) returns text language sql as $$ select ph.lic_status() -> 'ask' ->> k $$;
create function tst.kinds() returns text language sql as $$ select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(ph.lic_status() -> 'ask' -> 'reasons') x $$;

insert into ph.settings (pharmacy_name) values ('صيدلية تجربة');
insert into ph.branches (name) values ('الفرع الرئيسي');

-- ---------- دفتر مش من ملف التسطيب: مفيش قفل خالص ----------
insert into auth.users (id, username, password_hash) values ('00000000-0000-0000-0000-0000000000a9', 'old', '-');
insert into ph.staff (user_id, branch_id, name, role) values ('00000000-0000-0000-0000-0000000000a9', 1, 'مالك قديم', 'owner');
select tst.eq(ph.lic_status(), '{"on": false}'::jsonb, 'من غير صف: القفل مقفول');
select tst.eq(tst.req('old', 'rpc/request_restore'), 'ok', 'والمالك بيرجّع نسخة زي ما كان');
-- اللي مش داخل، واللي مش موظف: كل باب للمالك مقفول (require_role اتكتبت من جديد هنا)
select tst.eq(tst.req(null, 'x'), 'ok', 'زائر');
select tst.fails($$select ph.require_role(array['owner'])$$, 'مش مسموح', 'من غير دخول: مش مالك');
select tst.fails($$select ph.require_role(array['owner', 'cashier'])$$, 'مش مسموح', 'ولا أي دور');
set role anon; select tst.fails($$select ph.create_user('thief', 'made-up-9', 'حد', 'owner', 1::smallint)$$, 'مش مسموح', 'ومايعملش مالك'); reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000ff"}', false);
select tst.fails($$select ph.require_role(array['owner'])$$, 'مش مسموح', 'حساب مش موظف: مش مالك');
select set_config('request.jwt.claims', '', false);
select tst.fails($$select auth.bootstrap_maint('fix', 'made-up-1', 'مندوب')$$, 'نسخة التسطيب', 'ومفيش يوزر صيانة');
select tst.fails($$select ph.lic_password_ask('owner')$$, 'مش في النسخة', 'ولا كلمة سر بكود');
select auth.lic_ask('maint', now()); select ph.lic_tick('{"manual": 9000}'); select ph.maint_add('حاجة');
select tst.eq((select count(*) from auth.lic_asks) + (select count(*) from ph.maint_log), 0::bigint, 'ولا حاجة بتتكتب');
select set_config('request.jwt.claims', '', false);
delete from ph.staff; delete from auth.users;

-- ---------- التسطيب والتجربة ----------
insert into auth.config (key, value) values ('jwt_secret', repeat('made-up-secret', 4));
insert into auth.config (key, value) select 'lic_pub', pub from public.ar_agza_key;
select auth.lic_begin('7KD2M', 'new', '1.0.1');
select tst.eq(char_length(tst.ask('code')), 40, 'التجربة: كود من 40 حرف');
select tst.eq((public.ar_agza_read(tst.ask('code'))) - 'code', '{"device": "7KD2M", "kind": "open", "reasons": ["trial"]}'::jsonb, 'السيرفر بيقراه');
select tst.eq(tst.ask('days'), '10', 'فاضل 10 أيام');
select auth.lic_begin('AAAAA', 'reinstall');
select tst.eq(ph.lic_status() ->> 'device', '7KD2M', 'مرة تانية: مابيتغيّرش');
select tst.eq(auth.bootstrap_maint('Fix1', 'made-up-1', 'مندوب التجربة') is not null, true, 'يوزر الصيانة اتعمل');
select tst.fails($$select auth.bootstrap_maint('fix2', 'made-up-1', 'تاني')$$, 'فيه يوزر صيانة', 'واحد بس');
select tst.eq(auth.bootstrap_owner('owner', 'made-up-2', 'المالك') is not null, true, 'والمالك بعده');
select tst.fails($$select auth.bootstrap_owner('owner2', 'made-up-2', 'تاني')$$, 'فيه يوزرات', 'مالك واحد من التسطيب');
insert into auth.users (id, username, password_hash) values ('00000000-0000-0000-0000-0000000000c1', 'cashier', '-'), ('00000000-0000-0000-0000-0000000000b1', 'manager', '-');
insert into ph.staff (user_id, branch_id, name, role) values ('00000000-0000-0000-0000-0000000000c1', 1, 'كاشير', 'cashier'), ('00000000-0000-0000-0000-0000000000b1', 1, 'مشرف', 'manager');
select tst.eq((ph.login('fix1', 'made-up-1') ->> 'role'), 'maint', 'الصيانة بتدخل');
select tst.eq(tst.kinds(), 'trial', 'قبل التسليم: دخولها مابيطلبش');
select tst.skip(interval '7 days'); select tst.eq(tst.ask('days'), '3', 'اتجهّز من أسبوع');
select auth.lic_ready(); select tst.eq(tst.ask('days'), '10', 'أيام التجربة من يوم التسليم');
select tst.eq(ph.login('fix1', 'made-up-1') ? 'token', true, 'وبعد التسليم في وقت التجربة');
select tst.eq(tst.kinds(), 'trial', 'برضه: آخر التجربة هو اللي بيطلب');
select tst.eq(tst.req('cashier', 'rpc/save_sale'), 'ok', 'والشغل ماشي');
select tst.skip(make_interval(days => 10)); select tst.eq(ph.lic_status() ->> 'locked', 'false', 'بعد 10 أيام بالظبط: لسه في نفس يوم الشغل');
select tst.eq(tst.ask('days'), '0', 'آخر يوم');
update auth.lic set eff = (tst.ask('until'))::timestamptz + interval '1 minute', seen = now();
select tst.eq((ph.lic_status() ->> 'locked') || (ph.lic_status() ->> 'hard'), 'truefalse', 'أول ما اليوم يخلص: مقفول، ومستني اللي في وسط فاتورة');
select tst.eq(tst.req('cashier', 'rpc/save_sale'), 'ok', 'الفاتورة المفتوحة بتخلص');
select tst.skip(interval '30 minutes');
select tst.eq(left(tst.req('cashier', 'rpc/save_sale'), 5), 'PT423', 'وبعد نص ساعة: الدفتر نفسه مقفول');
select tst.eq(left(tst.req('owner', 'items', 'GET'), 5) || left(tst.req('fix1', 'rpc/maint_tool'), 5) || left(tst.req(null, 'rpc/login'), 5), 'PT423PT423PT423', 'للكل: القراية والصيانة والدخول');
select tst.eq(tst.req(null, 'rpc/lic_status') || tst.req(null, 'rpc/lic_activate') || tst.req(null, 'rpc/lic_password_ask'), 'okokok', 'إلا شاشة الكود');

-- ---------- الكود ----------
select tst.eq(ph.lic_activate('123') ->> 'error', 'كود الرد 10 أرقام', 'ناقص');
select tst.eq(ph.lic_activate('0000000000') ->> 'error' like '%مش بتاع الطلب ده%', true, 'غلط') from generate_series(1, 5);
select tst.eq(ph.lic_activate(tst.reply('S')) ->> 'error' like '%استنى%', true, '5 غلط: يستنى حتى لو صح');
update auth.lic_asks set retry_at = null;
select tst.eq(ph.lic_activate(tst.reply('P')) ? 'error', true, 'رد كلمة السر مابيفتحش البرنامج');
update auth.lic_asks set retry_at = null;
select tst.eq(ph.lic_activate(left(tst.reply('S'), 5) || ' ' || translate(right(tst.reply('S'), 5), '0123456789', '٠١٢٣٤٥٦٧٨٩')) ->> 'edition', 'standalone', 'الرد الصح (بمسافة وأرقام عربي): مستقلة');
select tst.eq((ph.lic_status() ->> 'locked') || coalesce(ph.lic_status() ->> 'ask', '-') || (ph.lic_status() ->> 'cloud'), 'false-false', 'مفتوح على طول، ومن غير سحابية');
select tst.eq(tst.req('cashier', 'rpc/save_sale'), 'ok', 'والشغل رجع');
select tst.skip(interval '900 days'); select tst.eq(ph.lic_status() ->> 'locked', 'false', 'بعد سنين: مفتوح');

-- ---------- دخول الصيانة ----------
select tst.eq(ph.login('fix1', 'made-up-1') ? 'token', true, 'دخول صيانة');
select tst.eq(tst.kinds() || tst.ask('days'), 'maint5', 'بيطلب كود بعد 5 أيام');
create temp table keep as select tst.ask('code') as code, tst.ask('until') as until;
select tst.skip(interval '2 days');
select ph.login('fix1', 'made-up-1');
select tst.eq(tst.ask('code') || tst.ask('until'), (select code || until from keep), 'دخول تاني: نفس الكود ونفس المهلة');
select tst.eq(tst.ask('who'), 'مندوب التجربة', 'مكتوب مين');
select tst.eq(ph.lic_activate(tst.reply('C')) ->> 'cloud', 'true', 'رد السحابية');
select tst.eq(ph.lic_status() ->> 'edition', 'standalone', 'والبرنامج نفسه مفتوح على طول');
select tst.eq((ph.lic_status() ->> 'cloud_days')::int between 27 and 31, true, 'شهر');
select tst.eq((select token_version from auth.users where username = 'fix1') > 2, true, 'مفتاح الصيانة القديم اتلغى');
select ph.login('fix1', 'made-up-1'); select ph.lic_activate(tst.reply('C'));
select tst.eq((ph.lic_status() ->> 'cloud_days')::int between 58 and 62, true, 'شهر كمان فوقه');
select ph.login('fix1', 'made-up-1'); select ph.lic_activate(tst.reply('S'));
select tst.eq((ph.lic_status() ->> 'cloud_days')::int between 58 and 62, true, 'رد المستقلة مابيشيلش اللي فاضل من السحابية');
select tst.skip(interval '70 days');
select tst.eq((ph.lic_status() ->> 'cloud') || (ph.lic_status() ->> 'locked'), 'falsefalse', 'السحابية خلصت: مستقلة، والشغل ماشي');

-- ---------- يوزر الصيانة ----------
select tst.eq(left(tst.req('fix1', 'sales', 'GET'), 5) || left(tst.req('fix1', 'rpc/report_profit'), 5) || left(tst.req('fix1', 'rpc/settings_get'), 5) || left(tst.req('fix1', 'rpc/save_sale'), 5), '42501425014250142501', 'مابيشوفش مبيعات ولا أرباح ولا إعدادات ولا بيبيع');
select tst.eq(tst.req('fix1', 'rpc/maint_tool') || tst.req('fix1', 'rpc/maint_users'), 'okok', 'شاشته بس');
select tst.eq(left(tst.req('owner', 'rpc/request_restore'), 5) || left(tst.req('owner', 'rpc/import_items'), 5) || left(tst.req('manager', 'rpc/admin_mobiles'), 5), '425014250142501', 'والمالك مابيعملش صيانة');
select tst.eq(left(tst.req('owner', 'rpc/request%5Frestore'), 5) || left(tst.req('owner', 'rpc/import_items/'), 5) || left(tst.req(null, 'rpc/%6Cogin'), 5), '425014250142501', 'ولا باسم مكتوب بطريقة تانية');
select tst.eq(tst.req('owner', 'rpc/request_refresh') || tst.req('owner', 'rpc/settings_get'), 'okok', 'بس بياخد نسخة احتياطية وبيظبط إعداداته');
create function tst.sub(p_user text) returns void language sql as $$ select set_config('request.jwt.claims', (select jsonb_build_object('sub', u.id, 'ver', u.token_version)::text from auth.users u where u.username = p_user), false) $$;
grant execute on all functions in schema tst to authenticated, anon;
select tst.sub('fix1'); set role authenticated;
select tst.eq(ph.maint_tool('settings_get') ? 'can_edit' and not ph.maint_tool('settings_get') ?| array['password_min', 'allow_negative_stock', 'logo'], true, 'الإعدادات: اللي يخص الصيانة بس');
select tst.eq(ph.maint_tool('request_refresh') ? 'id', true, 'نسخة احتياطية');
select tst.eq(ph.maint_tool('restore_info') ? 'files', true, 'والنسخ اللي موجودة');
select tst.fails($$select ph.maint_tool('request_restore', '{"p_file": "Agza_2026-01-01_0000.dump", "p_password": "no"}')$$, 'كلمة السر', 'الاسترجاع بكلمة سره هو');
select tst.eq((select count(*) from jsonb_array_elements(ph.maint_tool('check')) x where (x ->> 'ok')::boolean is not null and not x ? 'detail') > 5, true, 'فحص الدفتر: من غير أرقام');
select tst.fails($$select ph.maint_tool('report_profit')$$, 'مش مسموح', 'أداة مش من القايمة');
select tst.fails($$select ph.settings_get()$$, 'مش مسموح', 'والأداة من برا شاشته: لأ');
select tst.fails($$select ph.owner_phone('01012345678')$$, 'مش مسموح', 'ولا موبايل المالك');
select tst.eq((select string_agg(x ->> 'username', ',') from jsonb_array_elements(ph.maint_users()) x), 'cashier', 'بيدخل بالكاشير والصيدلي بس');
select tst.fails($$select ph.maint_enter((select user_id from ph.staff where role = 'owner'))$$, 'كاشير أو صيدلي', 'مش المالك');
select tst.fails($$select ph.maint_enter('00000000-0000-0000-0000-0000000000b1')$$, 'كاشير أو صيدلي', 'ولا المشرف');
select tst.eq((select (r ->> 'role') || (r ->> 'by') from (select ph.maint_enter('00000000-0000-0000-0000-0000000000c1') as r) x), 'cashierمندوب التجربة', 'دخل بالكاشير');
select tst.eq(ph.maint_log_list(1) -> 0 ->> 'what', 'دخل بيوزر كاشير', 'ومكتوب في السجل');
select tst.fails($$select * from ph.maint_log$$, 'permission denied', 'السجل نفسه مايتقراش من برا');
select tst.fails($$select * from auth.lic$$, 'permission denied', 'ولا القفل');
select tst.fails($$select auth.lic_ready()$$, 'permission denied', 'ولا دواله');
select tst.fails($$select ph.lic_tick()$$, 'permission denied', 'ولا الساعة');
select tst.fails($$select ph.maint_add('كلام')$$, 'permission denied', 'ولا حد يكتب في السجل');
reset role; select tst.eq((select machine from ph.login_log order by id desc limit 1), 'الصيانة: مندوب التجربة', 'وباين في تقرير الدخول');
select tst.eq(ph.has_role(array['owner']), false, 'بعد الأداة: لسه صيانة');
select tst.sub('owner'); set role authenticated;
select tst.eq((select string_agg(x ->> 'username', ',' order by x ->> 'username') from jsonb_array_elements(ph.user_list()) x), 'cashier,manager,owner', 'المالك مابيشوفش يوزر الصيانة وسط الموظفين');
select tst.fails($$select ph.delete_user((select user_id from ph.staff where role = 'maint'))$$, 'الصيانة', 'ومابيمسحوش');
select tst.fails($$update ph.staff set active = false where role = 'maint'$$, 'الصيانة', 'ولا يوقفه');
select tst.fails($$update ph.staff set role = 'maint' where role = 'manager'$$, 'الصيانة', 'ولا يعمل واحد');
select tst.fails($$select ph.set_password('fix1', 'made-up-8')$$, 'الصيانة', 'ولا يغيّر كلمة سره');
select ph.set_password('cashier', 'made-up-8');
reset role; select tst.eq((ph.login('fix1', 'made-up-1') ? 'token') and (ph.login('cashier', 'made-up-8') ? 'token'), true, 'وكلمة سر الكاشير بيغيّرها عادي');
update auth.lic_asks set done_at = now() where done_at is null; set role authenticated;
select tst.eq(ph.owner_phone('010 1234 5678'), '01012345678', 'موبايل المالك');
select tst.fails($$select ph.owner_phone('0123')$$, '11 رقم', 'رقم غلط');
select tst.eq(jsonb_array_length(ph.maint_log_list()) > 3, true, 'والمالك يشوف سجل الصيانة');
reset role;
select tst.fails($$update ph.staff set active = false where role in ('owner', 'manager')$$, 'حق الاشراف', 'لازم يفضل مشرف، والصيانة مش مشرف');

-- ---------- الساعة ----------
select set_config('request.jwt.claims', '', false);
update auth.lic set seen = now() - interval '2 minutes';
create temp table t0 as select eff from auth.lic;
select ph.lic_tick(); select tst.eq((select l.eff - t.eff > interval '119 seconds' and l.eff - t.eff < interval '130 seconds' from auth.lic l, t0 t), true, 'دقيقتين عدّوا');
select tst.eq(coalesce(tst.kinds(), '-'), '-', 'ومفيش طلب');
select ph.lic_tick('{"manual": -30}'); select tst.eq(coalesce(tst.kinds(), '-'), '-', 'فرق ثواني: ماشي');
select ph.lic_tick('{"manual": 40}'); select tst.eq(coalesce(tst.kinds(), '-'), '-', 'والساعة لسه قريبة من الصح');
update auth.lic set clock_off = 0; delete from t0; insert into t0 select eff from auth.lic;
select tst.hand(-259200, 'من بكرة لـ النهارده');
select tst.eq((select l.eff - t.eff < interval '20 seconds' and l.eff >= t.eff from auth.lic l, t0 t), true, 'اترجّعت 3 أيام: وقت أجزا مارجعش');
select tst.eq(tst.kinds() || tst.ask('days'), 'clock5', 'وبيطلب كود بعد 5 أيام');
select tst.eq((ph.lic_status() -> 'ask' -> 'reasons' -> 0 ->> 'note'), 'من بكرة لـ النهارده', 'ومكتوب من كام لكام');
select tst.hand(259190); select tst.eq(coalesce(tst.kinds(), '-'), '-', 'رجّعها مظبوطة: الطلب اتلغى');
update auth.lic_asks set done_at = now() where done_at is null;
select tst.hand(90); select ph.login('fix1', 'made-up-1'); select tst.eq(tst.kinds(), 'clock,maint', 'سببين في كود واحد');
truncate keep; insert into keep select tst.ask('code'), '';
select tst.eq(public.ar_agza_read(tst.ask('code')) -> 'reasons', '["maint", "clock"]'::jsonb, 'والسيرفر شايفهم');
select ph.lic_tick('{"fixed": true}'); select tst.eq(tst.kinds(), 'maint', 'الويندوز ظبط الساعة: سبب الساعة راح والصيانة فضلت');
select tst.eq(tst.ask('code'), (select code from keep), 'والكود هو هو: الرد اللي في الطريق شغال');
select tst.eq(ph.lic_activate(tst.reply('S')) ? 'ok', true, 'والكود شغال');
delete from t0; insert into t0 select eff from auth.lic; update auth.lic set seen = now() - interval '40 days', eff = now() - interval '40 days'; select ph.lic_tick();
select tst.eq((select now() - eff < interval '1 minute' from auth.lic), true, 'الجهاز كان مقفول 40 يوم: وقت أجزا لحق الساعة');
update auth.lic set seen = now() - interval '400 days', eff = now() + interval '3 days'; select ph.lic_tick();
select tst.eq((select eff - now() between interval '2 days 23 hours' and interval '3 days 1 minute' from auth.lic), true, 'ساعة كانت سنة لورا والويندوز صلّحها: مابتاكلش من المهلة');
update auth.lic set seen = now() + interval '2 hours'; select ph.lic_tick();
select tst.eq(tst.kinds() || tst.ask('days'), 'clock5', 'رجعت ساعتين والويندوز ماقالش مين: طلب');
select ph.lic_tick(); select tst.eq(tst.ask('days'), '5', 'ومابيتجددش');
-- بطارية اللوحة خلصت: الجهاز قام على 2015، وبعدها حد ظبطه بإيده. الساعة هنا هي now()، فاللي بيتحرك هو seen
create function tst.off() returns text language sql as $$ select coalesce(tst.kinds(), '-') || ' ' || (clock_off = 0)::text || ' ' || (back is null)::text from auth.lic $$;
update auth.lic set back = now() - interval '9 hours', seen = now() - interval '4000 days' + interval '6 minutes', eff = now() - interval '9 hours'; select ph.lic_tick('{"manual": 345599700}');
select tst.eq(tst.off(), '- true true', 'اتظبط بعد ما البرنامج شافه بتاريخ قديم: الطلب راح');
select tst.eq((select now() - eff < interval '1 minute' from auth.lic), true, 'ووقت أجزا لحق الساعة');
update auth.lic set seen = now() - interval '9 hours', eff = now() - interval '9 hours'; select ph.lic_tick('{"manual": 345599700, "note": "من 2015 لـ النهارده"}');
select tst.eq(tst.off(), '- true true', 'واتظبط قبل ما البرنامج يشوفه: مفيش طلب');
select tst.eq((select now() - eff < interval '1 minute' from auth.lic), true, 'والمهلة ماشية بالوقت اللي عدّى');
update auth.lic set seen = now() + interval '4000 days'; select ph.lic_tick(); select tst.eq(tst.off(), 'clock true false', 'سابه على التاريخ القديم: طلب');
select tst.eq(ph.lic_activate(tst.reply('S')) ? 'ok', true, 'كتب الكود والساعة لسه غلط'); select ph.lic_tick(); select tst.eq(tst.off(), '- true false', 'مابيطلبش تاني');
update auth.lic set back = now() - interval '1 hour', seen = now() - interval '4000 days'; select ph.lic_tick('{"manual": 345600000}'); select tst.eq(tst.off(), '- true true', 'ولا لما يظبطها بعد الكود');
-- ساعة اتحركت بالإيد واتكتب عليها كود، وبعدها رجعت مظبوطة
select tst.hand(-7200); select tst.eq(tst.kinds(), 'clock', 'رجّعها ساعتين'); select ph.lic_activate(tst.reply('S'));
select tst.hand(-30); select tst.hand(7215); select tst.eq(tst.off(), '- false true', 'رجّعها مظبوطة بعد الكود: مفيش طلب');
select tst.hand(600); select tst.eq(tst.kinds(), 'clock', 'وحركة جديدة: طلب');
update auth.lic set clock_off = 0, clock_ok = 0, eff = now(); update auth.lic_asks set done_at = now() where done_at is null;
-- الصيانة ماقفلتش أول تشغيل، والمالك استلم بكلمة سره: دخولها بيطلب برضه
create temp table rdy as select ready_at from auth.lic; update auth.lic set ready_at = null;
update auth.users set last_login_at = null, must_change = true where username = 'owner'; select ph.login('fix1', 'made-up-1'); select tst.eq(coalesce(tst.kinds(), '-'), '-', 'لسه بتجهّز: مفيش طلب');
update auth.users set last_login_at = now(), must_change = false where username = 'owner'; select ph.login('fix1', 'made-up-1'); select tst.eq(tst.kinds(), 'maint', 'المالك استلم: طلب');
update auth.lic set ready_at = (select ready_at from rdy); update auth.lic_asks set done_at = now() where done_at is null;

-- ---------- تحديث، ومسح وتنزيل تاني ----------
select auth.lic_update('1.0.1'); select tst.eq(coalesce(tst.kinds(), '-'), '-', 'نفس النسخة: مفيش');
select auth.lic_update('1.0.2'); select tst.eq(tst.kinds() || tst.ask('days'), 'maint5', 'نسخة أحدث فوقها: صيانة');
select tst.eq(tst.ask('what') like '%1.0.2%', true, 'ومكتوب اتعمل إيه');
select auth.lic_known(false); select tst.eq(tst.kinds(), 'maint', 'السيرفر قال معروف والجهاز متفعّل خلاص: مفيش جديد');
select auth.lic_known(true); select tst.eq(tst.kinds() || (ph.lic_status() ->> 'hard'), 'maint,reinstalltrue', 'اتمسح واتنزّل تاني: مقفول في ساعتها');
select tst.eq(ph.lic_activate(tst.reply('S')) ->> 'locked', 'false', 'واتفتح بالكود');
delete from auth.lic_asks; delete from auth.lic; select auth.lic_begin('7KD2M', 'reinstall');
select tst.eq((ph.lic_status() ->> 'hard') || (ph.lic_status() ->> 'ready'), 'truefalse', 'دفتر جديد على جهاز كان عليه أجزا: مقفول من الأول');
select ph.lic_activate(tst.reply('S')); select auth.lic_ready();
delete from auth.lic_asks; delete from auth.lic; select auth.lic_begin('7KD2M', 'new'); select auth.lic_known(false);
select tst.eq(tst.kinds() || (ph.lic_status() ->> 'locked') || (ph.lic_status() ->> 'hard'), 'reinstall,trialtruefalse', 'اتسطب من غير إنترنت والسيرفر عرفه بعدين: بيقف بعد نص ساعة');
select ph.lic_activate(tst.reply('S')); select auth.lic_ready();

-- ---------- كلمة السر ----------
select tst.eq((ph.lic_password_ask('owner') ->> 'code') = (ph.lic_password_ask('owner') ->> 'code'), true, 'نفس الكود لو اتفتحت تاني');
select tst.eq(public.ar_agza_read(ph.lic_password_ask('owner') ->> 'code') ->> 'kind', 'owner', 'السيرفر عارف إنه كلمة سر المالك');
select tst.eq(ph.lic_password_set('owner', '1111111111', 'made-up-3') ->> 'error' like '%مش بتاع%', true, 'كود غلط');
select tst.eq(ph.lic_password_set('owner', tst.reply('P', 'owner'), '12') ->> 'error' like 'كلمة السر لازم%', true, 'كلمة سر قصيرة: الكود لسه شغال');
update auth.users set must_change = true, locked_until = now() + interval '9 minutes' where username = 'owner';
select tst.eq(ph.lic_password_set('owner', tst.reply('P', 'owner'), 'made-up-3') ->> 'username', 'owner', 'اتغيّرت');
select tst.eq((select (r ->> 'role') || (r ->> 'must_change') from (select ph.login('owner', 'made-up-3') as r) x), 'ownerfalse', 'ودخل بيها');
select tst.eq(ph.lic_password_set('owner', '1111111111', 'made-up-4') ->> 'error', 'اطلب الكود الأول', 'والكود مايتستعملش مرتين');
select ph.lic_password_ask('maint');
select tst.eq(ph.lic_password_set('maint', tst.reply('P', 'maint'), 'made-up-5') ->> 'error', 'اكتب اسمك', 'مندوب جديد: اسمه لازم');
select tst.eq(ph.lic_password_set('maint', tst.reply('P', 'maint'), 'made-up-5', 'مندوب تاني') ->> 'username', 'fix1', 'مندوب جديد استلم');
select tst.eq((select (r ->> 'name') || (r ->> 'role') from (select ph.login('fix1', 'made-up-5') as r) x), 'مندوب تانيmaint', 'ودخل باسمه');
delete from ph.login_log; delete from ph.staff where role = 'maint'; delete from auth.users where username = 'fix1'; select ph.lic_password_ask('maint');
select tst.eq(ph.lic_password_set('maint', tst.reply('P', 'maint'), 'made-up-6', 'مندوب', 'owner') ->> 'error' like '%اسم تاني%', true, 'اسم دخول موجود');
select tst.eq(ph.lic_password_set('maint', tst.reply('P', 'maint'), 'made-up-6', 'مندوب', 'fix9') ->> 'username', 'fix9', 'نسخة قديمة من غير يوزر صيانة: بيتعمل بالكود');
-- كلمة السر المؤقتة
update auth.users set must_change = true where username = 'owner'; select tst.sub('owner'); set role authenticated;
select ph.change_password('made-up-3', 'made-up-7'); reset role;
select tst.eq((select must_change from auth.users where username = 'owner'), false, 'غيّرها: مابيطلبش تاني');

-- ---------- الفولدر اتنقل لجهاز تاني، والدفتر اتبدّل بنسخة ----------
delete from auth.lic_asks; delete from auth.lic; select auth.lic_begin('7KD2M', 'new', '1.0.1', true);
select tst.eq(auth.lic_moved('7KD2M'), false, 'نفس الجهاز: مفيش حاجة'); select tst.eq(auth.lic_moved('AB12Z'), true, 'جهاز تاني');
select tst.eq(tst.kinds() || (ph.lic_status() ->> 'device') || tst.ask('days') || (ph.lic_status() ->> 'locked'), 'reinstall,trialAB12Z5false', 'بيطلب كود برقم الجهاز الجديد، ومعاه 5 أيام');
select tst.eq(substr(tst.ask('code'), 33, 5), 'AB12Z', 'والكود نفسه برقم الجهاز الجديد');
select auth.lic_known(true); select tst.eq(ph.lic_status() ->> 'hard', 'true', 'وفي المهلة دي لو اتمسح واتنزّل تاني: مقفول في ساعتها');
select tst.eq(ph.lic_activate(tst.reply('S')) ->> 'locked', 'false', 'واتفتح بالكود'); select auth.lic_ask('maint', auth.lic_end(5), 'مندوب');
select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);
create temp table was as select auth.lic_export() as j, (select count(*) from ph.maint_log) as n, (select u.id from auth.users u where u.username = 'fix9') as id;
select auth.lic_import((select j from was));
select tst.eq(auth.lic_export() -> 'lic' = (select j -> 'lic' from was) and auth.lic_export() -> 'asks' = (select j -> 'asks' from was) and (select count(*) from ph.maint_log) = (select n from was), true, 'رجع على نفسه: زي ما هو، والسجل ماتكررش');
-- نسخة من جهاز تاني: صيانة تانية، وتجربة خلصانة، ويوزر عادي بنفس اسم الصيانة
delete from auth.lic_asks; delete from auth.lic; delete from ph.maint_log; delete from ph.login_log; delete from ph.staff where role = 'maint'; delete from auth.users where username = 'fix9';
select auth.lic_begin('ZZZZZ', 'reinstall'); select auth.bootstrap_maint('old-one', 'made-up-8', 'صيانة قديمة'); insert into ph.maint_log (who, what) values ('صيانة قديمة', 'من النسخة');
insert into auth.users (username, password_hash) values ('fix9', auth.hash_password('made-up-9'));
select auth.lic_import((select j from was));
select tst.eq((ph.lic_status() ->> 'device') || (ph.lic_status() ->> 'edition') || (ph.lic_status() ->> 'locked') || tst.kinds(), 'AB12Zstandalonefalsemaint', 'التفعيل بتاع الجهاز، مش بتاع النسخة');
select tst.eq((select string_agg(u.username || ':' || s.active, ',' order by s.active, u.username) from ph.staff s join auth.users u on u.id = s.user_id where s.role = 'maint') ~ '^old-one-[0-9a-f]{5}:false,fix9-1:true$', true, 'صيانة النسخة وقفت، وبتاعة الجهاز مكانها');
select tst.eq((select r ->> 'role' from (select ph.login('fix9-1', 'made-up-6') as r) x), 'maint', 'وبتدخل بكلمة سرها'); select tst.eq(ph.login('old-one', 'made-up-8') ? 'token', false, 'والقديمة لأ');
select tst.eq((select u.id from auth.users u where u.username = 'fix9-1') = (select id from was), true, 'والمفتاح اللي معاها لسه شغال');
select tst.eq((select count(*) from ph.maint_log where what = 'من النسخة') + (select count(*) from ph.maint_log where what = 'الدفتر اتنقل لجهاز تاني'), 2::bigint, 'والسجلين مع بعض');
delete from auth.lic_asks; delete from auth.lic; select auth.lic_import((select auth.lic_export())); select tst.eq((ph.lic_status() ->> 'on'), 'false', 'من غير تفعيل: مفيش حاجة بتتنقل');
select auth.lic_begin('7KD2M', 'new', '1.0.1', true);

-- مفيش دالة من دوال القفل مفتوحة لحد غير المقصود
select tst.eq((select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('auth', 'ph') and has_function_privilege('anon', p.oid, 'execute') and p.proname ~ '^(lic_|maint_|owner_phone|bootstrap_|staff_guard|users_pass)'), 'lic_activate,lic_password_ask,lic_password_set,lic_status', 'من غير دخول: شاشة الكود بس');
select tst.eq((select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('auth', 'ph') and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
    and p.proname ~ '^(lic_|maint_|owner_phone|bootstrap_|staff_guard|users_pass)'), 'maint_enter,maint_log_list,maint_tool,maint_users,owner_phone', 'وبعد الدخول: شاشة الصيانة بس');
select tst.eq(count(*), 0::bigint, 'وجداول القفل مقفولة') from (values ('auth.lic'), ('auth.lic_asks'), ('ph.maint_log')) t (n)
  where has_table_privilege('anon', t.n, 'select, insert, update, delete') or has_table_privilege('authenticated', t.n, 'select, insert, update, delete');
