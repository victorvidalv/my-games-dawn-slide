import { describe, it, expect } from 'vitest';
import { averageRuns, simulateRun, PATHS, SKILLS } from '../src/game/balance.js';
import { hintEvery } from '../src/game/heroes.js';
import { POWER_READY_SHARE, powerReady } from '../src/game/powers.js';
import { MAX_REVIVES, REVIVE_SHARE } from '../src/game/shop.js';

/**
 * Equilibrio del juego de 21 niveles con el modelo de src/game/balance.js (determinista).
 * Habilidad: 0,4 casual · 0,6 media · 0,8 buena · 0,92 experta.
 */
const RUNS = 250;
const HEROES = ['lia', 'jean', 'van'];
const [NORMAL, DIFICIL, EXPERTO] = PATHS;
const NO_FLAME = { noFlame: true }; // la Llamarada de Lía es opcional: la dificultad del camino se mide sin ella

/** Niveles que alcanza de media un jugador (promedio de los tres héroes, sin tienda ni dones: mide la dificultad del camino). */
const reach = (start, skill) =>
  HEROES.reduce(
    (a, hero) => a + averageRuns({ hero, start, skill, runs: RUNS, relic: null, powers: NO_FLAME }).cleared,
    0,
  ) / HEROES.length;
/** Niveles extra del poder de un héroe (sin su don) frente a no tener poder, promediados en habilidades 0,4–0,92 para un camino. */
function uplift(hero, start) {
  let t = 0;
  for (const skill of SKILLS)
    t +=
      averageRuns({ hero, start, skill, runs: RUNS, relic: null }).cleared -
      averageRuns({ hero: 'none', start, skill, runs: RUNS, relic: null }).cleared;
  return t / SKILLS.length;
}

describe('curva de dificultad de cada camino en 21 niveles (simulación)', () => {
  it('el modelo es determinista y la habilidad importa: más habilidad, más niveles', () => {
    const a = simulateRun({ hero: 'jean', start: 1, skill: 0.6, seed: 7 });
    expect(simulateRun({ hero: 'jean', start: 1, skill: 0.6, seed: 7 })).toEqual(a);
    for (const start of PATHS) {
      let prev = -1;
      for (const skill of SKILLS) {
        const lv = reach(start, skill);
        expect(lv, `camino ${start}, habilidad ${skill}`).toBeGreaterThan(prev);
        prev = lv;
      }
    }
  });

  it('cada camino es claramente más duro que el anterior para un jugador medio y bueno', () => {
    for (const skill of [0.6, 0.8]) {
      const [n, d, e] = [NORMAL, DIFICIL, EXPERTO].map((s) => reach(s, skill));
      expect(n - d, `habilidad ${skill}: Normal − Difícil`).toBeGreaterThan(0.5);
      expect(d - e, `habilidad ${skill}: Difícil − Experto`).toBeGreaterThan(2);
    }
  });

  it('alcance esperado por camino en 21 niveles', () => {
    const r = (s, k) => reach(s, k);
    expect(r(NORMAL, 0.6)).toBeGreaterThan(14);
    expect(r(NORMAL, 0.8)).toBeGreaterThan(17);
    expect(r(DIFICIL, 0.6)).toBeGreaterThan(10);
    expect(r(DIFICIL, 0.8)).toBeGreaterThan(15);
    expect(r(EXPERTO, 0.6)).toBeGreaterThan(6);
    expect(r(EXPERTO, 0.6)).toBeLessThan(14);
    expect(r(EXPERTO, 0.92)).toBeGreaterThan(17);
  });
});

describe('equilibrio de los poderes de héroe (simulación)', () => {
  it('Jean y Juth ayudan claramente a sobrevivir en cada camino', () => {
    for (const start of PATHS)
      for (const hero of ['jean', 'van'])
        expect(uplift(hero, start), `${hero} camino ${start}`).toBeGreaterThanOrEqual(1.2);
  });

  it('los tres héroes logran puntajes parecidos (±12 % de la media) con cartas', () => {
    // Estándar desde habilidad media; Difícil y Experto, desde quien ya completa el modificador anterior
    const cells = [
      [NORMAL, 0.6],
      [NORMAL, 0.92],
      [DIFICIL, 0.8],
      [DIFICIL, 0.92],
      [EXPERTO, 0.8],
      [EXPERTO, 0.92],
    ];
    for (const [start, skill] of cells) {
      const scores = HEROES.map((hero) => averageRuns({ hero, start, skill, runs: RUNS, fate: 3 }).score);
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      scores.forEach((score, i) =>
        expect(Math.abs(score / mean - 1), `${HEROES[i]} camino ${start} hab. ${skill}`).toBeLessThan(0.12),
      );
    }
  });

  it('los modificadores Difícil y Experto aumentan de forma importante el puntaje alcanzable', () => {
    const s1 = averageRuns({ hero: 'jean', start: 1, skill: 0.8, runs: RUNS, fate: 3 }).score;
    const s50 = averageRuns({ hero: 'jean', start: 50, skill: 0.8, runs: RUNS, fate: 3 }).score;
    const s75 = averageRuns({ hero: 'jean', start: 75, skill: 0.8, runs: RUNS, fate: 3 }).score;
    expect(s50).toBeGreaterThan(s1 * 1.5);
    expect(s75).toBeGreaterThan(s50 * 1.2);
    // para un jugador experto el salto es ≈1,7× y ≈2,7× (como el de los máximos teóricos)
    const top = PATHS.map((start) => averageRuns({ hero: 'van', start, skill: 0.92, runs: RUNS, fate: 3 }).score);
    expect(top[1] / top[0]).toBeGreaterThan(1.6);
    expect(top[2] / top[0]).toBeGreaterThan(2.5);
  });

  it('Jean/Juth descansan en algunos tableros (nunca en el primero ni dos seguidos)', () => {
    expect(POWER_READY_SHARE).toEqual({ jean: { 1: 0.9, 50: 0.8, 75: 0.7 }, van: { 1: 1, 50: 0.75, 75: 0.75 } });
    for (const hero of ['jean', 'van'])
      for (const s of PATHS) {
        expect(powerReady(1, s, hero)).toBe(true);
        for (let level = 2; level <= 21; level++)
          expect(powerReady(level, s, hero) || powerReady(level - 1, s, hero), `${hero} ${s} ${level}`).toBe(true);
      }
  });
});

describe('economía de pistas y revivir (simulación)', () => {
  it('las pistas ganadas son más escasas cuanto más difícil es el camino', () => {
    expect([NORMAL, DIFICIL, EXPERTO].map(hintEvery)).toEqual([4, 5, 6]);
  });

  it('sin revivir por defecto (MAX_REVIVES = 0) y cuesta 33 % cuando Fénix lo habilita', () => {
    expect(MAX_REVIVES).toBe(0);
    expect(REVIVE_SHARE).toBe(0.33);
    for (let seed = 1; seed <= 30; seed++)
      expect(simulateRun({ hero: 'none', start: 1, skill: 0.7, seed, revive: 'city' }).revivesBought).toBe(0);
  });
});
