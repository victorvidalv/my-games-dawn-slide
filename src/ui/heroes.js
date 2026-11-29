import { Music, setTensionFx } from '../audio/music.js';
import { $ } from '../dom.js';
import { saveRun } from '../game/session.js';
import { HEROES, canHint, flameBlocksHints } from '../game/heroes.js';
import { reviveCost, reviveShare } from '../game/shop.js';
import { PATHS, S, haltBoard, heroOf, pathOf, pathUnlocked, persist, setBusy, store } from '../state.js';
import { pathMinRange, pathScoreMult } from '../engine/difficulty.js';
import { acceptRescue } from '../game/run-logic.js';
import { boardEl, layout, updateHud } from './board.js';
import { powerState } from '../game/powers.js';
import { outfitImg } from './story.js';
import { mountOutfitFx } from './outfit-fx.js';
import { icon } from './icons.js';
import { playReviveEffect } from './turns.js';
import { giftOf } from '../game/relics.js';
import { fateBlocks } from '../game/fate.js';
import { fmtNum } from './dom-utils.js';
import { openModal } from './modal.js';
const HERO_POWER_TAG = { lia: 'Llamarada', jean: 'Rebobinar', van: 'Ver destino' };
const ACTIVE_POWER_GUIDE = {
  lia: {
    title: 'Poder activo · Llamarada',
    text: 'Usa el botón Poder antes de entrar en tu reserva para quemarla: ese tablero da más puntos, pero sin turnos de reserva (1 vez por tablero).',
  },
  jean: {
    title: 'Poder activo · Rebobinar',
    text: 'Usa el botón Poder durante la partida para retroceder varios movimientos de golpe y recuperar esos turnos (1 vez por tablero).',
  },
  van: {
    title: 'Poder activo · Trazar destino',
    text: 'Usa el botón Poder durante la partida para ejecutar varios pasos óptimos hacia la salida si faltan 3 o más (1 vez por tablero).',
  },
};
export function syncHero(id = S.run?.hero) {
  const h = heroOf(id);
  document.documentElement.style.setProperty('--hero-color', h.color);
}
export function chooseHero(start = 1, mode = 'c') {
  return new Promise((resolve) => {
    const modal = $('heroSelect'),
      cards = $('heroCards'),
      mods = $('heroMods');
    let selected = heroOf(store.heroChoice || S.run?.hero).id;
    let chosenStart = pathUnlocked(store, start) ? start : 1;
    let detailsOpen = false;
    const render = () => {
      const h = heroOf(selected);
      const p = pathOf(chosenStart);
      $('heroPath').textContent = `${p.n.toUpperCase()} · AVENTURA`;
      modal.style.setProperty('--chosen', h.color);
      document.body.style.setProperty('--chosen', h.color); // tiñe el fondo animado compartido (54-world.css)
      cards.innerHTML = HEROES.map((v) => {
        const powerTag = HERO_POWER_TAG[v.id] || v.power;
        return `<button class="hero-choice ${v.id === selected ? 'selected' : ''}" role="radio" aria-checked="${v.id === selected}" tabindex="${v.id === selected ? 0 : -1}" data-hero="${v.id}" style="--accent:${v.color}" aria-label="${v.name}: ${powerTag}"><img src="${v.id === selected ? outfitImg(v.id, 'act') : outfitImg(v.id, 'sel')}" alt="${v.name}, ${v.role}" width="640" height="853"><span class="hero-choice-name"><b>${v.name}</b><small class="hero-choice-power">${powerTag}</small></span></button>`;
      }).join('');
      // Traje épico o legendario puesto: su escena de poder detrás del retrato
      cards.querySelectorAll('.hero-choice').forEach((b) => mountOutfitFx(b.querySelector('img'), b.dataset.hero));
      $('heroConfirm').textContent = 'Comenzar';
      const gift = giftOf(selected);
      const kit = $('heroKit');
      if (kit) {
        kit.classList.toggle('is-open', detailsOpen);
        kit.innerHTML =
          `<button type="button" class="hero-kit-toggle" id="heroKitToggle" aria-expanded="${detailsOpen}">${detailsOpen ? 'Ocultar detalles ▴' : 'Ver detalles ▾'}</button>` +
          `<ul class="hero-kit-details"${detailsOpen ? '' : ' hidden'}>` +
          `<li class="is-power"><b><i aria-hidden="true">⚡ </i><span>Poder · ${h.power}</span></b><span>${h.powerDesc || ACTIVE_POWER_GUIDE[selected].text}</span></li>` +
          `<li class="is-blessing"><b><i aria-hidden="true">✨ </i><span>Bendición · ${gift.name}</span></b><span>${gift.label}</span></li>` +
          `<li class="is-pact"><b><i aria-hidden="true">🩸 </i><span>Pacto · ${h.pact.name}</span></b><span>${h.pact.label}</span></li>` +
          `</ul>`;
        const toggle = $('heroKitToggle');
        if (toggle)
          toggle.onclick = () => {
            detailsOpen = !detailsOpen;
            render();
            $('heroKitToggle')?.focus();
          };
      }
      if (mods) {
        const showMods = pathUnlocked(store, 50);
        mods.hidden = !showMods;
        // minimalista: solo las dificultades ya desbloqueadas, en una línea de texto; la elegida, subrayada con su color
        mods.innerHTML = showMods
          ? PATHS.filter((m) => pathUnlocked(store, m.s))
              .map((m) => {
                const on = m.s === chosenStart;
                const [minLo, minHi] = pathMinRange(m.s);
                const mult = pathScoreMult(m.s);
                const multTxt = mult === 1 ? '' : `×${String(mult).replace('.', ',')}`;
                return (
                  `<button type="button" class="hero-mod${on ? ' selected' : ''}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-start="${m.s}" style="--mc:${m.c}" title="${m.n}: ${minLo}–${minHi} mov.${multTxt ? ` · ${multTxt} pts` : ''}">` +
                  `${m.n}${multTxt ? `<small>${multTxt}</small>` : ''}</button>`
                );
              })
              .join('')
          : '';
        mods.querySelectorAll('button').forEach((b) => {
          b.onclick = () => {
            const s = Number(b.dataset.start);
            if (!pathUnlocked(store, s)) return;
            chosenStart = s;
            render();
            mods.querySelector(`[data-start="${chosenStart}"]`)?.focus();
          };
        });
      }

      cards.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            selected = b.dataset.hero;
            render();
            cards.querySelector(`[data-hero="${selected}"]`).focus();
          }),
      );
    };
    const keyboard = (e) => {
      if (
        ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key) &&
        cards.contains(document.activeElement)
      ) {
        e.preventDefault();
        const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        selected = HEROES[(HEROES.findIndex((h) => h.id === selected) + delta + 3) % 3].id;
        render();
        cards.querySelector(`[data-hero="${selected}"]`).focus();
        return true;
      }
      if (mods && ['ArrowRight', 'ArrowLeft'].includes(e.key) && mods.contains(document.activeElement)) {
        e.preventDefault();
        const unlocked = PATHS.filter((m) => pathUnlocked(store, m.s)).map((m) => m.s);
        if (unlocked.length > 1) {
          const delta = e.key === 'ArrowRight' ? 1 : -1;
          chosenStart = unlocked[(unlocked.indexOf(chosenStart) + delta + unlocked.length) % unlocked.length];
          render();
          mods.querySelector(`[data-start="${chosenStart}"]`)?.focus();
        }
        return true;
      }
    };
    let close;
    $('heroCancel').onclick = () => close(null);
    $('heroConfirm').onclick = () => {
      store.heroChoice = selected;
      store.pathChoice = chosenStart;
      persist();
      close({ hero: selected, start: chosenStart });
    };
    render();
    close = openModal(modal, {
      trap: true,
      onKey: keyboard,
      onEscape: (c) => c(null),
      onClose: resolve,
      focus: cards.querySelector('[aria-checked=true]'),
    });
    Music.scene('heroes');
  });
}
/** Ícono del botón de poder de cada héroe. */
const POWER_ICON = { lia: 'flame', jean: 'rewind', van: 'stars' };
export function updateHeroHud() {
  if (!S.run || !S.G) return;
  const h = heroOf(),
    prac = S.run.mode === 'p';
  const status = powerState(S.run, S.G);
  const hintsBlocked = fateBlocks(S.run, 'hints') || flameBlocksHints(S.run, S.G.n);
  $('hintN').textContent = prac ? '∞' : hintsBlocked ? '✕' : S.run.hints;
  $('bHint').setAttribute(
    'aria-label',
    flameBlocksHints(S.run, S.G.n)
      ? 'Pistas bloqueadas por Llamarada.'
      : fateBlocks(S.run, 'hints')
        ? 'Pistas bloqueadas por tu pacto Temerario.'
        : `Pista. ${S.run.hints} en reserva.`,
  );
  $('bHint').disabled = S.busy || !canHint(S.run, S.run.mode, S.G.n);
  $('bUndo').hidden = true;
  const button = $('bPower');
  button.hidden = false;
  button.disabled = S.busy || !status.ok;
  button.dataset.hero = h.id;
  // solo ícono (distinto para cada héroe); el nombre y el estado van en el texto accesible y en el tooltip
  $('powerIcon').innerHTML = icon(POWER_ICON[h.id] || 'stars');
  $('powerName').textContent = h.power;
  $('powerNote').textContent = status.reason;
  button.classList.toggle('is-ready', !button.disabled);
  button.title = status.reason;
  button.setAttribute('aria-label', `${h.power}. ${status.reason}`);
}
/** Repite el tablero desde cero después de una derrota. */
export function showRescue(kind = S.run?.rescue?.kind || 'lia') {
  const revive = kind === 'revive',
    daily = kind === 'daily',
    learn = kind === 'learn' || daily,
    h = heroOf();
  haltBoard();
  boardEl.classList.add('board-lock');
  setTensionFx(0, false);
  Music.duck(0.3);
  $('rescueHero').src = outfitImg(revive || learn ? h.id : 'lia', learn ? 'adv' : 'act');
  $('rescueHero').hidden = daily;
  $('rescueHero').alt = learn ? h.name : revive ? `${h.name} te da otra oportunidad` : 'Lía protege la aventura';
  $('rescueIcon').innerHTML = icon(learn ? 'undo' : revive ? 'flame' : 'heart');
  $('rescueTag').textContent = daily
    ? 'DESAFÍO · SIN PENALIZACIÓN'
    : learn
      ? 'PRIMEROS PASOS · SIN PENALIZACIÓN'
      : revive
        ? 'REVIVIR · COMPRADO CON TUS PUNTOS'
        : 'PODER DE LÍA · UNA VEZ POR PARTIDA';
  $('rescueTitle').textContent = learn
    ? 'Te quedaste sin movimientos'
    : revive
      ? '¡Otra oportunidad!'
      : 'La aventura sigue';
  $('rescueText').textContent = daily
    ? 'Puedes repetir este tablero. Se conservan los que ya resolviste.'
    : learn
      ? 'En los primeros niveles puedes repetir el tablero sin gastar puntos ni pistas. Fíjate en el límite antes de mover.'
      : revive
        ? `Pagaste por revivir. Repites este mismo tablero desde cero y conservas tus puntos y tus pistas.${S.run.revive > 0 ? ` Te queda ${S.run.revive} revivir guardado.` : ''}`
        : 'Lía te da una segunda oportunidad. Repites este mismo tablero desde cero y conservas tus puntos y tus pistas.';
  $('rescueContinue').textContent = learn ? 'Repetir tablero' : revive ? 'Revivir' : 'Activar poder';
  $('rescue').classList.add('show');
  $('rescueContinue').focus();
  $('rescueContinue').onclick = () => {
    if (!S.run?.rescue) return;
    acceptRescue(S.run, S.G);
    saveRun();
    $('rescue').classList.remove('show');
    boardEl.classList.remove('board-lock');
    setBusy(false);
    $('bUndo').disabled = true;
    layout();
    updateHud();
    Music.duck(1);
    playReviveEffect(learn ? '¡OTRA VEZ!' : revive ? '¡RENACER!' : '¡PODER DE LÍA!', !revive);
    $('msg').textContent = learn
      ? 'El tablero empieza de nuevo. Piensa cada movimiento.'
      : revive
        ? 'Revivir usado. ¡Este tablero empieza de nuevo!'
        : 'Poder de Lía activado. ¡Este tablero empieza de nuevo!';
  };
}

