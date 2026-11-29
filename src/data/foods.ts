import type { Food } from '@/store/types'

let c = 0
const fid = () => `food-${++c}`

function f(
  name: string,
  category: Food['category'],
  serving: string,
  calories: number,
  proteinG: number,
  carbsG: number,
  fatG: number,
): Food {
  return { id: fid(), name, category, serving, calories, proteinG, carbsG, fatG }
}

// Approximate values for common Indian foods. Clearly treated as a baseline
// database the user can edit. Values are per the stated serving.
export const DEFAULT_FOODS: Food[] = [
  // Protein
  f('Egg (whole)', 'protein', '1 egg', 72, 6.3, 0.4, 5),
  f('Egg whites', 'protein', '100 g', 52, 11, 0.7, 0.2),
  f('Paneer', 'protein', '100 g', 296, 18, 3.4, 23),
  f('Chicken breast (cooked)', 'protein', '100 g', 165, 31, 0, 3.6),
  f('Soy chunks (dry)', 'protein', '50 g', 173, 26, 17, 0.5),
  f('Dal (cooked)', 'protein', '1 bowl (150 g)', 150, 9, 20, 3),
  f('Rajma (cooked)', 'protein', '1 bowl (150 g)', 170, 10, 25, 2),
  f('Chole (cooked)', 'protein', '1 bowl (150 g)', 190, 10, 27, 4),
  f('Curd / Dahi', 'protein', '1 bowl (150 g)', 90, 5, 7, 5),
  f('Milk (toned)', 'protein', '250 ml', 125, 8, 12, 5),
  f('Tofu', 'protein', '100 g', 144, 15, 3, 9),
  f('Whey protein', 'protein', '1 scoop (30 g)', 120, 24, 3, 1.5),
  f('Roasted chana', 'protein', '50 g', 180, 10, 30, 3),

  // Carbs
  f('Cooked rice', 'carb', '1 bowl (150 g)', 195, 4, 42, 0.4),
  f('Roti (whole wheat)', 'carb', '1 medium', 110, 3, 22, 1),
  f('Oats (dry)', 'carb', '50 g', 190, 6.5, 33, 3.5),
  f('Banana', 'carb', '1 medium', 105, 1.3, 27, 0.4),
  f('Potato (boiled)', 'carb', '100 g', 87, 2, 20, 0.1),
  f('Apple', 'carb', '1 medium', 95, 0.5, 25, 0.3),
  f('Toast (whole wheat)', 'carb', '1 slice', 75, 3, 13, 1),

  // Fats
  f('Almonds', 'fat', '10 pieces', 70, 2.6, 2.4, 6),
  f('Peanuts', 'fat', '30 g', 170, 7, 5, 14),
  f('Mixed seeds', 'fat', '15 g', 85, 3, 3, 7),
  f('Peanut butter', 'fat', '1 tbsp (16 g)', 95, 4, 3, 8),
  f('Cooking oil', 'fat', '1 tsp (5 ml)', 45, 0, 0, 5),
  f('Ghee', 'fat', '1 tsp (5 g)', 45, 0, 0, 5),

  // Veg / other
  f('Mixed vegetables (cooked)', 'veg', '1 bowl (150 g)', 80, 3, 12, 2),
  f('Green salad', 'veg', '1 bowl', 35, 2, 6, 0.3),
]

// Quick-add foods (approximate per-serving) ported from the reference.
// [name, kcal, protein, carbs, fat]
export const QUICK_FOODS: [string, number, number, number, number][] = [
  ['Poha with peanuts', 330, 8, 52, 10], ['Idli × 3 with sambar', 300, 10, 58, 3], ['Egg bhurji × 3 eggs', 280, 20, 3, 21],
  ['Chicken curry + 2 roti', 620, 42, 55, 22], ['Dal + rice bowl', 480, 18, 82, 8], ['Paneer tikka (150 g)', 360, 24, 8, 26],
  ['Whey shake', 130, 25, 3, 2], ['Curd bowl (200 g)', 130, 8, 10, 6], ['Banana', 105, 1, 27, 0],
]
