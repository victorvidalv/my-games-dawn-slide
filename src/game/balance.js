import { mulberry32, hash32 } from '../engine/rng.js';
import { curve, moveLimit, rateAt, startHintsFor, MAX_LEVEL } from '../engine/difficulty.js';
import { baseScore } from '../engine/scoring.js';
import { hintEvery, CITY_EVERY, LIA_FLAME, heroPactHints, heroPactTurns } from './heroes.js';
import { MAX_REVIVES, REVIVE_SHARE } from './shop.js';
import {
  FATE_EVERY,
  FATE_PICKS,
  fateDeck,
  fateById,
  fateFx,
  VOWS,
  vowLimits,
  applyFatePick,
  fateCityRewards,
  fatePoints,
  fateTotals,
  fateTurns,
  fatePerfectHints,
  keepsStreak,
  fateHintCost,
  fateRevives,
  fateWinHints,
  settleVows,
  nextStreak,
  pickFate,
  echoBoard,
} from './fate.js';
import { RELICS, giftOf } from './relics.js';
import { levelPlan } from './mechanics.js';
import { nextAdj, runGain } from './run-points.js';
import { FREE_RETRY_UNTIL } from './shop.js';
import { DAILY_REDO_REFUND, DAILY_TARGETS, DAILY_TURN_BUDGET } from './daily.js';

/** Tablero mínimo para las reglas de las cartas: nivel, mínimo y si tiene pieza pesada o de hielo (según el plan del nivel). */
const simBoard = (level, d) => ({
  n: level,
  opt: d,
  pieces: /[hi]/.test(levelPlan(level).letters) ? [{ kind: 'heavy' }] : [],
});
import { rewindCount, DESTINY_SHARE, JUTH_MIN_REMAINING, destinyCount, powerReady, powerUses } from './powers.js';

/**
 * Modelo de equilibrio: simula miles de partidas de jugadores de distinta habilidad para medir cómo se comportan la dificultad
 * de cada camino, los poderes de los héroes, las cartas del destino y la tienda.
 */
/**
 * Lía enciende la Llamarada cuando su probabilidad de resolver el tablero sin fallar supera lo que pide `flameNeed`:
 * fallar con ella encendida suele terminar la partida (sin Fénix no hay revivir). `powers.flameConf` fija en su lugar una
 * confianza constante (0,75 = osada, 0,97 = prudente) para medir otros estilos.
 */
/** Probabilidad de que un fallo cueste un solo movimiento (cadena de 1 y «de +1»): lo único que perdona el turno de gracia de Eco. */
const ONE_MOVE_SLIP = 0.5 * 0.35;
/** Probabilidad de no pasarse del límite de la Llamarada en un tablero de `need` pasos con `grace` turnos de gracia. */
export const flameChance = (err, need, grace = 0) => Math.pow(1 - err * (grace > 0 ? 1 - ONE_MOVE_SLIP : 1), need);
/**
 * Confianza que pide un jugador sensato para apostar en el nivel `level`: compara lo que gana (el puntaje base otra vez,
 * que pesa más al principio que al final, cuando la racha y las cartas inflan el tablero) con lo que arriesga (este tablero
 * y los que quedan). Al principio de la aventura pide ~97 %; en el último tablero, ~75 %.
 */
export function flameNeed(level) {
  const left = MAX_LEVEL - level;
  const future = 1.2 * left; // lo que quedan por ganar, en tableros como este
  const share = 0.75 - 0.45 * (level / MAX_LEVEL); // parte del tablero que es puntaje base: alta al principio, baja con racha y cartas
  return (1 + future) / (1 + LIA_FLAME.points * share + future);
}
const MODEL = {
  err: 0.07,
  notice: 0.7, // probabilidad de darte cuenta de que un movimiento fue un error y deshacerlo enseguida
  hintAware: 0.65, // probabilidad de pedir la pista A TIEMPO (antes de equivocarte): una pista solo ayuda si la pides
  unnoticedCost: 3, // si no te das cuenta, recuperarte cuesta ~3 movimientos
  slip: 0.35, // probabilidad de que un fallo sea «de +1»: una ficha mal colocada que solo cuesta 1 movimiento extra
  errScale: 1.25, // los fallos de +1 abaratan el fallo medio (2,3 → 1,85 mov.); se compensa con más fallos para no mover la calibración
  hintMinD: 10,
  startHints: 3,
  shopReserve: 3, // el jugador solo compra una pista si le quedan puntos para 3 más (no se arruina por ella)
};

