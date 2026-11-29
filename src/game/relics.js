/**
 * Bendiciones de héroe (antes «reliquias»): cada héroe lleva la suya de serie durante toda la aventura.
 *   · Lía → Medallón solar: +5 turnos en cada tablero (la Llamarada los apuesta) y cada movimiento de más resta la mitad de
 *     puntos (`soften`; no cambia los Perfectos ni el máximo teórico).
 *   · Jean → Reloj de arena: +1 turno en cada tablero (se suma fuera del tope de las cartas).
 *   · Juth → Farol de pistas: +3 pistas al empezar.
 * Los ids (`sun`, `purse`, `lantern`) son los de las partidas y enlaces ya guardados: no se renombran.
 */
export const RELICS = [
  {
    id: 'sun',
    hero: 'lia',
    name: 'Medallón solar',
    label: '+5 turnos en cada tablero y los errores restan la mitad de puntos',
    turns: 5,
    soften: 0.5,
  },
  {
    id: 'purse',
    hero: 'jean',
    name: 'Reloj de arena',
    label: '+1 turno extra en cada tablero',
    turns: 1,
  },
  {
    id: 'lantern',
    hero: 'van',
    name: 'Farol de pistas',
    label: '+3 pistas iniciales',
    hints: 3,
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
