import { RANK_MINS, maxScoreFor, perfectRunScore, runRank } from '../src/game/rank.js';
import { MAX_SCORE } from '../src/game/rank-max.js';
import { describe, expect, it } from 'vitest';
import { runGain, liaIntact, emberShare } from '../src/game/run-points.js';
import { LIA_FLAME } from '../src/game/heroes.js';
import { baseScore } from '../src/engine/scoring.js';
import { relicFor } from '../src/game/relics.js';
import { decodeBoard } from '../src/engine/board.js';
import { FATE_CARDS } from '../src/game/fate.js';
import {
  acceptRescue,
  applyMove,
  markHelped,
  restoreRun,
  advanceRun,
  applyAdventureWin,
  applyDailyWin,
  canSaveBoard,
  cityAfter,
  clearKind,
  dailyEntry,
  newAdventureRun,
  newDailyRun,
  resetBoardForRevive,
  resolveFail,
  restoreDailyAttempt,
  boardKey,
  snapshotBoard,
  storeBoard,
  updateBest,
} from '../src/game/run-logic.js';

/** Tablero mínimo con la forma que usa el juego (sin DOM). */
const board = (over = {}) => ({
  n: 5,
  rate: 40,
  opt: 6,
  limit: 12,
  moves: 3,
  done: false,
  bought: 0,
  pieces: [
    { x: 0, len: 2, dir: 'h' },
    { x: 3, len: 3, dir: 'v' },
  ],
  pos: [1, 2],
  start: [0, 0],
  hist: [
    [0, 0],
    [1, 0],
  ],
  walls: [[1, 1]],
  plan: {},
  family: 'base',
  colors: [2, 1],
  seal: null,
  ...over,
});
const adventure = (over = {}) => ({
  ...newAdventureRun({ seed: 7, start: 1, hero: 'lia', hints: 3 }),
  level: 5,
  ...over,
});

describe('crear partidas', () => {
  it('la aventura empieza sin puntos, en el nivel 1 y con las pistas dadas', () => {
    const run = newAdventureRun({ seed: 7, start: 50, hero: 'jean', hints: 4 });
    expect(run).toMatchObject({
      seed: 7,
      start: 50,
      mode: 'c',
      hero: 'jean',
      level: 1,
      firstLevel: 1,
      score: 0,
      hints: 4,
      streak: 0,
      lifeUsed: false,
      fate: [],
      fatePicked: 0,
    });
    expect(run.fateDeck).toHaveLength(FATE_CARDS.length);
  });

  it('el Farol de Juth suma sus pistas a las del camino y la racha diaria (no las reemplaza)', () => {
    // 3 del camino + 15 de una racha de 7 días + 3 del Farol
    expect(newAdventureRun({ seed: 7, start: 1, hero: 'van', hints: 18 }).hints).toBe(21);
    expect(newAdventureRun({ seed: 7, start: 75, hero: 'van', hints: 2 }).hints).toBe(5);
    expect(newAdventureRun({ seed: 7, start: 1, hero: 'lia', hints: 18 }).hints).toBe(17); // pacto de Lía: −1 pista
    expect(newAdventureRun({ seed: 7, start: 1, hero: 'jean', hints: 18 }).hints).toBe(18);
  });

  it('cada héroe lleva su don de serie y la partida no guarda reliquia aparte', () => {
    for (const [hero, id] of [
      ['lia', 'sun'],
      ['jean', 'purse'],
      ['van', 'lantern'],
    ]) {
      const run = newAdventureRun({ seed: 7, start: 1, hero, hints: 3 });
      expect(run).not.toHaveProperty('relic');
      expect(relicFor(run)?.id).toBe(id);
    }
    expect(relicFor(newAdventureRun({ seed: 7, start: 1, mode: 'p', hero: 'lia', hints: 3 }))).toBeUndefined();
  });

  it('el reto diario no tiene héroe, ni vidas, ni cartas del destino', () => {
    const run = newDailyRun({
      challenge: { id: 'classic', level: 34 },
      day: 900,
      index: 1,
      boards: [null, null, null],
      attempt: null,
    });
    expect(run).toMatchObject({
      seed: 900,
      level: 34,
      hero: 'none',
      lifeUsed: true,
      hints: 0,
    });
    expect(run.fate).toEqual([]);
    expect(run.route).toBeUndefined();
    expect(run.daily).toEqual({
      id: 'classic',
      day: 900,
      seed: 900,
      index: 1,
      used: 0,
      remaining: 152,
      boards: [null, null, null],
      attempt: null,
      redo: false,
    });
  });

  it('el reto retoma el intento guardado o reinicia si se pide', () => {
    const targets = [1, 2, 3];
    expect(dailyEntry(null, targets).index).toBe(0);
    expect(dailyEntry({ boards: [{ moves: 5 }], used: 5 }, targets).index).toBe(1);
    expect(dailyEntry({ boards: [], used: 0, attempt: { index: 2 } }, targets).index).toBe(2);
    expect(dailyEntry({ boards: [], used: 10, attempt: { index: 2 } }, targets, { restart: true })).toMatchObject({
      index: 0,
      used: 0,
      attempt: null,
    });
    expect(dailyEntry({ boards: [{}, {}, {}], used: 20, finished: true }, targets).index).toBe(0);
  });
});