/**
 * Jugador que usa la tienda (`shop = {score}`), con UNA compra por tablero: cerca del límite compra el paquete más barato que le permita seguir,
 * y si no le quedan pistas en un tablero duro compra una, pero solo si le sobran puntos (MODEL.shopReserve veces el precio).
 */
export function playBoard(
  rng,
  { hero, skill, d, start = 1, level = 1, hints, powers = {}, fate = null, extraTurns = 0 },
) {
  const destinyShare = DESTINY_SHARE;
  const ft = fate ? fateTotals(fate) : null;
  const limits = fate ? vowLimits(fate, level) : {}; // respeta sus Desafíos: sin pistas o sin poder mientras duran
  const noPower = !!ft?.noPower || limits.power;
  const noHints = !!ft?.noHints || limits.hints;
  const fateExtra = fate ? fateTurns(fate, simBoard(level, d)) : 0;
  const hintCost = fate ? fateHintCost(fate) : 1; // Bruma: cada pista gasta 2
  const need = d;
  const err = Math.min(0.85, (1 - skill) * MODEL.err * MODEL.errScale * (1 + need / 25));
  const grace = ft?.liaSlack || 0;
  // Llamarada pura de Lía: apuesta al inicio (límite = mínimo perfecto + gracia de Eco, sin pistas) si confía en no fallar.
  const flame =
    hero === 'lia' &&
    !noPower &&
    !powers.noFlame &&
    !powers.flameOff &&
    flameChance(err, need, grace) >= (powers.flameConf ?? flameNeed(level));
  let limit = flame
    ? d + grace
    : Math.max(d + 1, moveLimit(d, start, level) + heroPactTurns(hero) + fateExtra + extraTurns);
  let powerUsed = false;
  let moves = 0;
  let h = hints;
  const ready = !noPower && powerReady(level, start, hero, ft?.powerShare || 0); // a veces el poder descansa
  const echo = ft && echoBoard(level) ? ft.lastPower : 0; // Eco del poder: un uso extra en cada tablero (como en fate.js)
  let rewind = hero === 'jean' && ready ? powerUses(hero, d, echo) : 0; // una vez por tablero, dos en los largos
  let destiny = hero === 'van' && ready ? powerUses(hero, d, echo) : 0; // Eco del poder suma un uso
  let safe = 0; // pasos protegidos por «Trazar destino»
  for (let step = 0; step < need; step++) {
    if (safe > 0) safe--;
    else if (rng() < err) {
      if (!noHints && !flame && h >= hintCost && need >= MODEL.hintMinD && rng() < MODEL.hintAware) {
        h -= hintCost; // la pista evita el error (bloqueada durante Llamarada)
      } else if (
        destiny > 0 &&
        need - step > (powers.juthMin ?? JUTH_MIN_REMAINING) &&
        limit - moves >= destinyCount(need - step, destinyShare)
      ) {
        destiny--;
        powerUsed = true; // Juth traza el destino: ~25 % de los pasos que faltan sin error (nunca el último)
        safe = destinyCount(need - step, destinyShare) - 1;
      } else {
        const k = 1 + Math.floor(Math.log(1 - rng()) / Math.log(0.5)); // 1 + geométrica (media 2)
        let waste = 0;
        for (let j = 0; j < k; j++) {
          if (rng() < MODEL.slip)
            waste += 1; // fallo de +1: cuesta un solo movimiento extra
          else waste += rng() >= MODEL.notice ? MODEL.unnoticedCost : 2;
        }
        if (rewind > 0) {
          rewind--;
          powerUsed = true;
          waste = Math.max(0, waste - 2 * rewindCount(moves));
        } // Jean rebobina ~33 % de los movimientos hechos (mín. 3)
        moves += waste;
      }
    }
    moves += 1;
    const minimumToContinue = moves + (step < need - 1 ? 1 : 0);
    if (minimumToContinue > limit)
      return { ok: false, moves, hints: h, spent: 0, boughtTurns: 0, boughtHints: 0, extra: 0, flame };
  }
  return {
    ok: true,
    moves,
    limit,
    hints: h,
    spent: 0,
    boughtTurns: 0,
    boughtHints: 0,
    extra: 0,
    powerUsed,
    intact: flame,
    emberShare: flame ? 1 : 0,
    flame,
  };
}

