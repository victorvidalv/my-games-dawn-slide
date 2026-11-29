# Análisis de balance — Aventura roguelite (21 niveles)

Fuente: el modelo determinista de `src/game/balance.js`, que corre con `node scripts/analyze-balance.mjs [partidas]
[heroes|relics|cards|pick|raw] [nivel]`. Las habilidades son 0,4 (casual), 0,6 (media), 0,8 (buena) y 0,92
(experta). El modelo sirve para **comparar opciones**, no para predecir puntajes exactos: el jugador simulado hace
Perfecto más a menudo que una persona, así que sus puntajes salen algo inflados.

El simulador ahora modela las reliquias, todas las cartas con sus reglas reales (`fateTurns`, `fatePoints`,
`nextStreak`, Maestría…), la Brasa intacta de Lía, el revivir de Fénix/Reencarnación al caer y tres formas de elegir
cartas: `survival` (llegar lejos), `score` (puntos primero) y `random`.

## 1. Lo que se encontró

| Problema | Medida antes | Arreglo |
| --- | --- | --- |
| **Cosecha** daba +25 % de puntaje sin ningún costo (la mejor carta del juego, por mucho) | +24,8 % | 1,5 → 0,8 tableros base por tramo: +13 % |
| **Juramento** y **Temerario** eran trampas: perdían niveles **y** puntos | −1,8 niv / −1,6 % · −1,1 niv / −0,8 % | Juramento +50 % y +1 pista por tramo; Temerario +50 %: ahora ≈ +18 % de puntos por su riesgo |
| **Gran tablero** y **Frenesí** valían siempre en Difícil/Experto (todos los tableros tienen 14+ movimientos) y poco en Normal | — | Cuentan desde el **nivel 12** en los tres caminos |
| **Respiro** (+1 turno) apenas ayudaba; Holgura era siempre mejor | +0,28 niv | Respiro +2 turnos; Holgura +3; tope de turnos −2/+4 |
| **Eco del poder** solo valía en 1 de cada 3 tableros | +0,10 niv | +1 uso de poder en **cada** tablero |
| **Carga** no hacía nada a Juth en Normal (su poder ya nunca descansa) | 0 niv | Además da +1 turno (Lía: +2) |
| **Abismo** tomado tarde costaba más de lo que daba | +2 % | +60 % en 19–21, pierde 10 % al tomarlo |
| **Constelación**, **Racha firme** y **Ceniza tibia** casi no se notaban | +2–3 % | +4 %/carta; la racha conserva la mitad; +35 % y +1 turno en maleficios |
| **Lía** sacaba muchos menos puntos: su reserva alarga el tablero y baja la eficiencia | −20 a −40 % frente a Jean/Juth | **Brasa intacta**: +12 % si termina sin tocar la reserva; reserva 23 % en Difícil y 21 % en Experto |
| **Reloj de arena** era la reliquia más floja; el **Farol** dominaba Experto | +0,3–0,6 niv vs +1,3 niv | Reloj +2 turnos; Farol +3 pistas |
| Rango final: con puntajes más altos, S+ se volvía fácil | — | Umbrales nuevos (abajo) |

## 2. Héroes (con cartas, eligiendo para sobrevivir; niveles alcanzados de 21)

| Camino | hab. | Lía | Jean | Juth |
| --- | --- | --- | --- | --- |
| Normal | 0,60 | 18,0 | 17,8 | 17,8 |
| Normal | 0,92 | 20,5 | 20,5 | 20,5 |
| Difícil | 0,60 | 16,8 | 16,9 | 16,1 |
| Difícil | 0,80 | 19,5 | 19,7 | 19,1 |
| Experto | 0,60 | 11,2 | 11,7 | 11,0 |
| Experto | 0,80 | 18,0 | 17,4 | 17,6 |

Los tres quedan a menos de un nivel entre sí en cada camino. En puntos, Lía queda algo por debajo con poca habilidad
(su reserva perdona errores, y eso se paga en eficiencia) y por encima con mucha (la Brasa intacta premia no usarla).
Jean y Juth puntúan parecido.

## 3. Reliquias (media de héroes, hab. 0,6–0,92)

