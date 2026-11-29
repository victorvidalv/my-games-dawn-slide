# Cartas del destino

Al cerrar cada tramo (niveles 3, 6, 9, 12, 15 y 18) se elige **1 carta de 3**. Hay **60 cartas** en tres categorías:

| Categoría | Cuántas | Cómo se siente |
| --- | --- | --- |
| **Bendiciones** | 30 | lo seguro: un beneficio sin costo |
| **Pactos** | 18 | ganas algo y pagas algo, siempre |
| **Desafíos** | 12 | la apuesta: una meta en los próximos tableros; ganas o pierdes un % de tus puntos |

- **Cada trío trae una de cada categoría**: 1 Bendición, 1 Pacto y 1 Desafío, en ese orden. La Bendición y el Pacto son
  de familias distintas (uno de puntaje, otro de margen: turnos, pistas, revivir…), así nunca hay dos opciones parecidas.
- Al empezar se **baraja el mazo** con la semilla de la partida (`run.fateDeck`). Pasan 18 de las 60 por partida, sin
  repetirse: cada carta sale en ~30 % de las partidas. En los tramos 1–2 siempre hay una carta «base» y las de cierre no
  salen antes de su tramo (Gran tablero desde el 3, Frenesí desde el 3, Maestría desde el 3, Abismo desde el 4, Corona desde el 4).
- Una vez por partida se pueden cambiar las 3 cartas ofrecidas (sale un trío nuevo de la reserva, con las mismas reglas).
- Las cartas nuevas van **siempre al final** de `FATE_CARDS`: el código de guardado (QR) guarda la posición de cada una.

## La misma carta vale más si aparece tarde

- **Bendiciones y Pactos**: sus ganancias se multiplican según el tramo en que se eligen: ×1 · ×1,1 · ×1,25 · ×1,5 · ×2 · ×3. Los costos no cambian. Una carta del tramo 6 solo actúa en 3 tableros, así que por tablero es mucho más
  fuerte; el impulso total queda algo por debajo del de una temprana (las primeras definen el estilo de la partida).
- **Desafíos**: la apuesta es un % de tus puntos actuales, que al principio son pocos; por eso se apuesta más al principio y
  menos al final: ×2 · ×1,5 · ×1,2 · ×1 · ×0,85 · ×0,7 (redondeado al 5 %). La carta muestra siempre el número real de su tramo.
- La suma de % de puntos de las cartas queda entre **−30 % y +90 %**; los
  turnos, entre **−4 y +8 por tablero**.
- El máximo teórico (medidor de fin de partida y rango) es la mejor partida **sin apuestas**: ganar Desafíos permite llegar a
  él o pasarlo.

Impacto medido con `node scripts/fate-tiers.mjs` (100 partidas por celda): cuánto sube el puntaje medio de la partida
tomando **solo esa carta** en el tramo 1 o en el 6, frente a ninguna (media de héroes, modificadores y habilidades 0,6 / 0,8 / 0,92).
En los Desafíos se indica además por habilidad (0,6 / 0,8 / 0,92): una buena apuesta premia al que juega bien.

## Bendiciones (30)

