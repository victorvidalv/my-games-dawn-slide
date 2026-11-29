import { describe, it, expect } from 'vitest';
import {
  FATE_CARDS,
  FATE_EVERY,
  FATE_OFFER_BY_HERO,
  FATE_PICKS,
  FATE_POINTS_RANGE,
  FATE_TURNS_RANGE,
  canRerollFate,
  fateById,
  fateBlocks,
  fateCityRewards,
  fateDeck,
  fairOffer,
  LATE_FROM,
  BASE_UNTIL,
  fateMuted,
  fateOffer,
  fatePoints,
  fateRules,
  fateTurns,
  keepsStreak,
  needsFatePick,
  pickFate,
  rerollFate,
  usesFate,
  BET_SCALE,
  KIND_ORDER,
  TRAMO_SCALE,
  VOWS,
  VOW_TRIAL_TURNS,
  fateFx,
  fateHintCost,
  fateText,
  settleVows,
  vowState,
} from '../src/game/fate.js';
import { LIA_CARGA_EMBER } from '../src/game/fate.js';
import { boardPure, liaIntact, runGain } from '../src/game/run-points.js';
import { LIA_FLAME, canHint, snapshotRescue, spendHint } from '../src/game/heroes.js';
import { canPaidRevive, payRevive } from '../src/game/shop.js';
import { baseScore, calcGain } from '../src/engine/scoring.js';
import { moveLimit } from '../src/engine/difficulty.js';
import { buildAdventureLevel } from '../src/game/build-adventure.js';
import { applyAdventureWin, newAdventureRun } from '../src/game/run-logic.js';
import { FATE_ART_IDS, fateArt } from '../src/ui/fate-art.js';
import levelBank from '../src/data/levels.json';
import special from '../src/data/special.json';

const run = (fate = [], extra = {}) => ({
  hero: 'jean',
  relic: 'none', // sin don de héroe: estas pruebas miden las cartas solas
  mode: 'c',
  start: 1,
  level: 11,
  seed: 46,
  hints: 3,
  score: 10000,
  fate,
  fatePicked: fate.length,
  fateAt: Object.fromEntries(fate.map((id) => [id, 1])), // como elegidas en el tramo 1: valores base (la escala tiene su prueba)
  ...extra,
});

describe('el mazo de 60 cartas del destino (6 elecciones cada 3 niveles)', () => {
  it('son 60 cartas distintas: 30 Bendiciones (lo seguro), 18 Pactos (ganas y pagas) y 12 Desafíos (la apuesta)', () => {
    expect(FATE_EVERY).toBe(3);
    expect(FATE_PICKS).toBe(6);
    expect(FATE_CARDS).toHaveLength(60);
    expect(new Set(FATE_CARDS.map((c) => c.id)).size).toBe(60);
    expect(new Set(FATE_CARDS.map((c) => c.name)).size).toBe(60);
    const count = (k) => FATE_CARDS.filter((c) => c.kind === k).length;
    expect([count('blessing'), count('pact'), count('challenge')]).toEqual([30, 18, 12]);
    // las 35 originales siguen en su posición (el código de guardado guarda la posición de cada carta)
    expect(FATE_CARDS[0].id).toBe('brillo');
    expect(FATE_CARDS[34].id).toBe('trueque');
    for (const c of FATE_CARDS) {
      expect(c.gain, c.id).toBeTruthy();
      expect(!!c.cost, `${c.id}: las Bendiciones no tienen costo`).toBe(c.kind !== 'blessing');
      if (c.kind === 'challenge') expect(VOWS[c.fx.vow], c.id).toBeTruthy();
      expect(c.hue, c.id).toHaveLength(2);
      expect(Object.keys(c.fx).length, c.id).toBeGreaterThan(0);
    }
  });
  it('cada carta tiene su propia ilustración y sus propios colores', () => {
    expect(FATE_ART_IDS.sort()).toEqual(FATE_CARDS.map((c) => c.id).sort());
    const arts = FATE_CARDS.map((c) => fateArt(c));
    expect(new Set(arts).size).toBe(60);
    for (const a of arts) expect(a).toMatch(/^<svg[^>]*viewBox="0 0 64 64".*<\/svg>$/s);
    expect(new Set(FATE_CARDS.map((c) => c.hue.join())).size).toBe(60);
  });
  it('el mazo se baraja con la semilla: siempre igual para la misma partida y distinto entre partidas', () => {
    expect(fateDeck(7)).toEqual(fateDeck(7));
    expect(fateDeck(7)).not.toEqual(fateDeck(8));
    expect([...fateDeck(7)].sort()).toEqual(FATE_CARDS.map((c) => c.id).sort());
  });
  it('cada tramo ofrece 3 cartas nuevas para todos los héroes (18 vistas de 60 sin repetirse)', () => {
    expect(FATE_OFFER_BY_HERO).toEqual({ lia: 3, jean: 3, van: 3 });
    for (const hero of ['lia', 'jean', 'van']) {
      const r = run([], { hero });
      const seen = [];
      for (let city = 1; city <= FATE_PICKS; city++) {
        const offer = fateOffer(r, city);
        expect(offer).toHaveLength(3);
        seen.push(...offer.map((c) => c.id));
      }
      expect(new Set(seen).size).toBe(18);
    }
    expect(fateOffer(run(), 0)).toEqual([]);
    expect(fateOffer(run(), 7)).toEqual([]);
  });
  it('solo hay cartas en Aventura, al cerrar los tramos 1 a 6 (niveles 3, 6, 9, 12, 15, 18), una vez cada uno', () => {
    expect(usesFate(run())).toBe(true);
    expect(usesFate({ ...run(), mode: 'p' })).toBe(false);
    expect(usesFate({ ...run(), daily: {} })).toBe(false);
    const r = newAdventureRun({ seed: 46, start: 1, hero: 'jean', hints: 3 });
    expect(needsFatePick(r, 3)).toBe(true);
    expect(needsFatePick(r, 4)).toBe(false);
    expect(needsFatePick(r, 21)).toBe(false);
    const id = fateOffer(r, 1)[0].id;
    expect(pickFate(r, id, 1)).toBeTruthy();
    expect(needsFatePick(r, 3)).toBe(false);
    expect(pickFate(r, fateOffer(r, 1)[1].id, 1), 'no se elige dos veces en el mismo tramo').toBeNull();
    expect(pickFate(r, fateOffer(r, 3)[0].id, 2), 'solo vale una carta de la oferta de ese tramo').toBeNull();
    expect(r.fate).toEqual([id]);
  });
});