| Camino | Medallón solar | Reloj de arena | Farol de pistas |
| --- | --- | --- | --- |
| Normal | +15 % pts, +0 niv | +0,7 niv, +4 % pts | +0,1 niv |
| Difícil | +15 % pts | +0,7 niv, +4 % pts | +0,4 niv, +4 % pts |
| Experto | +15 % pts | +1,3 niv, +7 % pts | +1,1 niv, +9 % pts |

Es un triángulo: el Medallón es para el récord; el Reloj da margen en todos los caminos; el Farol rinde en los caminos
difíciles y combina con Lucidez y Maestría.

## 4. Estrategia de cartas (media de héroes, hab. 0,6–0,92)

| Elección | Normal | Difícil | Experto |
| --- | --- | --- | --- |
| Sobrevivir | 19,4 niv · 31,9 mil pts · 88 % gana | 18,8 · 41,5 mil · 73 % | 16,3 · 43,1 mil · 54 % |
| Puntos primero | 18,0 · 36,8 mil · 66 % | 16,5 · 43,9 mil · 41 % | 13,6 · 42,3 mil · 26 % |
| Al azar | 19,2 · 37,5 mil · 84 % | 18,2 · 45,3 mil · 63 % | 15,4 · 45,2 mil · 43 % |

Codiciar puntos da más puntaje por tablero pero termina muchas menos partidas: los Pactos pesan de verdad. La mejor
partida mezcla las dos cosas según el tramo y la mano, que es lo que se busca.

## 5. Rango final (victorias)

| Camino | S+ | S | A |
| --- | --- | --- | --- |
| Normal | 48.000 | 32.000 | 20.000 |
| Difícil | 62.000 | 43.000 | 27.000 |
| Experto | 80.000 | 55.000 | 36.000 |

(Se mantiene el atajo por Perfectos: S+ con 75 % de Perfectos y puntaje de S; S con 55 %; A con 35 %.)

## 6. Reliquias del Desafío

El Desafío no tiene margen: la senda da exactamente la suma de los mínimos, así que cualquier turno de más termina la
partida antes del final. Con el mismo modelo de jugador (% de partidas que completan la senda):

| Senda · hab. | Brújula (1 pista/tablero) | Reloj antes (rehace 1) | Hilo antes (1 deshacer) | **Reloj nuevo** (+2 turnos y rehace 1) | **Hilo nuevo** (2 deshacer) |
| --- | --- | --- | --- | --- | --- |
| 150 · 0,90 | 56 % | 47 % | 36 % | 58 % | ≈ 50–60 % |
| 150 · 0,95 | 74 % | 76 % | 59 % | 83 % | ≈ 70–80 % |
| 250 · 0,90 | 35 % | 19 % | 16 % | 28 % | ≈ 30–40 % |
| 250 · 0,95 | 59 % | 55 % | 40 % | 64 % | ≈ 55–65 % |

- **Hilo del Retorno** era la peor en todos los casos: un error suele costar varios movimientos y solo deshacía uno.
  Ahora deshace **dos por tablero**, así corrige el error aunque te des cuenta un movimiento tarde. (El modelo no
  distingue bien «deshacer dos» de «rebobinar»; el rango es entre esas dos estimaciones.)
- **Reloj de Arena** era la mejor para expertos y la peor si fallas a menudo. Suma **+2 turnos** al empezar: un
  pequeño margen para el primer desliz, sin perder su papel de segunda oportunidad.
- **Brújula** no cambia: es la que más ayuda al jugador medio, porque previene el error en vez de corregirlo.

Cada una se siente distinta: la Brújula te dice qué hacer, el Hilo te deja corregir sobre la marcha y el Reloj te da
colchón y una partida de rescate.

## 7. Logros y Canjear

**Economía.** Antes se ganaban 5.600 puntos (logros + cofres) y el catálogo costaba 4.965 (89 %). Ahora hay 113
logros y 7 cofres (7.115 puntos) y el catálogo cuesta 6.995 (98 %): se puede tener todo, pero solo jugando todos los
modos a fondo. Las legendarias nuevas (320–340) son la meta larga de cada categoría.

