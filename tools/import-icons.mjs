// ═══════════════════════════════════════════
//   import-icons.mjs — emoji → monochrome icons (Lucide, ISC)
// ═══════════════════════════════════════════
//
// The UI used ~120 different colour emoji as icons (🏃 💪 🎯 🧘 …). They
// render differently on every platform, clash with a one-accent machinist
// panel, and read as generated. This maps each one to a Lucide icon and
// writes only the icons actually used into src/data/icons.js, so the app
// still ships no dependency and works offline.
//
// Usage:  npm pack lucide-static@<version>; tar -xzf lucide-static-*.tgz
//         node tools/import-icons.mjs <path to package/icons> [version]
//
// Lucide is ISC-licensed (© Lucide Icons and Contributors); the notice is
// kept in ATTRIBUTION.md and at the top of the generated file.
//
// Symbols that are already monochrome text in Fira Code (✓ ✕ ▶ ◀ ★ ☆ ↗ ↩ ↔
// ✎ ✏ ❚ ✗ ✦ ⚑ ☰ ☾ ⏭ 〰) are deliberately NOT mapped — they are type, not
// pictures, and stay as they are.

import fs from 'fs';
import path from 'path';

const DIR = process.argv[2];
const VERSION = process.argv[3] || 'unknown';
if (!DIR || !fs.existsSync(DIR)) { console.error('usage: node tools/import-icons.mjs <lucide-static/icons dir> [version]'); process.exit(1); }

// Emoji (base character, without U+FE0F / ZWJ modifiers) → Lucide icon name.
// Chosen for what the emoji MEANS where the app uses it, not what it depicts:
// 🦵 marks leg training (footprints), 🧘 and 🤸 mark stretching and mobility
// (arms spread), 🏟 marks track laps (repeat).
const MAP = {
  '🔥': 'flame', '⚡': 'zap', '💥': 'zap', '💪': 'biceps-flexed', '🏋': 'dumbbell',
  '🏃': 'person-running', '🚶': 'person-walking', '🦽': 'person-wheelchair', '🚴': 'person-cycling', '🏊': 'person-swimming',
  '🧘': 'person-arms-spread', '🤸': 'person-arms-spread', '🙆': 'person-arms-spread', '🍑': 'person-standing', '🦸': 'shield',
  '🦵': 'footprints', '🦶': 'footprints', '🦒': 'footprints', '🦿': 'bone', '🚣': 'sailboat', '🧗': 'mountain-snow', '🎿': 'mountain-snow',
  '🥾': 'mountain', '⛰': 'mountain', '🪨': 'mountain', '🗿': 'brick-wall', '🧱': 'brick-wall',
  '🎯': 'target', '🏆': 'trophy', '🎖': 'medal', '🏅': 'medal', '🥇': 'medal', '🎗': 'ribbon', '👑': 'crown',
  '⭐': 'star', '🌟': 'star', '✨': 'sparkles', '🎉': 'party-popper', '🙌': 'party-popper',
  '⏱': 'timer', '⏲': 'timer', '⏸': 'pause', '⏹': 'square',
  '📈': 'trending-up', '📊': 'chart-column', '🗓': 'calendar', '📅': 'calendar',
  '⚠': 'triangle-exclamation-point', '🚧': 'construction', '🔒': 'lock', '💡': 'lightbulb',
  '⚙': 'settings', '🔧': 'wrench', '🛠': 'wrench', '🔩': 'bolt', '🔨': 'hammer', '⚒': 'hammer', '🏗': 'hammer', '🗡': 'sword',
  '🛡': 'shield', '🤝': 'handshake', '🔌': 'plug', '⛓': 'link', '🪢': 'link',
  '📍': 'map-pin', '🗺': 'map', '🏠': 'house', '🏟': 'repeat', '🗼': 'tower-control', '🎡': 'ferris-wheel', '🏖': 'umbrella',
  '⚽': 'volleyball', '🏀': 'basketball', '🎾': 'tennis-ball', '🥊': 'boxing-glove', '🤛': 'boxing-glove', '🥏': 'disc', '💃': 'activity',
  '🥗': 'salad', '🍗': 'drumstick', '🐮': 'beef', '🥤': 'cup-soda', '💧': 'droplet', '🚿': 'shower-head',
  '🧊': 'snowflake', '🛷': 'snowflake', '🌀': 'tornado', '💨': 'wind', '🫁': 'wind', '🌱': 'sprout', '🌅': 'sunrise',
  '🌙': 'moon', '🌗': 'moon', '😴': 'moon', '💤': 'moon', '🛌': 'bed', '🦉': 'bird', '🦩': 'bird', '🦋': 'bug', '🐛': 'bug', '🐞': 'bug',
  '❤': 'heart', '🫀': 'heart-pulse', '🩹': 'bandage', '🪜': 'stairs-arrow-up-right',
  '🔀': 'shuffle', '🔄': 'refresh-cw', '🔙': 'arrow-left', '🚀': 'rocket', '⚓': 'anchor',
  '🎒': 'backpack', '🧳': 'luggage', '🪑': 'armchair', '💺': 'armchair', '🛋': 'sofa', '💍': 'gem',
  '📋': 'clipboard-list', '📏': 'ruler', '📐': 'ruler', '📜': 'scroll-text', '🧻': 'scroll-text', '📚': 'library', '📖': 'book-open',
  '🔔': 'bell', '🗑': 'trash', '💾': 'save', '📲': 'smartphone', '📷': 'camera', '🖼': 'image', '🎞': 'film', '🔍': 'search',
  '📥': 'download', '📤': 'upload', '📦': 'package', '🫙': 'package', '⚖': 'scale', '✅': 'circle-check',
  'ℹ': 'info', '🔵': 'circle', '🔺': 'triangle', '😐': 'face-neutral', '🙂': 'face-slightly-smiling', '😄': 'face-grinning',
};

