-- ============================================================================
-- seed/03_foods.sql — baseline food database + quick-add foods
-- Source: data/foods.ts DEFAULT_FOODS + QUICK_FOODS
-- Idempotent.
-- ============================================================================

insert into public.food_catalog (id, name, category, serving, calories, protein_g, carbs_g, fat_g, is_quick, sort) values
  -- Protein
  ('food-1','Egg (whole)','protein','1 egg',72,6.3,0.4,5,false,1),
  ('food-2','Egg whites','protein','100 g',52,11,0.7,0.2,false,2),
  ('food-3','Paneer','protein','100 g',296,18,3.4,23,false,3),
  ('food-4','Chicken breast (cooked)','protein','100 g',165,31,0,3.6,false,4),
  ('food-5','Soy chunks (dry)','protein','50 g',173,26,17,0.5,false,5),
  ('food-6','Dal (cooked)','protein','1 bowl (150 g)',150,9,20,3,false,6),
  ('food-7','Rajma (cooked)','protein','1 bowl (150 g)',170,10,25,2,false,7),
  ('food-8','Chole (cooked)','protein','1 bowl (150 g)',190,10,27,4,false,8),
  ('food-9','Curd / Dahi','protein','1 bowl (150 g)',90,5,7,5,false,9),
  ('food-10','Milk (toned)','protein','250 ml',125,8,12,5,false,10),
  ('food-11','Tofu','protein','100 g',144,15,3,9,false,11),
  ('food-12','Whey protein','protein','1 scoop (30 g)',120,24,3,1.5,false,12),
  ('food-13','Roasted chana','protein','50 g',180,10,30,3,false,13),
  -- Carbs
  ('food-14','Cooked rice','carb','1 bowl (150 g)',195,4,42,0.4,false,14),
  ('food-15','Roti (whole wheat)','carb','1 medium',110,3,22,1,false,15),
  ('food-16','Oats (dry)','carb','50 g',190,6.5,33,3.5,false,16),
  ('food-17','Banana','carb','1 medium',105,1.3,27,0.4,false,17),
  ('food-18','Potato (boiled)','carb','100 g',87,2,20,0.1,false,18),
  ('food-19','Apple','carb','1 medium',95,0.5,25,0.3,false,19),
  ('food-20','Toast (whole wheat)','carb','1 slice',75,3,13,1,false,20),
  -- Fats
  ('food-21','Almonds','fat','10 pieces',70,2.6,2.4,6,false,21),
  ('food-22','Peanuts','fat','30 g',170,7,5,14,false,22),
  ('food-23','Mixed seeds','fat','15 g',85,3,3,7,false,23),
  ('food-24','Peanut butter','fat','1 tbsp (16 g)',95,4,3,8,false,24),
  ('food-25','Cooking oil','fat','1 tsp (5 ml)',45,0,0,5,false,25),
  ('food-26','Ghee','fat','1 tsp (5 g)',45,0,0,5,false,26),
  -- Veg / other
  ('food-27','Mixed vegetables (cooked)','veg','1 bowl (150 g)',80,3,12,2,false,27),
  ('food-28','Green salad','veg','1 bowl',35,2,6,0.3,false,28),
  -- Quick-add foods (category estimated; macros from QUICK_FOODS)
  ('qf-1','Poha with peanuts','carb','1 plate',330,8,52,10,true,101),
  ('qf-2','Idli × 3 with sambar','carb','3 idli',300,10,58,3,true,102),
  ('qf-3','Egg bhurji × 3 eggs','protein','3 eggs',280,20,3,21,true,103),
  ('qf-4','Chicken curry + 2 roti','protein','1 plate',620,42,55,22,true,104),
  ('qf-5','Dal + rice bowl','carb','1 bowl',480,18,82,8,true,105),
  ('qf-6','Paneer tikka (150 g)','protein','150 g',360,24,8,26,true,106),
  ('qf-7','Whey shake','protein','1 shake',130,25,3,2,true,107),
  ('qf-8','Curd bowl (200 g)','protein','200 g',130,8,10,6,true,108),
  ('qf-9','Banana (quick)','carb','1 medium',105,1,27,0,true,109)
on conflict (id) do update set
  name = excluded.name, category = excluded.category, serving = excluded.serving,
  calories = excluded.calories, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g, is_quick = excluded.is_quick, sort = excluded.sort;
