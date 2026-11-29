/* Puntos de una aventura: puntaje base (más con la Llamarada de Lía), cartas del destino, bendición/pacto de héroe y modificador de dificultad. */
import { pathScoreMult } from '../engine/difficulty.js';
import { gainFor } from '../engine/scoring.js';
import { fateBlocks, fatePoints, fateRules, fateTotals } from './fate.js';
import { LIA_FLAME, flameOn, heroPact } from './heroes.js';
import { relicFor, relicPoints } from './relics.js';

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
 *  2. Cartas del destino (`fatePoints`) y bono de Carga para Lía en Perfectos.
 *  3. Bendición del héroe (`relicPoints`) y Pacto de puntaje del héroe (según el tablero: con pista, con poder…).
 *  4. Llamarada de Lía: suma `LIA_FLAME.points` × el puntaje base del tablero (racha, Perfecto y cartas no lo multiplican).
 *  5. Multiplicador del modificador de dificultad (`Estándar ×1`, `Difícil ×1,3`, `Experto ×1,7`).
 */
export function runGain(run, moves, opt, streak, G = null) {
  const perfect = moves <= opt;
  // turnos que sobran (sin los comprados) para Reloj de oro, y si es Perfecto (Gema, Filo)
  const spare = G && Number.isFinite(G.limit) ? G.limit - (G.bought || 0) - moves : undefined;
  const board = G ? { ...G, pure: boardPure(run, G), perfect, spare } : { opt, perfect };
  const flame = !!G && flameOn(run, G) && !fateBlocks(run, 'power');
  const cargaPerfect = run?.hero === 'lia' && perfect && !fateBlocks(run, 'power') ? fateTotals(run).liaEmber || 0 : 0;
  // Medallón solar (Lía): cada movimiento de más resta solo una parte de los puntos (los Perfectos no cambian)
  const soften = relicFor(run)?.soften || 0;
  const scored = moves > opt ? opt + (moves - opt) * (1 - soften) : moves;
  const gain = gainFor(scored, opt, streak, {
    bonus: fatePoints(run, board) + cargaPerfect,
    rules: fateRules(run),
  });
  if (scored !== moves) gain.eff = Math.max(0, Math.min(1, 1 - (moves - opt) / opt)); // racha y dificultad: eficiencia real
  gain.flame = flame;
  gain.ember = flame;
  const hinted = !!G && run?.helpAt === G.n;
  gain.total = relicPoints(run, gain.total, { hinted, perfect });
  const pact = run && !run.daily && run.mode !== 'p' ? heroPact(run.hero) : null;
  if (pact) {
    const powered = !!G && run.powerUsedLevel === G.n && !fateBlocks(run, 'power');
    const pactShare =
      (pact.points || 0) + (hinted ? pact.hintedPoints || 0 : 0) + (powered ? pact.poweredPoints || 0 : 0);
    if (pactShare) gain.total = Math.max(0, gain.total + Math.round(gain.total * pactShare));
  }
  // Llamarada: suma una parte del puntaje BASE del tablero (base × eficiencia), sin multiplicar racha, Perfecto ni cartas
  gain.flameBonus = flame ? Math.round(gain.pts * LIA_FLAME.points) : 0;
  gain.total += gain.flameBonus;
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
