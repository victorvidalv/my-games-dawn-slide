/* ============================ Cartas del destino ============================
 * Al cerrar cada tramo (niveles 3, 6, 9, 12, 15 y 18) se elige 1 carta entre 3. Hay 35 cartas (24 bendiciones y 11 pactos) y 6 elecciones:
 *   · al empezar la aventura se arma el mazo con la semilla de la partida (`run.fateDeck`): un barajado JUSTO, no puro
 *     (ver `fateDeck`): cada tramo muestra 3 cartas equilibradas, y las de cierre no salen pronto;
 *   · el tramo k (1..6) muestra las siguientes 3 cartas del mazo: se descartan elijas la que elijas, así que ninguna
 *     carta se repite en una partida (pasan 18 de las 35) y el orden cambia cada vez;
 *   · las elegidas (`run.fate`) se acumulan hasta el final y sus efectos se suman.
 * Solo en Aventura (ni Diario, ni Práctica, ni Desafío). Todo son funciones puras sobre `run` (sin DOM).
 */
import { hash32, mulberry32 } from '../engine/rng.js';
import { baseScore } from '../engine/scoring.js';
import { hasCurse } from '../engine/calibration.js';

export const FATE_EVERY = 3;
export const FATE_PICKS = 6;
export const FATE_OFFER = 3;
export const FATE_OFFER_BY_HERO = { lia: 3, jean: 3, van: 3 };
export const offerSize = (run) => FATE_OFFER_BY_HERO[run?.hero] ?? FATE_OFFER;
/** Desde este nivel cuentan Gran tablero y Frenesí (los tableros grandes del final, igual en los tres caminos). */
export const LATE_LEVEL = 12;
export const FINAL_LEG_START = 19;
/** Hoguera: tope de turnos. */
export const BURN_TURNS_MAX = 4;
/**
 * Desafíos: apuestas sobre tu puntaje. Cada uno dura `boards` tableros desde el siguiente a elegirlo (0 = hasta el 21) y pide
 * `pass` en cada uno. Si se cumple hasta el final: +`win` de tus puntos actuales. Si falla un tablero: −`lose` de tus puntos,
 * o la partida termina (`lose: 'end'`). Al ser un % de lo que llevas, la misma apuesta pesa más cuanto más tarde la tomas.
 */
export const VOWS = {
  allin: { boards: 1, pass: (b) => b.perfect, win: 0.4, lose: 'end' },
  cold: { boards: 2, pass: (b) => b.perfect, win: 0.6, lose: 'end' },
  fire: { boards: 3, pass: (b) => b.perfect, win: 0.6, lose: 0.3 },
  double: { boards: 1, pass: (b) => b.perfect, win: 0.25, lose: 0.25 },
  precise: { boards: 2, pass: (b) => b.extra <= 1, win: 0.25, lose: 0.2 },
  chain: { boards: 3, pass: (b) => b.kept, win: 0.3, lose: 0.25 },
  silence: { boards: 3, pass: (b) => !b.hinted, win: 0.2, lose: 0.2 },
  nonet: { boards: 2, pass: (b) => !b.powered, win: 0.15, lose: 0.15 },
  spare: { boards: 1, pass: (b) => b.spare >= VOW_SPARE_MIN, win: 0.15, lose: 0.2 },
  balance: { boards: 1, pass: (b) => b.extra <= 2, win: 0.1, lose: 0.1 },
  promise: { boards: 0, pass: (b) => !b.hinted, win: 0.3, lose: 0.2 },
  trial: { boards: 1, pass: () => true, win: 0.2, lose: 0 }, // el tablero tiene turnos de menos: superarlo es cumplirlo
};
export const VOW_TRIAL_TURNS = 4;
/** Margen de oro: turnos de sobra que pide. */
export const VOW_SPARE_MIN = 5;
/** ¿Prohíbe algún Desafío activo usar pistas o el poder en el tablero `n`? (el jugador simulado lo respeta) */
export function vowLimits(run, n) {
  const active = (run?.vows || []).filter((v) => n >= v.from && n <= v.to).map((v) => v.kind);
  return { hints: active.includes('silence') || active.includes('promise'), power: active.includes('nonet') };
}
/** Último tablero de la aventura (Promesa dura hasta él). */
const MAX_BOARD = 21;
/** Carga con Lía: puntos extra en tableros Perfectos (+15 %). */
export const LIA_CARGA_EMBER = 0.15;
/** Límites de la suma de todas las cartas. */
export const FATE_POINTS_RANGE = [-0.3, 0.9];
export const FATE_TURNS_RANGE = [-4, 8];
/** Impulso: +1 turno por cada `STREAK_TURNS_EVERY` de racha, hasta +2. */
export const STREAK_TURNS_EVERY = 2;
export const STREAK_TURNS_MAX = 3;

/**
 * Las 35 cartas (24 bendiciones, 11 pactos). Las nuevas van al final: el código de guardado usa su posición. `hue` son sus dos colores; el arte vive en `ui/fate-art.js`.
 */