/** Oferta de la Guardiana del Amanecer tras perder. */
export function showReviveOffer() {
  const modal = $('reviveOffer'),
    accept = $('reviveAccept'),
    end = $('reviveEnd'),
    now = S.run?.score || 0,
    cost = reviveCost(now, S.run),
    pct = Math.round(reviveShare(S.run) * 100),
    after = Math.max(0, now - cost);
  // Sus ilustraciones solo se descargan la primera vez que aparece (no al abrir el juego)
  modal.querySelectorAll('img[data-src]').forEach((img) => {
    img.src = img.dataset.src;
    img.removeAttribute('data-src');
  });
  haltBoard();
  boardEl.classList.add('board-lock');
  setTensionFx(0, false);
  Music.duck(0.3);
  modal.querySelector('.revive-rule').textContent = `Repite el tablero desde cero a cambio del ${pct} % de tus puntos.`;
  $('reviveCost').previousElementSibling.textContent = `PIERDES (−${pct} %)`;
  $('reviveNow').textContent = fmtNum(now);
  $('reviveCost').textContent = `−${fmtNum(cost)}`;
  $('reviveAfter').textContent = fmtNum(after);
  return new Promise((resolve) => {
    const pick = openModal(modal, { trap: 'cycle', onEscape: (c) => c(false), onClose: resolve, focus: accept });
    accept.onclick = () => pick(true);
    end.onclick = () => pick(false);
  });
}