describe('barajado justo del mazo (tríos equilibrados y cartas de cierre tarde)', () => {
  const kindOf = (id) => fateById(id).kind;
  const trioOf = (deck, city) => deck.slice((city - 1) * 3, city * 3);
  it('en 400 semillas, todos los tríos traen 1 Bendición, 1 Pacto y 1 Desafío (en ese orden) y cumplen las reglas', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const deck = fateDeck(seed);
      expect(deck).toHaveLength(FATE_CARDS.length);
      expect(new Set(deck).size).toBe(FATE_CARDS.length);
      for (let city = 1; city <= FATE_PICKS; city++) {
        const trio = trioOf(deck, city);
        expect(fairOffer(trio, city), `semilla ${seed} tramo ${city}: ${trio}`).toBe(true);
        expect(trio.map(kindOf)).toEqual(KIND_ORDER);
        for (const id of trio) expect(LATE_FROM[id] || 0).toBeLessThanOrEqual(city);
      }
    }
  });
  it('las cartas de cierre no salen en los primeros tramos (Abismo desde el 4)', () => {
    expect(LATE_FROM.abismo).toBe(4);
    for (let seed = 1; seed <= 200; seed++) {
      const deck = fateDeck(seed);
      for (const id of ['abismo', 'frenesi', 'long-board', 'maestria']) {
        const at = deck.indexOf(id);
        if (at < FATE_PICKS * 3) expect(Math.floor(at / 3) + 1).toBeGreaterThanOrEqual(LATE_FROM[id]);
      }
    }
  });
  it('una carta de cada categoría; la Bendición y el Pacto no hacen lo mismo; carta base en los tramos 1–2', () => {
    expect(BASE_UNTIL).toBe(2);
    expect(fairOffer(['respiro', 'cuerda-floja', 'doble-o-nada'], 3)).toBe(true); // margen + puntaje + apuesta
    expect(fairOffer(['respiro', 'trueque', 'doble-o-nada'], 3)).toBe(false); // Bendición y Pacto, los dos de turnos
    expect(fairOffer(['fortuna', 'vidrio', 'doble-o-nada'], 3)).toBe(false); // los dos de puntos
    expect(fairOffer(['respiro', 'brillo', 'doble-o-nada'], 3)).toBe(false); // dos Bendiciones
    expect(fairOffer(['respiro', 'vidrio', 'cuerda-floja'], 3)).toBe(false); // sin Desafío
    expect(fairOffer(['holgura', 'vidrio', 'balanza'], 1)).toBe(false); // sin carta base en el tramo 1
    expect(fairOffer(['respiro', 'frenesi', 'balanza'], 2)).toBe(false); // cierre demasiado pronto
    expect(fairOffer(['respiro', 'frenesi', 'balanza'], 3)).toBe(true);
  });
  it('el cambio de cartas también cumple las reglas de su tramo y sigue siendo determinista', () => {
    for (let seed = 1; seed <= 120; seed++) {
      for (let city = 1; city <= FATE_PICKS; city++) {
        const r = { seed, hero: 'lia', mode: 'c', fateDeck: fateDeck(seed), fateRerollCity: city };
        const ids = fateOffer(r, city).map((c) => c.id);
        expect(ids).toHaveLength(3);
        expect(fairOffer(ids, city), `semilla ${seed} tramo ${city}: ${ids}`).toBe(true);
        expect(fateOffer(r, city).map((c) => c.id)).toEqual(ids);
        expect(ids.some((id) => trioOf(r.fateDeck, city).includes(id))).toBe(false);
      }
    }
  });
  it('sigue habiendo variedad: miles de ofertas distintas y todas las cartas salen', () => {
    const firsts = new Set();
    const seen = new Set();
    for (let seed = 1; seed <= 600; seed++) {
      const deck = fateDeck(seed);
      firsts.add([...trioOf(deck, 1)].sort().join());
      for (const id of deck.slice(0, 18)) seen.add(id);
    }
    expect(firsts.size).toBeGreaterThan(300);
    expect(seen.size).toBe(FATE_CARDS.length);
  });
});

