/**
 * Héroes y poderes. Los datos (nombre, poder, bendición, pacto) y las reglas viven juntos aquí; las reglas son
 * funciones puras sobre el objeto `run` (la aventura en curso), sin DOM, y están cubiertas por tests.
 */
import { moveLimit, byPath } from '../engine/difficulty.js';
import { fateBlocks, fateHintCost } from './fate.js';

/* Ojo: el identificador interno de Juth sigue siendo 'van' (imágenes heroes/van*.webp y partidas guardadas). Solo cambia el nombre que se ve. */
export const HEROES = [
  {
    id: 'lia',
    name: 'Lía',
    role: 'Portadora de la Brasa',
    icon: 'heart',
    color: '#f29f4b',
    power: 'Llamarada',
    short: 'Apuesta todo el margen por más puntos',
    style: 'Apostadora: arriesga todo al inicio por más puntaje',
    powerDesc:
      'Solo al inicio del tablero (0 mov.): baja el límite al mínimo perfecto y bloquea pistas a cambio de más puntaje en ese tablero.',
    blessing: {
      name: 'Medallón solar',
      label: '+5 turnos en cada tablero y los errores restan la mitad de puntos',
    },
    pact: {
      name: 'Ceniza impaciente',
      label: '−1 pista inicial',
    },
    detail:
      'Poder: Llamarada, al inicio del tablero (0 mov.) fija el límite en el mínimo perfecto y bloquea pistas a cambio de más puntaje. Bendición: Medallón solar (+5 turnos en cada tablero y los errores restan la mitad de puntos). Pacto: Ceniza impaciente (−1 pista inicial).',
    quote: '«Incluso la ceniza recuerda el calor.»',
  },
  {
    id: 'jean',
    name: 'Jean',
    role: 'Vigía del Péndulo',
    icon: 'clock',
    color: '#6cb4ff',
    power: 'Rebobinar',
    short: 'Retrocede varios movimientos',
    style: 'Táctico: el más seguro para llegar al final',
    powerDesc:
      'Retrocede cerca de un tercio de tus movimientos (mínimo 3) recuperando esos turnos. 1 uso por tablero (2 en tableros largos).',
    blessing: {
      name: 'Reloj de arena',
      label: '+1 turno extra en cada tablero',
    },
    pact: {
      name: 'Tiempo prestado',
      label: '−25 % de puntos en los tableros donde rebobinas',
    },
    detail:
      'Poder: Rebobinar, retrocede cerca de un tercio de tus movimientos (mínimo 3) y recupera esos turnos (2 usos en tableros largos). Bendición: Reloj de arena (+1 turno extra en cada tablero). Pacto: Tiempo prestado (−25 % de puntos en los tableros donde rebobinas).',
    quote: '«Todo error deja una grieta por donde volver.»',
  },
  {
    id: 'van',
    name: 'Juth',
    role: 'Escriba de las Runas',
    icon: 'stars',
    color: '#b580ff',
    power: 'Trazar destino',
    short: 'Ejecuta movimientos óptimos',
    style: 'Estratega: pistas de sobra y runas que trazan el camino',
    powerDesc:
      'Las runas mueven las piezas hacia la salida (~25 % de los pasos pendientes, nunca el último). Consume turnos y requiere al menos 4 pasos.',
    blessing: {
      name: 'Farol de pistas',
      label: '+3 pistas iniciales',
    },
    pact: {
      name: 'Tinta frágil',
      label: '−1 turno de margen en cada tablero y −10 % de puntos si usas pista',
    },
    detail:
      'Poder: Trazar destino, ejecuta cerca de un cuarto de los pasos pendientes hacia la salida (requiere 4+ pasos, consume turnos). Bendición: Farol de pistas (+3 pistas iniciales). Pacto: Tinta frágil (−1 turno de margen y −10 % si usas pista).',
    quote: '«Lo que no se nombra sigue buscando salida.»',
  },
];

export const heroById = (id) => HEROES.find((h) => h.id === id) || HEROES[0];

export const CITY_EVERY = 3; // niveles por tramo/ciudad
/** Cada cuántos niveles se gana una pista: Estándar 4, Difícil 5, Experto 6 (cuanto más difícil el modificador, más escasas). */
const HINT_EVERY_BY_PATH = { 1: 4, 50: 5, 75: 6 };
export const hintEvery = (start = 1) => byPath(HINT_EVERY_BY_PATH, start);

const isPractice = (mode) => mode === 'p';

/* ───────────── Pactos de héroe (desventaja fija que equilibra su kit) ───────────── */

