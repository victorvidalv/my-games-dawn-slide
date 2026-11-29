# Plan de Rediseño: Aventura Directa, Modificadores de Dificultad, Lía Pura y Kit de Héroes (Poder / Bendición / Pacto)

> **Estado:** Propuesta de diseño y plan técnico para revisión antes de implementar.  
> **Base actual:** commit `70bb0a0` (*Reliquias unidas a los héroes y Llamarada de Lía*).  
> **Diagrama interactivo:** disponible en la pestaña **Diagramas** (`docs/plan-rework-aventura-heroes.flow.json`).

---

## 1. Resumen de objetivos

1. **Aventura directo a Selección de Héroes:** eliminar la pantalla intermedia de caminos (`panelAdv`). Al pulsar **Aventura** en el menú principal se abre directamente la pantalla de selección de héroe (`#heroSelect`).
2. **Difícil y Experto como Modificadores desbloqueables:** se integran dentro de `#heroSelect` como modificadores de intensidad que se desbloquean al completar el nivel anterior y cambian de forma importante tanto los **turnos iniciales mínimos** de los tableros como las **recompensas alcanzables (puntaje)**.
3. **Cuenta única de puntaje:** un solo récord global de Aventura (sin fragmentar el puntaje en 3 cuentas separadas), manteniendo compatibilidad con guardados antiguos, códigos QR y logros.
4. **Lía más pura (Llamarada de apuesta total):** al principio del tablero (`moves === 0`) puede apostar **todo el margen** —quedando el límite igual al mínimo perfecto (`limit = opt`)— para **duplicar (×2) el puntaje del tablero**.
5. **Identidad simétrica para los 3 héroes:** cada héroe se estructura en **⚡ Poder (activo)**, **✨ Bendición (pasiva positiva)** y **🩸 Pacto (desventaja real)** para equilibrar estilos y evitar que Lía ×2 rompa la tabla única de puntajes.

---

## 2. Flujo de pantallas y Cuenta Única de Puntaje

### 2.1 Nuevo flujo de entrada

- **Menú principal (`#menuHome`):**
  - Si existe una partida guardada en curso (`store.run`), el botón **Continuar** aparece directamente en el Home (mostrando héroe, modificador, nivel y puntaje actual) para entrar en un toque.
  - El botón **Aventura** muestra el **Récord único** (puntaje máximo, rango y hace cuánto se logró) y abre directamente **`#heroSelect`**.
  - Si hay partida guardada y el jugador confirma empezar una nueva desde `#heroSelect`, se muestra la confirmación habitual de descartar la partida anterior.
  - Se retira `panelAdv` (`VIEWS.adv`). El botón *Volver / Menú* de `#heroSelect` regresa directo al Home.

### 2.2 Selector de Modificador dentro de `#heroSelect`

Debajo de las tarjetas de héroe (y junto a su ficha de Poder/Bendición/Pacto) se añade un selector compacto de 3 estados:

| Modificador | ID interno | Desbloqueo | Mínimos calibrados (Niv. 1 → 21) | Margen de turnos | Pistas iniciales | Multiplicador de puntaje | Recompensa real estimada vs Estándar |
| --- | :---: | --- | :---: | :---: | :---: | :---: | :---: |
| **Estándar** | `1` | Siempre abierto | **3 → 22 mov.** | `×2.0 → ×1.30` (mín. +4) | 3 | **×1.00** | **1.0×** (base) |
| **Difícil** | `50` | Completar Estándar (Niv. 21) | **10 → 30 mov.** | `×1.65 → ×1.15` (mín. +2) | 2 | **×1.25** | **≈1.8×** (tableros más largos + ×1.25) |
| **Experto** | `75` | Completar Difícil (Niv. 21) | **17 → 37 mov.** | `×1.50 → ×1.12` (mín. +2) | 1 | **×1.55** | **≈3.0×** (tableros largos + ×1.55) |

> **Nota sobre la magnitud del salto:** como `baseScore(opt) = 50 + 55 × opt`, subir el mínimo de los tableros ya incrementa el puntaje natural en ~+46 % (Difícil) y ~+91 % (Experto). Al sumar un multiplicador explícito de modificador (`×1.25` / `×1.55`), la diferencia en el récord único es contundente y visible desde la pantalla de selección.

### 2.3 Cuenta única de puntaje y compatibilidad

- **Récord único:** en Home, en el HUD/final y al comprobar `recBroken` se compara siempre contra **un único récord global de Aventura** (el mayor puntaje histórico).
- **Guardado sin ruptura:** internamente `store.paths` (`c1`, `c50`, `c75`) se mantiene actualizado en segundo plano para:
  - No romper guardados existentes ni la unión entre pestañas (`save-merge.js`).
  - No romper el formato del código QR (`save-transfer.js`).
  - Seguir rastreando qué modificadores fueron completados (`stats.paths`, `hardLevel`, `expertLevel`) para desbloqueos y logros.
