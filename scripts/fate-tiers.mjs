/**
 * Mide cada carta del destino en cada tramo (con la escala de ese tramo, `TRAMO_SCALE`) para calibrar la escala y las cartas.
 * El reparto en grupos que imprime al final es solo orientativo (el juego ofrece cualquier carta en cualquier tramo).
 *
 * Impacto de una carta en el tramo k = cuánto sube el puntaje medio de la partida si se toma SOLO esa carta al cerrar el
 * tramo k (frente a no tomar ninguna), promediado en los 3 héroes, los 3 modificadores y habilidades 0,6 / 0,8 / 0,92.
 * Una carta del tramo 6 solo actúa en 3 tableros y una del tramo 1 en 18: para que cada elección pese parecido, el reparto
 * busca que el impacto de cada carta EN SU TRAMO se acerque a una meta común que sube un poco tramo a tramo (las cartas
 * más fuertes por tablero quedan al final). Respeta la mezcla de cada grupo: 2–4 Pactos, y al menos 3 de puntaje y 3 de margen.
 *   node scripts/fate-tiers.mjs [partidas por celda] [salida.json]
 */
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { runQueue, serveQueue } from './lib/work-queue.mjs';

const HEROES = ['lia', 'jean', 'van'];
const PATHS = [1, 50, 75];
const SKILLS = [0.6, 0.8, 0.92];
const TIERS = [1, 2, 3, 4, 5, 6];