| Carta | Efecto en el tramo 1 | En el tramo 6 | Costo | Impacto T1 / T6 |
| --- | --- | --- | --- | --- |
| Brillo | +15 % de puntos si no usas pistas en el tablero | +45 % de puntos si no usas pistas en el tablero | — | +10 % / +5 % |
| Fortuna | +12 % de puntos en cada tablero | +36 % de puntos en cada tablero | — | +11 % / +5 % |
| Constelación | +4 % de puntos por cada carta que tengas | +12 % de puntos por cada carta que tengas | — | +4 % / +2 % |
| Destello | Bono de Perfecto sube de +20 % a +40 % | Bono de Perfecto sube de +20 % a +80 % | — | +12 % / +6 % |
| Racha larga | La racha llega hasta ×1,8 (antes ×1,5) | La racha llega hasta ×2,4 (antes ×1,5) | — | +9 % / +5 % |
| Racha firme | Racha con 75 % de eficiencia; si se rompe, conservas la mitad | = | — | +7 % / +0 % |
| Gran tablero | +22 % de puntos del nivel 12 al 21 | +66 % de puntos del nivel 12 al 21 | — | +11 % / +10 % |
| Ceniza tibia | +35 % de puntos y +1 turno en tableros con maleficio | +90 % de puntos y +3 turnos en tableros con maleficio | — | +10 % / +5 % |
| Respiro | +2 turnos extra en cada tablero | +6 turnos extra en cada tablero | — | +6 % / +1 % |
| Holgura | +3 turnos extra si hay pieza pesada o hielo | +9 turnos extra si hay pieza pesada o hielo | — | +5 % / +1 % |
| Carga | Tu poder nunca descansa y +1 turno en cada tablero (Lía: además +15 % de puntos en Perfectos) | Tu poder nunca descansa y +3 turnos en cada tablero (Lía: además +45 % de puntos en Perfectos) | — | +12 % / +2 % |
| Eco del poder | +1 uso de poder en cada tablero (Lía: +1 turno de gracia durante Llamarada) | = | — | +4 % / +0 % |
| Bolsillo | +3 pistas al elegirla | +9 pistas al elegirla | — | +7 % / +2 % |
| Brújula | +1 pista ahora y +1 pista al cerrar cada tramo | +3 pistas ahora y +3 pistas al cerrar cada tramo | — | +10 % / +1 % |
| Fénix | Desbloquea 1 revivir en esta partida | = | — | +1 % / −3 % |
| Cosecha | Al cerrar cada tramo, +80 % de los puntos base de un tablero (incluye el 21) | Al cerrar cada tramo, +240 % de los puntos base de un tablero (incluye el 21) | — | +13 % / +6 % |
| Vínculo | +10 % de puntos por cada Pacto que lleves | +30 % de puntos por cada Pacto que lleves | — | +0 % / +0 % |
| Lucidez | +5 % de puntos por cada pista guardada (máx. +30 %) | +15 % de puntos por cada pista guardada (máx. +90 %) | — | +10 % / +5 % |
| Impulso | +1 turno por cada 2 de racha al empezar el tablero (máx. +3) | = | — | +3 % / +0 % |
| Maestría | +1 pista por cada Perfecto del nivel 12 al 21 | +3 pistas por cada Perfecto del nivel 12 al 21 | — | +5 % / +1 % |
| Ascetismo | +20 % de puntos en tableros sin pista ni poder | +60 % de puntos en tableros sin pista ni poder | — | +12 % / +5 % |
| Calma | +1 turno extra en cada tablero y +2 pistas al elegirla | +3 turnos extra en cada tablero y +6 pistas al elegirla | — | +8 % / +2 % |
| Ahorro | +4 % de puntos en cada tablero y +1 pista al cerrar cada tramo | +12 % de puntos en cada tablero y +3 pistas al cerrar cada tramo | — | +11 % / +2 % |
| Mesura | +10 % de puntos y +1 turno extra en cada tablero | +30 % de puntos y +3 turnos extra en cada tablero | — | +12 % / +5 % |
| Alba | +4 turnos en el primer tablero de cada tramo (4, 7, 10…) | +12 turnos en el primer tablero de cada tramo (4, 7, 10…) | — | +3 % / +0 % |
| Cénit | +40 % de puntos en el tablero central de cada tramo (5, 8, 11…) | +90 % de puntos en el tablero central de cada tramo (5, 8, 11…) | — | +12 % / +4 % |
| Ocaso | +2 turnos y +20 % de puntos en el último tablero de cada tramo (6, 9, 12…) | +6 turnos y +60 % de puntos en el último tablero de cada tramo (6, 9, 12…) | — | +8 % / +3 % |
| Reloj de oro | +2 % de puntos por cada turno que te sobre en el tablero (máx. +20 %) | +6 % de puntos por cada turno que te sobre en el tablero (máx. +60 %) | — | +15 % / +6 % |
| Corona | +15 % de puntos y +1 turno en cada tablero | +45 % de puntos y +3 turnos en cada tablero | — | +17 % / +7 % |
| Gema | +20 % de puntos en tableros Perfectos | +60 % de puntos en tableros Perfectos | — | +15 % / +7 % |

## Pactos (18)