export const FATE_CARDS = [
  /* ───── Bendiciones: puntaje ───── */
  {
    id: 'brillo',
    kind: 'blessing',
    name: 'Brillo',
    gain: '+{noHintPoints} % de puntos si no usas pistas en el tablero',
    hue: ['#f2c14e', '#fff1c1'],
    fx: { noHintPoints: 0.15 },
  },
  {
    id: 'fortuna',
    kind: 'blessing',
    name: 'Fortuna',
    gain: '+{points} % de puntos en cada tablero',
    hue: ['#e3a33b', '#ffe3a1'],
    fx: { points: 0.12 },
  },
  {
    id: 'constelacion',
    kind: 'blessing',
    name: 'Constelación',
    gain: '+{pointsPerCard} % de puntos por cada carta que tengas',
    hue: ['#7b84e8', '#dfe2ff'],
    fx: { pointsPerCard: 0.04 },
  },
  {
    id: 'destello',
    kind: 'blessing',
    name: 'Destello',
    gain: 'Bono de Perfecto sube de +20 % a +{perfect} %',
    hue: ['#5fd0e6', '#e0fbff'],
    fx: { perfect: 0.4 },
  },
  {
    id: 'racha-larga',
    kind: 'blessing',
    name: 'Racha larga',
    gain: 'La racha llega hasta ×{streakCap} (antes ×1,5)',
    hue: ['#ef8a4b', '#ffe0c7'],
    fx: { streakCap: 8 },
  },
  {
    id: 'racha-firme',
    kind: 'blessing',
    name: 'Racha firme',
    gain: 'Racha con 75 % de eficiencia; si se rompe, conservas la mitad',
    hue: ['#d96c6c', '#ffd8d2'],
    fx: { streakEff: 0.75, streakKeep: 0.5 },
  },
  {
    id: 'long-board',
    kind: 'blessing',
    name: 'Gran tablero',
    gain: '+{longBoard} % de puntos del nivel 12 al 21',
    hue: ['#5f9e7a', '#d5f2df'],
    fx: { longBoard: 0.22 },
  },
  {
    id: 'ceniza-tibia',
    kind: 'blessing',
    name: 'Ceniza tibia',
    gain: '+{cursePoints} % de puntos y +{curseTurns:t} en tableros con maleficio',
    hue: ['#b06a5a', '#f5d6cc'],
    fx: { cursePoints: 0.35, curseTurns: 1 },
  },
  /* ───── Bendiciones: turnos ───── */
  {
    id: 'respiro',
    kind: 'blessing',
    name: 'Respiro',
    gain: '+{turns:t} extra en cada tablero',
    hue: ['#68c3a3', '#dbf7ec'],
    fx: { turns: 2 },
  },
  {
    id: 'holgura',
    kind: 'blessing',
    name: 'Holgura',
    gain: '+{heavyIce:t} extra si hay pieza pesada o hielo',
    hue: ['#79a9d6', '#e0efff'],
    fx: { heavyIce: 3 },
  },
  /* ───── Bendiciones: poder del héroe ───── */
  {
    id: 'carga',
    kind: 'blessing',
    name: 'Carga',
    gain: 'Tu poder nunca descansa y +{powerTurns:t} en cada tablero (Lía: además +{liaEmber} % de puntos en Perfectos)',
    hue: ['#a77ee0', '#eee0ff'],
    fx: { powerShare: 1, powerTurns: 1, liaEmber: LIA_CARGA_EMBER },
  },
  {
    id: 'power-echo',
    kind: 'blessing',
    name: 'Eco del poder',
    gain: '+1 uso de poder en cada tablero (Lía: +1 turno de gracia durante Llamarada)',
    hue: ['#c26fd1', '#f7dcff'],
    fx: { lastPower: 1, liaSlack: 1 },
  },
  /* ───── Bendiciones: pistas, revivir y cierre ───── */
  {
    id: 'bolsillo',
    kind: 'blessing',
    name: 'Bolsillo',
    gain: '+{pickHints:p} al elegirla',
    hue: ['#e0b04a', '#fff0c4'],
    fx: { pickHints: 3 },
  },
  {
    id: 'brujula',
    kind: 'blessing',
    name: 'Brújula',
    gain: '+{pickHints:p} ahora y +{cityHints:p} al cerrar cada tramo',
    hue: ['#4fa6b8', '#d4f3f9'],
    fx: { pickHints: 1, cityHints: 1 },
  },
  {
    id: 'fenix',
    kind: 'blessing',
    name: 'Fénix',
    gain: 'Desbloquea 1 revivir en esta partida',
    hue: ['#e8633a', '#ffd5b8'],
    fx: { revives: 1 },
  },
  {
    id: 'cosecha',
    kind: 'blessing',
    name: 'Cosecha',
    gain: 'Al cerrar cada tramo, +{cityBases} % de los puntos base de un tablero (incluye el 21)',
    hue: ['#9bb043', '#eef6c8'],
    fx: { cityBases: 0.8 },
  },
  {
    id: 'vinculo',
    kind: 'blessing',
    name: 'Vínculo',
    gain: '+{pactPoints} % de puntos por cada Pacto que lleves',
    hue: ['#b83a7c', '#ffd6eb'],
    fx: { pactPoints: 0.1 },
  },
  {
    id: 'lucidez',
    kind: 'blessing',
    name: 'Lucidez',
    gain: '+{hintPoints} % de puntos por cada pista guardada (máx. +{hintCap} %)',
    hue: ['#1e8ea8', '#c6f6ff'],
    fx: { hintPoints: 0.05, hintCap: 0.3 },
  },
  /* ───── Pactos: beneficio con costo ───── */
  {
    id: 'juramento',
    kind: 'pact',
    name: 'Juramento',
    gain: '+{points} % de puntos y +{cityHints:p} al cerrar cada tramo (con Temerario, +{noHintTurns:t} en cada tablero en vez de las pistas)',
    cost: 'Apaga el poder de tu héroe',
    hue: ['#8e3b5f', '#f2c6d8'],
    fx: { points: 0.5, cityHints: 1, noPower: true, noHintTurns: 1 },
  },
  {
    id: 'vidrio',
    kind: 'pact',
    name: 'Vidrio',
    gain: '+{points} % de puntos',
    cost: 'La racha solo sigue con Perfecto',
    hue: ['#4c8fa8', '#d6f1fb'],
    fx: { points: 0.22, perfectStreak: true },
  },
  {
    id: 'cuerda-floja',
    kind: 'pact',
    name: 'Cuerda floja',
    gain: '+{points} % de puntos',
    cost: '−2 turnos en cada tablero',
    hue: ['#b84a3a', '#ffd3c9'],
    fx: { points: 0.3, turns: -2 },
  },
  {
    id: 'temerario',
    kind: 'pact',
    name: 'Temerario',
    gain: '+{points} % de puntos',
    cost: 'No puedes usar pistas',
    hue: ['#a1322f', '#ffc9c2'],
    fx: { points: 0.5, noHints: true },
  },
  {
    id: 'ofrenda',
    kind: 'pact',
    name: 'Ofrenda',
    gain: '+{points} % de puntos el resto de la partida',
    cost: 'Pierdes 10 % de tus puntos ahora',
    hue: ['#7d4a9e', '#ead6f7'],
    fx: { points: 0.25, pickScore: -0.1 },
  },
  {
    id: 'pendulo-roto',
    kind: 'pact',
    name: 'Péndulo roto',
    gain: '+{turns:t} extra en cada tablero',
    cost: '−8 % de puntos en cada tablero',
    hue: ['#4a7a6a', '#d3efe4'],
    fx: { turns: 3, points: -0.08 },
  },
  {
    id: 'abismo',
    kind: 'pact',
    name: 'Abismo',
    gain: '+{finalPoints} % de puntos en los 3 últimos tableros (19–21)',
    cost: 'Pierdes 10 % de tus puntos ahora',
    hue: ['#5c2a6e', '#e5c8f7'],
    fx: { finalPoints: 0.6, pickScore: -0.1 },
  },
  {
    id: 'frenesi',
    kind: 'pact',
    name: 'Frenesí',
    gain: '+{longBoard} % de puntos del nivel 12 al 21',
    cost: '−1 turno en cada tablero',
    hue: ['#c9532b', '#ffd8c4'],
    fx: { longBoard: 0.32, turns: -1 },
  },
  /* ───── Nuevas (van al final: el código de guardado guarda la posición de cada carta) ───── */
  {
    id: 'impulso',
    kind: 'blessing',
    name: 'Impulso',
    gain: `+1 turno por cada ${STREAK_TURNS_EVERY} de racha al empezar el tablero (máx. +${STREAK_TURNS_MAX})`,
    hue: ['#f08a3c', '#ffe6cc'],
    fx: { streakTurns: 1 },
  },
  {
    id: 'maestria',
    kind: 'blessing',
    name: 'Maestría',
    gain: '+{perfectHints:p} por cada Perfecto del nivel 12 al 21',
    hue: ['#3f9fd8', '#d8efff'],
    fx: { perfectHints: 1 },
  },
  {
    id: 'ascetismo',
    kind: 'blessing',
    name: 'Ascetismo',
    gain: '+{purePoints} % de puntos en tableros sin pista ni poder',
    hue: ['#8a9a7b', '#eef3e4'],
    fx: { purePoints: 0.2 },
  },
  {
    id: 'reencarnacion',
    kind: 'pact',
    name: 'Reencarnación',
    gain: 'Desbloquea 1 revivir y +{pickHints:p} ahora',
    cost: '−2 turnos en cada tablero',
    hue: ['#c2463f', '#ffd9cf'],
    fx: { revives: 1, pickHints: 1, turns: -2 },
  },
  {
    id: 'codicia',
    kind: 'pact',
    name: 'Codicia',
    gain: '+{points} % de puntos',
    cost: 'Pierdes 1 pista al cerrar cada tramo',
    hue: ['#c99a1e', '#fff0b8'],
    fx: { points: 0.28, cityHints: -1 },
  },
  {
    id: 'calma',
    kind: 'blessing',
    name: 'Calma',
    gain: '+{turns:t} extra en cada tablero y +{pickHints:p} al elegirla',
    hue: ['#6fb7b0', '#dcf5f1'],
    fx: { turns: 1, pickHints: 2 },
  },
  {
    id: 'ahorro',
    kind: 'blessing',
    name: 'Ahorro',
    gain: '+{points} % de puntos en cada tablero y +{cityHints:p} al cerrar cada tramo',
    hue: ['#c8a13c', '#fbefc2'],
    fx: { points: 0.04, cityHints: 1 },
  },
  {
    id: 'mesura',
    kind: 'blessing',
    name: 'Mesura',
    gain: '+{points} % de puntos y +{turns:t} extra en cada tablero',
    hue: ['#7c9fc4', '#e2edfa'],
    fx: { points: 0.1, turns: 1 },
  },
  {
    id: 'trueque',
    kind: 'pact',
    name: 'Trueque',
    gain: '+{turns:t} extra en cada tablero',
    cost: 'No puedes usar pistas',
    hue: ['#9a6a3a', '#f3dcc0'],
    fx: { turns: 4, noHints: true },
  },
  /* ───── Ampliación a 60 (van al final: el código de guardado guarda la posición de cada carta) ───── */
  /* El día de cada tramo: primer tablero (alba), central (cénit) y último (ocaso) */
  {
    id: 'alba',
    kind: 'blessing',
    name: 'Alba',
    gain: '+{dawnTurns:t} en el primer tablero de cada tramo (4, 7, 10…)',
    hue: ['#f6a86b', '#ffe7cf'],
    fx: { dawnTurns: 4 },
  },
  {
    id: 'cenit',
    kind: 'blessing',
    name: 'Cénit',
    gain: '+{noonPoints} % de puntos en el tablero central de cada tramo (5, 8, 11…)',
    hue: ['#f2c230', '#fff6c4'],
    fx: { noonPoints: 0.4 },
  },
  {
    id: 'ocaso',
    kind: 'blessing',
    name: 'Ocaso',
    gain: '+{duskTurns:t} y +{duskPoints} % de puntos en el último tablero de cada tramo (6, 9, 12…)',
    hue: ['#d0607a', '#ffd6de'],
    fx: { duskTurns: 2, duskPoints: 0.2 },
  },
  {
    id: 'reloj-oro',
    kind: 'blessing',
    name: 'Reloj de oro',
    gain: '+{sparePoints} % de puntos por cada turno que te sobre en el tablero (máx. +{spareCap} %)',
    hue: ['#c9962c', '#fbe9b0'],
    fx: { sparePoints: 0.02, spareCap: 0.2 },
  },
  {
    id: 'corona',
    kind: 'blessing',
    name: 'Corona',
    gain: '+{points} % de puntos y +{turns:t} en cada tablero',
    hue: ['#e6b422', '#fff3bf'],
    fx: { points: 0.15, turns: 1 },
  },
  {
    id: 'gema',
    kind: 'blessing',
    name: 'Gema',
    gain: '+{perfectPoints} % de puntos en tableros Perfectos',
    hue: ['#3fa0e0', '#d6efff'],
    fx: { perfectPoints: 0.2 },
  },
  {
    id: 'filo',
    kind: 'pact',
    name: 'Filo',
    gain: '+{perfectPoints} % de puntos en tableros Perfectos',
    cost: '−25 % de puntos en los que no lo son',
    hue: ['#5d6b7a', '#e2e9f0'],
    fx: { perfectPoints: 0.25, imperfectPoints: -0.25 },
  },
  {
    id: 'hoguera',
    kind: 'pact',
    name: 'Hoguera',
    gain: '+2 turnos en cada tablero por cada pista quemada (máx. +4)',
    cost: 'Quemas todas tus pistas al elegirla',
    hue: ['#d2501e', '#ffd2b8'],
    fx: { pickBurn: true },
  },
  {
    id: 'diezmo',
    kind: 'pact',
    name: 'Diezmo',
    gain: '+{pickHints:p} ahora y +{cityHints:p} al cerrar cada tramo',
    cost: '−10 % de puntos en cada tablero',
    hue: ['#8a7a4a', '#f1e8c8'],
    fx: { pickHints: 3, cityHints: 1, points: -0.1 },
  },
  {
    id: 'bruma',
    kind: 'pact',
    name: 'Bruma',
    gain: '+{points} % de puntos',
    cost: 'Cada pista gasta 2',
    hue: ['#7a8a9a', '#e6edf3'],
    fx: { points: 0.25, hintCost: 2 },
  },
  {
    id: 'botin',
    kind: 'pact',
    name: 'Botín',
    gain: 'Ganas ahora 3 veces los puntos base de un tablero',
    cost: '−1 turno en cada tablero',
    hue: ['#a0702a', '#fae0b0'],
    fx: { pickBases: 3, turns: -1 },
  },
  {
    id: 'usura',
    kind: 'pact',
    name: 'Usura',
    gain: '+{turns:t} en cada tablero',
    cost: 'Pierdes 2 % de tus puntos al cerrar cada tramo',
    hue: ['#6e5a2e', '#efe2bd'],
    fx: { turns: 3, cityTax: 0.02 },
  },
  {
    id: 'espejo-roto',
    kind: 'pact',
    name: 'Espejo roto',
    gain: '+{winHints:p} cada vez que superes un tablero',
    cost: '−2 turnos en cada tablero',
    hue: ['#5a8fb0', '#dff1fb'],
    fx: { winHints: 1, turns: -2 },
  },
  /* ───── Desafíos: apuestas sobre tu puntaje actual (meta en los próximos tableros: ganas o pierdes un % de tus puntos) ───── */
  {
    id: 'todo-o-nada',
    kind: 'challenge',
    name: 'Todo o nada',
    gain: 'Perfecto en el próximo tablero: +{win} % de tus puntos',
    cost: 'Si no es Perfecto, la partida termina',
    hue: ['#b0182c', '#ffc8cf'],
    fx: { vow: 'allin' },
  },
  {
    id: 'sangre-fria',
    kind: 'challenge',
    name: 'Sangre fría',
    gain: 'Perfecto en los 2 tableros siguientes: +{win} % de tus puntos',
    cost: 'Si falla uno, la partida termina',
    hue: ['#5a1a6e', '#ecd0f7'],
    fx: { vow: 'cold' },
  },
  {
    id: 'racha-fuego',
    kind: 'challenge',
    name: 'Racha de fuego',
    gain: 'Perfecto en los 3 tableros siguientes: +{win} % de tus puntos',
    cost: 'Si falla uno, pierdes el {lose} %',
    hue: ['#f05a28', '#ffe0c2'],
    fx: { vow: 'fire' },
  },
  {
    id: 'doble-o-nada',
    kind: 'challenge',
    name: 'Doble o nada',
    gain: 'Perfecto en el próximo tablero: +{win} % de tus puntos',
    cost: 'Si no, pierdes el {lose} %',
    hue: ['#9c6b12', '#ffe39a'],
    fx: { vow: 'double' },
  },
  {
    id: 'precision',
    kind: 'challenge',
    name: 'Precisión',
    gain: 'Los 2 tableros siguientes con 1 movimiento de más como mucho: +{win} % de tus puntos',
    cost: 'Si no, pierdes el {lose} %',
    hue: ['#2f6fd6', '#d6e6ff'],
    fx: { vow: 'precise' },
  },
  {
    id: 'cadena',
    kind: 'challenge',
    name: 'Cadena',
    gain: 'Mantén la racha en los 3 tableros siguientes: +{win} % de tus puntos',
    cost: 'Si se rompe, pierdes el {lose} %',
    hue: ['#9a5bd0', '#ecdcff'],
    fx: { vow: 'chain' },
  },
  {
    id: 'voto-silencio',
    kind: 'challenge',
    name: 'Voto de silencio',
    gain: 'Supera los 3 tableros siguientes sin pedir pista: +{win} % de tus puntos',
    cost: 'Si pides una, pierdes el {lose} %',
    hue: ['#6b7fa8', '#dde5f5'],
    fx: { vow: 'silence' },
  },
  {
    id: 'sin-red',
    kind: 'challenge',
    name: 'Sin red',
    gain: 'Supera los 2 tableros siguientes sin usar tu poder: +{win} % de tus puntos',
    cost: 'Si lo usas, pierdes el {lose} %',
    hue: ['#3d8f6e', '#d2f3e4'],
    fx: { vow: 'nonet' },
  },
  {
    id: 'margen-oro',
    kind: 'challenge',
    name: 'Margen de oro',
    gain: 'Termina el próximo tablero con 5 o más turnos de sobra: +{win} % de tus puntos',
    cost: 'Si no, pierdes el {lose} %',
    hue: ['#d6a21e', '#fff1b8'],
    fx: { vow: 'spare' },
  },
  {
    id: 'balanza',
    kind: 'challenge',
    name: 'Balanza',
    gain: 'Próximo tablero con 2 movimientos de más como mucho: +{win} % de tus puntos',
    cost: 'Si no, pierdes el {lose} %',
    hue: ['#4e8a9a', '#d8f0f5'],
    fx: { vow: 'balance' },
  },
  {
    id: 'promesa',
    kind: 'challenge',
    name: 'Promesa',
    gain: 'Llega al final (nivel 21) sin pedir pistas: +{win} % de tus puntos',
    cost: 'Si pides una, pierdes el {lose} %',
    hue: ['#c0507e', '#ffd6e6'],
    fx: { vow: 'promise' },
  },
  {
    id: 'prueba-fuego',
    kind: 'challenge',
    name: 'Prueba de fuego',
    gain: 'Si superas el próximo tablero: +{win} % de tus puntos',
    cost: 'El próximo tablero tiene 4 turnos menos',
    hue: ['#c4381a', '#ffcfb8'],
    fx: { vow: 'trial' },
  },
];