describe('guardado del tablero', () => {
  it('copia el tablero sin compartir referencias', () => {
    const G = board();
    const snap = snapshotBoard(G);
    expect(snap).toMatchObject({ level: 5, pos: [1, 2], moves: 3 });
    expect(snap.timeLeft).toBeUndefined();
    G.pos[0] = 9;
    G.hist[0][0] = 9;
    G.pieces[0].x = 9;
    expect(snap.pos[0]).toBe(1);
    expect(snap.hist[0][0]).toBe(0);
    expect(snap.pieces[0].x).toBe(0);
  });

  it('solo guarda mientras se juega el nivel de la partida', () => {
    const run = adventure(),
      G = board();
    expect(canSaveBoard(run, G)).toBe(true);
    expect(canSaveBoard(run, { ...G, done: true })).toBe(false);
    expect(canSaveBoard(run, { ...G, n: 6 })).toBe(false);
    expect(canSaveBoard({ ...run, pendingClear: {} }, G)).toBe(false);
    expect(canSaveBoard({ ...run, rescue: {} }, G)).toBe(false);
    expect(canSaveBoard({ ...run, pendingRevive: 'limit' }, G)).toBe(false);
    expect(canSaveBoard(null, G)).toBe(false);
  });

  it('storeBoard guarda la copia del tablero en run.board', () => {
    const run = adventure();
    storeBoard(run, board({ bought: 2 }));
    expect(run.board.bought).toBe(2);
  });

  it('el intento del reto se restaura solo en su tablero y con movimientos libres', () => {
    const real = () => ({
      ...decodeBoard('h2.2.0 v2.3.2 h2.4.3 #1.3'),
      start: [0, 2, 3],
      moves: 0,
      hist: [],
      limit: 20,
    });
    const G = real();
    G.pos = [0, 2, 3];
    const key = boardKey(G);
    const attempt = {
      index: 0,
      key,
      pos: [1, 2, 0],
      moves: 2,
      hist: [
        [0, 2, 3],
        [0, 2, 0],
      ],
    };
    expect(restoreDailyAttempt(G, { index: 0, attempt })).toBe(true);
    expect(G).toMatchObject({ pos: [1, 2, 0], moves: 2 });
    expect(restoreDailyAttempt(real(), { index: 1, attempt })).toBe(false);
    expect(restoreDailyAttempt({ ...real(), limit: 2 }, { index: 0, attempt })).toBe(false);
    expect(restoreDailyAttempt(real(), undefined)).toBe(false);
  });

  it('un intento de otro tablero (por ejemplo, el de antes de una actualización) no se aplica', () => {
    const other = { ...decodeBoard('h2.2.0 v2.3.1 h2.4.3 #1.3'), start: [0, 1, 3] };
    const attempt = { index: 0, key: boardKey(other), pos: [0, 2, 0], moves: 1, hist: [[0, 2, 3]] };
    const G = { ...decodeBoard('h2.2.0 v2.3.2 h2.4.3 #1.3'), start: [0, 2, 3], moves: 0, hist: [], limit: 20 };
    expect(restoreDailyAttempt(G, { index: 0, attempt })).toBe(false);
    expect(G.pos).toEqual([0, 2, 3]);
  });

  it('los intentos antiguos sin huella solo se aplican si todas sus posiciones son legales en este tablero', () => {
    const G = () => ({ ...decodeBoard('h2.2.0 v2.3.2 h2.4.3 #1.3'), start: [0, 2, 3], moves: 0, hist: [], limit: 20 });
    const legacy = (pos, hist = []) => ({ index: 0, attempt: { index: 0, pos, moves: 1, hist } });
    expect(restoreDailyAttempt(G(), legacy([0, 2, 0], [[0, 2, 3]]))).toBe(true);
    expect(restoreDailyAttempt(G(), legacy([0, 3, 3]))).toBe(false); // la pieza vertical quedaría sobre otra
    expect(restoreDailyAttempt(G(), legacy([0, 1, 3]))).toBe(false); // ...o sobre la roca
    expect(restoreDailyAttempt(G(), legacy([0, 2, 0], [[0, 1, 3]]))).toBe(false); // deshacer llevaría a la roca
    expect(restoreDailyAttempt(G(), legacy([1]))).toBe(false);
  });
});

