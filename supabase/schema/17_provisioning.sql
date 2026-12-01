-- ============================================================================
-- 17_provisioning.sql — seed a brand-new user's own data from the catalogs
-- Call once at onboarding:  select public.seed_user_defaults(auth.uid());
-- (exposed to the backend via RPC). Idempotent — safe to call again.
-- Depends on: all catalog (02-06) + per-user (07-16) tables.
-- ============================================================================

create or replace function public.seed_user_defaults(uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only the owner (or the service role) may provision a given user.
  if auth.uid() is not null and auth.uid() <> uid then
    raise exception 'not authorized to seed another user';
  end if;

  -- settings + profile + targets --------------------------------------------
  insert into public.user_settings (user_id) values (uid)
    on conflict (user_id) do nothing;

  -- NOTE: baselines are intentionally EMPTY here — they are the user's own
  -- onboarding input, not canned defaults. Seeding fake values ('8-10 strict',
  -- '120' handstand, '10 km in 50-60 min', …) made the dashboard show made-up
  -- "current status". Onboarding fills these in; until then they read blank/0.
  insert into public.athlete_profile (
    user_id, name, height_cm, weight_kg, training_days_per_week, session_minutes,
    rest_day, equipment, objectives,
    bl_pull_ups, bl_dips, bl_push_ups, bl_total_push_ups,
    bl_l_sit_seconds, bl_wall_handstand_seconds, bl_running, bl_injuries, start_date
  ) values (
    uid, 'Athlete', 181, 70, 6, 90, 'Sunday',
    array['Gymnastic rings','Pull-up bars','5 kg weights','Planned weighted vest (up to 25 kg)'],
    (select coalesce(array_agg(label order by sort), '{}') from public.objective_catalog),
    '', '', '', '',
    0, 0, '', '', current_date
  ) on conflict (user_id) do nothing;

  insert into public.nutrition_targets (user_id) values (uid)
    on conflict (user_id) do nothing;

  -- weekly plan (clone the template) -----------------------------------------
  insert into public.user_plan_days (user_id, key, label, title, focus, is_rest, sort)
  select uid, d.key, d.label, d.title, d.focus, d.is_rest, d.sort
  from public.plan_template_days d
  on conflict (user_id, key) do nothing;

  insert into public.user_plan_sections (user_id, id, day_key, name, sort)
  select uid, s.id, s.day_key, s.name, s.sort
  from public.plan_template_sections s
  on conflict (user_id, id) do nothing;

  insert into public.user_plan_exercises
    (id, user_id, day_key, section_id, sort, name, metric, sets, reps,
     hold_seconds, rest_seconds, notes, skill_tag, image_url)
  select e.id, uid, e.day_key, e.section_id, e.sort, e.name, e.metric, e.sets, e.reps,
         e.hold_seconds, e.rest_seconds, e.notes, e.skill_tag, e.image_url
  from public.plan_template_exercises e
  on conflict (user_id, id) do nothing;

  -- skills + ladders ---------------------------------------------------------
  insert into public.user_skills (user_id, skill_id, name, vis, pct, cur_step, pr, note)
  select uid, s.id, s.name, s.vis, 0, 0, '', coalesce(s.note, '')
  from public.skill_catalog s
  on conflict (user_id, skill_id) do nothing;

  insert into public.user_skill_steps (user_id, skill_id, step_index, label)
  select uid, st.skill_id, st.step_index, st.label
  from public.skill_catalog_steps st
  on conflict (user_id, skill_id, step_index) do nothing;

  -- programme progress rows (empty notes) ------------------------------------
  insert into public.user_programme_progress (user_id, week, notes)
  select uid, t.week, '' from public.programme_template t
  on conflict (user_id, week) do nothing;

  -- roadmap milestones -------------------------------------------------------
  insert into public.user_milestones (user_id, milestone_id, title, phase, achieved, sort)
  select uid, m.id, m.title, m.phase, false, m.sort
  from public.milestone_catalog m
  on conflict (user_id, milestone_id) do nothing;

  -- academy planner defaults (data/seed.ts DEFAULT_ACAD) ---------------------
  insert into public.academy_plan (user_id, rent, instr, util, mkt, ins, misc, setup)
  values (uid, 60000, 45000, 8000, 10000, 3000, 5000, 150000)
  on conflict (user_id) do nothing;

  insert into public.academy_equipment (user_id, name, qty, unit_cost, included, sort)
  select uid, v.name, v.qty, v.unit_cost, v.included, v.sort
  from (values
    ('Pull-up rig / bars', 2, 45000, true, 1),
    ('Parallettes', 8, 4500, true, 2),
    ('Gymnastic rings', 8, 3000, true, 3),
    ('Floor mats (sq ft)', 400, 90, true, 4),
    ('Resistance bands', 20, 600, false, 5),
    ('Wall bars / handstand wall', 1, 40000, false, 6)
  ) as v(name, qty, unit_cost, included, sort)
  where not exists (select 1 from public.academy_equipment ae where ae.user_id = uid);

  insert into public.academy_levels (user_id, level, members, monthly_fee, sort)
  select uid, v.level, v.members, v.fee, v.sort
  from (values
    ('Beginner', 14, 3000, 1),
    ('Intermediate', 10, 3500, 2),
    ('Advanced', 8, 4500, 3),
    ('Freestyle', 8, 4500, 4)
  ) as v(level, members, fee, sort)
  on conflict (user_id, level) do nothing;

  insert into public.academy_milestones (user_id, label, done, sort)
  select uid, v.label, false, v.sort
  from (values
    ('Define curriculum & levels', 1),
    ('Complete coaching certification', 2),
    ('Pick a location & budget', 3),
    ('Secure equipment quotes', 4),
    ('Pilot classes with a small group', 5),
    ('Legal, licence & insurance', 6),
    ('Launch plan & brand', 7),
    ('Open the academy', 8)
  ) as v(label, sort)
  where not exists (select 1 from public.academy_milestones am where am.user_id = uid);

  -- mark onboarded
  update public.user_settings set onboarded = true where user_id = uid;
  update public.profiles set onboarded = true where id = uid;
end;
$$;

revoke all on function public.seed_user_defaults(uuid) from public;
grant execute on function public.seed_user_defaults(uuid) to authenticated;
