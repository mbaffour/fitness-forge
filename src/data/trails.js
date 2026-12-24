// ═══════════════════════════════════════════
//   FITNESS FORGE — Trails to walk on paper
//   Real routes and where the places on them are, in kilometres from the start.
//   Every distance is one the source gives, or its stages added up; a route
//   whose pages disagree or give none is not here. Checked December 2026.
// ═══════════════════════════════════════════
const T = (id, name, where, line, src, stops) => ({ id, name, where, line, src, stops: stops.map(([n, km]) => [n, Math.round(km * 1000)]) });
export const TRAILS = [
  T('marathon', 'Marathon to Athens', 'Greece', 'The Athens marathon course, uphill from 10 to 31 km', [['Wikipedia', 'https://en.wikipedia.org/wiki/Athens_Classic_Marathon']],
    [['Marathon', 0], ['The climb begins', 10], ['Top of the climb', 31], ['Panathenaic Stadium, Athens', 42.195]]),
  T('hadrian', 'Hadrian’s Wall Path', 'England', 'Coast to coast along the Roman wall', [['Wikipedia', 'https://en.wikipedia.org/wiki/Hadrian%27s_Wall_Path']],
    [['Wallsend', 0], ['Heddon-on-the-Wall', 24], ['Chollerford', 49], ['Steel Rigg', 68], ['Walton', 94], ['Carlisle', 112], ['Bowness-on-Solway', 135]]),
  T('whw', 'West Highland Way', 'Scotland', 'From the edge of Glasgow to the foot of Ben Nevis', [['West Highland Way', 'https://www.westhighlandway.org/the-route/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/West_Highland_Way']],
    [['Milngavie', 0], ['Drymen', 19], ['Balmaha', 32], ['Rowardennan', 43], ['Inversnaid', 55], ['Inverarnan', 66], ['Crianlarich', 76], ['Tyndrum', 85], ['Bridge of Orchy', 97], ['Inveroran', 100], ['Kingshouse', 116], ['Kinlochleven', 130], ['Fort William', 154]]),
  T('camino', 'Camino Francés', 'France and Spain', 'Over the Pyrenees and across the north of Spain', [['Wikipedia', 'https://en.wikipedia.org/wiki/French_Way']],
    [['Saint-Jean-Pied-de-Port', 0], ['Roncesvalles', 25], ['Pamplona', 68.5], ['Estella', 114], ['Logroño', 164], ['Santo Domingo de la Calzada', 214], ['Burgos', 289], ['Frómista', 352], ['Sahagún', 410], ['León', 467.5], ['Astorga', 519.5], ['Ponferrada', 572], ['Villafranca del Bierzo', 595], ['Sarria', 661.5], ['Portomarín', 682.5], ['Arzúa', 732.5], ['Santiago de Compostela', 769]]),
];
export const trailOf = (id) => TRAILS.find((t) => t.id === id) || null;