const inner = (svg) => svg
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/\s*\n\s*/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

// Used by name through icon('…'), with no emoji behind them.
const NAMED = ['menu', 'chevron-left', 'chevron-right', 'ellipsis', 'plus', 'trash-2', 'repeat-2', 'link-2', 'list-checks', 'circle-play', 'calculator', 'sliders-horizontal', 'warehouse', 'dumbbell', 'house', 'circle', 'person-standing'];

// Gym kit Lucide does not have. Drawn for Fitness Forge on the same 24px grid
// and 2px round stroke; the sofa, bell and gem that stood in for a bench, a
// kettlebell and rings said nothing.
const OWN = {
  'ff-play': '<path d="M8 5.5v13a.6.6 0 0 0 .92.5l10-6.5a.6.6 0 0 0 0-1l-10-6.5a.6.6 0 0 0-.92.5z" fill="currentColor" />',
  'ff-kettlebell': '<path d="M8.2 10.2 7 5.8A2.2 2.2 0 0 1 9.1 3h5.8A2.2 2.2 0 0 1 17 5.8l-1.2 4.4" /><circle cx="12" cy="15" r="6" />',
  'ff-barbell': '<path d="M2 12h20" /><path d="M6 6v12" /><path d="M18 6v12" /><path d="M3.5 9v6" /><path d="M20.5 9v6" />',
  'ff-bench': '<path d="M2 11h20" /><path d="M2 14h20" /><path d="M2 11v3" /><path d="M22 11v3" /><path d="M6 14v6" /><path d="M18 14v6" /><path d="M4 20h4" /><path d="M16 20h4" />',
  'ff-band': '<rect x="2" y="7.5" width="20" height="9" rx="4.5" /><rect x="5.5" y="10.75" width="13" height="2.5" rx="1.25" />',
  'ff-rings': '<path d="M7 2v10" /><path d="M17 2v10" /><circle cx="7" cy="16" r="4" /><circle cx="17" cy="16" r="4" />',
  'ff-pullup-bar': '<path d="M4 21V5" /><path d="M20 21V5" /><path d="M2 5h20" /><path d="M9 5v4" /><path d="M15 5v4" />',
  'ff-cable': '<rect x="3" y="3" width="7" height="18" rx="1" /><path d="M3 11h7" /><path d="M3 15h7" /><path d="M10 5h7v8" /><path d="M14 17l3-4 3 4z" />',
  'ff-machine': '<rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M12 3v7" /><path d="M8 10h8" /><path d="M8 14h8" /><path d="M8 18h8" />',
  'ff-ab-wheel': '<circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.5" /><path d="M2 12h8.5" /><path d="M13.5 12H22" />',
  'ff-med-ball': '<circle cx="12" cy="12" r="9" /><path d="M5.6 5.6c3.5 3.5 3.5 9.300 0 12.800" /><path d="M18.400 5.600c-3.500 3.500-3.500 9.300 0 12.800" />',
};

const icons = {};
const missing = [];
for (const name of new Set([...Object.values(MAP), ...NAMED])) {
  const f = path.join(DIR, `${name}.svg`);
  if (!fs.existsSync(f)) { missing.push(name); continue; }
  const body = inner(fs.readFileSync(f, 'utf8'));
  // Paths and simple shapes only: anything else did not come from Lucide's
  // icon set and is refused rather than shipped.
  if (!/^(<(path|circle|rect|line|polyline|polygon|ellipse)\b[^<>]*\/>)+$/.test(body)) { missing.push(`${name} (unexpected markup)`); continue; }
  icons[name] = body;
}
Object.assign(icons, OWN);
if (missing.length) { console.error('Missing / refused icons:', missing.join(', ')); process.exit(1); }

const out = `// GENERATED by tools/import-icons.mjs from lucide-static ${VERSION} — do not edit by hand.
// Icons: Lucide (https://lucide.dev), ISC License, © Lucide Icons and Contributors.
// The ff-* icons are drawn for Fitness Forge (MIT, like the app).
// Each value is the inner markup of a 24×24, stroke="currentColor" icon.

export const ICONS = ${JSON.stringify(icons, null, 0).replace(/","/g, '",\n  "').replace(/^\{"/, '{\n  "').replace(/"\}$/, '"\n}')};

// Emoji (base character) → icon name. See tools/import-icons.mjs for why each was chosen.
export const EMOJI_ICON = ${JSON.stringify(MAP, null, 0).replace(/","/g, '", "')};
`;
fs.writeFileSync(new URL('../src/data/icons.js', import.meta.url), out);
console.log(`icons.js: ${Object.keys(icons).length} icons for ${Object.keys(MAP).length} emoji`);
