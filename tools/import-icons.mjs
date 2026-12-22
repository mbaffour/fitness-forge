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
  '🏃': 'person-running', '🚶': 'person-walking', '🚴': 'person-cycling', '🏊': 'person-swimming',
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
const NAMED = ['menu', 'chevron-left', 'chevron-right', 'ellipsis', 'plus', 'trash-2', 'repeat-2', 'link-2', 'list-checks', 'circle-play', 'calculator'];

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
if (missing.length) { console.error('Missing / refused icons:', missing.join(', ')); process.exit(1); }

const out = `// GENERATED by tools/import-icons.mjs from lucide-static ${VERSION} — do not edit by hand.
// Icons: Lucide (https://lucide.dev), ISC License, © Lucide Icons and Contributors.
// Each value is the inner markup of a 24×24, stroke="currentColor" icon.

export const ICONS = ${JSON.stringify(icons, null, 0).replace(/","/g, '",\n  "').replace(/^\{"/, '{\n  "').replace(/"\}$/, '"\n}')};

// Emoji (base character) → icon name. See tools/import-icons.mjs for why each was chosen.
export const EMOJI_ICON = ${JSON.stringify(MAP, null, 0).replace(/","/g, '", "')};
`;
fs.writeFileSync(new URL('../src/data/icons.js', import.meta.url), out);
console.log(`icons.js: ${Object.keys(icons).length} icons for ${Object.keys(MAP).length} emoji`);