describe('cierre de tramo', () => {
  it('cityAfter da el tramo que se abre al superar un nivel', () => {
    expect(cityAfter(6)).toBe(2);
    expect(cityAfter(2)).toBe(0);
    expect(cityAfter(21)).toBe(6);
  });
});

describe('victoria', () => {
  it('suma puntos, sube la racha y deja el avance pendiente', () => {
    const run = adventure({ score: 100, streak: 2 });
    applyAdventureWin(run, board({ n: 5, moves: 6 }), { total: 250, eff: 0.95 });
    expect(run).toMatchObject({ score: 350, cleared: 1, streak: 3, adj: 1 });
    expect(run.pendingClear).toEqual({ level: 5, gain: 250, moves: 6, opt: 6 });
  });

  it('una victoria floja corta la racha y baja la dificultad, con tope en −2', () => {
    const run = adventure({ streak: 4, adj: -2 });
    applyAdventureWin(run, board(), { total: 10, eff: 0.2 });
    expect(run).toMatchObject({ streak: 0, adj: -2 });
  });

  it('el reto diario descuenta turnos compartidos y termina al completar todos', () => {
    const d = { index: 0, used: 0, remaining: 152, boards: [null, null], attempt: { index: 0 } };
    expect(applyDailyWin(d, board({ moves: 7 }), 50)).toEqual({
      next: 1,
      finished: false,
      cleared: 1,
      used: 7,
      remaining: 145,
    });
    expect(d.boards[0]).toEqual({ moves: 7, opt: 6, points: 50 });
    expect(d.attempt).toBeNull();
    d.index = 1;
    expect(applyDailyWin(d, board({ moves: 5, opt: 4 }), 80)).toEqual({
      next: -1,
      finished: true,
      cleared: 2,
      used: 12,
      remaining: 140,
    });
  });
});

describe('avance entre niveles', () => {
  it('distingue fin del juego, cierre de tramo y nivel siguiente', () => {
    expect([clearKind(7), clearKind(6), clearKind(21)]).toEqual(['next', 'crossing', 'final']);
  });

  it('advanceRun avanza el nivel y limpia pendingClear (sin torre ni minijuegos)', () => {
    const run = adventure({ pendingClear: { level: 6 } });
    advanceRun(run, 6);
    expect(run.level).toBe(7);
    expect(run.pendingClear).toBeUndefined();
    expect(run.travelFrom).toBeUndefined();
    expect(run.bonus).toBeUndefined();
  });

  it('el récord del camino guarda el mejor puntaje, el nivel más alto y las partidas', () => {
    const paths = {};
    const run = adventure({ score: 500, level: 12 });
    updateBest(paths, 'c1', run, { now: 42 });
    expect(paths.c1).toEqual({ score: 500, level: 12, runs: 0, recordAt: 42 });
    expect(run.recBroken).toBe(true);
    updateBest(paths, 'c1', adventure({ score: 100, level: 3 }), { final: true, now: 99 });
    expect(paths.c1).toEqual({ score: 500, level: 12, runs: 1, recordAt: 42 });
  });
});