const BY_ID = new Map(FATE_CARDS.map((c) => [c.id, c]));
export const fateById = (id) => BY_ID.get(id);

/* ───────────── Escala por tramo ─────────────
 * El mismo efecto vale más cuanto más tarde aparece la carta: una carta del tramo 6 solo actúa en 3 tableros (19–21) y una
 * del tramo 1, en 18. Las GANANCIAS se multiplican por `TRAMO_SCALE[tramo]` (los costos no cambian): ×1 · ×1,1 · ×1,25 ·
 * ×1,5 · ×2 · ×3. Medido con `node scripts/fate-tiers.mjs`: el impulso total de una carta tardía queda cerca del de una
 * temprana (un poco por debajo: las primeras definen el estilo de la partida), con mucho más poder por tablero.
 */
export const TRAMO_SCALE = [1, 1, 1.1, 1.25, 1.5, 2, 3];
/**
 * Desafíos: la apuesta es un % de tus puntos actuales, que al principio son pocos. Para que apostar pese parecido en toda la
 * partida, lo que se gana o pierde es mayor al principio y menor al final (redondeado al 5 %).
 */
export const BET_SCALE = [1, 2, 1.5, 1.2, 1, 0.85, 0.7];
const round5 = (x) => Math.round(x * 20) / 20;
/** Ganancias en porcentaje (se escalan y se redondean a 1 %) y en unidades (turnos, pistas: se redondean). */
const PCT_KEYS = new Set([
  'points',
  'pointsPerCard',
  'pactPoints',
  'hintPoints',
  'hintCap',
  'noHintPoints',
  'longBoard',
  'cursePoints',
  'finalPoints',
  'purePoints',
  'noonPoints',
  'duskPoints',
  'sparePoints',
  'spareCap',
  'streakPoints',
  'latePoints',
  'heavyIcePoints',
  'perfectPoints',
  'liaEmber',
  'cityBases',
]);
const INT_KEYS = new Set([
  'turns',
  'heavyIce',
  'powerTurns',
  'curseTurns',
  'dawnTurns',
  'duskTurns',
  'perfectTurns',
  'earlyTurns',
  'longTurns',
  'pickHints',
  'cityHints',
  'perfectHints',
  'winHints',
  'noHintTurns',
]);
/** Porcentajes que entran en la suma de puntos de las cartas: escalados nunca pasan su tope (+90 %). */
const CAPPED = new Set([
  'points',
  'noHintPoints',
  'longBoard',
  'cursePoints',
  'finalPoints',
  'purePoints',
  'noonPoints',
  'duskPoints',
  'streakPoints',
  'latePoints',
  'heavyIcePoints',
  'perfectPoints',
]);
const round2 = (x) => Math.round(x * 100) / 100;
const scaledFx = new Map();
/** Efectos de la carta si aparece en el tramo `city` (1–6). */
export function fateFx(card, city = 1) {
  const k = TRAMO_SCALE[city] ?? 1;
  if (card?.fx?.vow) return betFx(card, city);
  if (!card || k === 1) return card?.fx;
  const key = `${card.id}/${city}`;
  if (scaledFx.has(key)) return scaledFx.get(key);
  const fx = { ...card.fx };
  for (const [name, v] of Object.entries(card.fx)) {
    if (typeof v !== 'number' || v <= 0) continue; // costos y banderas no cambian
    if (PCT_KEYS.has(name)) fx[name] = CAPPED.has(name) ? Math.min(FATE_POINTS_RANGE[1], round2(v * k)) : round2(v * k);
    else if (INT_KEYS.has(name)) fx[name] = Math.round(v * k);
    else if (name === 'perfect')
      fx[name] = round2(0.2 + (v - 0.2) * k); // Destello: crece lo que pasa del +20 %
    else if (name === 'streakCap') fx[name] = 5 + Math.round((v - 5) * k); // crece lo que pasa de ×1,5
  }
  scaledFx.set(key, fx);
  return fx;
}
/** Apuesta de un Desafío en el tramo `city`: `win` / `lose` (fracción de tus puntos; `lose: 'end'` = la partida termina). */
function betFx(card, city) {
  const key = `${card.id}/${city}`;
  if (scaledFx.has(key)) return scaledFx.get(key);
  const rule = VOWS[card.fx.vow] || {},
    k = BET_SCALE[city] ?? 1;
  const fx = { ...card.fx, win: round5(rule.win * k), lose: rule.lose === 'end' ? 'end' : round5(rule.lose * k) };
  scaledFx.set(key, fx);
  return fx;
}
/** Estado de un Desafío de la partida: 'live' (en juego), 'won', 'lost' o '' si no es un Desafío. */
export function vowState(run, id) {
  if (fateById(id)?.kind !== 'challenge') return '';
  const done = run?.vowDone?.[id];
  return done === true ? 'won' : done === false ? 'lost' : 'live';
}
/** Tramo en que se eligió la carta `id` en la partida (las cartas se eligen una por tramo, en orden). */
export const fateCityOf = (run, id) => run?.fateAt?.[id] || (run?.fate || []).indexOf(id) + 1 || 1;