**Requisitos reajustados.** Los de puntaje venían del juego de 100 niveles: 25.000 → 15.000 (simple), 60.000 →
45.000 (medio) y 100.000 → 80.000 (difícil), acordes a lo que da una aventura de 21 niveles en cada camino.

**13 logros nuevos** atados a los sistemas del roguelite, para que cada partida persiga algo distinto:

| Logro | Requisito | Tipo |
| --- | --- | --- |
| Amanecer brillante / Sol sin sombra | Completar con rango S / S+ | medio / difícil |
| Relicario | Jugar con las 3 reliquias | medio |
| Trío legendario | Completar con cada héroe | difícil |
| Sin mapa | Completar sin pistas | difícil |
| Fiel al juramento | Completar con Juramento | difícil |
| Brasa intacta | 25 tableros de Lía sin tocar la reserva | medio |
| Tratante del destino | Completar con 3 Pactos | medio |
| Destino desbordado | Ganar con las cartas en el tope de +90 % | difícil |
| Baraja completa | Elegir las 31 cartas alguna vez | difícil |
| Racha del amanecer | Racha en los 21 tableros | difícil |
| Día completo | Los 5 retos diarios el mismo día | medio |
| Manos desnudas | Una senda de Desafío sin la reliquia | difícil |

**Canjear: 9 objetos nuevos, todos con animación salvo la Llave lunar.** Tableros con el marco en movimiento (Marea de
luna, Jardín de cerezos, Corona del alba), fichas con el borde animado (Escarcha viva, Filo de neón, Brasas vivas) y
llaves (Llave lunar, Llave del fénix, Llave del eclipse). Las animaciones se apagan en modo ligero y con «reducir
movimiento».

**Código de guardado v5.** Lleva las listas nuevas; los códigos v3/v4 se siguen leyendo con sus tablas de entonces.
El QR llega ahora hasta la versión 12 (287 bytes) para que quepa una partida completa con todo; se comprobó con el
lector de QR del navegador que las versiones 10, 11 y 12 se leen bien.

## Pendiente

- El modelo infravalora los usos extra de poder (Eco del poder): en el juego real un tercer rebobinado vale más.
  Conviene mirarlo con partidas reales.

## Cambios aplicados tras este análisis (fases 1–5)

Medidos con `node scripts/analyze-balance.mjs` (antes → después). Los números viejos de las secciones 1–6 describen el estado previo.

- **Rangos:** el techo (máximo de puntos) es ahora por camino, reliquia y héroe (`src/game/rank-max.js`, `npm run rank-max`). Un jugador perfecto llega a S+ con cualquier combinación (antes ≈0–2 %, ahora 12–24 %). En la pantalla final se ve cuántos puntos faltan para la siguiente letra y el máximo posible con tu héroe y tu reliquia.
- **Desbloqueos:** 73 requisitos reescalados al Desafío de 15 tableros; `key:bone` pasa a `dailyBestBoard 14`. `tests/unlock-reachable.test.js` comprueba que todo es alcanzable.
- **Cartas:** Maestría anclada al nivel 12; Carga/Eco con identidad propia para Lía (`LIA_CARGA_EMBER`); Juramento da +1 turno; Ofrenda y Péndulo roto reajustados; Reencarnación moderada.
- **Héroes y reliquias:** Farol da +5 % de puntos en tableros sin pista (Normal: ≈+0,3 % → +4,5 %); Brasa intacta de Lía +12 % → +18 % y se conserva la parte no gastada. Lía vs Jean (hab. 0,6, Normal): 24,6k vs 27,2k → 25,7k vs 28,2k.
- **Desafío:** pistas de premio limitadas a +2 en Experto.
- **Sin cambios (no confirmado):** Abismo y Ceniza tibia (positivos en todos los picks), Holgura vs Respiro (≤0,1 niv, dentro del ruido), Fénix (+0,06 niv).


## Actualización: reliquias unidas a los héroes + Llamarada de Lía

Ya no se elige reliquia: cada héroe lleva su **don** de serie (los ids `sun`, `purse`, `lantern` y `relics.js` se conservan por
compatibilidad con guardados y enlaces) y se define su **estilo**:

