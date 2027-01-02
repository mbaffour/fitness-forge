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
  'gm-bricks': '<rect x="3" y="4" width="8" height="4" rx="1" /><rect x="13" y="4" width="8" height="4" rx="1" /><circle cx="13" cy="13.5" r="1.6" /><path d="M7 20h10" />',
  'gm-stack': '<rect x="7" y="4" width="10" height="4" rx="1" /><rect x="5" y="10" width="14" height="4" rx="1" /><rect x="3" y="16" width="18" height="4" rx="1" />',
  'gm-hurdles': '<path d="M2 20h20" /><path d="M14 20v-7h6v7" /><path d="M3 14c2-6 6-8 10-5" /><circle cx="5" cy="6" r="1.800" />',
  'gm-hop': '<path d="M3 20h7" /><path d="M14 14h7" /><path d="M4 8h6" /><path d="M7 17c1-4 4-7 9-6" /><path d="M13.500 9 16 11l-2 2.500" />',
  'gm-cross': '<path d="M12 21V3" /><path d="m8.500 6.500 3.500-3.500 3.500 3.500" /><rect x="2" y="9" width="6" height="4" rx="1" /><rect x="16" y="14" width="6" height="4" rx="1" />',
  'gm-dust': '<circle cx="7" cy="6" r="3" /><circle cx="17" cy="6" r="3" /><path d="M12 12v3" /><path d="M9 21v-2a3 3 0 0 1 6 0v2z" />',
  'gm-whack': '<path d="M3 20h18" /><path d="M7 20v-4a5 5 0 0 1 10 0v4" /><path d="M9.500 11a2.500 2.500 0 1 1 5 0" /><path d="M4 8 2.500 6.500" /><path d="M20 8l1.500-1.500" />',
  'gm-catch': '<circle cx="12" cy="6" r="3" /><path d="M12 11v2" /><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />',
  'gm-lanes': '<path d="M8 3v18" /><path d="M16 3v18" /><circle cx="12" cy="17" r="1.8" /><rect x="2.5" y="5" width="3" height="4" rx="0.8" /><rect x="18.5" y="10" width="3" height="4" rx="0.8" />',
  'gm-ttt': '<path d="M9 3v18" /><path d="M15 3v18" /><path d="M3 9h18" /><path d="M3 15h18" />',
  'gm-four': '<circle cx="5" cy="19" r="2.2" /><circle cx="9.7" cy="14.3" r="2.2" /><circle cx="14.4" cy="9.6" r="2.2" /><circle cx="19" cy="5" r="2.2" />',
  'gm-reversi': '<circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />',
  'gm-sudoku': '<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 3v18" /><path d="M3 9h18" /><path d="M3 15h18" /><path d="M6.800 6h1.200" /><path d="M16 12h1.200" /><path d="M6.800 18h1.200" />',
  'gm-mines': '<path d="M12 3.500 21.500 20h-19z" /><path d="M12 10v4" /><path d="M12 17v.100" />',
  'gm-tiles': '<rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" />',
  'gm-flood': '<path d="M12 3c3.500 4.200 6 7.200 6 10.500a6 6 0 0 1-12 0C6 10.200 8.500 7.200 12 3z" /><path d="M9 14a3 3 0 0 0 3 3" />',
  'gm-cards': '<rect x="3" y="6" width="11" height="15" rx="2" /><path d="M9 3h9a2.500 2.500 0 0 1 2.500 2.500V16" /><path d="M8.500 11v5" />',
  'gm-letters': '<path d="M3 19h4" /><path d="M10 19h4" /><path d="M17 19h4" /><path d="M10.200 14 12 8l1.800 6" /><path d="M10.800 12h2.400" />',
  'gm-ladder': '<path d="M7 3v18" /><path d="M17 3v18" /><path d="M7 7h10" /><path d="M7 12h10" /><path d="M7 17h10" />',
  'gm-mixed': '<path d="M3 7h4l9 10h5" /><path d="M3 17h4l2.500-2.800" /><path d="M13 10l3-3h5" /><path d="M18.500 4.500 21 7l-2.500 2.500" /><path d="M18.500 14.500 21 17l-2.500 2.500" />',
  'gm-ink': '<circle cx="12" cy="12" r="9" /><circle cx="8.5" cy="10" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="15.5" cy="10" r="1" /><path d="M8 15.500c2.500 1.800 5.500 1.800 8 0" />',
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
