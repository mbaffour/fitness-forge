// What the first questions offer. By itself, so they can be asked before the
// exercise library has arrived (src/start.js).
export const EQUIPMENT_OPTIONS = [
  { id: 'full_gym',   label: 'Full gym',      desc: 'Barbells, machines, cables', icon: '🏋️' },
  { id: 'dumbbells',  label: 'Dumbbells only', desc: 'With a bench or the floor',        icon: '💪' },
  { id: 'bodyweight', label: 'Bodyweight',     desc: 'No equipment needed',        icon: '🤸' },
  { id: 'kettlebell', label: 'Kettlebell', desc: 'One or more, and your own weight', icon: 'ff-kettlebell' },
  { id: 'bands',      label: 'Resistance bands', desc: 'Bands and your own weight',  icon: 'ff-band' },
  { id: 'home_basic', label: 'Home gym',       desc: 'Dumbbells, bands, pull-up bar',    icon: '🏠' },
];
export const GOAL_OPTIONS = [
  { id: 'build_muscle',    label: 'Build muscle',          desc: 'Size and strength',           icon: '💪' },
  { id: 'lose_fat',        label: 'Lose fat',               desc: 'Get leaner, keep your muscle',     icon: '🔥' },
  { id: 'get_stronger',    label: 'Get stronger',           desc: 'Lift heavier on the big lifts', icon: '⚡' },
  { id: 'general_fitness', label: 'General fitness',        desc: 'Health and stamina',       icon: '❤️' },
  { id: 'athletic',        label: 'Athletic performance',   desc: 'Faster and more powerful for sport',  icon: '⚽' },
];
export const LEVEL_OPTIONS = [
  { id: 'beginner',     label: 'Beginner',     desc: 'Less than 6 months training',       icon: '🌱' },
  { id: 'intermediate', label: 'Intermediate', desc: '6 months – 2 years',                icon: '📈' },
  { id: 'advanced',     label: 'Advanced',     desc: 'Over 2 years, at home with the big lifts', icon: '🏆' },
];
export const DAYS_OPTIONS = [
  { id: 2, label: '2 days', desc: 'Whole body both days' },
  { id: 3, label: '3 days', desc: 'Whole body each day' },
  { id: 4, label: '4 days', desc: 'Upper body two days, lower body two days' },
  { id: 5, label: '5 days', desc: 'A push, a pull and a leg day, then upper and lower' },
  { id: 6, label: '6 days', desc: 'Push, pull and legs, twice. For experienced lifters' },
  { id: 'none', label: 'No weights for now', desc: 'I do a sport, classes or runs, and log them here' },
];
export const TIME_OPTIONS = [
  { id: 30, label: '30 minutes', desc: 'The main lifts, and small ones in turn' },
  { id: 45, label: '45 minutes', desc: 'Most of it, with shorter rests' },
  { id: 60, label: 'An hour', desc: 'Nearly everything' },
  { id: 'any', label: 'As long as it takes', desc: 'About 45 minutes at first, up to an hour and a half later' },
];
export const CARDIO_OPTIONS = [
  { id: 'none',     label: 'None',     desc: 'Strength only' },
  { id: 'light',    label: 'Light',    desc: 'Once or twice a week, easy' },
  { id: 'moderate', label: 'Moderate', desc: 'Three times a week, easy and hard' },
  { id: 'heavy',    label: 'Heavy',    desc: 'Four or five times a week' },
];