- **Decisión pendiente #1 — ¿Cómo se calcula el Rango (C / B / A / S / S+) con cuenta única?**
  - **Opción A (Recomendada — Escala unificada por modificador para la letra, récord único para el puntaje):** tu letra (C..S+) evalúa qué tan bien jugaste el modificador que elegiste (así un jugador nuevo puede lograr A/S en Estándar), mientras que el **Récord único** y los **logros de puntaje alto** solo se rompen subiendo a Difícil y Experto.
  - **Opción B (Escala única absoluta contra el techo de Experto):** Estándar te permite llegar aproximadamente hasta B/A, Difícil hasta S, y **S+ solo es alcanzable en Experto**. Más exigente y literal con "recompensas alcanzables", pero un jugador perfecto en Estándar vería rango A en lugar de S+.

---

## 3. Rework de Lía: Llamarada Pura (Apuesta Total ×2)

### 3.1 Reglas exactas de la nueva Llamarada

| Aspecto | Versión actual (`70bb0a0`) | Nueva Llamarada Pura |
| --- | --- | --- |
| **Reserva pasiva** | +24 % a +34 % turnos extra en cada tablero | **Eliminada** (Lía ya no tiene colchón pasivo) |
| **Cuándo se activa** | Antes de entrar en la reserva | **Solo al principio del tablero (`G.moves === 0`)** |
| **Qué apuesta** | Solo los turnos de reserva extra | **TODO el margen:** `G.limit` baja exactamente a `G.opt` (0 errores permitidos = **Perfecto obligatorio**) |
| **Recompensa** | +30 % (más +18 % de Brasa intacta) | **×2 al puntaje del tablero** (duplica lo ganado en ese tablero) |
| **Regla anti-abuso (Pistas)** | Podía usar pistas con Llamarada | **Pistas bloqueadas** en ese tablero mientras Llamarada está activa |
| **Si falla y revive** | — | La Llamarada **se apaga** al reiniciar el tablero (no se puede volver a apostar tras caer) |

> **Detalle técnico clave:** hoy `heroLimit` y `beginPower` fuerzan `Math.max(opt + 1, ...)`. Para Llamarada debemos permitir `G.limit = G.opt` exacto y verificar en `controls.js` / `session.js` que resolver el tablero en el último movimiento exacto (`G.moves === G.opt` y la llave sale) dispara **victoria** antes de evaluar derrota por límite.

### 3.2 Balance matemático del ×2 (cómo evitar que rompa el juego)

Si Lía pudiera multiplicar por ×2 los 21 tableros sin contrapartida, su techo de puntaje sería **~200 %** del de Jean y Juth, dejando a los demás héroes obsoletos en una cuenta única de puntaje.

Para que Lía sea **la reina del puntaje si juegas perfecto, pero con un riesgo real y sin duplicar el techo injustamente**, proponemos combinar:

