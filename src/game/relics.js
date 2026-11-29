/**
 * Dones de héroe (antes «reliquias», que se elegían aparte): cada héroe lleva el suyo de serie durante toda la aventura.
 *   · Lía → Medallón solar: puntaje (+ % de puntos en cada tablero).
 *   · Jean → Reloj de arena: margen (+ turnos en cada tablero; se suman fuera del tope de las cartas).
 *   · Juth → Farol de pistas: precisión (+ pistas al empezar, que brillan en los caminos difíciles, donde escasean, y + % de puntos
 *     en cada tablero resuelto sin pedir pista, que es lo que le da valor en Normal, donde las pistas sobran).
 * Los ids (`sun`, `purse`, `lantern`) son los de las partidas y enlaces ya guardados: no se renombran. Una partida guardada con otra
 * reliquia (`run.relic`) la conserva hasta terminar; las nuevas no guardan nada y el don sale del héroe.
 * Calibrados con `node scripts/analyze-balance.mjs`.
 */
export const RELICS = [
  { id: 'sun', hero: 'lia', name: 'Medallón solar', label: '+15 % de puntos', points: 0.15 },
  { id: 'purse', hero: 'jean', name: 'Reloj de arena', label: '+1 turno en cada tablero', turns: 1 },
  {
    id: 'lantern',
    hero: 'van',
    name: 'Farol de pistas',
    label: '+4 pistas al empezar y +5 % de puntos en tableros sin pista',
    hints: 4,
    cleanPoints: 0.05,
  },
];

/** Don de un héroe (undefined si no lleva ninguno: Desafío diario, sin héroe). */
export const giftOf = (hero) => RELICS.find((relic) => relic.hero === hero);

/** Don que cuenta en la partida `run`: el de su héroe (o el de una partida antigua; `relic: 'none'` = ninguno, para pruebas y simulaciones). */
export const relicFor = (run) =>
  run && !run.daily && run.mode !== 'p' && run.relic !== 'none'
    ? (RELICS.find((relic) => relic.id === run.relic) ?? giftOf(run.hero))
    : undefined;

/** Puntos del tablero con el don: `hinted` = se pidió una pista en el tablero (el Farol solo premia los que no). */
export const relicPoints = (run, points, hinted = false) => {
  const relic = relicFor(run);
  return points + Math.round(points * ((relic?.points ?? 0) + (hinted ? 0 : (relic?.cleanPoints ?? 0))));
};

export const relicTurns = (run) => relicFor(run)?.turns ?? 0;