describe('derrota', () => {
  it('el reto diario termina el intento cuando se agotan los 150 turnos', () => {
    const run = { daily: { index: 1, used: 140, remaining: 10, boards: [{ moves: 10, opt: 10 }] } };
    expect(resolveFail(run, board({ moves: 10 }), 'limit')).toBe('daily_end');
    expect(run.daily.used).toBe(150);
    expect(run.daily.remaining).toBe(0);
    expect(run.daily.attempt).toBeNull();
  });

  it('en el camino Normal los primeros niveles se reintentan gratis', () => {
    expect(resolveFail(adventure({ level: 2 }), board({ n: 2 }), 'limit')).toBe('retry');
  });

  it('una vida guardada rescata antes que pagar', () => {
    const run = adventure({ start: 50, revive: 1, score: 900 });
    expect(resolveFail(run, board({ n: 10 }), 'limit')).toBe('revive');
    expect(run.revive).toBe(0);
    expect(run.rescue.kind).toBe('revive');
  });

  it('sin revivir por defecto termina la partida; con Fénix y puntos ofrece renacer una vez', () => {
    expect(resolveFail(adventure({ start: 50, score: 900 }), board({ n: 10 }), 'limit')).toBe('gameover');
    const rich = adventure({ start: 50, score: 900, fate: ['fenix'] });
    expect(resolveFail(rich, board({ n: 10 }), undefined)).toBe('offer');
    expect(rich.pendingRevive).toBe('limit');
    expect(
      resolveFail(adventure({ start: 50, score: 900, fate: ['fenix'], revivesBought: 1 }), board({ n: 10 }), 'time'),
    ).toBe('gameover');
    expect(resolveFail(adventure({ start: 50, score: 0, fate: ['fenix'] }), board({ n: 10 }), 'time')).toBe('gameover');
  });

  it('renacer reinicia el tablero y devuelve los turnos comprados', () => {
    const G = board({ bought: 3, limit: 15, done: true });
    resetBoardForRevive(G);
    expect(G).toMatchObject({ pos: [0, 0], moves: 0, hist: [], done: false, limit: 12, bought: 0 });
  });
});