describe('efectos acumulativos', () => {
  it('los puntos de las cartas se suman (no se multiplican) y tienen tope', () => {
    expect(fatePoints(run(['brillo']), { opt: 10, n: 5 })).toBeCloseTo(0.15);
    expect(fatePoints(run(['brillo'], { helpAt: 5 }), { opt: 10, n: 5 })).toBe(0);
    expect(fatePoints(run(['fortuna', 'constelacion', 'respiro']))).toBeCloseTo(0.12 + 0.12);
    const greedy = ['juramento', 'vidrio', 'cuerda-floja', 'temerario', 'ofrenda', 'fortuna'];
    expect(fatePoints(run(greedy))).toBe(FATE_POINTS_RANGE[1]);
    // Juramento + Temerario: las pistas del Juramento no se pueden usar; en su lugar da +1 turno por tablero
    const plainBoard = { opt: 10, pieces: [] };
    expect(fateTurns(run(['juramento']), plainBoard)).toBe(0);
    expect(fateTurns(run(['juramento', 'temerario']), plainBoard)).toBe(1);
    expect(fateTurns(run(['temerario']), plainBoard)).toBe(0);
    expect(fatePoints(run(['pendulo-roto']))).toBeCloseTo(-0.08);
    // Gran tablero y Frenesí cuentan desde el nivel 12 en los tres caminos (antes dependían del mínimo y en Difícil/Experto valían siempre)
    expect(fatePoints(run(['long-board']), { opt: 30, n: 11 })).toBe(0);
    expect(fatePoints(run(['long-board']), { opt: 10, n: 12 })).toBeCloseTo(0.22);
    expect(fatePoints(run(['frenesi']), { opt: 10, n: 21 })).toBeCloseTo(0.32);
    expect(fatePoints(run(['abismo']), { opt: 10, n: 18 })).toBe(0);
    expect(fatePoints(run(['abismo']), { opt: 10, n: 19 })).toBeCloseTo(0.6);
    expect(fatePoints(run(['ceniza-tibia']), { opt: 10, n: 6 })).toBe(0);
    expect(fatePoints(run(['ceniza-tibia']), { opt: 10, n: 7 })).toBeCloseTo(0.35);
    expect(fatePoints(run(['ascetismo']), { opt: 10, n: 5 })).toBe(0);
    expect(fatePoints(run(['ascetismo']), { opt: 10, n: 5, pure: true })).toBeCloseTo(0.2);
  });
  it('el puntaje del tablero suma las cartas al bono y después el don del héroe', () => {
    const base = calcGain(12, 10, 2).total;
    expect(runGain(run(), 12, 10, 2).total).toBe(base);
    expect(runGain(run(['fortuna']), 12, 10, 2).total).toBe(base + Math.round(base * 0.12));
    // Medallón solar (Lía): cada movimiento de más resta la mitad de puntos → 12 mov. puntúan como 11
    const withSun = runGain(run(['fortuna'], { hero: 'lia', relic: undefined }), 12, 10, 2);
    expect(withSun.total).toBe(runGain(run(['fortuna']), 11, 10, 2).total);
    expect(withSun.eff).toBeCloseTo(0.8); // la racha y la dificultad adaptativa usan la eficiencia real
    // en un Perfecto no cambia nada (no sube el máximo teórico)
    expect(runGain(run([], { hero: 'lia', relic: undefined }), 10, 10, 2).total).toBe(calcGain(10, 10, 2).total);
  });
  it('Destello, Racha larga, Racha firme y Vidrio cambian las reglas del puntaje', () => {
    expect(fateRules(run())).toEqual({ perfect: 0.2, streakCap: 5, streakEff: 0.9 });
    expect(fateRules(run(['destello'])).perfect).toBe(0.4);
    expect(fateRules(run(['racha-larga'])).streakCap).toBe(8);
    expect(keepsStreak(run(['racha-firme']), 0.8)).toBe(true);
    expect(keepsStreak(run(), 0.8)).toBe(false);
    expect(keepsStreak(run(['vidrio']), 0.95)).toBe(false);
    expect(keepsStreak(run(['vidrio', 'racha-firme']), 1)).toBe(true);
    const r = run(['vidrio'], { streak: 3, adj: 0 });
    applyAdventureWin(r, { n: 12, moves: 11, opt: 10 }, { total: 100, eff: 0.9 });
    expect(r.streak).toBe(0);
  });
  it('los turnos de las cartas y la reliquia Reloj de arena se suman, con tope', () => {
    const plain = { opt: 10, pieces: [{}, {}] };
    const icy = { opt: 10, pieces: [{}, { kind: 'ice' }] };
    expect(fateTurns(run(['respiro']), plain)).toBe(2);
    expect(fateTurns(run(['holgura']), plain)).toBe(0);
    expect(fateTurns(run(['holgura']), icy)).toBe(3);
    expect(fateTurns(run(['respiro', 'holgura', 'pendulo-roto']), icy)).toBe(FATE_TURNS_RANGE[1]);
    expect(fateTurns(run(['cuerda-floja']), plain)).toBe(-2);
    expect(fateTurns(run(['frenesi']), plain)).toBe(-1);
    expect(fateTurns(run(['carga'], { hero: 'lia' }), plain), 'Lía: +1 turno y la Brasa más fuerte').toBe(1);
    expect(fateTurns(run(['carga'], { hero: 'jean' }), plain)).toBe(1);
    expect(fateTurns(run(['carga', 'juramento'], { hero: 'jean' }), plain), 'sin poder, Carga no da nada').toBe(0);
    expect(fateTurns(run(['power-echo'], { hero: 'lia' }), { ...plain, n: 6 }), 'Eco con Lía no da turnos').toBe(0);
    expect(fateTurns(run(['ceniza-tibia']), { ...plain, n: 7 })).toBe(1);
    expect(fateTurns(run(['ceniza-tibia']), { ...plain, n: 8 })).toBe(0);
  });
  it('el límite real del tablero incluye las cartas y el Reloj de arena de Jean, y nunca baja de mínimo + 1', () => {
    const banks = { levels: levelBank.ratings, special };
    const base = buildAdventureLevel({ ...run(), level: 14, adj: 0 }, banks);
    const more = buildAdventureLevel({ ...run(['respiro']), level: 14, adj: 0 }, banks);
    const hourglass = buildAdventureLevel({ ...run([], { relic: undefined }), level: 14, adj: 0 }, banks);
    const less = buildAdventureLevel({ ...run(['cuerda-floja']), level: 14, adj: 0 }, banks);
    expect(more.pieces).toEqual(base.pieces);
    expect(base.limit).toBe(moveLimit(base.opt, 1, 14));
    expect(more.limit).toBe(base.limit + 2);
    expect(hourglass.limit).toBe(base.limit + 1);
    expect(less.limit).toBe(Math.max(base.opt + 1, base.limit - 2));
    const saved = { ...more, level: 14, limit: more.limit + 4, bought: 4 };
    const resumed = buildAdventureLevel({ ...run(['respiro']), level: 14, board: saved }, {});
    expect(resumed.limit).toBe(saved.limit);
    expect(buildAdventureLevel({ ...run(['respiro']), level: 14, rescue: snapshotRescue(saved) }, {}).limit).toBe(
      saved.limit - 4,
    );
  });
});

