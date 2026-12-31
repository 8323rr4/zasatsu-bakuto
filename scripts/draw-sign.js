'use strict';

// Draws public/domain-sign.svg, the hand sign that opens the domain: our own
// line drawing of the gesture (two hands, one raised with thumb and index
// closed in a ring, the other pointing down), made of thick rounded strokes.
// Nothing here is traced from the series.
//
//   node scripts/draw-sign.js

const fs = require('node:fs');
const path = require('node:path');

const INK = '#120a18';
const SKIN = '#f6efe2';
const SHADE = '#cdbfae';

// Each hand is a list of strokes; the outline goes under all of them.
const raised = [
  ['M96 392 L112 300 L124 252', 66],
  ['M112 250 L150 246', 62],
  ['M100 232 L92 172 L98 118', 25],
  ['M122 224 L122 142 L130 74', 27],
  ['M147 222 L154 140 L166 84', 27],
  ['M170 232 L196 178 L222 176 L224 200', 25],
  ['M150 268 L188 254 L222 222 L226 204', 26],
];
const lowered = [
  ['M384 92 L330 146 L306 172', 64],
  ['M304 178 L284 204', 62],
  ['M282 196 L240 214 L216 246', 25],
  ['M272 216 L246 284 L232 330', 25],
  ['M290 222 L272 298 L258 360', 27],
  ['M310 218 L300 298 L288 354', 27],
  ['M328 202 L328 272 L320 326', 24],
];
const creases = [
  'M118 236 L118 214', 'M142 234 L144 214', 'M160 240 L170 222', 'M126 286 Q146 296 164 280',
  'M284 226 L278 244', 'M302 226 L300 244', 'M320 218 L320 236', 'M268 214 L262 230', 'M300 160 Q318 170 330 190',
];

const stroke = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
// The first two strokes are the palm. It goes over the fingers' roots, and
// the fingers in `front` (thumb, ring) go over the palm.
const hand = (parts, front) => {
  const finger = ([d, w]) => stroke(d, INK, w + 5) + stroke(d, SKIN, w);
  const [palm, fingers] = [parts.slice(0, 2), parts.slice(2)];
  return [
    ...parts.map(([d, w]) => stroke(d, INK, w + 11)),
    ...fingers.filter((_, i) => !front.includes(i)).map(finger),
    ...palm.map(([d, w]) => stroke(d, SKIN, w)),
    ...fingers.filter((_, i) => front.includes(i)).map(finger),
  ].join('\n');
};
const cuff = (d, w) => stroke(d, INK, w + 13) + stroke(d, '#2b1b3d', w) + stroke(d, '#8b5cf6', w - 26).replace('stroke-width', 'opacity=".5" stroke-width');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 40 400 380">
<title>領域展開</title>
${hand(raised, [3, 4])}
${cuff('M88 420 L98 376', 74)}
${hand(lowered, [0])}
${cuff('M412 62 L374 104', 72)}
${creases.map((d) => stroke(d, INK, 3.5)).join('\n')}
${stroke('M108 128 L103 170', SHADE, 4)}
${stroke('M140 88 L134 140', SHADE, 4)}
${stroke('M302 300 L296 340', SHADE, 4)}
</svg>
`;
fs.writeFileSync(path.join(__dirname, '..', 'public', 'domain-sign.svg'), svg);