describe('rescates, movimientos y partidas guardadas', () => {
  it('aceptar un rescate reinicia el tablero y lo consume', () => {
    const run = adventure({ rescue: { kind: 'lia' } }),
      G = board({ done: true, bought: 1, limit: 13 });
    acceptRescue(run, G);
    expect(run.rescue).toBeUndefined();
    expect(G).toMatchObject({ pos: [0, 0], moves: 0, done: false, limit: 12 });
  });

  it('el rango de partida (S+, S, A, B, C) es el porcentaje del máximo de su dificultad', () => {
    const grade = (start, pct) => runRank({ start, score: Math.ceil((maxScoreFor(start) * pct) / 100) }).grade;
    for (const start of [1, 50, 75]) {
      const m = RANK_MINS[start];
      expect(grade(start, 100)).toBe('S+');
      expect(grade(start, m['S+'])).toBe('S+');
      expect(grade(start, m['S+'] - 1)).toBe('S');
      expect(grade(start, m.S)).toBe('S');
      expect(grade(start, m.S - 1)).toBe('A');
      expect(grade(start, m.A)).toBe('A');
      expect(grade(start, m.A - 1)).toBe('B');
      expect(grade(start, m.B)).toBe('B');
      expect(grade(start, m.B - 1)).toBe('C');
      expect(m.B).toBeLessThan(m.A);
    }
    // el mismo porcentaje cuesta más en Experto: sus tramos no son más altos que los de Normal
    for (const g of ['S', 'A', 'B']) expect(RANK_MINS[75][g]).toBeLessThanOrEqual(RANK_MINS[1][g]);
    expect(runRank({ start: 1, score: 0 })).toMatchObject({ pct: 0, grade: 'C' });
    expect(runRank({ start: 1, score: maxScoreFor(1) * 2 }).pct).toBe(100);
  });

  it('el récord guarda el mejor rango del camino al terminar la partida, no a mitad', () => {
    const paths = {},
      run = adventure({ score: Math.round(maxScoreFor(1) * 0.6), level: 21 });
    updateBest(paths, 'c1', run);
    expect(paths.c1.pct).toBeUndefined();
    updateBest(paths, 'c1', run, { final: true });
    expect(paths.c1.pct).toBeGreaterThanOrEqual(59.5);
    updateBest(paths, 'c1', adventure({ score: 1000, level: 3 }), { final: true });
    expect(paths.c1.pct).toBeGreaterThanOrEqual(59.5); // una partida peor no baja el mejor rango
  });

  it('el máximo guardado coincide con jugar perfecto su mejor combinación', () => {
    for (const start of [1, 50, 75]) {
      const { score, hero, cards } = MAX_SCORE[start];
      expect(perfectRunScore({ hero, start, cards })).toBe(score);
      expect(maxScoreFor(start)).toBe(score); // cada modificador se mide contra su propio máximo teórico
    }
    // Difícil y Experto dan bastante más puntaje alcanzable (≈1,8× y ≈3×)
    expect(MAX_SCORE[50].score / MAX_SCORE[1].score).toBeGreaterThan(1.6);
    expect(MAX_SCORE[75].score / MAX_SCORE[1].score).toBeGreaterThan(2.7);
  });

  it('los tres héroes pueden alcanzar un máximo parecido (±8 %) en cada modificador', () => {
    for (const start of [1, 50, 75]) {
      const scores = Object.values(MAX_SCORE[start].byHero).map((h) => h.score);
      expect(Math.max(...scores) / Math.min(...scores), `modificador ${start}`).toBeLessThan(1.08);
    }
  });

  it('el máximo cuenta la dificultad adaptativa: un jugador perfecto no puede pasar del 100 %', () => {
    // sin ella, una partida perfecta superaba el «máximo» (los tableros reales son 1-2 movimientos más largos)
    for (const start of [1, 50, 75]) {
      const { hero, cards } = MAX_SCORE[start];
      expect(perfectRunScore({ hero, start, cards, adaptive: false })).toBeLessThan(maxScoreFor(start));
    }
  });

  it('el máximo de cada héroe también coincide con jugar perfecto con él', () => {
    for (const start of [1, 50, 75])
      for (const [hero, { score, cards }] of Object.entries(MAX_SCORE[start].byHero))
        expect(perfectRunScore({ hero, start, cards }), `camino ${start}, ${hero}`).toBe(score);
  });

  it('un jugador perfecto puede llegar a S+ con cualquier héroe en cualquier modificador', () => {
    for (const start of [1, 50, 75])
      for (const [hero, { cards }] of Object.entries(MAX_SCORE[start].byHero)) {
        const score = perfectRunScore({ hero, start, cards });
        expect(runRank({ start, hero, score }).grade, `${start}, ${hero}`).toBe('S+');
      }
    expect(maxScoreFor(75, 'jean')).toBe(MAX_SCORE[75].byHero.jean.score);
    expect(maxScoreFor(1, 'van')).toBe(MAX_SCORE[1].byHero.van.score);
  });

  it('las ayudas y las cartas al azar no superan el máximo de la dificultad', () => {
    for (const hero of ['lia', 'jean', 'van'])
      expect(perfectRunScore({ hero, start: 50, cards: [] })).toBeLessThan(maxScoreFor(50, hero));
  });

  it('cuenta los perfectos y la mejor racha al ganar tableros', () => {
    const r = adventure({ score: 0, perfects: 0, bestStreak: 0, streak: 0 });
    applyAdventureWin(r, board({ moves: 6, opt: 6 }), { total: 500, eff: 1 });
    applyAdventureWin(r, board({ moves: 8, opt: 6 }), { total: 350, eff: 0.75 });
    expect(r.perfects).toBe(1);
    expect(r.bestStreak).toBe(1);
  });

  it('cada movimiento guarda la posición anterior para deshacer', () => {
    const G = board({ pos: [1, 2], hist: [], moves: 0 });
    applyMove(G, 1, 4);
    expect(G).toMatchObject({ pos: [1, 4], hist: [[1, 2]], moves: 1 });
  });

  it('usar ayuda queda marcado en el nivel', () => {
    const run = adventure();
    markHelped(run, 8);
    expect(run.helpAt).toBe(8);
  });

  it('una partida guardada antigua recibe los campos que le faltan y acota el nivel a 21', () => {
    expect(restoreRun({ level: 30, seed: 1, hero: 'van', score: 70 })).toMatchObject({
      level: 21,
      hero: 'van',
      score: 70,
      start: 1,
      mode: 'c',
      revive: 0,
      recBroken: false,
      fate: [],
      fatePicked: 6,
    });
  });
  it('una partida guardada con campos retirados (camino heroico, jefe, bonus, sellos) los descarta', () => {
    const run = restoreRun({
      level: 12,
      seed: 1,
      route: 'brave',
      routeZone: 1,
      bossSeen: 10,
      bossRetry: { level: 10, used: 1 },
      bonus: 1,
      pendingClear: { level: 12, routeChosen: false },
      board: { level: 12, timeLimit: 60, timeLeft: 30, seal: { tier: 1 } },
    });
    expect(run.route).toBeUndefined();
    expect(run.bossSeen).toBeUndefined();
    expect(run.bossRetry).toBeUndefined();
    expect(run.bonus).toBeUndefined();
    expect(run.pendingClear).toEqual({ level: 12 });
    expect(run.board).toEqual({ level: 12 });
    expect(run.fatePicked).toBe(3); // la carta del tramo 4 sigue pendiente
  });
});