const unit = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/**
 * Textos de la carta con los valores de su tramo: `{clave}` es un número (los porcentajes, ya ×100), `{clave:t}` y `{clave:p}`
 * llevan su unidad («2 turnos», «1 pista»). Los diccionarios de idioma traducen estas mismas plantillas (`{clave}`).
 */
export function fateText(card, city = 1) {
  const fx = fateFx(card, city) || {};
  const fill = (tpl) =>
    tpl?.replace(/\{(\w+)(?::([tp]))?\}/g, (_, name, u) => {
      const v = fx[name] ?? 0;
      if (name === 'streakCap') return (1 + 0.1 * v).toFixed(1).replace('.', ',');
      const n = PCT_KEYS.has(name) || name === 'perfect' || name === 'win' || name === 'lose' ? Math.round(v * 100) : v;
      return u === 't' ? unit(n, 'turno', 'turnos') : u === 'p' ? unit(n, 'pista', 'pistas') : String(n);
    });
  return { gain: fill(card.gain), cost: fill(card.cost) };
}

/** ¿Lleva cartas del destino esta partida? (solo Aventura) */
export const usesFate = (run) => !!run && !run.daily && run.mode !== 'p';

/* ───────────── Barajado justo ─────────────
 * Un Fisher-Yates puro deja que, por mala suerte, un tramo ofrezca 3 Pactos o 3 cartas de puntaje sin ninguna de margen, o que
 * una carta de cierre (Abismo, Frenesí) salga en el tramo 1 cuando aún no luce. El mazo se arma tramo a tramo con aleatoriedad
 * controlada: cada trío se sortea con la semilla, UNIFORME entre los tríos válidos (se descartan los inválidos). Un trío es válido si:
 *   1. trae una carta de cada categoría: 1 Bendición, 1 Pacto y 1 Desafío (en ese orden);
 *   2. la Bendición y el Pacto son de familias distintas: uno de puntaje y otro de margen (turnos, pistas, revivir…), o mixtos;
 *   3. en los tramos 1–2 incluye al menos 1 carta "base" (rinde desde el primer tablero y define el estilo);
 *   4. no incluye cartas de cierre antes de su tramo (`LATE_FROM`).
 * Las 42 cartas que quedan al final son la reserva del cambio de cartas, que también cumple las reglas de su tramo. Con 60 cartas
 * y 18 a la vista por partida, cada carta sale en ~30 % de las partidas: se repiten poco.
 */