describe('pactos: beneficio con costo', () => {
  it('Temerario apaga las pistas; Fénix habilita 1 revivir', () => {
    const r = run(['temerario']);
    expect(fateBlocks(r, 'hints')).toBe(true);
    expect(canHint(r, 'c')).toBe(false);
    expect(spendHint({ run: r, mode: 'c' })).toEqual({ ok: false, free: false });
    expect(canPaidRevive(run())).toBe(false);
    const phoenix = run(['fenix']);
    expect(payRevive(phoenix).ok).toBe(true);
    expect(canPaidRevive(phoenix)).toBe(false);
  });
  it('Ofrenda cuesta el 10 % de los puntos al tomarla; Bolsillo da 3 pistas', () => {
    const pick = (id) => {
      for (let seed = 1; seed < 50; seed++) {
        const r = run([], { seed });
        const city = [1, 2, 3, 4, 5, 6].find((c) => fateOffer(r, c).some((x) => x.id === id));
        if (city) {
          r.fatePicked = city - 1;
          return { r, city };
        }
      }
      throw new Error('card not found: ' + id);
    };
    const o = pick('ofrenda');
    pickFate(o.r, 'ofrenda', o.city);
    expect(o.r.score).toBe(9000);
    const p = pick('bolsillo');
    pickFate(p.r, 'bolsillo', p.city);
    expect(p.r.hints).toBe(3 + Math.round(3 * TRAMO_SCALE[p.city])); // 3 pistas, más si sale tarde
  });
  it('Brújula y Cosecha pagan al cerrar cada tramo, una sola vez', () => {
    const r = run(['brujula', 'cosecha'], { score: 0, hints: 0 });
    expect(fateCityRewards(r, 2, 10)).toEqual({ hints: 1, score: Math.round(0.8 * baseScore(10)) });
    expect(fateCityRewards(r, 2, 10)).toBeNull();
    expect(r).toMatchObject({ hints: 1, score: Math.round(0.8 * baseScore(10)) });
  });
  it('un pacto deja sin efecto a las cartas con las que choca (se ven grises)', () => {
    expect(fateMuted(run(['juramento']), 'carga')).toBe(true);
    expect(fateMuted(run(['temerario']), 'bolsillo')).toBe(true);
    expect(fateMuted(run(['temerario']), 'brujula')).toBe(true);
    expect(fateMuted(run(['temerario']), 'lucidez')).toBe(true);
    expect(fateMuted(run(), 'bolsillo')).toBe(false);
  });
  it('Vínculo y Lucidez escalan con Pactos y pistas guardadas, y el re-roll funciona una vez por partida', () => {
    expect(fatePoints(run(['vinculo', 'cuerda-floja', 'vidrio']), { n: 5, opt: 10 })).toBeCloseTo(0.72, 5);
    expect(fatePoints(run(['lucidez'], { hints: 4 }), { n: 5, opt: 10 })).toBeCloseTo(0.2, 5);
    expect(fatePoints(run(['lucidez'], { hints: 10 }), { n: 5, opt: 10 })).toBeCloseTo(0.3, 5);
    expect(fatePoints(run(['lucidez', 'temerario'], { hints: 4 }), { n: 5, opt: 10 })).toBeCloseTo(0.5, 5);
    const r = newAdventureRun({ seed: 77, start: 1, mode: 'c', hero: 'lia', hints: 3 });
    const first = fateOffer(r, 1).map((c) => c.id);
    expect(canRerollFate(r, 1)).toBe(true);
    const second = rerollFate(r, 1).map((c) => c.id);
    expect(second).toHaveLength(3);
    expect(second.some((id) => first.includes(id))).toBe(false);
    expect(fateOffer(r, 1).map((c) => c.id)).toEqual(second);
    expect(canRerollFate(r, 1)).toBe(false);
    expect(canRerollFate(r, 2)).toBe(false);
    expect(rerollFate(r, 2)).toBeNull();
  });
  it('Codicia quita 1 pista por tramo (nunca por debajo de 0); Juramento da 1 pista por tramo', () => {
    const greedy = run(['codicia'], { score: 0, hints: 1 });
    expect(fateCityRewards(greedy, 2, 10)).toEqual({ hints: -1, score: 0 });
    expect(fateCityRewards(greedy, 3, 10)).toEqual({ hints: 0, score: 0 });
    expect(greedy.hints).toBe(0);
    const oath = run(['juramento'], { score: 0, hints: 0 });
    expect(fateCityRewards(oath, 2, 10).hints).toBe(1);
    expect(fateCityRewards(run(['brujula', 'codicia'], { hints: 2 }), 2, 10).hints, 'se anulan').toBe(0);
  });
  it('Reencarnación habilita 1 revivir (2 con Fénix) a cambio de 2 turnos por tablero', () => {
    const r = run(['reencarnacion']);
    expect(payRevive(r).ok).toBe(true);
    expect(canPaidRevive(r)).toBe(false);
    const both = run(['reencarnacion', 'fenix']);
    expect(payRevive(both).ok).toBe(true);
    expect(payRevive(both).ok).toBe(true);
    expect(canPaidRevive(both)).toBe(false);
    expect(fateTurns(r, { opt: 10, pieces: [] })).toBe(-2);
  });
  it('Impulso da turnos con la racha; Maestría da pistas por Perfecto desde el nivel 12; Racha firme conserva la mitad', () => {
    const plain = { opt: 10, pieces: [] };
    expect(fateTurns(run(['impulso'], { streak: 1 }), plain)).toBe(0);
    expect(fateTurns(run(['impulso'], { streak: 2 }), plain)).toBe(1);
    expect(fateTurns(run(['impulso'], { streak: 5 }), plain)).toBe(2);
    expect(fateTurns(run(['impulso'], { streak: 12 }), plain)).toBe(3);
    const m = run(['maestria'], { hints: 0, streak: 0, adj: 0 });
    applyAdventureWin(m, { n: 13, moves: 15, opt: 15 }, { total: 100, eff: 1 });
    expect(m.hints, 'desde el nivel 12, sea cual sea el mínimo').toBe(1);
    applyAdventureWin(m, { n: 14, moves: 6, opt: 6 }, { total: 100, eff: 1 });
    expect(m.hints, 'el mínimo del tablero ya no importa').toBe(2);
    applyAdventureWin(m, { n: 11, moves: 25, opt: 25 }, { total: 100, eff: 1 });
    expect(m.hints, 'antes del nivel 12 no cuenta, ni en un tablero largo de Experto').toBe(2);
    applyAdventureWin(m, { n: 15, moves: 17, opt: 15 }, { total: 100, eff: 0.87 });
    expect(m.hints, 'sin Perfecto: no cuenta').toBe(2);
    const firm = run(['racha-firme'], { streak: 5, adj: 0 });
    applyAdventureWin(firm, { n: 13, moves: 15, opt: 10 }, { total: 100, eff: 0.5 });
    expect(firm.streak).toBe(2);
    const plainStreak = run([], { streak: 5, adj: 0 });
    applyAdventureWin(plainStreak, { n: 13, moves: 15, opt: 10 }, { total: 100, eff: 0.5 });
    expect(plainStreak.streak).toBe(0);
  });
  it('la Llamarada de Lía suma puntos solo en su tablero; Carga premia sus Perfectos; Ascetismo premia no usar ayudas', () => {
    const G = { n: 5, opt: 10, limit: 30, bought: 0 };
    const lia = run([], { hero: 'lia', flameLevel: 5 });
    expect(liaIntact(lia, G)).toBe(true);
    expect(liaIntact(run([], { hero: 'lia', flameLevel: 4 }), G)).toBe(false);
    expect(liaIntact(run([], { hero: 'jean', flameLevel: 5 }), G)).toBe(false);
    expect(liaIntact(run(['juramento'], { hero: 'lia', flameLevel: 5 }), G)).toBe(false);
    const plain = runGain(run([], { hero: 'lia' }), 10, 10, 0, G).total;
    const lit = runGain(lia, 10, 10, 0, G);
    expect(lit.ember).toBe(true);
    expect(lit.total).toBe(plain + Math.round(baseScore(10) * LIA_FLAME.points));
    // Carga: con Lía, +15 % en tableros Perfectos (en los demás, nada)
    const carga = run(['carga'], { hero: 'lia' });
    expect(runGain(carga, 10, 10, 0, G).total).toBe(plain + Math.round(calcGain(10, 10, 0).total * LIA_CARGA_EMBER));
    expect(runGain(carga, 12, 10, 0, G).total).toBe(runGain(run([], { hero: 'lia' }), 12, 10, 0, G).total);
    const monk = run(['ascetismo'], { hero: 'jean' });
    expect(boardPure(monk, G, 12)).toBe(true);
    expect(boardPure({ ...monk, powerUsedLevel: 5 }, G, 12)).toBe(false);
    expect(boardPure({ ...monk, helpAt: 5 }, G, 12)).toBe(false);
    expect(boardPure({ ...monk, powerUsedLevel: 5, fate: ['ascetismo', 'juramento'] }, G, 12)).toBe(true);
  });
  it('todas las cartas existen por id', () => {
    for (const c of FATE_CARDS) expect(fateById(c.id)).toBe(c);
  });
});

