import { sfx } from '../audio/sound.js';
import { $ } from '../dom.js';
import { openModal } from './modal.js';
import { MECHANICS } from '../game/mechanics.js';
import { hasCurse } from '../engine/calibration.js';
import { S, heroOf, persist, store } from '../state.js';
import { icon } from './icons.js';

/**
 * Ayuda del jugador, sin ventanas que interrumpan: un botón «?» siempre a la vista abre la explicación completa
 * (cómo jugar, puntos y las piezas del nivel actual). La primera vez el botón late para que se vea, y la primera vez
 * que aparece una pieza especial se muestra, bajo el tablero, una nota breve con su dibujo que no bloquea el juego.
 * Además se dibuja la leyenda de piezas bajo el tablero mientras el nivel las tiene (tocarla abre la ayuda).
 */

/** Mecánicas presentes en el tablero actual. */
function mechanicsPresent(G) {
  const out = [];
  if ((G.walls || []).length) out.push('wall');
  if (G.pieces.some((p) => p.kind === 'gate')) out.push('gate');
  if (G.pieces.some((p) => p.kind === 'heavy')) out.push('heavy');
  if (G.pieces.some((p) => p.kind === 'ice')) out.push('ice');
  return out;
}

/** Leyenda oculta en el tablero: las explicaciones solo se ven al pulsar el botón «?». */
function renderLegend() {
  const el = $('legend');
  if (!el) return;
  el.innerHTML = '';
  el.hidden = true;
}

function tipFor(id) {
  if (MECHANICS[id]) {
    return {
      title: `${icon(MECHANICS[id].icon)} ${MECHANICS[id].name}`,
      text: MECHANICS[id].tip,
      demo: id,
    };
  }
  const h = heroOf();
  return {
    drag: {
      tag: 'PRIMEROS PASOS',
      title: '¡Saca la llave roja!',
      text: 'Desliza los bloques para abrirle camino a la llave roja 🔑 hasta la salida ➜. <b>Arrastra el bloque que brilla.</b>',
      demo: 'drag',
    },
    score: {
      tag: 'PUNTOS',
      title: 'Cada movimiento cuenta',
      text: '<b>Mínimo</b> es la mejor solución: si la igualas, ¡<b>PERFECTO</b>! y más puntos. Si agotas los turnos del <b>Límite</b> (el doble del mínimo) sin sacar la llave, ya no puedes mover más y la aventura termina.',
      demo: 'score',
      glow: '#meter',
    },
    seal: {
      tag: 'OBJETIVO OPCIONAL',
      title: `${icon('seal1')}${icon('seal2')}${icon('seal3')} Sellos de bronce, plata y oro`,
      text: 'Lleva la <b>pieza de borde discontinuo</b> hasta el sello del suelo con el <b>mismo borde</b> para ganar puntos. Cuanto más rodeo cuesta, mejor premio: el de <b>bronce</b> es pequeño, el de <b>plata</b> medio y el de <b>oro</b> el gran premio. Puedes salir sin recogerlo.',
      demo: 'seal',
      glow: '#sealStatus',
    },
    fate: {
      tag: 'CARTAS DEL DESTINO',
      title: 'Tu destino se acumula',
      text: 'Al cerrar cada ciudad eliges <b>1 carta entre 2 o 3</b> (según tu héroe). Sus efectos se <b>suman</b> hasta el final de la partida y las que no eliges no vuelven. Toca el botón de cartas, arriba, para ver las que tienes activas y lo que suman.',
      demo: 'fate',
      glow: '#bFate',
    },
    hero: {
      tag: 'TU HÉROE',
      title: `${icon(h.icon)} ${h.name}: ${h.power}`,
      text: `${h.detail} <b>${h.short}.</b>`,
      demo: 'hero',
    },
    hero_power_jean: {
      tag: 'PODER ACTIVO',
      title: `${icon(h.icon)} ${h.name}: ${h.power}`,
      text: 'Pulsa el botón <b>Poder</b> (abajo) para retroceder varios movimientos de golpe y recuperar esos turnos sin gastar pistas. Puedes usarlo <b>una vez por tablero</b> cuando ya hayas movido.',
      demo: 'hero',
      glow: '#bPower',
    },
    hero_power_van: {
      tag: 'PODER ACTIVO',
      title: `${icon(h.icon)} ${h.name}: ${h.power}`,
      text: 'Pulsa el botón <b>Poder</b> (abajo) para que Juth ejecute automáticamente varios pasos óptimos hacia la salida (si faltan 3 o más). Puedes usarlo <b>una vez por tablero</b>.',
      demo: 'hero',
      glow: '#bPower',
    },
  }[id];
}

/**
 * Entradas de la ayuda según el nivel: el 1 solo explica arrastrar, el 2 solo el límite de turnos y de ahí en
 * adelante solo las piezas que tiene este tablero (rocas, hielo…). Sin nada que explicar, la lista queda vacía.
 */
function helpIds() {
  const G = S.G;
  if (!G) return [];
  if (G.n === 1) return ['drag'];
  if (G.n === 2) return ['score'];
  const ids = [];
  if (G.seal) ids.push('seal');
  ids.push(...mechanicsPresent(G));
  if (hasCurse(G.n)) ids.push('curse');
  return ids;
}

/** El botón «?» se desactiva cuando este tablero no tiene nada que explicar. */
function syncHelpButton() {
  const none = !helpIds().length;
  const btn = $('bHelp');
  btn.disabled = none;
  btn.classList.toggle('help-off', none);
  if (none) btn.classList.remove('help-new', 'help-flash');
}

const entryHtml = (id) => {
  const t = tipFor(id);
  return `<section class="help-item"><h3>${t.title}</h3><p>${t.text}</p></section>`;
};

let closeHelp = null;
/** Abre la ayuda («?»): una sola ventana, con todo lo que hace falta saber para este tablero. */
export function openHelp() {
  if (closeHelp || !helpIds().length) return;
  $('helpList').innerHTML = helpIds().map(entryHtml).join('');
  $('helpList').scrollTop = 0;
  markSeen('help');
  $('bHelp').classList.remove('help-new');
  closeHelp = openModal($('help'), {
    focus: $('helpOk'),
    trap: 'cycle',
    onClose: () => {
      closeHelp = null;
    },
  });
  $('helpOk').onclick = () => closeHelp?.();
  sfx.hint();
}

function markSeen(id) {
  store.tips = store.tips || {};
  if (store.tips[id]) return;
  store.tips[id] = true;
  persist();
}

/** Se llama al empezar cada nivel: sin tutoriales ni ejemplos en pantalla; solo habilita el botón «?». */
export function startCoach() {
  const G = S.G;
  const run = S.run;
  renderLegend();
  syncHelpButton();
  if (!G || !run || G.done || run.mode === 'p') return;
  store.tips = store.tips || {};
  const first = !store.tips.help && !$('bHelp').disabled;
  $('bHelp').classList.toggle('help-new', first);
}

/** Sin notas flotantes que descartar al mover. */
export function coachOnMove() {
  const G = S.G;
  if (!G || G.done || S.run?.mode === 'p' || !G.moves) return;
  markSeen('drag');
}

$('bHelp').addEventListener('click', openHelp);
$('legend').addEventListener('click', (e) => {
  if (e.target.closest('.chip')) openHelp();
});