/**
 * Cómo elige carta el jugador simulado: la que más le ayuda a llegar lejos (turnos, revivir, poder, pistas) y, a igualdad,
 * la que da más puntos. Los Pactos que le quitan ayudas los evita salvo que no tenga otra opción.
 */
export function cardValue(card, hero, city = 1) {
  const fx = fateFx(card, city); // con la escala de su tramo
  const left = FATE_PICKS - city; // tramos que quedan para cobrar Brújula, Cosecha y Constelación
  let v = 4 * (fx.turns || 0) + 1.5 * (fx.heavyIce || 0) + 0.8 * (fx.curseTurns || 0) + 2.5 * (fx.streakTurns || 0);
  v += fx.perfectHints ? 0.4 * left : 0;
  v += fx.purePoints ? 0.5 : 0;
  v += fx.revives ? 4 : 0;
  v += fx.powerShare ? (hero === 'lia' ? 0 : 2.5 + 4 * (fx.powerTurns || 0)) : 0;
  v += fx.lastPower ? (hero === 'jean' ? 1.5 : hero === 'van' ? 0.8 : 0) : 0;
  v += 0.8 * (fx.pickHints || 0) + 0.8 * (fx.cityHints || 0) * left;
  v += hero === 'lia' ? 12 * (fx.liaEmber || 0) + 1.5 * (fx.liaSlack || 0) : 0; // la Brasa intacta de Lía: más puntos o más fácil de conservar
  v -= (fx.shop || 0) * 6;
  v += 10 * (fx.points || 0) + (fx.pointsPerCard ? 0.2 * left : 0) + (fx.longBoard ? 0.5 : 0);
  v += fx.cursePoints ? 0.6 : 0;
  v += fx.perfect || fx.streakCap || fx.streakEff ? 0.6 : 0;
  v += fx.cityBases ? 0.1 * left : 0;
  v += fx.pickBases ? 0.5 : 0;
  v -= fx.noPower ? (hero === 'lia' ? 9 : 6) : 0;
  v -= fx.noHints ? 3 : 0;
  v -= fx.noShop ? 3 : 0;
  v -= fx.perfectStreak ? 1 : 0;
  // ampliación: turnos condicionados (≈ parte de los tableros en que valen), retos y cartas de pistas
  v += 4 * ((fx.dawnTurns || 0) / 3 + (fx.duskTurns || 0) / 3);
  // Desafíos: no dan nada para sobrevivir; los que terminan la partida al fallar, restan
  const vow = VOWS[fx.vow];
  if (vow) v += vow.lose === 'end' ? -3 - vow.boards : -vow.lose * 2;
  v += fx.pickBurn ? 2 : 0;
  v += 1.2 * (fx.winHints || 0);
  v -= fx.hintCost ? 2 : 0;
  v -= fx.cityTax ? 1.5 : 0;
  v -= fx.pickScore ? 1 : 0;
  return v;
}
export const pickForSurvival = (offer, hero, city) =>
  offer.reduce((best, card) => (cardValue(card, hero, city) > cardValue(best, hero, city) ? card : best));

/** Estrategias de elección de carta del jugador simulado. */
const PICKERS = {
  survival: (offer, hero, city) => pickForSurvival(offer, hero, city),
  score: (offer, hero, city, _rng, have = []) =>
    offer.reduce((best, c) => (scoreValue(c, hero, city, have) > scoreValue(best, hero, city, have) ? c : best)),
  random: (offer, hero, city, rng) => offer[Math.floor(rng() * offer.length)],
};
/**
 * Puntos que añade la carta `card` a las que ya lleva el jugador (`have`: ids), medidos con las reglas reales de
 * `fatePoints` en un tablero del tramo final (nivel 19). Así respeta el tope de +90 %: con la suma casi llena, otra carta
 * de puntos casi no aporta, y una que resta (Péndulo roto) sí cuesta.
 */
/* tableros de referencia del tramo final (uno de cada posición del tramo, con y sin Perfecto, 3 turnos de sobra, racha 5) */
const REF_BOARDS = [17, 18, 19].flatMap((n) =>
  [true, false].map((perfect) => ({ n, opt: 20, pure: false, perfect, spare: 3 })),
);
function marginalPoints(card, hero, have) {
  const base = { mode: 'c', hero, fate: have, hints: 0, streak: 5 };
  const avg = (fate) => REF_BOARDS.reduce((a, G) => a + fatePoints({ ...base, fate }, G), 0) / REF_BOARDS.length;
  return avg([...have, card.id]) - avg(have);
}
/**
 * Valor «de puntaje» de una carta (para el jugador que busca récord): puntos primero (con el tope +90 % de las cartas),
 * pero sin suicidarse: la supervivencia (`cardValue`) pesa lo mismo que los puntos y los Pactos que apagan ayudas restan.
 */
