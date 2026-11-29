import { describe, it, expect } from 'vitest';
import { moveLimit } from '../src/engine/difficulty.js';
import {
  HEROES,
  heroLimit,
  heroPactTurns,
  heroPactHints,
  heroPact,
  clearRewards,
  spendHint,
  canHint,
} from '../src/game/heroes.js';

const newRun = (extra = {}) => ({
  hints: 3,
  lifeUsed: false,
  undoUsedAt: 0,
  undoUsedLevel: 0,
  undoUsedCount: 0,
  vanAwardedAt: 0,
  ...extra,
});

describe('héroes', () => {
  it('hay tres héroes con poder, bendición y pacto descritos', () => {
    expect(HEROES.map((h) => h.id)).toEqual(['lia', 'jean', 'van']);
    for (const h of HEROES) {
      expect(h.power && h.short && h.detail).toBeTruthy();
      expect(h.blessing?.name && h.blessing?.label).toBeTruthy();
      expect(h.pact?.name && h.pact?.label).toBeTruthy();
    }
  });
});

describe('pactos de turnos y pistas de héroes', () => {
  it('Lía tiene −1 pista; Juth tiene −1 turno; Jean no pierde turnos ni pistas', () => {
    expect(heroPactTurns('lia')).toBe(0);
    expect(heroPactHints('lia')).toBe(-1);
    expect(heroPactTurns('jean')).toBe(0);
    expect(heroPactHints('jean')).toBe(0);
    expect(heroPactTurns('van')).toBe(-1);
    expect(heroPactHints('van')).toBe(0);
  });
  it('los pactos de puntos castigan la ayuda usada: Jean al rebobinar, Juth al pedir pista', () => {
    expect(heroPact('jean')).toMatchObject({ points: 0, poweredPoints: -0.25 });
    expect(heroPact('van')).toMatchObject({ points: 0, hintedPoints: -0.1 });
    expect(heroPact('lia')).toMatchObject({ points: 0, hintedPoints: 0, poweredPoints: 0 });
  });
  it('heroLimit aplica el pacto de turnos y nunca baja de mínimo + 1', () => {
    for (const opt of [2, 7, 20, 37])
      for (const start of [1, 50, 75]) {
        expect(heroLimit('jean', opt, start)).toBe(moveLimit(opt, start));
        expect(heroLimit('lia', opt, start)).toBe(moveLimit(opt, start));
        expect(heroLimit('van', opt, start)).toBe(Math.max(opt + 1, moveLimit(opt, start) - 1));
      }
  });
  it('las cartas del destino suman o restan turnos, pero el límite nunca baja de mínimo + 1', () => {
    expect(heroLimit('jean', 10, 1, 1, { fate: 3 })).toBe(moveLimit(10) + 3);
    expect(heroLimit('jean', 10, 1, 1, { fate: -2 })).toBe(moveLimit(10) - 2);
    expect(heroLimit('jean', 2, 75, 100, { fate: -2 })).toBe(3);
  });
});

describe('pistas · recompensas de nivel y reserva', () => {
  it('se gana +1 pista cada 4 niveles en Normal (y nada más)', () => {
    const run = newRun({ hints: 0 });
    expect(clearRewards(run, 4)).toBe(1);
    expect(clearRewards(run, 5)).toBe(0);
    expect(clearRewards(run, 8)).toBe(1);
    expect(run.hints).toBe(2);
  });
  it('las pistas normales de Juth gastan la reserva: su poder tiene una carga independiente', () => {
    const run = newRun({ hints: 2 });
    expect(spendHint({ run, mode: 'c', level: 7 })).toEqual({ ok: true, free: false });
    expect(run.hints).toBe(1);
    expect(run.powerUsedLevel).toBeUndefined();
    spendHint({ run, mode: 'c', level: 7 });
    expect(canHint(run, 'c', 7)).toBe(false);
    expect(canHint(run, 'c', 8)).toBe(false);
  });
  it('Llamarada de Lía bloquea las pistas en ese tablero', () => {
    const run = newRun({ hero: 'lia', hints: 3, level: 5, flameLevel: 5 });
    expect(canHint(run, 'c', 5)).toBe(false);
    expect(spendHint({ run, mode: 'c', level: 5 })).toEqual({ ok: false, free: false });
    expect(run.hints).toBe(3);
    expect(canHint(run, 'c', 6)).toBe(true);
  });
  it('sin reserva ni pista gratis no se puede pedir una pista', () => {
    const run = newRun({ hints: 0 });
    expect(canHint(run, 'c', 3)).toBe(false);
    expect(spendHint({ run, mode: 'c', level: 3 })).toEqual({ ok: false, free: false });
    expect(run.hints).toBe(0);
  });
  it('en Práctica las pistas son gratis y no gastan nada', () => {
    const run = newRun({ hints: 0 });
    expect(canHint(run, 'p', 3)).toBe(true);
    expect(spendHint({ run, mode: 'p', level: 3 }).ok).toBe(true);
    expect(run.hints).toBe(0);
  });
});