if (!isMainThread) {
  const { averageRuns } = await import('../src/game/balance.js');
  serveQueue(({ id, k }, { runs }) => {
    const cells = [];
    for (const hero of HEROES)
      for (const start of PATHS)
        for (const skill of SKILLS) {
          const r = averageRuns({ hero, start, skill, runs, fate: 3, grant: { at: 3 * k + 1, ids: id ? [id] : [] } });
          cells.push([r.score, r.cleared]);
        }
    return { id, k, cells };
  });
} else {
  const runs = Number(process.argv[2] || 60);
  const out = process.argv[3];
  const { FATE_CARDS, fateById } = await import('../src/game/fate.js');
  const ids = FATE_CARDS.map((c) => c.id);
  const jobs = [];
  for (const k of TIERS) for (const id of [null, ...ids]) jobs.push({ id, k });
  const res = new Map();
  await runQueue(new URL(import.meta.url), jobs, {
    data: { runs },
    every: 60,
    label: 'cartas×tramos',
    onResult: (r) => res.set(`${r.id}/${r.k}`, r.cells),
  });
  /* impacto (Δ puntaje relativo, media de celdas) y Δ niveles de cada carta en cada tramo */
  const impact = {},
    levels = {};
  for (const id of ids) {
    impact[id] = {};
    levels[id] = {};
    for (const k of TIERS) {
      const base = res.get(`null/${k}`),
        cur = res.get(`${id}/${k}`);
      impact[id][k] = cur.reduce((a, [s], i) => a + s / base[i][0] - 1, 0) / cur.length;
      levels[id][k] = cur.reduce((a, [, c], i) => a + c - base[i][1], 0) / cur.length;
    }
  }
  // impacto por habilidad (las celdas van héroe × modificador × habilidad): una apuesta debe premiar al que juega bien
  const bySkill = {};
  for (const id of ids) {
    bySkill[id] = {};
    for (const k of TIERS) {
      const base = res.get(`null/${k}`),
        cur = res.get(`${id}/${k}`);
      bySkill[id][k] = SKILLS.map((_, si) => {
        const cells = cur.map((c, i) => [c, i]).filter(([, i]) => i % SKILLS.length === si);
        return cells.reduce((a, [[sc], i]) => a + sc / base[i][0] - 1, 0) / cells.length;
      });
    }
  }
  if (out) writeFileSync(out, JSON.stringify({ runs, impact, levels, bySkill }, null, 1));
  if (process.env.SHOW_SKILL)
    for (const id of ids.filter((x) => fateById(x).kind === 'challenge'))
      console.log(
        `${id.padEnd(16)} ` +
          TIERS.map((k) => bySkill[id][k].map((v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(0)}`).join('/')).join(
            '  ',
          ),
      );

  /* reparto: meta común con una rampa suave; búsqueda local por intercambios que respeta la mezcla de cada grupo */
  const MARGINISH = (id) => {
    const fx = fateById(id).fx;
    return !!(
      fx.turns > 0 ||
      fx.heavyIce ||
      fx.revives ||
      fx.powerShare ||
      fx.lastPower ||
      fx.pickHints ||
      fx.cityHints > 0 ||
      fx.perfectHints ||
      fx.streakTurns ||
      fx.curseTurns ||
      fx.dawnTurns ||
      fx.duskTurns ||
      fx.perfectTurns ||
      fx.finalTurns ||
      fx.growTurns ||
      fx.earlyTurns ||
      fx.longTurns ||
      fx.winHints ||
      fx.pickBurn ||
      fx.pickCoin ||
      fx.vow === 'allin' ||
      fx.vow === 'silence'
    );
  };
  const SCOREISH = (id) => {
    const fx = fateById(id).fx;
    return Object.entries(fx).some(
      ([key, v]) =>
        (/points|Points|Bases|perfect$|streakCap|streakEff|finalBonus/.test(key) && v > 0) ||
        (key === 'vow' && v === 'double'),
    );
  };
  const ok = (tier) => {
    const pacts = tier.filter((id) => fateById(id).kind === 'pact').length;
    return (
      tier.length === 10 &&
      pacts >= 2 &&
      pacts <= 4 &&
      tier.filter(MARGINISH).length >= 3 &&
      tier.filter(SCOREISH).length >= 3
    );
  };
  const RAMP = 0.06;
  const solve = (T) => {
    const target = (k) => T * (1 + RAMP * (k - 1));
    const cost = (id, k) => (impact[id][k] - target(k)) ** 2;
    // inicio: cada carta en el tramo donde más se acerca, y se reparte para llenar 10 por grupo
    const sorted = [...ids].sort((a, b) => impact[a][1] / 18 - impact[b][1] / 18);
    let tiers = TIERS.map((_, i) => sorted.slice(i * 10, i * 10 + 10));
    const total = (ts) => ts.reduce((a, t, i) => a + t.reduce((b, id) => b + cost(id, i + 1), 0), 0);
    const pen = (ts) => ts.reduce((a, t) => a + (ok(t) ? 0 : 1), 0);
    let best = total(tiers) + 10 * pen(tiers);
    for (let improved = true; improved;) {
      improved = false;
      for (let a = 0; a < 6; a++)
        for (let b = a + 1; b < 6; b++)
          for (let i = 0; i < 10; i++)
            for (let j = 0; j < 10; j++) {
              const next = tiers.map((t) => t.slice());
              [next[a][i], next[b][j]] = [next[b][j], next[a][i]];
              const c = total(next) + 10 * pen(next);
              if (c < best - 1e-12) [best, tiers, improved] = [c, next, true];
            }
    }
    return { T, tiers, cost: best, penalties: pen(tiers) };
  };
  const all = Object.values(impact).flatMap((m) => Object.values(m));
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  let pick = null;
  for (const f of [0.6, 0.8, 1, 1.2, 1.4]) {
    const s = solve(mean * f);
    if (!pick || s.cost < pick.cost) pick = s;
  }
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`.padStart(7);
  console.log(`\nImpacto de cada carta por tramo (Δ puntaje medio · ${runs} partidas por celda)`);
  console.log('carta            ' + TIERS.map((k) => `   T${k}  `).join(''));
  for (const id of ids)
    console.log(
      `${id.padEnd(16)} ` +
        TIERS.map((k) => {
          const mark = pick.tiers[k - 1].includes(id) ? '*' : ' ';
          return `${pct(impact[id][k])}${mark}`;
        }).join(''),
    );
  console.log(`\nMeta ${pct(pick.T)} (+${RAMP * 100} % por tramo) · grupos sin la mezcla pedida: ${pick.penalties}`);
  pick.tiers.forEach((t, i) => {
    const imp = t.map((id) => impact[id][i + 1]);
    const avg = imp.reduce((a, b) => a + b, 0) / imp.length;
    const pacts = t.filter((id) => fateById(id).kind === 'pact').length;
    console.log(`T${i + 1} media ${pct(avg)} · pactos ${pacts} · [${t.map((id) => `'${id}'`).join(', ')}]`);
  });
}