1. **Dónde aplica el ×2 (Decisión pendiente #2):**
   - **Variante 2A (Recomendada — ×2 al puntaje base del tablero antes de cartas del destino):** duplica `calcGain(moves, opt, streak)` (base + perfecto + racha), y luego las cartas del destino se suman sobre esa base o de forma controlada. En una partida con buenas cartas, esto equivale a **~+55 % a +75 %** neto por tablero apostado (en vez de +100 % multiplicativo descontrolado), evitando que `×2 × (+90% cartas)` dispare el techo al infinito.
   - **Variante 2B (×2 literal al total final del tablero, tras cartas):** es el más simple de explicar ("duplica el puntaje a obtener"), pero requiere que el **Pacto de Lía** sea más severo (ver §4) o que Llamarada tenga enfriamiento/límite de usos (ej. cada 2 tableros) para que su techo no doble por completo al de Jean y Juth.
2. **Sinergias con Cartas del Destino (`src/game/fate.js`):**
   - **Eco del poder (`power-echo`):** con Lía, en lugar de "1 turno de reserva gratis", otorga **1 turno de gracia durante Llamarada** (`G.limit = G.opt + 1` en vez de `G.opt`). Mantiene la esencia de la carta y crea una sinergia roguelite memorable.
   - **Carga (`carga`):** con Lía, otorga **+15 % extra en tableros Perfectos** (además del +1 turno normal).
   - **Juramento (`juramento`):** al apagar el poder activo, Lía no puede activar Llamarada durante el resto de la partida (igual que Jean no rebobina y Juth no traza destino).

---

## 4. Kit de los 3 Héroes: Poder, Bendición y Pacto

Cada héroe pasa a tener exactamente **3 rasgos** visibles en `#heroSelect`, usando el mismo lenguaje que las Cartas del Destino:

| Héroe | Arquetipo | ⚡ Poder (Activo) | ✨ Bendición (Positiva) | 🩸 Pacto (Negativo) |
| --- | --- | --- | --- | --- |
| **Lía** *(Portadora de la Brasa)* | Cañón de cristal / Récord puro | **Llamarada:** Al inicio del tablero (`0 mov.`), fija el límite en el **mínimo perfecto** (sin pistas) para ganar **×2 puntos**. | **Medallón solar:** **+15 % de puntos** en tableros Perfectos *(o +10 % base en todos los tableros)*. | **Ceniza impaciente:** **−2 turnos de margen** en todos los tableros (mín. `opt + 1`) y **−1 pista inicial**. |
| **Jean** *(Vigía del Péndulo)* | Táctico / Supervivencia y consistencia | **Rebobinar:** Retrocede ~1/3 de los movimientos hechos (mín. 3) recuperando esos turnos (1 uso por tablero; 2 en tableros largos `opt ≥ 16`). | **Reloj de arena:** **+2 turnos extra** en todos los tableros (sube desde +1 para compensar su Pacto). | **Tiempo prestado:** **−10 % de puntos** en todos los tableros *(alt.: −20 % de puntos solo en los tableros donde uses Rebobinar)*. |
| **Juth** *(Escriba de las Runas)* | Estratega / Visión y pistas | **Trazar destino:** Ejecuta ~25 % de los pasos óptimos restantes (nunca el último; requiere ≥4 pasos pendientes; consume turnos). | **Farol de pistas:** **+3 pistas al empezar** y **+10 % de puntos** en tableros sin usar pista. | **Tinta frágil:** **−1 turno de margen** en todos los tableros y usar una pista reduce **−10 %** el puntaje de ese tablero. |

### 4.1 Por qué funciona este triángulo en Cuenta Única

- **Lía** tiene el **techo de puntaje más alto** si dominas el juego y te atreves a apostar al inicio del tablero, pero su **Pacto (−2 turnos, −1 pista)** hace que jugar "a lo seguro" sea mucho más peligroso que antes (ya no es el personaje con más turnos).
- **Jean** es el **rey de la consistencia** (ideal para desbloquear Difícil y Experto o llegar a nivel 21 sin morir). Su **Pacto** evita que además supere a Lía en puntaje sin asumir riesgo. *(Si usamos la alternativa "−20 % solo al rebobinar", un Jean que no falla sigue siendo competitivo en puntaje).*
- **Juth** es el **estratega flexible**: si lee bien el tablero y ahorra pistas, cobra **+10 %** con el Farol y compite muy bien en puntaje; pero su **Pacto** penaliza depender demasiado de las pistas y le deja menos margen ante errores imprevistos.

### 4.2 Verificación cuantitativa (paso obligatorio durante implementación)

Antes de cerrar el balance, correremos `node scripts/analyze-balance.mjs` (actualizando `src/game/balance.js`) sobre 1.000+ partidas simuladas en habilidades `0.4 / 0.6 / 0.8 / 0.92` y `npm run rank-max` para verificar:
- **Supervivencia (niveles completados):** Jean ≥ Juth > Lía en habilidades medias (`0.6`), convergiendo cerca de 21 en habilidad alta (`0.92`).
- **Puntaje medio:** equilibrado en habilidad `0.6–0.8` (brecha < 15 % entre héroes), y Lía liderando el techo en habilidad `0.92+` solo cuando asume el riesgo real de Llamarada.

---

## 5. Plan de Implementación por Fases

### Fase 1 — Reglas puras de Héroes, Modificadores y Puntaje
- `src/engine/difficulty.js`: añadir multiplicador de recompensa por modificador (`PATH_SCORE_MULT = { 1: 1, 50: 1.25, 75: 1.55 }`), helper `pathScoreMult(start)` y metadatos de rango de mínimos para mostrar en UI.
- `src/game/heroes.js`:
  - Definir estructura explícita `power`, `blessing`, `pact` en `HEROES`.
  - Eliminar `LIA_TURNS_SHARE`, `LIA_INTACT_POINTS` y `bonusTurns` de reserva pasiva.
  - Añadir `heroTurnDelta(heroId)` (Lía `−2`, Jean `+2`, Juth `−1`), `heroHintDelta(heroId)` (Lía `−1`, Jean `0`, Juth `+3`), y reglas puras del pacto/bendición.
  - Mantener `LIA_FLAME_MULT = 2` (o `+1.0` según variante elegida).
- `src/game/relics.js`: unificar o simplificar para que lea la **Bendición** del héroe sin romper compatibilidad con partidas guardadas antiguas (`run.relic`).
- `src/game/powers.js`:
  - Reescribir `flameState(run, G)` y `beginPower(run, G)` para Lía:
    - Solo `ok` si `G.moves === 0 && !flameOn(run, G) && !run.flameLostLevel === G.n`.
    - Al activar: `G.limit = G.opt + (eco ? 1 : 0)` y `run.flameLevel = G.n`.
  - Bloquear `canHint` / `spendHint` cuando `flameOn(run, G)` esté activo.
- `src/game/run-points.js`:
  - Aplicar `pathScoreMult(run.start)`, `×2` de Llamarada, Bendición y Pacto de cada héroe.
  - Eliminar `emberShare` / `liaIntact` antiguos (manteniendo aliases seguros si algún test o stat los consulta, o actualizándolos).
- `src/game/fate.js`: adaptar `carga` y `power-echo` al nuevo kit de Lía.
- `src/game/run-logic.js`:
  - Al revivir/reintentar (`resetBoardForRevive`), apagar `run.flameLevel` y marcar que ya no se puede reactivar en ese intento, restaurando el límite normal del tablero.
  - Revisar `updateBest` y `bestAdventureRecord` para cuenta única de puntaje.

### Fase 2 — UI: Menú directo, `#heroSelect` con Modificadores y HUD de Llamarada
- `index.html` y `src/ui/menu.js`:
  - Quitar `panelAdv` del flujo; el botón **Aventura** llama directo a `startRun(lastStart, 'c')`.
  - Mover el botón **Continuar** al Home (`#menuHome`) cuando haya partida guardada.
  - Mostrar el **Récord único** en la tarjeta de Aventura del Home.
- `src/ui/heroes.js` y `src/styles/menus.css`:
  - Rediseñar `#heroKit` en 3 filas limpias: **⚡ Poder**, **✨ Bendición**, **🩸 Pacto**.
  - Añadir el selector de **Modificador** (`Estándar` / `Difícil` / `Experto`) dentro de `#heroSelect` con estado de candado, rango de turnos mínimos y multiplicador de puntos.
  - `chooseHero()` devuelve `{ hero, start }` (en vez de recibir `start` fijo desde `panelAdv`).
- `src/ui/turns.js` y `src/ui/controls.js`:
  - Retirar la barra de reserva pasiva de Lía (`liaReserve`).
  - Añadir indicador visual claro cuando **Llamarada ×2** está activa (`Perfecto obligatorio · Pistas bloqueadas`) y confirmar victoria exacta en `G.moves === G.opt`.
- `src/ui/finale.js`:
  - Mostrar el récord único unificado y ajustar el resumen de build (Héroe + Modificador + Cartas).

### Fase 3 — Balance, Logros, i18n y Tests
- `src/game/balance.js`: actualizar `playBoard` y `simulateRun` con el nuevo modelo de Lía, Bendiciones, Pactos y multiplicador de modificadores; correr `node scripts/analyze-balance.mjs`.
- `src/game/rank.js` y `src/game/rank-max.js`: recalcular techos con `npm run rank-max` y ajustar `RANK_MINS`.
- `src/game/achievements.js`: adaptar el logro de Lía (*Brasa intacta* → victorias con Llamarada) y verificar que `tests/unlock-reachable.test.js` pasa.
- `src/i18n/en-*.js` y `src/i18n/zh-*.js`: traducir los textos nuevos/modificados.
- `tests/`: actualizar tests unitarios y de flujo (`heroes.test.js`, `powers.test.js`, `balance.test.js`, `run-logic.test.js`, `ui/flows.test.js`, `i18n.test.js`) y ejecutar la suite completa (`npm test`).

---

## 6. Decisiones para confirmar antes de programar

1. **Rango (C..S+) con cuenta única:** ¿prefieres **Opción A** (la letra mide tu desempeño dentro del modificador jugado, y el Récord único sube con Difícil/Experto) o **Opción B** (escala única absoluta donde S+ solo se alcanza en Experto)?
2. **Multiplicador ×2 de Lía:** ¿prefieres **Variante 2A** (`×2` sobre el puntaje base+racha del tablero, antes de cartas, más equilibrado) o **Variante 2B** (`×2` literal al total final del tablero, compensado con un Pacto más duro o enfriamiento)?
3. **Pacto de Jean:** ¿prefieres **−10 % de puntos en todos los tableros** (siempre activo, muy directo) o **−20 % de puntos solo en los tableros donde use Rebobinar** (premia jugar limpio)?
4. **Multiplicadores de Difícil / Experto:** ¿te parecen bien **×1.25** (≈1.8× total) y **×1.55** (≈3.0× total), o quieres un salto aún mayor/menor?