const MARGIN = new Set([
  'respiro',
  'holgura',
  'carga',
  'power-echo',
  'bolsillo',
  'brujula',
  'fenix',
  'impulso',
  'maestria',
  'pendulo-roto',
  'reencarnacion',
  'calma',
  'trueque',
  'alba',
  'ritmo',
  'ultimo-aliento',
  'faro',
  'instinto',
  'hoguera',
  'diezmo',
  'contrarreloj',
  'usura',
  'espejo-roto',
]); // el resto (puntaje, racha, cosecha…) es de la familia de puntaje
/** Cartas mixtas: cuentan como puntaje y como margen. */
const HYBRID = new Set(['ahorro', 'mesura', 'ocaso', 'aprendiz', 'corona']);
/** Cartas de cierre: primer tramo en que pueden salir (Gran tablero, Frenesí y Maestría valen desde el nivel 12; Abismo cierra la partida). */
export const LATE_FROM = { 'long-board': 3, frenesi: 3, maestria: 3, abismo: 4, corona: 4 };
/** Cartas que rinden desde el primer tablero y definen el estilo (para los tramos 1–2). */
const BASE = new Set([
  'brillo',
  'fortuna',
  'constelacion',
  'destello',
  'racha-larga',
  'racha-firme',
  'respiro',
  'carga',
  'power-echo',
  'impulso',
  'brujula',
  'cosecha',
  'ascetismo',
  'calma',
  'alba',
  'cenit',
  'ocaso',
  'reloj-oro',
  'ritmo',
  'aprendiz',
  'gema',
  'instinto',
]);
export const BASE_UNTIL = 2;

