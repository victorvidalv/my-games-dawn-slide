/* ============================ Rangos de Aventura ============================
 * El rango mide qué parte del MÁXIMO de su dificultad (camino Normal, Difícil o Experto) lograste. Ese máximo es lo que
 * suma la mejor combinación de héroe (con su don) y cartas del destino resolviendo los 21 tableros en su mínimo (Perfecto),
 * con la racha completa y sin ayudas. Se calcula con `npm run rank-max` y se guarda en `rank-max.js`.
 * Todo son funciones puras (sin DOM).
 */
import { MAX_LEVEL, pathKey, startHintsFor } from '../engine/difficulty.js';
import { minFor } from '../engine/calibration.js';
import { baseScore } from '../engine/scoring.js';
import { FATE_CARDS, FATE_EVERY, fateCityRewards, fatePerfectHints, pickFate } from './fate.js';
import { perfectAdj, runGain } from './run-points.js';
import { newAdventureRun } from './run-logic.js';
import { MAX_SCORE } from './rank-max.js';

/**
 * Tramos del rango: porcentaje mínimo del máximo de cada dificultad para cada letra. Calibrados con
 * `node scripts/rank-balance.mjs` (miles de partidas simuladas de jugadores casuales, medios, buenos y expertos con
 * héroes y cartas distintos). Un mismo porcentaje cuesta más en Experto, así que sus tramos son algo más bajos.
 * El máximo (100 %) es una partida perfecta con el mejor héroe y la dificultad adaptativa de quien no falla (cada héroe se mide contra el suyo, ver `maxScoreFor`). En una población mixta (con un 12 % de jugadores perfectos): B ≈32 % de las partidas, A ≈6 %,
 * S ≈2 % y S+ ≈1 %. Un jugador perfecto que elige cartas pensando en el puntaje llega a S+ en ≈10 % de sus partidas con
 * Jean o Juth y ≈20 % con Lía (con cualquier héroe): hace falta no fallar y que las cartas acompañen.
 */
/**
 * Tramos del rango unificado (cuenta única de Aventura contra el techo global de Experto).
 * Estándar llega naturalmente a C/B/A; Difícil abre A/S; Experto permite alcanzar S y S+.
 */
const UNIFIED_RANK_MINS = { 'S+': 75, S: 55, A: 35, B: 18 };
export const RANK_MINS = {
  1: UNIFIED_RANK_MINS,
  50: UNIFIED_RANK_MINS,
  75: UNIFIED_RANK_MINS,
};
const GRADES = [
  { grade: 'S+', cls: 'splus' },
  { grade: 'S', cls: 's' },
  { grade: 'A', cls: 'a' },
  { grade: 'B', cls: 'b' },
  { grade: 'C', cls: 'c' },
];
/** Tramos de un camino, de mayor a menor, cada uno con su porcentaje mínimo (`C` empieza en 0). */
export const ranksFor = (start = 1) => GRADES.map((g) => ({ ...g, min: RANK_MINS[pathKey(start)][g.grade] ?? 0 }));

/** Letra de un porcentaje (0-100) en la dificultad `start`. */
export function rankFor(pct, start = 1) {
  const p = Number.isFinite(pct) ? pct : 0;
  const rank = ranksFor(start).find((r) => p >= r.min);
  return { grade: rank.grade, cls: rank.cls };
}

/** Siguiente letra por encima de `pct`, con su mínimo, o null si ya es la más alta. */
export function nextRank(pct, start = 1) {
  const p = Number.isFinite(pct) ? pct : 0;
  const up = [...ranksFor(start)].reverse().find((r) => r.min > p);
  return up ? { grade: up.grade, cls: up.cls, min: up.min } : null;
}

/**
 * Escala del rango para mostrarla: cada letra con el porcentaje y los puntos mínimos que pide en la dificultad `start`
 * (de menor a mayor), y el tramo [desde, hasta) de puntos que cubre.
 */
export function rankScale(start = 1, hero) {
  const max = maxScoreFor(start, hero);
  const asc = [...ranksFor(start)].reverse();
  return asc.map((r, i) => ({
    grade: r.grade,
    cls: r.cls,
    min: r.min,
    from: Math.ceil((max * r.min) / 100),
    to: i + 1 < asc.length ? Math.ceil((max * asc[i + 1].min) / 100) : max,
  }));
}

/**
 * Máximo de puntos de la cuenta única de Aventura (techo de Experto con partida perfecta).
 * Con `hero` usa el techo de ese héroe en Experto (`byHero`), así un jugador perfecto en Experto puede llegar a S+ con cualquiera.
 */
export const maxScoreFor = (_start = 75, hero) => {
  const entry = MAX_SCORE[75];
  return entry.byHero?.[hero]?.score ?? entry.score;
};

/** Porcentaje del máximo del camino (0-100, en pasos de 0,5 hacia abajo). */
export function percentOf(score, start = 1, hero) {
  const max = maxScoreFor(start, hero);
  return Math.floor(Math.min(100, Math.max(0, (score || 0) / max) * 100) * 2) / 2;
}

/** Rango de una partida: `{ pct, grade, cls }`. */
export function runRank(run) {
  const pct = percentOf(run?.score, run?.start, run?.hero);
  return { pct, ...rankFor(pct, run?.start) };
}

/**
 * Puntaje de una aventura perfecta (los 21 tableros en su mínimo calibrado, racha completa, sin ayudas) con ese héroe
 * (y su don) y 6 cartas en orden (una por tramo). Usa las reglas reales de puntos, cartas y reliquias y, con `adaptive`,
 * la dificultad adaptativa (+1 en los niveles 2-10 y +2 del 11 al 21), que es lo que de verdad juega quien no falla.
 */
export function perfectRunScore({ hero, start = 1, cards = [], adaptive = true }) {
  const key = pathKey(start);
  const run = newAdventureRun({ seed: 1, start: key, hero, hints: startHintsFor(key) });
  // mazo a medida: la carta de cada tramo va la primera de su oferta de 3, el resto se rellena con las demás
  const rest = FATE_CARDS.map((c) => c.id).filter((id) => !cards.includes(id));
  const deck = [];
  for (let city = 0; city < 6; city++) deck.push(cards[city] ?? rest.shift(), rest.shift(), rest.shift());
  run.fateDeck = [...deck, ...rest];
  for (let n = 1; n <= MAX_LEVEL; n++) {
    const opt = minFor(key, n) + (adaptive ? perfectAdj(n) : 0); // un jugador perfecto sube la dificultad adaptativa hasta el tope
    const G = { n, opt, limit: Infinity, bought: 0, pieces: [] };
    run.flameLevel = n; // quien no falla enciende la Llamarada de Lía en cada tablero
    run.score += runGain(run, opt, opt, n - 1, G).total;
    run.hints += fatePerfectHints(run, opt, opt, n);
    if (n % FATE_EVERY) continue;
    const city = n / FATE_EVERY;
    fateCityRewards(run, city, opt);
    if (n < MAX_LEVEL && cards[city - 1]) pickFate(run, cards[city - 1], city, baseScore(opt));
  }
  return run.score;
}
