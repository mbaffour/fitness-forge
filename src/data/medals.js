// Which rendered medal goes with which badge icon: media/medals/<name>-<tier>.webp.
// Made in Blender by tools/medals/render.mjs from the app's own icons. An icon
// that is not here gets the drawn disc.
export const MEDAL_ICONS = {
  '🏋': 'ff-barbell', '🏗': 'hammer', '🏆': 'trophy', '🔥': 'flame', '🗓': 'calendar', '🧘': 'person-arms-spread',
  '🫀': 'heart-pulse', '🗺': 'map', '📜': 'scroll-text', '📏': 'ruler', '🥗': 'salad', '🌙': 'moon', '🌅': 'sunrise',
  '🦉': 'bird', '🎖': 'medal', '🎯': 'target', '💪': 'biceps-flexed', '🏃': 'person-running', '🧱': 'brick-wall', '⏱': 'timer',
};
export const medalSrc = (icon, tier) => {
  const name = MEDAL_ICONS[String(icon).replace(/️/g, '')];
  return name && tier >= 1 && tier <= 4 ? `media/medals/${name}-${tier}.webp` : '';
};