/** Familia de una carta para mezclar: margen (turnos, pistas, revivir…), puntaje o mixta. */
const familyOf = (id) => (HYBRID.has(id) ? 'hybrid' : MARGIN.has(id) ? 'margin' : 'score');
/** Orden en que se muestran: Bendición, Pacto y Desafío. */
export const KIND_ORDER = ['blessing', 'pact', 'challenge'];
const byKind = (ids) =>
  [...ids].sort((x, y) => KIND_ORDER.indexOf(fateById(x).kind) - KIND_ORDER.indexOf(fateById(y).kind));

/** ¿Es válido este trío de cartas (ids) como oferta del tramo `city`? */
export function fairOffer(ids, city) {
  const cards = ids.map(fateById);
  if (cards.length !== FATE_OFFER || cards.some((c) => !c)) return false;
  if (ids.some((id) => (LATE_FROM[id] || 0) > city)) return false;
  // una de cada categoría: un beneficio, un beneficio con costo y una meta con premio
  if (KIND_ORDER.some((k) => cards.filter((c) => c.kind === k).length !== 1)) return false;
  // la Bendición y el Pacto no hacen lo mismo: uno da puntos y el otro margen (o alguno es mixto)
  const blessing = ids[cards.findIndex((c) => c.kind === 'blessing')],
    pact = ids[cards.findIndex((c) => c.kind === 'pact')];
  const fb = familyOf(blessing),
    fp = familyOf(pact);
  if (fb === fp && fb !== 'hybrid') return false;
  if (city <= BASE_UNTIL && !ids.some((id) => BASE.has(id))) return false;
  return true;
}

/** Primer trío válido de la lista, en su orden (cambio de cartas: determinista). */
function firstFair(pool, city) {
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      for (let k = j + 1; k < pool.length; k++)
        if (fairOffer([pool[i], pool[j], pool[k]], city)) return byKind([pool[i], pool[j], pool[k]]);
  return null;
}