describe('escala por tramo: la misma carta vale más si aparece tarde', () => {
  const card = (id) => fateById(id);
  it('las ganancias crecen ×1 → ×3 del tramo 1 al 6; los costos no cambian', () => {
    expect(TRAMO_SCALE.slice(1)).toEqual([1, 1.1, 1.25, 1.5, 2, 3]);
    expect([1, 3, 6].map((c) => fateFx(card('respiro'), c).turns)).toEqual([2, 3, 6]);
    expect([1, 4, 6].map((c) => fateFx(card('fortuna'), c).points)).toEqual([0.12, 0.18, 0.36]);
    expect(fateFx(card('cuerda-floja'), 6)).toMatchObject({ points: 0.9, turns: -2 }); // +30 % ×3 con tope +90 %; el costo igual
    expect(fateFx(card('destello'), 6).perfect).toBe(0.8); // crece lo que pasa del +20 %
    expect(fateFx(card('racha-larga'), 6).streakCap).toBe(14);
  });
  it('el texto de la carta muestra el valor de su tramo', () => {
    expect(fateText(card('respiro'), 1).gain).toBe('+2 turnos extra en cada tablero');
    expect(fateText(card('respiro'), 6).gain).toBe('+6 turnos extra en cada tablero');
    expect(fateText(card('calma'), 1).gain).toBe('+1 turno extra en cada tablero y +2 pistas al elegirla');
    expect(fateText(card('racha-larga'), 1).gain).toBe('La racha llega hasta ×1,8 (antes ×1,5)');
  });
  it('en la partida, cada carta cuenta con el tramo en que se eligió', () => {
    const r = run([]);
    r.fate = ['respiro'];
    r.fateAt = { respiro: 5 };
    expect(fateTurns(r, { opt: 10, pieces: [], n: 16 })).toBe(4);
    delete r.fateAt; // partidas guardadas sin `fateAt`: la carta k-ésima se eligió en el tramo k
    expect(fateTurns(r, { opt: 10, pieces: [], n: 16 })).toBe(2);
  });
});