describe('Llamarada de Lía en los puntos', () => {
  const lia = (extra = {}) => ({ hero: 'lia', mode: 'c', start: 1, relic: 'none', fate: [], hints: 0, ...extra });
  const G = { n: 6, opt: 10, limit: 20, bought: 0, pieces: [] };
  it('sin Llamarada no activa ember; con Llamarada suma LIA_FLAME.points × el puntaje base', () => {
    const plain = runGain(lia(), 10, 10, 0, G);
    const lit = runGain(lia({ flameLevel: 6 }), 10, 10, 0, G);
    expect(plain.ember).toBe(false);
    expect(lit.ember).toBe(true);
    expect(lit.flameBonus).toBe(Math.round(baseScore(10) * LIA_FLAME.points));
    expect(lit.total).toBe(plain.total + lit.flameBonus);
    // las cartas de puntos no multiplican el bono de la Llamarada
    const lucky = runGain(lia({ flameLevel: 6, fate: ['fortuna'] }), 10, 10, 0, G);
    expect(lucky.total - runGain(lia({ fate: ['fortuna'] }), 10, 10, 0, G).total).toBe(lit.flameBonus);
  });
  it('quemada la reserva la Brasa cuenta entera aunque se use todo el límite', () => {
    const lit = lia({ flameLevel: 6 });
    expect(liaIntact(lit, { ...G, limit: 17 }, 17)).toBe(true);
    expect(emberShare(lit, { ...G, limit: 17 }, 17)).toBe(1);
    expect(emberShare(lia(), G, 20)).toBe(0); // sin Llamarada, gastar la reserva entera apaga la Brasa
  });
  it('la Llamarada de un tablero no pasa al siguiente', () => {
    expect(liaIntact(lia({ flameLevel: 5 }), { ...G, limit: 17 }, 17)).toBe(false);
  });
});