| Carta | Efecto en el tramo 1 | En el tramo 6 | Costo | Impacto T1 / T6 |
| --- | --- | --- | --- | --- |
| Juramento | +50 % de puntos y +1 pista al cerrar cada tramo (con Temerario, +1 turno en cada tablero en vez de las pistas) | +90 % de puntos y +3 pistas al cerrar cada tramo (con Temerario, +3 turnos en cada tablero en vez de las pistas) | Apaga el poder de tu héroe | +34 % / +10 % |
| Vidrio | +22 % de puntos | +66 % de puntos | La racha solo sigue con Perfecto | +15 % / +9 % |
| Cuerda floja | +30 % de puntos | +90 % de puntos | −2 turnos en cada tablero | +17 % / +12 % |
| Temerario | +50 % de puntos | +90 % de puntos | No puedes usar pistas | +22 % / +10 % |
| Ofrenda | +25 % de puntos el resto de la partida | +75 % de puntos el resto de la partida | Pierdes 10 % de tus puntos ahora | +22 % / +5 % |
| Péndulo roto | +3 turnos extra en cada tablero | +9 turnos extra en cada tablero | −8 % de puntos en cada tablero | +0 % / −0 % |
| Abismo | +60 % de puntos en los 3 últimos tableros (19–21) | +90 % de puntos en los 3 últimos tableros (19–21) | Pierdes 10 % de tus puntos ahora | +8 % / +7 % |
| Frenesí | +32 % de puntos del nivel 12 al 21 | +90 % de puntos del nivel 12 al 21 | −1 turno en cada tablero | +12 % / +13 % |
| Reencarnación | Desbloquea 1 revivir y +1 pista ahora | Desbloquea 1 revivir y +3 pistas ahora | −2 turnos en cada tablero | −3 % / −2 % |
| Codicia | +28 % de puntos | +84 % de puntos | Pierdes 1 pista al cerrar cada tramo | +16 % / +12 % |
| Trueque | +4 turnos extra en cada tablero | +12 turnos extra en cada tablero | No puedes usar pistas | −3 % / −1 % |
| Filo | +25 % de puntos en tableros Perfectos | +75 % de puntos en tableros Perfectos | −25 % de puntos en los que no lo son | +15 % / +8 % |
| Hoguera | +2 turnos en cada tablero por cada pista quemada (máx. +4) | = | Quemas todas tus pistas al elegirla | +1 % / −1 % |
| Diezmo | +3 pistas ahora y +1 pista al cerrar cada tramo | +9 pistas ahora y +3 pistas al cerrar cada tramo | −10 % de puntos en cada tablero | +4 % / +0 % |
| Bruma | +25 % de puntos | +75 % de puntos | Cada pista gasta 2 | +13 % / +9 % |
| Botín | Ganas ahora 3 veces los puntos base de un tablero | = | −1 turno en cada tablero | +2 % / +8 % |
| Usura | +3 turnos en cada tablero | +9 turnos en cada tablero | Pierdes 2 % de tus puntos al cerrar cada tramo | +2 % / −1 % |
| Espejo roto | +1 pista cada vez que superes un tablero | +3 pistas cada vez que superes un tablero | −2 turnos en cada tablero | +12 % / +0 % |

## Desafíos (12)

| Carta | Meta y premio (tramo 1 → 6) | Si falla | Impacto T1 / T6 (por habilidad en T4) |
| --- | --- | --- | --- |
| Todo o nada | Perfecto en el próximo tablero: +80 % de tus puntos → +30 % | la partida termina | −5 % / +14 % (+2 % / +9 % / +16 %) |
| Sangre fría | Perfecto en los 2 tableros siguientes: +120 % de tus puntos → +40 % | la partida termina | −10 % / +17 % (−1 % / +8 % / +22 %) |
| Racha de fuego | Perfecto en los 3 tableros siguientes: +120 % de tus puntos → +40 % | Si falla uno, pierdes el 60 % | +11 % / +8 % (−1 % / +11 % / +26 %) |
| Doble o nada | Perfecto en el próximo tablero: +50 % de tus puntos → +20 % | Si no, pierdes el 50 % | +4 % / +8 % (+1 % / +7 % / +11 %) |
| Precisión | Los 2 tableros siguientes con 1 movimiento de más como mucho: +50 % de tus puntos → +20 % | Si no, pierdes el 40 % | +4 % / +8 % (+0 % / +6 % / +11 %) |
| Cadena | Mantén la racha en los 3 tableros siguientes: +60 % de tus puntos → +20 % | Si se rompe, pierdes el 50 % | +6 % / +6 % (−1 % / +7 % / +15 %) |
| Voto de silencio | Supera los 3 tableros siguientes sin pedir pista: +40 % de tus puntos → +15 % | Si pides una, pierdes el 40 % | +6 % / +7 % (+7 % / +8 % / +10 %) |
| Sin red | Supera los 2 tableros siguientes sin usar tu poder: +30 % de tus puntos → +10 % | Si lo usas, pierdes el 30 % | +3 % / +4 % (+3 % / +6 % / +8 %) |
| Margen de oro | Termina el próximo tablero con 5 o más turnos de sobra: +30 % de tus puntos → +10 % | Si no, pierdes el 40 % | +4 % / +5 % (+4 % / +7 % / +7 %) |
| Balanza | Próximo tablero con 2 movimientos de más como mucho: +20 % de tus puntos → +5 % | Si no, pierdes el 20 % | +2 % / +2 % (+2 % / +4 % / +5 %) |
| Promesa | Llega al final (nivel 21) sin pedir pistas: +60 % de tus puntos → +20 % | Si pides una, pierdes el 40 % | +13 % / +10 % (−0 % / +6 % / +19 %) |
| Prueba de fuego | Si superas el próximo tablero: +40 % de tus puntos → +15 % | El próximo tablero tiene 4 turnos menos | +4 % / +9 % (+6 % / +9 % / +10 %) |