describe('Desafíos: apuestas sobre tu puntaje', () => {
  const vowRun = (id, city, extra = {}) => {
    const r = run([], { score: 10000, hints: 3, ...extra });
    r.fatePicked = city - 1;
    r.fateDeck = [...fateDeck(46)];
    // pone la carta en la oferta de ese tramo para poder elegirla
    const at = (city - 1) * 3 + 2;
    const from = r.fateDeck.indexOf(id);
    [r.fateDeck[at], r.fateDeck[from]] = [r.fateDeck[from], r.fateDeck[at]];
    expect(pickFate(r, id, city)).toBeTruthy();
    return r;
  };
  const board = (o = {}) => ({ perfect: true, hinted: false, powered: false, extra: 0, spare: 6, kept: true, ...o });
  it('lo que se apuesta es mayor al principio (tus puntos son pocos) y menor al final', () => {
    expect(BET_SCALE.slice(1)).toEqual([2, 1.5, 1.2, 1, 0.85, 0.7]);
    expect(fateText(fateById('doble-o-nada'), 1)).toEqual({
      gain: 'Perfecto en el próximo tablero: +50 % de tus puntos',
      cost: 'Si no, pierdes el 50 %',
    });
    expect(fateText(fateById('doble-o-nada'), 6).gain).toBe('Perfecto en el próximo tablero: +20 % de tus puntos');
  });
  it('Doble o nada: Perfecto en el tablero siguiente gana; si no, pierde lo mismo', () => {
    const win = vowRun('doble-o-nada', 4);
    expect(settleVows(win, 12, board()).results).toEqual([]); // aún no empieza (es el tablero 13)
    expect(settleVows(win, 13, board()).results[0]).toMatchObject({ ok: true, score: 2500 });
    expect(win.score).toBe(12500);
    expect(vowState(win, 'doble-o-nada')).toBe('won');
    const lose = vowRun('doble-o-nada', 4);
    expect(vowState(lose, 'doble-o-nada')).toBe('live');
    settleVows(lose, 13, board({ perfect: false }));
    expect(lose.score).toBe(7500);
    expect(lose.vows).toEqual([]);
  });
  it('Todo o nada y Sangre fría terminan la partida si fallan; Racha de fuego dura 3 tableros', () => {
    const all = vowRun('todo-o-nada', 4);
    expect(settleVows(all, 13, board({ perfect: false })).end).toBe(true);
    const cold = vowRun('sangre-fria', 4);
    expect(settleVows(cold, 13, board()).results).toEqual([]); // sigue en juego
    expect(settleVows(cold, 14, board()).results[0]).toMatchObject({ ok: true, score: 6000 });
    const fire = vowRun('racha-fuego', 4);
    settleVows(fire, 13, board());
    expect(settleVows(fire, 14, board({ perfect: false })).results[0]).toMatchObject({ ok: false, score: -3000 });
  });
  it('cada Desafío mide algo distinto: pistas, poder, turnos de sobra, movimientos de más, racha', () => {
    const cases = [
      ['voto-silencio', { hinted: true }],
      ['sin-red', { powered: true }],
      ['margen-oro', { spare: 2 }],
      ['precision', { extra: 2 }],
      ['balanza', { extra: 3 }],
      ['cadena', { kept: false }],
      ['promesa', { hinted: true }],
    ];
    for (const [id, fail] of cases) {
      const r = vowRun(id, 4);
      expect(settleVows(r, 13, board(fail)).results[0], id).toMatchObject({ ok: false });
      expect(r.score, id).toBeLessThan(10000);
    }
  });
  it('Prueba de fuego quita turnos al tablero siguiente; Promesa dura hasta el 21', () => {
    const trial = vowRun('prueba-fuego', 4);
    expect(fateTurns(trial, { opt: 10, pieces: [], n: 13 })).toBe(-VOW_TRIAL_TURNS);
    expect(fateTurns(trial, { opt: 10, pieces: [], n: 14 })).toBe(0);
    const promise = vowRun('promesa', 2);
    for (let n = 7; n < 21; n++) expect(settleVows(promise, n, board()).results).toEqual([]);
    expect(settleVows(promise, 21, board()).results[0]).toMatchObject({ ok: true });
  });
  it('un Desafío sin sentido por tu Pacto no se activa (Sin red con Juramento, Voto de silencio con Temerario)', () => {
    const r = run(['temerario']);
    r.fatePicked = 1;
    r.fateDeck = [...fateDeck(46)];
    const at = 5,
      from = r.fateDeck.indexOf('voto-silencio');
    [r.fateDeck[at], r.fateDeck[from]] = [r.fateDeck[from], r.fateDeck[at]];
    pickFate(r, 'voto-silencio', 2);
    expect(r.vows || []).toEqual([]);
    expect(fateMuted(r, 'voto-silencio')).toBe(true);
  });
  it('al ganar un tablero se resuelven en la partida real y Todo o nada fallado deja la partida por terminar', () => {
    const r = vowRun('todo-o-nada', 4, { level: 13, streak: 0, adj: 0 });
    applyAdventureWin(r, { n: 13, moves: 12, opt: 10, limit: 20, bought: 0 }, { total: 500, eff: 0.8 });
    expect(r.vowLost).toBe(13);
    expect(r.pendingClear.vows[0]).toMatchObject({ id: 'todo-o-nada', ok: false, end: true });
  });
});

describe('Pactos nuevos', () => {
  it('Bruma hace que cada pista gaste 2; Hoguera quema tus pistas por turnos; Diezmo cambia puntos por pistas', () => {
    expect(fateHintCost(run(['bruma']))).toBe(2);
    const r = run([], { hints: 2 });
    r.fatePicked = 0;
    r.fateDeck = [...fateDeck(46)];
    const from = r.fateDeck.indexOf('hoguera');
    [r.fateDeck[1], r.fateDeck[from]] = [r.fateDeck[from], r.fateDeck[1]];
    const out = pickFate(r, 'hoguera', 1);
    expect(out).toMatchObject({ burned: 2, burnTurns: 4 });
    expect(r.hints).toBe(0);
    expect(fateTurns(r, { opt: 10, pieces: [], n: 4 })).toBe(4);
    expect(fatePoints(run(['diezmo']), { opt: 10, n: 5 })).toBeCloseTo(-0.1);
  });
});