function scoreValue(card, hero, city, have = []) {
  const fx = fateFx(card, city);
  const left = FATE_PICKS - city;
  let v = 60 * marginalPoints(card, hero, have); // 0,5 de puntos ≈ 30; cuenta lo que de verdad suma tras el tope
  v += fx.pactPoints ? 2 : 0;
  v += fx.perfectHints ? 2 : 0;
  v += fx.perfect || fx.streakCap || fx.streakEff ? 3 : 0;
  v += fx.cityBases ? 1.2 * left : 0;
  v += fx.pickScore ? 25 * fx.pickScore : 0;
  const bet = VOWS[fx.vow];
  if (bet) v += 20 * (bet.win - (bet.lose === 'end' ? 0.6 : bet.lose)); // apuesta: lo que gana menos lo que arriesga
  v += cardValue(card, hero, city);
  return v;
}

/**
 * Simula UNA partida de 21 niveles.
 * `fate`: tamaño de la oferta (3) o false. `pick`: 'survival' | 'score' | 'random'. `force`: ids de carta que toma si se ofrecen.
 * `relic`: id del don (sun, purse, lantern); sin indicarlo, el del héroe (`null` = ninguno). Con cartas, al caer usa los revivir de Fénix (cuesta 33 % de los puntos).
 */
