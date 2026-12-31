// Downloads the two display fonts (SIL Open Font License) with only the
// characters the machine writes, so the overlay never calls Google while it runs.
// Run it after adding Japanese text: npm run fonts
'use strict';
const { mkdirSync, readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const PUBLIC = join(__dirname, '..', 'public');
const FONTS = [['Dela Gothic One', 'dela-gothic-one'], ['Yuji Boku', 'yuji-boku']];

/** Every character in the pages, scripts and styles, plus printable ASCII. */
function charactersUsed() {
  const set = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)));
  for (const f of readdirSync(PUBLIC)) {
    if (!/\.(js|html|css)$/.test(f) || f === 'fonts.css') continue;
    for (const c of readFileSync(join(PUBLIC, f), 'utf8')) if (c > '~' && /[\p{L}\p{N}\p{P}\p{S}]/u.test(c)) set.add(c);
  }
  return [...set].sort().join('');
}

async function build() {
  const chars = charactersUsed();
  mkdirSync(join(PUBLIC, 'fonts'), { recursive: true });
  let css = '/* Built by scripts/build-fonts.js. SIL Open Font License: see OFL.txt */\n';
  for (const [family, file] of FONTS) {
    // The endpoint takes the text in the address, so ask in slices.
    const list = [...chars];
    for (let i = 0, part = 0; i < list.length; i += 400, part++) {
      const text = list.slice(i, i + 400).join('');
      const url = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}&text=${encodeURIComponent(text)}`;
      const sheet = await (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' } })).text();
      const src = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(sheet)?.[1];
      if (!src) throw new Error(`no font in the answer for ${family}: ${sheet.slice(0, 200)}`);
      writeFileSync(join(PUBLIC, 'fonts', `${file}-${part}.woff2`), Buffer.from(await (await fetch(src)).arrayBuffer()));
      const range = [...text].map((c) => `U+${c.codePointAt(0).toString(16)}`).join(',');
      css += `@font-face{font-family:"${family}";font-display:block;src:url("fonts/${file}-${part}.woff2") format("woff2");unicode-range:${range}}\n`;
    }
  }
  writeFileSync(join(PUBLIC, 'fonts.css'), css);
  writeFileSync(join(PUBLIC, 'fonts', 'characters.txt'), chars);
  console.log(`${[...chars].length} characters`);
}

module.exports = { charactersUsed };
if (require.main === module) build().catch((err) => { console.error(err.message); process.exitCode = 1; });
