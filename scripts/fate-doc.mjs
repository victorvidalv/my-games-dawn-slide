/**
 * Escribe docs/cartas-de-efecto.md con las 60 cartas (efecto en los tramos 1 y 6) y su impacto medido.
 *   node scripts/fate-tiers.mjs 100 /tmp/impacto.json && node scripts/fate-doc.mjs /tmp/impacto.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  BET_SCALE,
  FATE_CARDS,
  FATE_POINTS_RANGE,
  FATE_TURNS_RANGE,
  LATE_FROM,
  TRAMO_SCALE,
  VOWS,
  fateText,
} from '../src/game/fate.js';

const data = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : null;
const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(0)} %`;
const KIND = { blessing: 'Bendiciones', pact: 'Pactos', challenge: 'Desafíos' };
const TAGLINE = {
  blessing: 'lo seguro: un beneficio sin costo',
  pact: 'ganas algo y pagas algo, siempre',
  challenge: 'la apuesta: una meta en los próximos tableros; ganas o pierdes un % de tus puntos',
};
const fmt = (k) => String(k).replace('.', ',');

let md = `# Cartas del destino

Al cerrar cada tramo (niveles 3, 6, 9, 12, 15 y 18) se elige **1 carta de 3**. Hay **60 cartas** en tres categorías:

| Categoría | Cuántas | Cómo se siente |
| --- | --- | --- |
${Object.entries(KIND)
  .map(([k, name]) => `| **${name}** | ${FATE_CARDS.filter((c) => c.kind === k).length} | ${TAGLINE[k]} |`)
  .join('\n')}

- **Cada trío trae una de cada categoría**: 1 Bendición, 1 Pacto y 1 Desafío, en ese orden. La Bendición y el Pacto son
  de familias distintas (uno de puntaje, otro de margen: turnos, pistas, revivir…), así nunca hay dos opciones parecidas.
- Al empezar se **baraja el mazo** con la semilla de la partida (\`run.fateDeck\`). Pasan 18 de las 60 por partida, sin
  repetirse: cada carta sale en ~30 % de las partidas. En los tramos 1–2 siempre hay una carta «base» y las de cierre no
  salen antes de su tramo (${Object.entries(LATE_FROM)
    .map(([id, t]) => `${FATE_CARDS.find((c) => c.id === id).name} desde el ${t}`)
    .join(', ')}).
- Una vez por partida se pueden cambiar las 3 cartas ofrecidas (sale un trío nuevo de la reserva, con las mismas reglas).
- Las cartas nuevas van **siempre al final** de \`FATE_CARDS\`: el código de guardado (QR) guarda la posición de cada una.

## La misma carta vale más si aparece tarde

- **Bendiciones y Pactos**: sus ganancias se multiplican según el tramo en que se eligen: ${TRAMO_SCALE.slice(1)
  .map(fmt)
  .map((k) => `×${k}`)
  .join(' · ')}. Los costos no cambian. Una carta del tramo 6 solo actúa en 3 tableros, así que por tablero es mucho más
  fuerte; el impulso total queda algo por debajo del de una temprana (las primeras definen el estilo de la partida).
- **Desafíos**: la apuesta es un % de tus puntos actuales, que al principio son pocos; por eso se apuesta más al principio y
  menos al final: ${BET_SCALE.slice(1)
    .map(fmt)
    .map((k) => `×${k}`)
    .join(' · ')} (redondeado al 5 %). La carta muestra siempre el número real de su tramo.
- La suma de % de puntos de las cartas queda entre **${pct(FATE_POINTS_RANGE[0])} y ${pct(FATE_POINTS_RANGE[1])}**; los
  turnos, entre **−${-FATE_TURNS_RANGE[0]} y +${FATE_TURNS_RANGE[1]} por tablero**.
- El máximo teórico (medidor de fin de partida y rango) es la mejor partida **sin apuestas**: ganar Desafíos permite llegar a
  él o pasarlo.
`;
if (data)
  md += `
Impacto medido con \`node scripts/fate-tiers.mjs\` (${data.runs} partidas por celda): cuánto sube el puntaje medio de la partida
tomando **solo esa carta** en el tramo 1 o en el 6, frente a ninguna (media de héroes, modificadores y habilidades 0,6 / 0,8 / 0,92).
En los Desafíos se indica además por habilidad (0,6 / 0,8 / 0,92): una buena apuesta premia al que juega bien.
`;
for (const [kind, name] of Object.entries(KIND)) {
  const cards = FATE_CARDS.filter((c) => c.kind === kind);
  md += `\n## ${name} (${cards.length})\n\n`;
  md +=
    kind === 'challenge'
      ? '| Carta | Meta y premio (tramo 1 → 6) | Si falla | Impacto T1 / T6 (por habilidad en T4) |\n| --- | --- | --- | --- |\n'
      : '| Carta | Efecto en el tramo 1 | En el tramo 6 | Costo | Impacto T1 / T6 |\n| --- | --- | --- | --- | --- |\n';
  for (const c of cards) {
    const t1 = fateText(c, 1),
      t6 = fateText(c, 6);
    const imp = data?.impact?.[c.id];
    const impTxt = imp ? `${pct(imp[1])} / ${pct(imp[6])}` : '';
    if (kind === 'challenge') {
      const skill = data?.bySkill?.[c.id]?.[4];
      const bet = VOWS[c.fx.vow];
      md += `| ${c.name} | ${t1.gain} → ${t6.gain.match(/\+\d+ %/)?.[0] || ''} | ${bet.lose === 'end' ? 'la partida termina' : t1.cost} | ${impTxt}${skill ? ` (${skill.map(pct).join(' / ')})` : ''} |\n`;
    } else md += `| ${c.name} | ${t1.gain} | ${t6.gain === t1.gain ? '=' : t6.gain} | ${c.cost || '—'} | ${impTxt} |\n`;
  }
}
writeFileSync(new URL('../docs/cartas-de-efecto.md', import.meta.url), md);
console.log('docs/cartas-de-efecto.md');
