-- Preserve the exercise set count prescribed by the plan at session time.
-- Existing session rows remain readable and have no assumed target count.
alter table public.logged_exercises
  add column if not exists target_sets integer;
