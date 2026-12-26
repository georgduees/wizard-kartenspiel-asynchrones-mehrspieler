/* Spiellogik ohne Oberfläche. Karten: 0–51 = Farbe*13 + (Wert-1), 52–55 Magier, 56–59 Narr.
   Alles hängt nur am Kartencode: gleiche Lage -> gleicher Bot-Zug. */
const Engine = (() => {
  const ROUNDS = [2, 4, 6, 8, 10], SIMS_BID = 60, SIMS_PLAY = 36;
  const suit = c => c < 52 ? (c / 13 | 0) : -1, val = c => c % 13 + 1;
  const isMage = c => c >= 52 && c < 56, isFool = c => c >= 56;
  // lift: Neigung zu hohen/niedrigen Ansagen, spite: wie sehr Punkte der anderen stören
  const STYLE = [{ lift: 0, spite: 0 }, { lift: -4, spite: 0 }, { lift: 4, spite: 0 }, { lift: 0, spite: .35 }];

  function rng(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return () => {
      h = h + 0x6D2B79F5 | 0;
      let t = Math.imul(h ^ h >>> 15, 1 | h);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rnd) {
    for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Zu bedienende Farbe: erste Karte, die kein Narr ist; nach einem Magier keine Pflicht.
  function lead(trick) { for (const t of trick) if (!isFool(t.c)) return suit(t.c); return -1; }
  function legal(hand, trick) {
    const s = lead(trick);
    return s < 0 || !hand.some(c => suit(c) === s) ? hand.slice() : hand.filter(c => c >= 52 || suit(c) === s);
  }
  function beats(c, best, trump) {
    if (isMage(best)) return false;
    if (isMage(c)) return true;
    if (isFool(c)) return false;
    if (isFool(best)) return true;
    if (suit(c) === suit(best)) return c > best;
    return suit(c) === trump;
  }
  function winner(trick, trump) {
    let w = trick[0];
    for (let i = 1; i < trick.length; i++) if (beats(trick[i].c, w.c, trump)) w = trick[i];
    return w;
  }
  const strength = (c, trump) => isMage(c) ? 100 : isFool(c) ? 0 : val(c) + (suit(c) === trump ? 50 : 0);
  const score = (bid, won) => bid === won ? 20 + 10 * bid : -10 * Math.abs(bid - won);

  function guess(hand, trump, n) { // grobe Stichschätzung für die Simulation
    let e = 0;
    for (const c of hand) e += isMage(c) ? .95 : isFool(c) ? 0 : suit(c) === trump ? .25 + val(c) * .05 : val(c) > 9 ? (val(c) - 9) * .13 : 0;
    return Math.min(n, Math.round(e));
  }
  function quick(hand, trick, trump, need) { // schnelle Faustregel für die Simulation
    const opts = legal(hand, trick).sort((a, b) => strength(a, trump) - strength(b, trump));
    if (!trick.length) return need > 0 ? opts[opts.length - 1] : opts[0];
    const best = winner(trick, trump).c, last = trick.length === 3;
    const win = opts.filter(c => beats(c, best, trump)), lose = opts.filter(c => !beats(c, best, trump));
    if (need > 0) return win.length ? (last ? win[0] : win[win.length - 1]) : opts[0];
    return lose.length ? lose[lose.length - 1] : last ? win[win.length - 1] : win[0];
  }
  function playout(hands, trick, turn, trump, bids, won) {
    while (true) {
      while (trick.length < 4) {
        const c = quick(hands[turn], trick, trump, bids[turn] - won[turn]);
        hands[turn].splice(hands[turn].indexOf(c), 1);
        trick.push({ p: turn, c }); turn = (turn + 1) % 4;
      }
      turn = winner(trick, trump).p; won[turn]++; trick = [];
      if (!hands[turn].length) return won;
    }
  }
  // Unbekannte Karten zufällig verteilen; bekannte Farblücken werden beachtet.
  function imagine(me, hand, sizes, seen, voids, rnd) {
    const known = new Set([...hand, ...seen]), pool = [];
    for (let c = 0; c < 60; c++) if (!known.has(c)) pool.push(c);
    for (let t = 0; t < 9; t++) {
      shuffle(pool, rnd);
      const hands = [[], [], [], []], room = sizes.slice(); room[me] = 0;
      let left = pool.length, ok = true;
      for (const c of pool) {
        let total = left, bins = [];
        for (let p = 0; p < 4; p++) total -= room[p];
        bins.push([-1, total]);
        for (let p = 0; p < 4; p++) if (room[p] && (t === 8 || c >= 52 || !voids[p][suit(c)])) bins.push([p, room[p]]);
        const sum = bins.reduce((s, b) => s + b[1], 0);
        if (sum <= 0) { ok = false; break; }
        let x = rnd() * sum, pick = bins[bins.length - 1][0];
        for (const [p, w] of bins) { if (x < w) { pick = p; break; } x -= w; }
        if (pick >= 0) { hands[pick].push(c); room[pick]--; }
        left--;
      }
      if (ok && room.every(r => r === 0)) { hands[me] = hand.slice(); return hands; }
    }
  }
  const noVoids = () => [0, 1, 2, 3].map(() => [false, false, false, false]);

  function deal(code, r) {
    const n = ROUNDS[r], d = shuffle([...Array(60).keys()], rng(`${code}|${r}`));
    const dealer = (r + 3) % 4, up = d[4 * n], hands = [0, 1, 2, 3].map(p => sort(d.slice(p * n, p * n + n)));
    return { r, n, dealer, up, hands, trump: isFool(up) ? -1 : isMage(up) ? null : suit(up),
      bids: null, won: [0, 0, 0, 0], trick: [], turn: (dealer + 1) % 4, seen: [up], voids: noVoids(), last: null };
  }
  const sort = h => h.sort((a, b) => a - b);
  function botTrump(hand) {
    const w = [0, 0, 0, 0]; for (const c of hand) if (c < 52) w[suit(c)] += 6 + val(c);
    return w.indexOf(Math.max(...w));
  }
  function botBid(code, g, p) {
    const base = guess(g.hands[p], g.trump, g.n), rnd = rng(`${code}|${g.r}|b${p}|${g.trump}`);
    const worlds = Array.from({ length: SIMS_BID }, () => imagine(p, g.hands[p], [g.n, g.n, g.n, g.n], g.seen, g.voids, rnd));
    let best = 0, top = -1e9;
    for (let b = Math.max(0, base - 2); b <= Math.min(g.n, base + 2); b++) {
      let u = 0;
      for (const w of worlds) {
        const bids = w.map((h, i) => i === p ? b : guess(h, g.trump, g.n));
        u += score(b, playout(w.map(h => h.slice()), [], g.turn, g.trump, bids, [0, 0, 0, 0])[p]);
      }
      u = u / SIMS_BID + STYLE[p].lift * b;
      if (u > top) { top = u; best = b; }
    }
    return best;
  }
  function botCard(code, g, p) {
    const opts = legal(g.hands[p], g.trick);
    if (opts.length === 1) return opts[0];
    const rnd = rng(`${code}|${g.r}|c${p}|${g.trump}|${g.bids}|${g.seen}`), sizes = g.hands.map(h => h.length), sum = opts.map(() => 0);
    for (let i = 0; i < SIMS_PLAY; i++) {
      const w = imagine(p, g.hands[p], sizes, g.seen, g.voids, rnd);
      opts.forEach((c, k) => {
        const hands = w.map(h => h.slice()); hands[p].splice(hands[p].indexOf(c), 1);
        const won = playoutFrom(hands, [...g.trick, { p, c }], (p + 1) % 4, g);
        for (let q = 0; q < 4; q++) sum[k] += (q === p ? 1 : -STYLE[p].spite / 3) * score(g.bids[q], won[q]);
      });
    }
    return opts[sum.indexOf(Math.max(...sum))];
  }
  const playoutFrom = (hands, trick, turn, g) => playout(hands, trick, turn, g.trump, g.bids, g.won.slice());

  function play(g, c) { // legt eine Karte für den Spieler am Zug
    const p = g.turn, s = lead(g.trick);
    if (!legal(g.hands[p], g.trick).includes(c)) throw Error('Zug nicht erlaubt');
    if (s >= 0 && c < 52 && suit(c) !== s) g.voids[p][s] = true;
    g.hands[p].splice(g.hands[p].indexOf(c), 1);
    g.trick.push({ p, c }); g.seen.push(c); g.turn = (p + 1) % 4;
  }
  function closeTrick(g) {
    const w = winner(g.trick, g.trump).p;
    g.won[w]++; g.last = g.trick; g.trick = []; g.turn = w;
    return w;
  }
  // Vergleich: dieselben Karten, aber auf Platz 0 sitzt ebenfalls ein Bot. Ein Schritt = eine Runde.
  function refRound(code, r) {
    const g = deal(code, r);
    if (g.trump === null) g.trump = botTrump(g.hands[g.dealer]);
    g.bids = [0, 1, 2, 3].map(p => botBid(code, g, p));
    for (let t = 0; t < g.n; t++) { for (let i = 0; i < 4; i++) play(g, botCard(code, g, g.turn)); closeTrick(g); }
    return { bids: g.bids, won: g.won, pts: g.bids.map((b, p) => score(b, g.won[p])) };
  }
  return { ROUNDS, suit, val, isMage, isFool, rng, legal, winner, score, deal, botTrump, botBid, botCard, play, closeTrick, refRound };
})();
if (typeof module !== 'undefined') module.exports = Engine;