| Héroe | Don | Poder activo | Estilo |
| --- | --- | --- | --- |
| Lía | Medallón solar (+15 % pts) | **Llamarada** (nuevo): quema la reserva antes de usarla por +30 % pts y la Brasa entera | Apostadora: el techo de puntos más alto |
| Jean | Reloj de arena (**+1** turno; antes +2) | Rebobinar | Táctico: el que más llega al final |
| Juth | Farol de pistas (**+4** pistas; antes +3) | Trazar destino | Estratega: pistas y runas |

Ajustes de calibración (modelo de `src/game/balance.js`, media de habilidades 0,4–0,92, con cartas; niveles / puntos / % de
victorias):

| Camino | Lía | Jean | Juth |
| --- | --- | --- | --- |
| Normal | 18,5 · 30,2 mil · 82 % | 19,3 · 26,8 mil · 83 % | 19,0 · 27,8 mil · 85 % |
| Difícil | 18,1 · 38,4 mil · 67 % | 18,3 · 34,1 mil · 66 % | 18,3 · 34,7 mil · 62 % |
| Experto | 15,5 · 39,9 mil · 53 % | 15,8 · 36,3 mil · 48 % | 15,8 · 37,8 mil · 44 % |

- Con el Reloj de +2 Jean superaba a los demás en un nivel entero en Experto; con +1 queda a ≤ 0,3 niveles.
- Lía: reserva algo mayor en los caminos difíciles (Difícil 23 → 25 %, Experto 21 → 24 %) para compensar el riesgo de la
  Llamarada. Quien la enciende es el jugador que espera no fallar (el simulador la usa con ≤ 0,2 errores esperados por tablero):
  en Normal gana ≈ +3 % de puntos a cambio de ≈ −0,5 niveles; en Difícil ≈ +2 % por −0,1; en Experto queda neutra. Es una apuesta real y no una opción obligada (y un jugador perfecto que la enciende siempre llega mucho más alto).
- Juth: +4 pistas porque su victoria en Experto era la más baja (44 %).
- El techo del rango (`rank-max.js`, `npm run rank-max`) ahora es por héroe con su don y, en Lía, con la Llamarada encendida
  en los 21 tableros; cada héroe se mide contra el suyo, así que S+ sigue siendo posible con cualquiera.

## Actualización: kit Poder / Bendición / Pacto equilibrado (cuenta única de puntaje)

Objetivo: **los tres héroes pueden alcanzar puntajes parecidos**, cada uno con su estilo, y cada modificador da un
puntaje acorde a su dificultad. Medido con `npm run balance:heroes` (400 partidas por celda, cartas elegidas
mitad «sobrevivir» y mitad «puntaje») y `npm run rank-max`.

Cambios del simulador para que mida el juego real: puntúa con `runGain` (las mismas reglas que el juego, ya no una copia),
modela los reintentos gratis de Estándar 1–3, apaga la Llamarada tras caer con ella, y Lía decide encenderla por valor
esperado (pide ~97 % de confianza al principio y ~75 % en el último tablero: fallar suele terminar la partida).

| Héroe | ⚡ Poder | ✨ Bendición | 🩸 Pacto |
| --- | --- | --- | --- |
| Lía | Llamarada: límite = mínimo, sin pistas → **+30 % del puntaje base** del tablero (antes ×2 de todo) | Medallón solar: **+5 turnos** y cada movimiento de más resta la mitad de puntos | Ceniza impaciente: −1 pista inicial |
| Jean | Rebobinar (igual) | Reloj de arena: **+1 turno** (antes +2) | Tiempo prestado: **−25 % solo en tableros donde rebobina** (antes −10 % siempre) |
| Juth | Trazar destino (igual) | Farol: +3 pistas (sin el +10 % extra) | Tinta frágil: −1 turno y −10 % si pide pista (igual) |

Modificadores: Difícil ×1,3 (antes ×1,25) y Experto ×1,7 (antes ×1,55).

**Antes** (con el kit del commit `3daef3a`): techo de Lía 377 k vs 191 k de Jean en Experto (×2); en habilidad media Lía
quedaba −20 a −60 % y Juth +10 a +20 % sobre la media.