export function simulateRun({
  hero,
  start,
  skill,
  seed,
  revive = 'none',
  shop = false,
  powers = {},
  fate = false,
  pick = 'survival',
  force = [],
  relic,
  grant = null,
  bonusHints = 0,
}) {
  const rng = mulberry32(seed);
  const pickRng = mulberry32(hash32(seed, 0x5eed));
  const rel = relic === undefined ? (giftOf(hero) ?? null) : RELICS.find((r) => r.id === relic) || null;
  const fateRun = fate ? { mode: 'c', hero, start, seed, score: 0, hints: 0, fate: [], fatePicked: 0 } : null;
  const deck = fate ? fateDeck(seed) : null;
  const relicId = rel?.id ?? 'none';
  if (fateRun) fateRun.relic = relicId;
  const bareRun = { mode: 'c', hero, start, seed, fate: [], relic: relicId }; // partida sin cartas: solo para puntuar
  let hints = Math.max(0, startHintsFor(start) + heroPactHints(hero) + (rel?.hints || 0) + bonusHints); // bonusHints: pistas que regala el Desafío diario
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let perfects = 0;
  let adj = 0;
  let charges = 0;
  let bought = 0;
  let spentTotal = 0;
  let turnsBought = 0;
  let hintsBought = 0;
  const done = (cleared, completed) => ({
    cleared,
    score,
    completed,
    revivesBought: bought,
    spent: spentTotal,
    turnsBought,
    hintsBought,
    perfects,
    bestStreak,
    cards: fateRun ? fateRun.fate.slice() : [],
  });
  for (let level = 1; level <= MAX_LEVEL; level++) {
    if (grant && fateRun && level === grant.at) {
      // como elegirla en el juego (pistas, puntos, Hoguera, Moneda, retos…), en el tramo que cierra justo antes
      Object.assign(fateRun, { score, hints });
      for (const id of grant.ids)
        applyFatePick(fateRun, id, Math.floor((level - 1) / FATE_EVERY), baseScore(curve(rateAt(start, level)).target));
      ({ score, hints } = fateRun);
    }
    const maxBuy = MAX_REVIVES + (fateRun ? fateRevives(fateRun) : 0); // Fénix, Reencarnación y Voto de silencio
    if (revive === 'city' && level % CITY_EVERY === 1 && level > 6 && bought < maxBuy && score > 0) {
      score -= Math.round(score * REVIVE_SHARE);
      charges++;
      bought++;
    }
    const rating = rateAt(start, level);
    const d = Math.max(1, curve(rating).target + adj);
    let res;
    const hintsBefore = hints;
    let boardPowers = powers;
    for (;;) {
      if (fateRun) fateRun.streak = streak;
      res = playBoard(rng, {
        hero,
        skill,
        d,
        start,
        level,
        hints,
        powers: boardPowers,
        fate: fateRun,
        extraTurns: rel?.turns || 0,
      });
      hints = res.hints;
      if (res.ok) break;
      streak = 0;
      // como en el juego: tras caer con la Llamarada encendida ya no se puede volver a apostar en ese tablero
      if (res.flame) boardPowers = { ...powers, flameOff: true };
      if (start === 1 && level <= FREE_RETRY_UNTIL) continue; // los primeros tableros de Estándar se repiten gratis
      if (charges > 0) {
        charges--;
        continue;
      }
      if (fateRun && revive === 'none' && bought < maxBuy && score > 0) {
        const cost = Math.round(score * REVIVE_SHARE);
        score -= cost;
        spentTotal += cost;
        bought++;
        continue;
      }
      return done(level - 1, false);
    }
    const usedHint = hints < hintsBefore;
    // Puntos con las reglas REALES del juego (runGain): Llamarada, cartas, bendición, pacto y modificador.
    const scoreRun = fateRun || bareRun;
    Object.assign(scoreRun, {
      hints,
      helpAt: usedHint ? level : 0,
      powerUsedLevel: res.powerUsed ? level : 0,
      flameLevel: res.flame ? level : 0,
    });
    const G = { ...simBoard(level, d), limit: res.limit };
    const gain = runGain(scoreRun, res.moves, d, streak, G);
    score += gain.total;
    const perfect = res.moves <= d;
    if (perfect) perfects++;
    if (fateRun) {
      // lo mismo que applyAdventureWin: Maestría, Espejo roto, Ritmo y los retos de las cartas
      hints += fatePerfectHints(fateRun, res.moves, d, level) + fateWinHints(fateRun);
      fateRun.lastPerfect = perfect ? level : 0;
      Object.assign(fateRun, { score, hints });
      const vow = settleVows(fateRun, level, {
        perfect,
        hinted: usedHint,
        powered: !!(res.powerUsed || res.flame),
        extra: res.moves - d,
        spare: res.limit - res.moves,
        kept: keepsStreak(fateRun, gain.eff),
      });
      ({ score, hints } = fateRun);
      if (vow.end) return done(level, false); // Todo o nada sin Perfecto
    }
    streak = fateRun ? nextStreak({ ...fateRun, streak }, gain.eff) : gain.eff >= 0.9 ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
    adj = nextAdj(adj, level, gain.eff);
    const rate = powers.hintMult?.[hero] ?? 1;
    if (Math.floor((level * rate) / hintEvery(start)) > Math.floor(((level - 1) * rate) / hintEvery(start))) hints++;
    if (fateRun && level % FATE_EVERY === 0) {
      const city = level / FATE_EVERY;
      Object.assign(fateRun, { score, hints, streak });
      fateCityRewards(fateRun, city, d);
      if (level < MAX_LEVEL && !grant) {
        const offer = deck.slice((city - 1) * fate, city * fate).map(fateById);
        const forced = offer.find((c) => force.includes(c.id));
        const card = forced || PICKERS[pick](offer, hero, city, pickRng, fateRun.fate);
        fateRun.fatePicked = city - 1;
        fateRun.fateDeck = deck;
        pickFate(fateRun, card.id, city, baseScore(d));
      }
      ({ score, hints } = fateRun);
    }
  }
  return done(MAX_LEVEL, true);
}

/** Media de `runs` partidas (semillas deterministas) para una combinación héroe/camino/habilidad. */
export function averageRuns({
  hero,
  start,
  skill,
  runs = 300,
  revive = 'none',
  salt = 0,
  shop = false,
  powers = {},
  fate = false,
  pick,
  force,
  relic,
  grant,
  bonusHints,
}) {
  let cleared = 0;
  let perfects = 0;
  let bestStreak = 0;
  let score = 0;
  let spent = 0;
  let turns = 0;
  let hintsB = 0;
  let done = 0;
  for (let i = 0; i < runs; i++) {
    // misma semilla para todos los héroes en la misma habilidad/camino: comparación justa (mismos «dados»)
    const r = simulateRun({
      hero,
      start,
      skill,
      revive,
      shop,
      powers,
      fate,
      pick,
      force,
      relic,
      grant,
      bonusHints,
      seed: hash32(i, start, Math.round(skill * 100), salt),
    });
    perfects += r.perfects;
    bestStreak += r.bestStreak;
    cleared += r.cleared;
    score += r.score;
    spent += r.spent;
    turns += r.turnsBought;
    hintsB += r.hintsBought;
    if (r.completed) done++;
  }
  return {
    cleared: cleared / runs,
    score: score / runs,
    completion: done / runs,
    spent: spent / runs,
    turnsBought: turns / runs,
    hintsBought: hintsB / runs,
    perfects: perfects / runs,
    bestStreak: bestStreak / runs,
  };
}

