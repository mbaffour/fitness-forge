// Draws the scene behind the top of the page for each theme that has one:
//   node tools/make-scenes.mjs   →   src/scenes/<theme>.svg
// 1200 × 500, the middle 600 is what a phone shows. Each fades into the page,
// and is kept quiet enough for text to be read over it (tools/test-themes.mjs
// measures that). A new scene also goes in PRECACHE in sw.js.
import fs from 'fs';
const out = new URL('../src/scenes/', import.meta.url);
const n = (x) => +x.toFixed(1);
const fade = (from = 45) => `<linearGradient id="f" x2="0" y2="1"><stop offset="${from}%" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="m"><path fill="url(#f)" d="M0 0h1200v500H0z"/></mask>`;
const svg = (defs, body, op, from) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500" width="1200" height="500"><defs>${fade(from)}${defs}</defs><g mask="url(#m)"><g opacity="${op}">${body}</g></g></svg>\n`;
const grad = (id, stops) => `<linearGradient id="${id}" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const ridge = (y, amp, step, seed) => { let d = `M0 500V${y}`; for (let x = step, i = 1; x <= 1200; x += step, i++) d += `L${x} ${n(y + Math.sin(i * 1.7 + seed) * amp + Math.sin(i * 0.6 + seed * 2) * amp)}`; return `${d}V500z`; };
// A sine as smooth curves.
const wave = (y, amp, len, off) => { let d = `M${-len + off} ${y}`; for (let x = -len + off; x < 1200 + len; x += len) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`; return d; };

const scenes = {
  // The sun going down behind the hills.
  sunset: () => svg(grad('s', [[0, '#51307a'], [0.32, '#c2457a'], [0.55, '#f0764f'], [1, '#ff9a5a']]),
    `<path fill="url(#s)" d="M0 0h1200v500H0z"/><circle cx="700" cy="205" r="84" fill="#ffd98a" opacity=".32"/><path fill="#7a2f62" d="${ridge(236, 13, 60, 1)}"/><path fill="#4a2050" d="${ridge(272, 16, 84, 4)}"/><path fill="#1a1025" d="${ridge(318, 14, 110, 2)}"/>`, 0.36, 40),
  // A road at night: a striped sun and a floor of light.
  neon: () => {
    const h = 235, v = Array.from({ length: 25 }, (_, i) => `M600 ${h}L${n(600 + (i - 12) * 190)} 500`).join(''), r = Array.from({ length: 11 }, (_, i) => `M0 ${n(h + 3 + i * i * 2.6)}H1200`).join('');
    const cut = Array.from({ length: 6 }, (_, i) => `<path fill="#0b0920" d="M560 ${150 + i * 15}h300v${2 + i * 1.6}H560z"/>`).join('');
    return svg(grad('s', [[0, '#e0902f'], [0.5, '#e24a90'], [1, '#a535e0']]), `<circle cx="710" cy="170" r="92" fill="url(#s)" opacity=".62"/>${cut}<path fill="#0b0920" d="M0 ${h}h1200v265H0z"/><path d="${v}${r}" stroke="#22b4d8" stroke-width="1.6" fill="none" opacity=".6"/><path d="M0 ${h}h1200" stroke="#d84a98" stroke-width="3"/>`, 0.34, 48);
  },
  // Painted lane markings.
  volt: () => svg('', Array.from({ length: 16 }, (_, i) => `<path fill="#d2ff2e" opacity="${n(0.25 + (i % 4) * 0.2)}" d="M${i * 96 - 120} 0h${14 + (i % 4) * 14}l-190 500h-${14 + (i % 4) * 14}z"/>`).join(''), 0.17, 10),
  // Light through shallow water.
  lagoon: () => svg('', [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="${wave(40 + i * 52, 26 + i * 3, 230 + i * 26, i * 47)}V500H-400z" fill="${['#1fb7bd', '#19a3b4', '#178ca5', '#137592', '#0f5f7c', '#0c4b66', '#0a3a52'][i]}" opacity=".55"/>`).join(''), 0.42, 30),
  // Mown stripes and the centre circle.
  pitch: () => svg('', `${Array.from({ length: 12 }, (_, i) => `<path fill="${i % 2 ? '#2c8449' : '#1f6d3a'}" d="M${i * 100} 0h100v500H${i * 100}z"/>`).join('')}<g fill="none" stroke="#f3efd9" stroke-width="5" opacity=".34"><circle cx="700" cy="150" r="118"/><path d="M700 0v500"/></g><circle cx="700" cy="150" r="7" fill="#f3efd9" opacity=".34"/>`, 0.36, 35),
  // A maze of dots, a few still to eat.
  arcade: () => {
    let d = ''; const px = 10, inv = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
    for (let y = 26; y < 470; y += 40) for (let x = 20; x < 1200; x += 40) d += `M${x} ${y}h6v6h-6z`;
    const ship = (x0, y0, c) => `<path fill="${c}" d="${inv.flatMap((r, y) => [...r].map((q, x) => (q === '#' ? `M${x0 + x * px} ${y0 + y * px}h${px}v${px}h-${px}z` : ''))).join('')}"/>`;
    return svg('', `<path fill="#ffd60a" d="${d}" opacity=".45"/><path fill="#0a0d2b" d="M480 60h460v130H480z"/>${ship(500, 84, '#3aa7cf')}${ship(655, 84, '#ff5d8f')}${ship(810, 84, '#4fae63')}`, 0.36, 45);
  },
  // Scoops and sprinkles.
  sherbet: () => {
    const c = ['#ff9eb5', '#ffd07a', '#8fe0c8', '#a9c6ff']; let s = '', q = 7; const rnd = (m) => { q = (q * 16807) % 2147483647; return q % m; };
    // One to a cell, shaken, so they scatter without clumping.
    for (let i = 0; i < 96; i++) { const x = (i % 16) * 75 + rnd(56), y = Math.floor(i / 16) * 70 + rnd(52), a = rnd(180); s += `<path d="M${x} ${y}h18" stroke="${c[i % 4]}" transform="rotate(${a} ${x + 9} ${y})"/>`; }
    return svg('', `<circle cx="380" cy="20" r="190" fill="#ffc9d6" opacity=".6"/><circle cx="820" cy="60" r="230" fill="#ffe3b8" opacity=".7"/><circle cx="1130" cy="0" r="200" fill="#c5f0e2" opacity=".8"/><g stroke-width="7" stroke-linecap="round">${s}</g>`, 0.55, 25);
  },
  // The stripes on an old track jacket.
  varsity: () => svg('', [['#c5281c', 0], ['#e9a23b', 1], ['#1f4e9c', 2], ['#14213d', 3]].map(([c, i]) => `<path d="M-20 ${54 + i * 34}H${560 + i * 14}c130 0 150 -260 290 -260" fill="none" stroke="${c}" stroke-width="25"/>`).join(''), 0.17, 30),
};
for (const [id, draw] of Object.entries(scenes)) { fs.writeFileSync(new URL(`${id}.svg`, out), draw()); console.log(id, fs.statSync(new URL(`${id}.svg`, out)).size); }
