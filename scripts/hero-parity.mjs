/**
 * Paridad de héroes y modificadores: puntaje medio de Lía, Jean y Juth por modificador y habilidad (brecha frente a la media)
 * y el máximo teórico de cada uno. Permite probar otros valores sin tocar el código:
 *   npm run balance:heroes -- '{"pacts":{"jean":{"poweredPoints":-0.2}},"flame":0.4}' [partidas] [mean,ceil]
 * Claves: pacts (HERO_PACTS), relics (bendiciones), ready (POWER_READY_SHARE), flame (LIA_FLAME.points), mult
 * (PATH_SCORE_MULT), cards (fx de cartas), powers, pick ('survival' | 'score'; sin él, la media de ambos), skills, restarts.
 */
const ROOT = '../src/game/';
const { averageRuns } = await import(ROOT + 'balance.js');
const { HERO_PACTS, LIA_FLAME } = await import(ROOT + 'heroes.js');
const { RELICS } = await import(ROOT + 'relics.js');
const { POWER_READY_SHARE } = await import(ROOT + 'powers.js');
const { perfectRunScore } = await import(ROOT + 'rank.js');
const { FATE_CARDS, FATE_PICKS } = await import(ROOT + 'fate.js');
const { mulberry32 } = await import('../src/engine/rng.js');
const DIFF = await import('../src/engine/difficulty.js');

const cfg = JSON.parse(process.argv[2] || '{}');
const runs = Number(process.argv[3] || 300);
const sections = (process.argv[4] || 'mean,ceil').split(',');
for (const [h, v] of Object.entries(cfg.pacts || {})) Object.assign(HERO_PACTS[h], v);
for (const [id, v] of Object.entries(cfg.relics || {})) {
  const r = RELICS.find((x) => x.id === id);
  for (const k of ['points', 'perfectPoints', 'cleanPoints', 'turns', 'hints']) delete r[k];
  Object.assign(r, v);
}
for (const [h, v] of Object.entries(cfg.ready || {})) Object.assign(POWER_READY_SHARE[h], v);
for (const [id, v] of Object.entries(cfg.cards || {})) Object.assign(FATE_CARDS.find((c) => c.id === id).fx, v);
if (cfg.flame != null) LIA_FLAME.points = cfg.flame;
if (cfg.mult) Object.assign(DIFF.PATH_SCORE_MULT, cfg.mult);
const powers = cfg.powers || {};

const HEROES = ['lia', 'jean', 'van'];
const PATHS = [1, 50, 75];
const SK = cfg.skills || [0.4, 0.6, 0.8, 0.92, 0.97];
const names = { 1: 'Est', 50: 'Dif', 75: 'Exp' };
const k = (n) => (n / 1000).toFixed(1).padStart(6) + 'k';
const out = { mean: {}, ceil: {} };

if (sections.includes('mean')) {
  console.log(`runs ${runs} · pick ${cfg.pick || 'mix'} · ${JSON.stringify(cfg)}`);
  console.log('mod  hab  |   Lía niv  pts  fin |  Jean niv  pts  fin |  Juth niv  pts  fin | gap% L/J/T vs media');
  for (const start of PATHS)
    for (const skill of SK) {
      const r = HEROES.map((hero) => {
        const picks = cfg.pick ? [cfg.pick] : ['survival', 'score'];
        const rs = picks.map((pick) => averageRuns({ hero, start, skill, runs, fate: 3, pick, powers }));
        const a = (f) => rs.reduce((s, x) => s + x[f], 0) / rs.length;
        return { cleared: a('cleared'), score: a('score'), completion: a('completion') };
      });
      out.mean[`${start}/${skill}`] = r;
      const m = r.reduce((s, x) => s + x.score, 0) / 3;
      console.log(
        `${names[start]} ${skill.toFixed(2)} | ` +
          r
            .map(
              (x) =>
                `${x.cleared.toFixed(1).padStart(5)} ${k(x.score)} ${(x.completion * 100).toFixed(0).padStart(3)}%`,
            )
            .join(' | ') +
          ' | ' +
          r.map((x) => ((x.score / m - 1) * 100).toFixed(0).padStart(4)).join(' '),
      );
    }
}

function climb(hero, start, rng) {
  const ids = FATE_CARDS.map((c) => c.id);
  const score = (cards) => perfectRunScore({ hero, start, cards });
  let cards = [...ids].sort(() => rng() - 0.5).slice(0, FATE_PICKS);
  let best = score(cards);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < FATE_PICKS; i++) {
      for (const id of ids)
        if (!cards.includes(id)) {
          const t = cards.map((c, q) => (q === i ? id : c));
          const s = score(t);
          if (s > best) [best, cards, improved] = [s, t, true];
        }
      for (let j = i + 1; j < FATE_PICKS; j++) {
        const t = cards.map((c, q) => (q === i ? cards[j] : q === j ? cards[i] : c));
        const s = score(t);
        if (s > best) [best, cards, improved] = [s, t, true];
      }
    }
  }
  return { score: best, cards };
}
if (sections.includes('ceil')) {
  console.log('techo (partida perfecta, mejores cartas):');
  for (const start of PATHS) {
    const row = HEROES.map((hero) => {
      const rng = mulberry32(start * 7 + hero.length);
      let best = { score: 0 };
      for (let r = 0; r < (cfg.restarts || 8); r++) {
        const res = climb(hero, start, rng);
        if (res.score > best.score) best = res;
      }
      return best;
    });
    out.ceil[start] = row.map((b) => b.score);
    const m = Math.max(...row.map((b) => b.score));
    console.log(
      `${names[start]} ` +
        row.map((b, i) => `${HEROES[i]} ${k(b.score)} (${((b.score / m) * 100).toFixed(0)}%)`).join('  '),
    );
  }
}
if (cfg.json) console.log(JSON.stringify(out));
