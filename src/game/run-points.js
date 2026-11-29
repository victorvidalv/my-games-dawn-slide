/* Puntos de una aventura: puntaje base (duplicado con Llamarada de Lía), cartas del destino, bendición/pacto de héroe y modificador de dificultad. */
import { pathScoreMult } from '../engine/difficulty.js';
import { gainFor } from '../engine/scoring.js';
import { fateBlocks, fatePoints, fateRules, fateTotals } from './fate.js';
import { LIA_FLAME_POINTS, flameOn, heroPact } from './heroes.js';
import { relicPoints } from './relics.js';

/** Compatibilidad: indica si Lía completó el tablero con Llamarada activa. */
export function liaIntact(run, G) {
  return !!(run?.hero === 'lia' && G && !fateBlocks(run, 'power') && flameOn(run, G));
}

/** Compatibilidad: 1 si Llamarada está activa en este tablero, 0 en caso contrario. */
export function emberShare(run, G) {
  return liaIntact(run, G) ? 1 : 0;
}

/** Tablero «puro» (Ascetismo): sin pista y sin usar un poder que ayude a resolver (Llamarada restringe, no ayuda). */
export function boardPure(run, G) {
  if (!G || !Number.isFinite(G.n)) return false;
  if (run?.helpAt === G.n) return false;
  if (run?.hero === 'lia') return true;
  return fateBlocks(run, 'power') || run?.powerUsedLevel !== G.n;
}

/**
 * Puntos de un tablero de mínimo `opt` resuelto en `moves`:
 *  1. Puntaje base + perfecto + racha (`calcGain`).
 *  2. Llamarada de Lía suma +100 % del puntaje base (×2 solo a los puntajes base, sin multiplicar cartas del destino).
 *  3. Cartas del destino (`fatePoints`) y bono de Carga para Lía en Perfectos.
 *  4. Bendición del héroe (`relicPoints`) y Pacto de puntaje del héroe (Jean −10 % global, Juth −10 % si usó pista).
 *  5. Multiplicador del modificador de dificultad (`Estándar ×1`, `Difícil ×1,25`, `Experto ×1,55`).
 */
export function runGain(run, moves, opt, streak, G = null) {
  const board = G ? { ...G, pure: boardPure(run, G) } : { opt };
  const perfect = moves <= opt;
  const flame = !!G && flameOn(run, G) && !fateBlocks(run, 'power');
  const flameBonus = flame ? LIA_FLAME_POINTS : 0;
  const cargaPerfect = run?.hero === 'lia' && perfect && !fateBlocks(run, 'power') ? fateTotals(run).liaEmber || 0 : 0;
  const gain = gainFor(moves, opt, streak, {
    bonus: fatePoints(run, board) + flameBonus + cargaPerfect,
    rules: fateRules(run),
  });
  gain.flame = flame;
  gain.ember = flame;
  const hinted = !!G && run?.helpAt === G.n;
  gain.total = relicPoints(run, gain.total, { hinted, perfect });
  const pact = run && !run.daily && run.mode !== 'p' ? heroPact(run.hero) : null;
  if (pact) {
    const pactShare = (pact.points || 0) + (hinted ? pact.hintedPoints || 0 : 0);
    if (pactShare) gain.total = Math.max(0, gain.total + Math.round(gain.total * pactShare));
  }
  const modMult = run && !run.daily && run.mode !== 'p' ? pathScoreMult(run.start) : 1;
  if (modMult !== 1) gain.total = Math.max(0, Math.round(gain.total * modMult));
  return gain;
}

/**
 * Dificultad adaptativa: ajuste (−2..+2) que se suma al mínimo calibrado del siguiente tablero. Sube 1 con cada tablero a ≥ 90 % de
 * eficiencia y baja 1 con uno a < 40 %; hasta el nivel 9 el tope es +1 y desde el 10, +2. Un jugador perfecto juega, pues, tableros
 * 1 movimiento más largos (niveles 2-10) y 2 más (11-21) que el calendario: `perfectAdj(n)` es ese ajuste en el nivel `n`.
 */
export const nextAdj = (adj, level, eff) =>
  Math.max(-2, Math.min(level < 10 ? 1 : 2, adj + (eff >= 0.9 ? 1 : eff < 0.4 ? -1 : 0)));
export const perfectAdj = (level) => {
  let adj = 0;
  for (let n = 1; n < level; n++) adj = nextAdj(adj, n, 1);
  return adj;
};
