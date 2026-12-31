// The four riichi stories, drawn here as paper cut-outs (our own drawings:
// no panel, portrait or logo of the series). Each story has three beats that
// play while the agent works, the last one held as long as it takes, and two
// endings. What happens follows chapters 183 and 187; the Seat Struggle was
// never shown in the manga, so its story is ours.
(() => {
  'use strict';

  const BEAT_MS = 2300;

  // A commuter: head, hair, coat, bag and two legs that swing. `hair` picks
  // one of a few generic cuts.
  function person(cls, { coat, hair = '#1d1420', skin = '#f3d9c4', cut = 'short', legs = '#241a2b' }) {
    const cuts = {
      short: `<path d="M-9 -47q0 -13 10 -13t10 12l-2 5q-3 -6 -9 -6t-7 5z" fill="${hair}"/>`,
      long: `<path d="M-9 -44q-1 -17 10 -17t11 16v20h-5v-17q-4 -5 -9 -4l-1 8v13h-6z" fill="${hair}"/>`,
      cap: `<path d="M-9 -48q0 -12 10 -12t10 11h5v3h-25z" fill="${hair}"/>`,
      bun: `<circle cx="0" cy="-63" r="5" fill="${hair}"/><path d="M-9 -47q0 -13 10 -13t10 12l-2 5q-3 -6 -9 -6t-7 5z" fill="${hair}"/>`,
    };
    return `<g class="who ${cls}"><g class="body">
      <path class="leg a" d="M-2 -14L-4 0" stroke="${legs}" stroke-width="6" stroke-linecap="round"/>
      <path class="leg b" d="M3 -14L5 0" stroke="${legs}" stroke-width="6" stroke-linecap="round"/>
      <path d="M-9 -12q-1 -24 9 -25t10 25z" fill="${coat}"/>
      <path class="arm" d="M2 -32L10 -20" stroke="${coat}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="1" cy="-46" r="9" fill="${skin}"/>${cuts[cut]}
    </g></g>`;
  }

  const YUKI = { coat: '#2f6fe0', cut: 'short' };
  const HIRO = { coat: '#1f9d52', cut: 'cap', hair: '#7a4a1e' };
  const YUME = { coat: '#e01b2f', cut: 'long', hair: '#3a1d12' };
  const RIVAL = { coat: '#6d6478', cut: 'bun', hair: '#4b4453' };

  const trainSide = (x, y, w, h, stripe) => `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#e9e9ee"/>
    <rect x="${x}" y="${y + h * 0.62}" width="${w}" height="${h * 0.12}" fill="${stripe}"/>
    ${Array.from({ length: Math.floor(w / 34) }, (_, i) => `<rect x="${x + 10 + i * 34}" y="${y + h * 0.16}" width="22" height="${h * 0.34}" rx="2" fill="#bfe3f5"/>`).join('')}
  </g>`;

  const SCENES = {
    // Yuki has to get past the ticket gate to reach work on time.
    transit: () => `
      <rect width="352" height="204" fill="#cfe3f0"/><path d="M0 0h352v66H0z" fill="#9dc3dc"/>
      ${[20, 100, 180, 260].map((x) => `<rect x="${x}" y="10" width="54" height="5" rx="2" fill="#fff"/>`).join('')}
      <rect y="150" width="352" height="54" fill="#8d8794"/><path d="M0 156h352" stroke="#f2c530" stroke-width="5" stroke-dasharray="10 3"/>
      <g class="clock"><circle cx="38" cy="86" r="15" fill="#fff" stroke="#222" stroke-width="2.5"/><path class="hand" d="M38 86V75" stroke="#d11" stroke-width="2.5" stroke-linecap="round"/><path d="M38 86l6 4" stroke="#222" stroke-width="2.5" stroke-linecap="round"/></g>
      <g class="gate"><rect x="232" y="118" width="54" height="36" rx="4" fill="#e4e7ee"/><rect x="232" y="118" width="54" height="8" rx="3" fill="#2a7cc7"/><rect class="lamp" x="250" y="130" width="18" height="10" rx="2" fill="#f2c530"/>
        <path class="flap" d="M286 132h20v14h-20z" fill="#e0453a"/></g>
      ${person('hero', YUKI)}`,

    // One seat left on the morning train, and two people see it. (Ours.)
    seat: () => `
      <rect width="352" height="204" fill="#e7dfd2"/><rect y="62" width="352" height="58" fill="#8fc6e6"/><g class="scenery"><path d="M0 120l40 -26 36 26 50 -34 54 34 44 -22 46 22 52 -30 60 30 44 -24 46 24 50 -34 54 34 40 -22v22z" fill="#5f9f72"/></g>
      ${[0, 88, 176, 264, 352].map((x) => `<rect x="${x - 4}" y="56" width="8" height="98" fill="#c9bda9"/>`).join('')}
      ${[44, 132, 220, 308].map((x) => `<g class="strap"><path d="M${x} 58v14" stroke="#8a7d68" stroke-width="2"/><circle cx="${x}" cy="77" r="6" fill="none" stroke="#8a7d68" stroke-width="3"/></g>`).join('')}
      <rect x="0" y="136" width="352" height="22" fill="#b4324e"/><rect x="0" y="154" width="352" height="50" fill="#8a7d6d"/>
      <g class="empty"><rect x="152" y="128" width="48" height="30" rx="5" fill="#e4506f"/><path d="M176 118v-12m-5 6l5 6 5 -6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></g>
      ${person('hero', YUKI)}${person('rival', RIVAL)}`,

    // Hiro holds on until Shin-Yurigaoka. The rapid train does not stop before.
    potty: () => `
      <rect width="352" height="204" fill="#2b2140"/><rect y="60" width="352" height="66" fill="#3f63a8"/><g class="scenery fast"><path d="M0 126v-24h26v-14h20v24h30v-30h16v30h40v-18h26v18h34v-32h18v32h44v-22h24v22h30v-28h20v28h34v-16h26v16h40v-26h20v26h44v14z" fill="#24345f"/></g>
      ${[0, 118, 236, 352].map((x) => `<rect x="${x - 5}" y="54" width="10" height="104" fill="#cfc6dc"/>`).join('')}
      <rect y="150" width="352" height="54" fill="#5a4f6b"/>
      <path d="M120 184h204" stroke="#fff" stroke-width="3"/><circle cx="120" cy="184" r="5" fill="#fff"/><circle cx="222" cy="184" r="4" fill="#fff" opacity=".6"/><circle cx="324" cy="184" r="7" fill="#fff"/><circle cx="324" cy="184" r="3.5" fill="#e0453a"/>
      <rect class="marker" x="-9" y="176" width="18" height="11" rx="3" fill="#ffd23f"/>
      ${person('hero', HIRO)}
      <g class="sweat"><path d="M0 0q-4 7 0 9t0 -9" fill="#8fe3ff"/><path d="M16 -5q-4 7 0 9t0 -9" fill="#8fe3ff"/></g>`,

    // Friday night, the last train. Yuki on one platform, Yume on the other.
    final: () => `
      <rect width="352" height="204" fill="#0e1330"/>${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 67) % 352}" cy="${62 + ((i * 29) % 34)}" r="${i % 3 ? 0.8 : 1.4}" fill="#fff"/>`).join('')}
      <circle cx="306" cy="80" r="12" fill="#ffe9a6"/>
      <rect y="112" width="352" height="12" fill="#4b4660"/><path d="M0 114h352" stroke="#f2c530" stroke-width="3" stroke-dasharray="9 3"/>
      ${person('yume', YUME)}
      <rect y="124" width="352" height="34" fill="#23202f"/><path d="M0 134h352M0 148h352" stroke="#8b8798" stroke-width="2.5"/><path d="M0 141h352" stroke="#3b3546" stroke-width="16" stroke-dasharray="5 15"/>
      <g class="last">${trainSide(-430, 74, 400, 74, '#d6336c')}<rect x="-66" y="78" width="32" height="14" rx="3" fill="#111"/><path d="M-60 85h20" stroke="#ffb02e" stroke-width="4" stroke-dasharray="4 2"/></g>
      <rect y="158" width="352" height="46" fill="#5b566e"/><path d="M0 161h352" stroke="#f2c530" stroke-width="4" stroke-dasharray="10 3"/>
      ${person('hero', YUKI)}
      <g class="heart"><path d="M0 4c-6 -10 -18 -2 0 12c18 -14 6 -22 0 -12z" fill="#ff5c93"/></g>`,
  };

  // Shows a story in `box` and walks through its beats. `onBeat(key)` gets
  // the i18n key of each caption: transit1, transit2, transit3…
  let timers = [];
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function play(box, id, onBeat) {
    stop();
    box.innerHTML = `<svg viewBox="0 0 352 204" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${(SCENES[id] || SCENES.transit)()}</svg>`;
    box.dataset.story = id;
    for (const [i, at] of [0, BEAT_MS, BEAT_MS * 2].entries()) {
      timers.push(setTimeout(() => {
        box.dataset.beat = String(i + 1);
        onBeat(`${id}${i + 1}`);
      }, at));
    }
  }
  // beat: 'tease' (the last train left and nobody knows yet), 'win' or 'lose'.
  function end(box, beat) {
    stop();
    box.dataset.beat = beat;
  }

  window.DomainScenes = { play, end, stop, IDS: Object.keys(SCENES), BEATS: 3 };
})();