**Ahora** — brecha de puntaje medio de cada héroe frente a la media de los tres:

| Modificador | hab. 0,6 | 0,8 | 0,92 | 0,97 |
| --- | --- | --- | --- | --- |
| Estándar | L −5 · J 0 · T +4 | −3 · +1 · +3 | −2 · 0 · +2 | 0 · 0 · +1 |
| Difícil | −3 · +4 · −1 | −4 · +3 · +1 | −1 · +1 · +1 | 0 · 0 · 0 |
| Experto | −7 · +1 · +5 | −4 · 0 · +4 | −2 · +1 · +2 | −1 · 0 · +1 |

Máximo teórico (todo Perfecto, mejores cartas): Estándar 79 k / 76 k / 76 k · Difícil 146 k / 139 k / 139 k ·
Experto 246 k / 232 k / 232 k (Lía / Jean / Juth): Lía +5 % por arriesgar la Llamarada en cada tablero.

Puntaje medio (media de héroes) por modificador: hab. 0,8 → 34 k / 55 k / 72 k; hab. 0,92 → 39 k / 69 k / 109 k
(≈1,8× y ≈2,8×, igual que los máximos teóricos: 1,8× y 3,1×).

**Rango**: vuelve a medirse contra el máximo teórico de *tu héroe en tu modificador* (lo que muestra el medidor de fin de
partida). Tramos recalibrados con `scripts/rank-balance.mjs`: Estándar S+ 76 · S 71 · A 63 · B 45; Difícil 76 · 71 · 62 · 42;
Experto 75 · 70 · 61 · 39 (población mixta: S+ ≈1 %, S ≈2 %, A ≈6–8 %, B ≈31 %). La barra de letras C→S+ se reemplazó por
un medidor «alcanzado vs máximo teórico»; la letra aparece al terminar de llenarse.

## Actualización: 60 cartas del destino en tres categorías

- **Bendición = lo seguro · Pacto = ganas y pagas · Desafío = la apuesta.** 30 / 18 / 12 cartas. Cada trío trae una de cada
  categoría, y la Bendición y el Pacto son de familias distintas (puntaje frente a margen). Detalle en `docs/cartas-de-efecto.md`.
- **Escala por tramo**: las ganancias de Bendiciones y Pactos crecen ×1 → ×3 del tramo 1 al 6 (los costos no); las apuestas de
  los Desafíos se hacen más grandes al principio (×2) y más chicas al final (×0,7), porque son un % de tus puntos actuales.
  Medido con `node scripts/fate-tiers.mjs`: sin escala, una carta del tramo 6 rendía ~15 % de lo que rinde en el tramo 1;
  con ella, ~45–70 %, con 2–6 veces más poder por tablero.
- **Desafíos medidos por habilidad** (0,6 / 0,8 / 0,92): los que terminan la partida al fallar castigan al jugador medio y
  premian al hábil (Todo o nada en el tramo 1: −11 / −6 / +2 %; en el 6: +6 / +14 / +22 %). El jugador simulado respeta el
  Desafío que tomó (sin pistas en Voto de silencio y Promesa, sin poder en Sin red).
- Ajustes tras medir: Corona sale desde el tramo 4 y baja a +15 %; Reloj de oro +2 %/turno (tope +20 %); Gema +20 %; Filo
  +25 % / −25 %; Bruma +25 %; Usura cobra 2 %; Hoguera da +2 turnos por pista quemada (máx. +4); Alba +4 turnos. Se quitaron
  Contrarreloj (no encaja con un juego relajado) y Moneda (suerte pura, no es un Pacto).
- Héroes con el mazo nuevo: siguen a ±5 % de la media en Estándar y Difícil (±10 % en Experto con habilidad media).
- El **máximo teórico** se calcula sin Desafíos: ganar apuestas permite llegar a él o pasarlo (el medidor topa en 100 %).
- Rango recalibrado con los nuevos máximos: Estándar S+ 72 · S 64 · A 54 · B 42; Difícil 72 · 64 · 53 · 40; Experto 71 · 63 · 52 · 36.