export const SKILLS = [0.4, 0.6, 0.8, 0.92];
export const PATHS = [1, 50, 75];

/** Tabla de ayuda: cuántos niveles extra aporta cada héroe frente a no tener poder, por camino y habilidad. */
export function balanceReport({ runs = 300, powers = {} } = {}) {
  const rows = [];
  for (const start of PATHS) {
    for (const skill of SKILLS) {
      const base = averageRuns({ hero: 'none', start, skill, runs, powers });
      const row = { start, skill, base: base.cleared };
      for (const hero of ['lia', 'jean', 'van']) {
        const r = averageRuns({ hero, start, skill, runs, powers });
        row[hero] = r.cleared - base.cleared;
        row[hero + 'Score'] = r.score - base.score;
      }
      rows.push(row);
    }
  }
  return rows;
}

/** Un evento de error del modelo: cuántos turnos de más cuesta (varios fallos encadenados con probabilidad 1/2). */
function errorCost(rng) {
  const k = 1 + Math.floor(Math.log(1 - rng()) / Math.log(0.5));
  let cost = 0;
  for (let j = 0; j < k; j++) {
    if (rng() < MODEL.slip) cost += 1;
    else cost += rng() >= MODEL.notice ? MODEL.unnoticedCost : 2;
  }
  return cost;
}

/** Turnos que gasta un jugador en un tablero de mínimo `need`; con `redo` usa «Rehacer» si le sale a cuenta (devuelve hasta DAILY_REDO_REFUND). */
function dailyBoardMoves(rng, need, skill, redo) {
  const err = Math.min(0.85, (1 - skill) * MODEL.err * MODEL.errScale * (1 + need / 25));
  let moves = 0;
  for (let step = 0; step < need; step++) {
    if (rng() < err) {
      const cost = errorCost(rng);
      // Rehacer solo compensa si el fallo ocurre en los primeros pasos (se pierde lo gastado por encima del tope devuelto).
      if (redo && step < DAILY_REDO_REFUND) {
        const lost = Math.max(0, step + cost - DAILY_REDO_REFUND);
        return { moves: lost + dailyBoardMoves(rng, need, skill, false).moves, redone: true };
      }
      moves += cost;
    }
    moves += 1;
  }
  return { moves, redone: false };
}

/**
 * Simula UN Desafío diario (15 tableros con una reserva compartida de DAILY_TURN_BUDGET turnos, 2 sobre la suma de los mínimos)
 * con el mismo modelo de errores que la aventura (sin héroe, cartas ni reliquia, y sin pistas). El jugador usa «Rehacer tablero»
 * una vez, en el primer tablero donde le compensa. `budget` y `redo` se pueden fijar para comparar reglas.
 * Devuelve cuántos tableros completa.
 */
export function simulateChallenge({ skill, seed, budget = DAILY_TURN_BUDGET, redo = true }) {
  const rng = mulberry32(seed);
  let left = budget;
  let canRedo = redo;
  let cleared = 0;
  for (const need of DAILY_TARGETS) {
    const board = dailyBoardMoves(rng, need, skill, canRedo);
    if (board.redone) canRedo = false;
    if (board.moves > left) return cleared;
    left -= board.moves;
    cleared++;
  }
  return cleared;
}

/** Probabilidad de completar al menos 13, 14 y los 15 tableros del Desafío con esa habilidad. */
export function challengeRates(skill, runs = 4000, rules = {}) {
  const n = { 13: 0, 14: 0, 15: 0 };
  for (let i = 0; i < runs; i++) {
    const c = simulateChallenge({ skill, seed: hash32(i, Math.round(skill * 1000), 150), ...rules });
    for (const k of [13, 14, 15]) if (c >= k) n[k]++;
  }
  return { 13: n[13] / runs, 14: n[14] / runs, 15: n[15] / runs };
}
