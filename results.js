/* Ergebnisse als Text teilen, wieder einlesen und zu einer Rangliste sortieren.
   rounds = [[Ansage, Stiche], ...]; Punkte werden immer neu berechnet, nie übernommen. */
const Results = (() => {
  const E = typeof Engine !== 'undefined' ? Engine : require('./engine.js');
  const plus = n => n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';
  const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const cleanCode = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9äöüß-]/g, '').slice(0, 24);
  const isPractice = code => code.startsWith('übung-');
  const valid = d => Array.isArray(d) && d.length === E.ROUNDS.length &&
    d.every((x, r) => Array.isArray(x) && x.length === 2 && x.every(v => Number.isInteger(v) && v >= 0 && v <= E.ROUNDS[r]));
  const points = d => d.reduce((s, [b, w]) => s + E.score(b, w), 0);
  const hits = d => d.filter(([b, w]) => b === w).length;
  function format({ code, name, rounds, attempt = 1, bot }) {
    return [`Stichprobe ${code}: ${plus(points(rounds))} Punkte${attempt > 1 ? ` (${attempt}. Versuch)` : ''}`,
      ...(name ? [`Spieler: ${name}`] : []),
      ...rounds.map(([b, w], r) => `${E.ROUNDS[r]} Karten: ${w} von ${b} ${b === w ? '✓' : '✗'} ${plus(E.score(b, w))}`),
      ...(bot == null ? [] : [`Bot mit denselben Karten: ${plus(bot)}`])].join('\n');
  }
  // Findet alle Ergebnisse in einem eingefügten Text, auch mit Chat-Zeilen dazwischen.
  function parse(text) {
    return String(text).split(/(?=Stichprobe [^\s:]+:)/).map(part => {
      const head = part.match(/^Stichprobe ([^\s:]+):.*?(?:\((\d+)\. Versuch\))?\s*$/m);
      if (!head) return null;
      const rounds = [...part.matchAll(/(\d+) Karten: (\d+) von (\d+)/g)].map(m => [+m[3], +m[2]]);
      const code = cleanCode(head[1]);
      return code && valid(rounds) ? { code, rounds, attempt: +(head[2] || 1), name: cleanName(part.match(/^.*Spieler: (.*)$/m)?.[1]) } : null;
    }).filter(Boolean);
  }
  // Gleichstand: mehr getroffene Ansagen zuerst, sonst geteilter Platz.
  function rank(rows) {
    const list = rows.filter(r => valid(r.rounds)).map(r => ({ ...r, pts: points(r.rounds), hits: hits(r.rounds) }))
      .sort((a, b) => b.pts - a.pts || b.hits - a.hits || a.name.localeCompare(b.name, 'de'));
    list.forEach((r, i) => { const p = list[i - 1]; r.place = p && p.pts === r.pts && p.hits === r.hits ? p.place : i + 1; });
    return list;
  }
  return { plus, cleanName, cleanCode, isPractice, valid, points, format, parse, rank };
})();
if (typeof module !== 'undefined') module.exports = Results;
