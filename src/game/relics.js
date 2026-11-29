/**
 * Bendiciones de héroe (antes «reliquias»): cada héroe lleva la suya de serie durante toda la aventura.
 *   · Lía → Medallón solar: +15 % de puntos en tableros Perfectos.
 *   · Jean → Reloj de arena: +2 turnos en cada tablero (se suman fuera del tope de las cartas).
 *   · Juth → Farol de pistas: +3 pistas al empezar y +10 % de puntos en tableros resueltos sin pedir pista.
 * Los ids (`sun`, `purse`, `lantern`) son los de las partidas y enlaces ya guardados: no se renombran.
 */
export const RELICS = [
  {
    id: 'sun',
    hero: 'lia',
    name: 'Medallón solar',
    label: '+15 % de puntos en tableros Perfectos',
    perfectPoints: 0.15,
  },
  {
    id: 'purse',
    hero: 'jean',
    name: 'Reloj de arena',
    label: '+2 turnos en cada tablero',
    turns: 2,
  },
  {
    id: 'lantern',
    hero: 'van',
    name: 'Farol de pistas',
    label: '+3 pistas al empezar y +10 % de puntos en tableros sin pista',
    hints: 3,
    cleanPoints: 0.1,
  },
];

/** Bendición de un héroe (undefined si no lleva ninguna: Desafío diario, sin héroe). */
export const giftOf = (hero) => RELICS.find((relic) => relic.hero === hero);

/** Bendición que cuenta en la partida `run`: la de su héroe (o la de una partida antigua; `relic: 'none'` = ninguna). */
export const relicFor = (run) =>
  run && !run.daily && run.mode !== 'p' && run.relic !== 'none'
    ? (RELICS.find((relic) => relic.id === run.relic) ?? giftOf(run.hero))
    : undefined;

/**
 * Puntos del tablero con la bendición del héroe.
 * Acepta tanto `relicPoints(run, points, hinted)` como `relicPoints(run, points, { hinted, perfect })`.
 */
export const relicPoints = (run, points, opts = false) => {
  const relic = relicFor(run);
  const hinted = typeof opts === 'object' && opts !== null ? !!opts.hinted : !!opts;
  const perfect = typeof opts === 'object' && opts !== null ? !!opts.perfect : false;
  const share =
    (relic?.points ?? 0) + (perfect ? (relic?.perfectPoints ?? 0) : 0) + (hinted ? 0 : (relic?.cleanPoints ?? 0));
  return points + Math.round(points * share);
};

export const relicTurns = (run) => relicFor(run)?.turns ?? 0;
