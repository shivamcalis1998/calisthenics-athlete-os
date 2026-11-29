-- ============================================================================
-- seed/04_metrics.sql — metric categories + metric definitions
-- Source: data/metrics.ts DEFAULT_METRICS + METRIC_CATEGORY_LABELS
-- Idempotent.
-- ============================================================================

insert into public.metric_category (id, label, sort) values
  ('strength','Strength',1),
  ('static','Static Skills',2),
  ('balance','Balance',3),
  ('endurance','Endurance',4),
  ('body','Body Measurements',5)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;

insert into public.metric_catalog (id, label, unit, category, higher_is_better, sort) values
  ('m-pullups','Pull-ups (max)','reps','strength',true,1),
  ('m-dips','Dips (max)','reps','strength',true,2),
  ('m-pushups','Push-ups (continuous)','reps','strength',true,3),
  ('m-wpullups','Weighted pull-up','kg added','strength',true,4),
  ('m-wdips','Weighted dip','kg added','strength',true,5),
  ('m-squats','Squats (max)','reps','strength',true,6),
  ('m-bss','Bulgarian split squat','reps/leg','strength',true,7),

  ('m-planche','Planche hold','sec','static',true,8),
  ('m-frontlever','Front lever hold','sec','static',true,9),
  ('m-backlever','Back lever hold','sec','static',true,10),
  ('m-lsit','L-sit','sec','static',true,11),
  ('m-vsit','V-sit','sec','static',true,12),
  ('m-flag','Human flag hold','sec','static',true,13),

  ('m-wallhs','Wall handstand','sec','balance',true,14),
  ('m-freehs','Freestanding handstand','sec','balance',true,15),
  ('m-hswalk','Handstand walk','steps','balance',true,16),

  ('m-run1k','1 km run','min','endurance',false,17),
  ('m-run5k','5 km run','min','endurance',false,18),
  ('m-run10k','10 km run','min','endurance',false,19),
  ('m-skip','Skipping (unbroken)','skips','endurance',true,20),

  ('m-weight','Bodyweight','kg','body',true,21),
  ('m-waist','Waist','cm','body',false,22),
  ('m-chest','Chest','cm','body',true,23),
  ('m-shoulders','Shoulders','cm','body',true,24),
  ('m-arms','Arms','cm','body',true,25),
  ('m-thighs','Thighs','cm','body',true,26),
  ('m-bodyfat','Body fat (est.)','%','body',false,27)
on conflict (id) do update set
  label = excluded.label, unit = excluded.unit, category = excluded.category,
  higher_is_better = excluded.higher_is_better, sort = excluded.sort;