/**
 * `turns`/`hints`: turnos de margen y pistas iniciales. `points`: parte de los puntos en todos los tableros;
 * `hintedPoints`: en los tableros donde pides pista; `poweredPoints`: en los que usas el poder.
 * Medidos con `node scripts/analyze-balance.mjs` y `docs/analisis-balance.md`: con estos pactos y las bendiciones de
 * `relics.js`, los tres héroes quedan a ±10 % de puntaje medio entre sí y su máximo teórico a ±5 %.
 */
export const HERO_PACTS = {
  lia: { turns: 0, hints: -1, points: 0, hintedPoints: 0, poweredPoints: 0 },
  jean: { turns: 0, hints: 0, points: 0, hintedPoints: 0, poweredPoints: -0.25 },
  van: { turns: -1, hints: 0, points: 0, hintedPoints: -0.1, poweredPoints: 0 },
};
const EMPTY_PACT = { turns: 0, hints: 0, points: 0, hintedPoints: 0, poweredPoints: 0 };
export const heroPact = (heroId) => HERO_PACTS[heroId] || EMPTY_PACT;
export const heroPactTurns = (heroId) => heroPact(heroId).turns;
export const heroPactHints = (heroId) => heroPact(heroId).hints;

/* ───────────── Lía: Llamarada pura (apuesta todo el margen por más puntaje) ───────────── */

/**
 * Llamarada (poder activo de Lía): al inicio del tablero apuesta todo el margen y suma `points` × el puntaje base del tablero
 * (base × eficiencia; racha, Perfecto y cartas no se multiplican). Es un valor de ajuste: con +30 % una partida perfecta
 * con Llamarada en todos los tableros queda ~5 % sobre el máximo de Jean y Juth. En pantalla solo se dice «más puntaje».
 */
export const LIA_FLAME = { points: 0.3 };
export const LIA_FLAME_POINTS = LIA_FLAME.points;
/** Compatibilidad: Lía ya no tiene reserva pasiva ni Brasa intacta separada. */
export const LIA_INTACT_POINTS = 0;
/** ¿Tiene Lía la Llamarada encendida en el tablero `G`? (`run.flameLevel` = nivel donde la encendió). */
export const flameOn = (run, G) => run?.hero === 'lia' && !!G && run.flameLevel === G.n;
/** ¿La Llamarada bloquea las pistas en este tablero? */
export const flameBlocksHints = (run, level = run?.level) => run?.hero === 'lia' && !!level && run.flameLevel === level;

/** Compatibilidad: ya no existe reserva pasiva de Lía (devuelve 0). */
export const bonusTurns = () => 0;

/**
 * Límite de movimientos de un tablero de mínimo `opt` para ese héroe y modificador.
 * Incluye el Pacto de turnos del héroe (Juth −1) y `fate` (Bendición + cartas del destino).
 * Nunca baja de mínimo + 1 al iniciar el tablero (solo Llamarada al activarse lo baja a `opt`).
 */
export const heroLimit = (heroId, opt, start = 1, level = 1, { fate = 0 } = {}) =>
  Math.max(opt + 1, moveLimit(opt, start, level) + heroPactTurns(heroId) + fate);

/** Foto del tablero para repetirlo desde el principio con 0 movimientos (la usa el revivir). */
export function snapshotRescue(G) {
  return {
    level: G.n,
    rate: G.rate,
    pieces: G.pieces.map((p) => ({ ...p })),
    walls: (G.walls || []).map((w) => w.slice()),
    start: G.start.slice(),
    opt: G.opt,
    limit: (G.preFlameLimit ?? G.limit) - (G.bought || 0),
    family: G.family,
  };
}

/* ───────────── Pistas: la reserva de la partida ───────────── */

/**
 * Gasta una pista de la reserva (el poder de Juth es independiente de las pistas).
 * Devuelve {ok, free}. (ok=false si no hay ninguna, un Pacto las apaga o Llamarada está activa.) En Práctica no gasta nada.
 */
export function spendHint({ run, mode, level }) {
  if (isPractice(mode)) return { ok: true, free: true };
  if (fateBlocks(run, 'hints') || flameBlocksHints(run, level ?? run?.level)) return { ok: false, free: false };
  const cost = fateHintCost(run); // Bruma: cada pista gasta 2
  if ((run.hints || 0) >= cost) {
    run.hints -= cost;
    return { ok: true, free: false };
  }
  return { ok: false, free: false };
}

/** ¿Se puede pedir una pista ahora? */
export const canHint = (run, mode, level) =>
  isPractice(mode) ||
  (!fateBlocks(run, 'hints') && !flameBlocksHints(run, level ?? run?.level) && (run?.hints || 0) >= fateHintCost(run));

/**
 * Pistas ganadas al completar `level`; suma a run.hints y devuelve cuántas.
 */
export function clearRewards(run, level) {
  const gained = level % hintEvery(run?.start) === 0 ? 1 : 0;
  run.hints = (run.hints || 0) + gained;
  return gained;
}