function shuffled(list, rng) {
  const ids = [...list];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** Mazo de la partida (orden de las cartas): tramos 1–6 de 3 en 3, y la reserva del cambio al final. Siempre el mismo para la misma semilla. */
export function fateDeck(seed) {
  const rng = mulberry32(hash32(seed | 0, 0x4fa7e));
  const all = FATE_CARDS.map((c) => c.id);
  const pickOne = (pool, kind) => {
    const ids = pool.filter((id) => fateById(id).kind === kind);
    return ids[Math.floor(rng() * ids.length)];
  };
  for (let attempt = 0; attempt < 50; attempt++) {
    const pool = shuffled(all, rng);
    const deck = [];
    for (let city = 1; city <= FATE_PICKS; city++) {
      let trio = null;
      for (let t = 0; t < 60 && !trio; t++) {
        const pick = KIND_ORDER.map((k) => pickOne(pool, k)); // una de cada categoría, al azar
        if (fairOffer(pick, city)) trio = pick;
      }
      trio ||= firstFair(pool, city);
      if (!trio) break;
      deck.push(...trio);
      for (const id of trio) pool.splice(pool.indexOf(id), 1);
    }
    const reserveOk = [...Array(FATE_PICKS)].every((_, c) => firstFair(pool, c + 1));
    if (deck.length === FATE_PICKS * FATE_OFFER && reserveOk) return [...deck, ...pool];
  }
  return shuffled(all, rng); // no debería pasar nunca con estas reglas; el mazo sigue siendo válido
}

/** Mazo de la partida (lo crea si falta: partidas guardadas de otra versión del mazo). */
export function deckOf(run) {
  const valid =
    Array.isArray(run.fateDeck) && run.fateDeck.length === FATE_CARDS.length && run.fateDeck.every(fateById);
  if (!valid) run.fateDeck = fateDeck(run.seed);
  return run.fateDeck;
}

/** Cartas elegidas (objetos), en el orden en que se tomaron. */
export const fateCards = (run) => (run?.fate || []).map(fateById).filter(Boolean);

/**
 * Las cartas que ofrece el cierre del tramo `city` (1..6 = tras los niveles 3, 6, 9, 12, 15, 18): 3 cartas.
 * Si se usó el cambio de cartas en este tramo, saca 3 cartas nuevas de la reserva al final del mazo (también equilibradas para ese tramo).
 */
export function fateOffer(run, city, size = offerSize(run)) {
  if (city < 1 || city > FATE_PICKS) return [];
  const deck = deckOf(run);
  if (run?.fateRerollCity !== city) return deck.slice((city - 1) * size, city * size).map(fateById);
  const reserve = deck.slice(FATE_PICKS * size);
  return (size === FATE_OFFER && firstFair(reserve, city) ? firstFair(reserve, city) : reserve.slice(0, size)).map(
    fateById,
  );
}

/** ¿Puede cambiar las 3 cartas ofrecidas en este tramo? (1 vez por partida) */
export const canRerollFate = (run, city) =>
  usesFate(run) && !run.fateRerollCity && city >= 1 && city <= FATE_PICKS && (run.fatePicked || 0) < city;

/** Usa el cambio único de la partida en el tramo `city` y devuelve la nueva oferta de 3 cartas. */
export function rerollFate(run, city) {
  if (!canRerollFate(run, city)) return null;
  run.fateRerollCity = city;
  return fateOffer(run, city);
}

/** ¿Toca elegir carta al superar el nivel `level`? (3, 6, 9, 12, 15, 18, y aún no se eligió en ese tramo) */
export const needsFatePick = (run, level) =>
  usesFate(run) &&
  level % FATE_EVERY === 0 &&
  level / FATE_EVERY <= FATE_PICKS &&
  (run.fatePicked || 0) < level / FATE_EVERY;

const clamp = (x, [lo, hi]) => Math.max(lo, Math.min(hi, x));

/** Suma de los efectos de todas las cartas de la partida. */
export function fateTotals(run) {
  const t = {
    points: 0,
    pointsPerCard: 0,
    pactPoints: 0,
    hintPoints: 0,
    hintCap: 0,
    noHintPoints: 0,
    longBoard: 0,
    cursePoints: 0,
    finalPoints: 0,
    perfect: 0,
    streakCap: 0,
    streakEff: 0,
    perfectStreak: false,
    turns: 0,
    heavyIce: 0,
    powerTurns: 0,
    curseTurns: 0,
    streakTurns: 0,
    streakKeep: 0,
    perfectHints: 0,
    purePoints: 0,
    liaEmber: 0,
    liaSlack: 0,
    powerShare: 0,
    lastPower: 0,
    revives: 0,
    noPower: false,
    noHints: false,
    noHintTurns: 0,
    cityHints: 0,
    cityBases: 0,
    dawnTurns: 0,
    noonPoints: 0,
    duskTurns: 0,
    duskPoints: 0,
    sparePoints: 0,
    spareCap: 0,
    perfectPoints: 0,
    imperfectPoints: 0,
    hintCost: 0,
    cityTax: 0,
    winHints: 0,
  };
  if (!usesFate(run)) return t;
  for (const card of fateCards(run))
    for (const [k, v] of Object.entries(fateFx(card, fateCityOf(run, card.id)))) {
      if (!(k in t)) continue;
      if (typeof v === 'boolean') t[k] ||= v;
      else if (['perfect', 'streakCap', 'hintCap', 'streakKeep', 'spareCap', 'hintCost'].includes(k))
        t[k] = Math.max(t[k], v);
      else if (k === 'streakEff') t[k] = t[k] ? Math.min(t[k], v) : v;
      else t[k] += v;
    }
  return t;
}

/** Tablero de mecánicas pesadas o de hielo (para Holgura). */
const heavyOrIce = (G) => !!G?.pieces?.some((p) => p.kind === 'heavy' || p.kind === 'ice');

/** Fracción extra de puntos de las cartas en el tablero `G` (con los límites de la suma). */
export function fatePoints(run, G) {
  const t = fateTotals(run);
  const cards = fateCards(run);
  const count = cards.length;
  const pacts = cards.filter((c) => c.kind === 'pact').length;
  const pactBonus = t.pactPoints * pacts;
  const hintBonus = t.hintPoints && !t.noHints ? Math.min(t.hintCap || 0.3, (run?.hints || 0) * t.hintPoints) : 0;
  const noHint = !G?.n || run?.helpAt !== G.n ? t.noHintPoints : 0;
  const known = G && Number.isFinite(G.n);
  const long = known && G.n >= LATE_LEVEL ? t.longBoard : 0;
  const curse = known && hasCurse(G.n) ? t.cursePoints : 0;
  const finalLeg = known && G.n >= FINAL_LEG_START ? t.finalPoints : 0;
  const pure = known && G.pure ? t.purePoints : 0;
  // posición dentro del tramo (1.º, central o último tablero), racha, turnos sobrantes, Perfecto y tipo de tablero
  const noon = known && G.n % FATE_EVERY === 2 ? t.noonPoints : 0;
  const dusk = known && G.n % FATE_EVERY === 0 ? t.duskPoints : 0;
  const spare = Number.isFinite(G?.spare) ? Math.min(t.spareCap || 0.3, Math.max(0, G.spare) * t.sparePoints) : 0;
  const perfect = G?.perfect === true ? t.perfectPoints : G?.perfect === false ? t.imperfectPoints : 0;
  return clamp(
    t.points +
      t.pointsPerCard * count +
      pactBonus +
      hintBonus +
      noHint +
      long +
      curse +
      finalLeg +
      pure +
      noon +
      dusk +
      spare +
      perfect,
    FATE_POINTS_RANGE,
  );
}

/** Turnos extra (o menos) de las cartas en el tablero `G`. Nunca deja el límite por debajo de mínimo + 1 (eso lo hace quien suma). */
export function fateTurns(run, G) {
  const t = fateTotals(run);
  const known = G && Number.isFinite(G.n);
  const curse = known && hasCurse(G.n) ? t.curseTurns : 0;
  const streak = t.streakTurns
    ? Math.min(STREAK_TURNS_MAX, Math.floor((run?.streak || 0) / STREAK_TURNS_EVERY)) * t.streakTurns
    : 0;
  const power = t.noPower ? 0 : t.powerTurns; // Carga: +1 turno (con Juramento el poder está apagado)
  const oath = t.noHints ? t.noHintTurns : 0; // Juramento + Temerario: las pistas del Juramento no sirven, así que da un turno
  const n = known ? G.n : 0;
  const dawn = n % FATE_EVERY === 1 ? t.dawnTurns : 0;
  const dusk = known && n % FATE_EVERY === 0 ? t.duskTurns : 0;
  const burn = run?.burnTurns || 0; // Hoguera: fijado al elegirla
  const trial = n && run?.vows?.some((v) => v.kind === 'trial' && v.from === n) ? -VOW_TRIAL_TURNS : 0; // Prueba de fuego
  return clamp(
    t.turns + (heavyOrIce(G) ? t.heavyIce : 0) + power + oath + curse + streak + dawn + dusk + burn + trial,
    FATE_TURNS_RANGE,
  );
}

/** Tableros con el uso extra de Eco del poder: todos (se deja la regla aparte por si se quiere acotar). */
export const echoBoard = (level) => level >= 1;

/** Reglas del puntaje que cambian las cartas (bono de Perfecto, tope y umbral de la racha). */
export function fateRules(run) {
  const t = fateTotals(run);
  return {
    perfect: Math.max(0.2, t.perfect),
    streakCap: t.streakLimit ? Math.min(t.streakLimit, Math.max(5, t.streakCap)) : Math.max(5, t.streakCap), // Contrarreloj: tope ×1,2
    streakEff: t.perfectStreak ? 1 : t.streakEff || 0.9,
  };
}

/** ¿Sigue la racha con esta eficiencia? */
export const keepsStreak = (run, eff) => eff >= fateRules(run).streakEff;

/** Racha tras ganar un tablero con eficiencia `eff`: sube 1, o se rompe (Racha firme conserva la mitad). */
export function nextStreak(run, eff) {
  const streak = run?.streak || 0;
  if (keepsStreak(run, eff)) return streak + 1;
  return Math.floor(streak * fateTotals(run).streakKeep);
}

/**
 * Pistas que da Maestría al ganar el tablero `level` de mínimo `opt` en `moves` (0 si un Pacto apaga las pistas). Cuenta desde el
 * nivel 12, como Gran tablero y Frenesí: con un mínimo fijo (15) valía desde el nivel 1 en Experto y desde el 13 en Normal.
 */
export const fatePerfectHints = (run, moves, opt, level) =>
  moves <= opt && level >= LATE_LEVEL && !fateBlocks(run, 'hints') ? fateTotals(run).perfectHints : 0;

/** ¿Apaga un Pacto esta ayuda? kind: 'power' | 'hints' */
export function fateBlocks(run, kind) {
  const t = fateTotals(run);
  return { power: t.noPower, hints: t.noHints }[kind] || false;
}

/** Parte extra de tableros con el poder listo. */
export const fatePowerShare = (run) => fateTotals(run).powerShare;
/** Usos extra del poder en el tablero `level` (Eco del poder: uno más en cada tablero). */
export const fatePowerUses = (run, level) => (echoBoard(level) ? fateTotals(run).lastPower : 0);
/** Revivir extra de la partida (Fénix suma uno). */
export const fateRevives = (run) => fateTotals(run).revives;
/** Pistas que gasta cada pista (Bruma: 2). */
export const fateHintCost = (run) => Math.max(1, fateTotals(run).hintCost || 1);
/** Pistas extra al superar un tablero (Espejo roto), salvo que un Pacto apague las pistas. */
export const fateWinHints = (run) => (fateBlocks(run, 'hints') ? 0 : fateTotals(run).winHints);

/** ¿Deja una carta sin efecto a otra ya elegida o futura? (Juramento con las de poder, Temerario con las de pistas…) */
const MUTED_BY = {
  noPower: ['carga', 'power-echo', 'sin-red'],
  noHints: ['bolsillo', 'brujula', 'lucidez', 'maestria', 'diezmo', 'espejo-roto', 'voto-silencio', 'promesa'],
  streakLimit: ['racha-larga'],
};
export function fateMuted(run, id) {
  const t = fateTotals(run);
  return Object.entries(MUTED_BY).some(([flag, ids]) => t[flag] && ids.includes(id));
}

/**
 * Elige la carta `id` de la oferta del tramo `city`: la suma a la partida y aplica lo inmediato.
 * Devuelve lo que cambió ({hints, score}) o null si no vale.
 */
export function pickFate(run, id, city, base = 0) {
  if (!usesFate(run) || (run.fatePicked || 0) >= city) return null;
  if (!fateOffer(run, city).some((c) => c.id === id)) return null;
  run.fatePicked = city;
  return applyFatePick(run, id, city, base);
}

/** Suma la carta `id` a la partida en el tramo `city` y aplica lo inmediato (también lo usa el simulador). */
export function applyFatePick(run, id, city, base = 0) {
  run.fate = [...(run.fate || []), id];
  run.fateAt = { ...(run.fateAt || {}), [id]: city }; // su escala depende del tramo en que se eligió
  const fx = fateFx(fateById(id), city);
  const out = { hints: 0, score: 0 };
  if (fx.pickHints && !fateBlocks(run, 'hints')) out.hints += fx.pickHints;
  if (fx.pickScore) out.score += Math.round((run.score || 0) * fx.pickScore);
  if (fx.pickBases) out.score += Math.round(fx.pickBases * base);
  if (fx.pickBurn) {
    // Hoguera: quema todas las pistas; cada 2 quemadas dan +1 turno en cada tablero (máx. +3)
    const burned = run.hints || 0;
    out.hints -= burned;
    out.burned = burned;
    run.burnTurns = Math.min(BURN_TURNS_MAX, 2 * burned);
    out.burnTurns = run.burnTurns;
  }
  if (fx.vow && !fateMuted(run, id)) {
    const from = city * FATE_EVERY + 1;
    const boards = VOWS[fx.vow]?.boards ?? 1;
    run.vows = [...(run.vows || []), { id, kind: fx.vow, from, to: boards ? from + boards - 1 : MAX_BOARD, city }];
  }
  run.hints = Math.max(0, (run.hints || 0) + out.hints);
  run.score = Math.max(0, (run.score || 0) + out.score);
  return out;
}

/**
 * Lo que dan las cartas ya elegidas al cerrar el tramo `city` (Brújula, Cosecha), una sola vez por tramo (sobrevive a
 * recargas). Se cobra ANTES de elegir la carta nueva (y también al cerrar el tramo final 7).
 */
export function fateCityRewards(run, city, opt) {
  if (!usesFate(run) || (run.fateCityPaid || 0) >= city) return null;
  run.fateCityPaid = city;
  const t = fateTotals(run);
  const hints = t.cityHints > 0 && fateBlocks(run, 'hints') ? 0 : t.cityHints;
  const out = {
    hints: Math.max(0 - (run.hints || 0), hints), // Codicia quita pistas, pero nunca deja la reserva por debajo de 0
    score: Math.round(t.cityBases * baseScore(opt)),
  };
  const before = (run.score || 0) + out.score;
  if (t.cityTax) out.score -= Math.round(before * t.cityTax); // Usura
  if (t.finalBonus && city > FATE_PICKS) out.score += Math.round(before * t.finalBonus); // Tesoro, al superar el 21
  run.hints = (run.hints || 0) + out.hints;
  run.score = Math.max(0, (run.score || 0) + out.score);
  return out;
}

/** Resumen de lo que suman todas las cartas (para el panel de cartas activas). */
export function fateSummary(run, G) {
  const t = fateTotals(run);
  return {
    cards: fateCards(run),
    points: fatePoints(run, G),
    turns: fateTurns(run, G),
    totals: t,
  };
}

/**
 * Resuelve los Desafíos activos al superar el tablero `n`. `board`: { perfect, hinted, powered, extra, spare, kept } (kept = la
 * racha siguió). Cambia `run.score` y devuelve `{ results: [{ id, ok, score }], end }`; `end` = la partida termina.
 * Puro y determinista: lo usan el juego y el simulador.
 */
export function settleVows(run, n, board = {}) {
  const out = { results: [], end: false };
  if (!run?.vows?.length) return out;
  const keep = [];
  for (const vow of run.vows) {
    const rule = VOWS[vow.kind];
    if (!rule) continue;
    if (n < vow.from) {
      keep.push(vow);
      continue;
    }
    const passed = rule.pass(board);
    if (passed && n < vow.to) {
      keep.push(vow);
      continue;
    }
    const bet = betFx(fateById(vow.id), vow.city || 1);
    if (!passed && bet.lose === 'end') {
      run.vowDone = { ...(run.vowDone || {}), [vow.id]: false };
      out.end = true;
      out.results.push({ id: vow.id, ok: false, end: true });
      continue;
    }
    run.vowDone = { ...(run.vowDone || {}), [vow.id]: passed }; // para mostrarlo en tu mano
    const share = passed ? bet.win : -bet.lose;
    const delta = Math.round((run.score || 0) * share);
    run.score = Math.max(0, (run.score || 0) + delta);
    out.results.push({ id: vow.id, ok: passed, score: delta });
  }
  run.vows = keep;
  return out;
}
