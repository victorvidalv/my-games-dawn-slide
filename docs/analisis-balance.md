# Análisis de balance — DAWNSLIDE (estado actual)

Estado del juego tras el commit `678ff92`. Todo se mide con el modelo determinista de `src/game/balance.js`, que juega
con las **reglas reales** del juego (`runGain` para los puntos, `fateTurns`/`fatePoints` para las cartas, `settleVows` para
los Desafíos). Habilidad del jugador simulado: 0,4 casual · 0,6 media · 0,8 buena · 0,92 experta · 0,97 casi perfecta.
El modelo sirve para **comparar opciones**, no para predecir puntajes exactos: el jugador simulado hace Perfecto más a
menudo que una persona, así que sus puntajes y sus apuestas ganadas salen algo inflados.

Cómo repetir las mediciones:

| Qué | Comando |
| --- | --- |
| Paridad de héroes y modificadores | `npm run balance:heroes -- '{}' 400` |
| Impacto de cada carta en cada tramo | `node scripts/fate-tiers.mjs 100 salida.json` (y `node scripts/fate-doc.mjs salida.json`) |
| Estrategias de elección de cartas | `node scripts/analyze-balance.mjs 300 pick` |
| Máximos teóricos | `npm run rank-max` |
| Tramos del rango | `node scripts/rank-balance.mjs 3000 400` |

## 1. Resumen

| Objetivo | Estado |
| --- | --- |
| Los tres héroes logran puntajes parecidos | ✅ ±5 % de la media en Estándar y Difícil; ±6 % en Experto desde habilidad 0,8 |
| Los tres pueden alcanzar un máximo parecido | ✅ Lía +6 % sobre Jean y Juth (arriesga la Llamarada) |
| Cada dificultad da un puntaje acorde | ✅ Difícil ≈1,8× y Experto ≈2,7× el puntaje de Estándar para un buen jugador |
| Bendición = segura · Pacto = ganas y pagas · Desafío = apuesta | ✅ un trío siempre trae una de cada; las apuestas premian la habilidad |
| Las cartas tardías no quedan inútiles | ✅ escalan con el tramo (Bendiciones y Pactos ×1 → ×3; apuestas ×2 → ×0,7) |
| Rango repartido como antes | ✅ S+ ≈1 % · S ≈2 % · A ≈8–10 % · B ≈28 % de las partidas |

## 2. Héroes

Kit actual (Poder / Bendición / Pacto):

| Héroe | ⚡ Poder | ✨ Bendición | 🩸 Pacto |
| --- | --- | --- | --- |
| Lía | Llamarada: al empezar el tablero, límite = mínimo y sin pistas → +30 % del puntaje base | Medallón solar: +5 turnos y cada movimiento de más resta la mitad de puntos | −1 pista inicial |
| Jean | Rebobinar ~⅓ de los movimientos (2 usos en tableros largos) | Reloj de arena: +1 turno | −25 % de puntos en los tableros donde rebobina |
| Juth | Trazar destino: ~25 % de los pasos que faltan | Farol: +3 pistas iniciales | −1 turno y −10 % si pide pista |

Puntaje medio (400 partidas por celda, cartas elegidas mitad para sobrevivir y mitad por puntos) y brecha frente a la media
de los tres:

| Modificador | hab. | Lía | Jean | Juth | Brecha L / J / T |
| --- | --- | --- | --- | --- | --- |
| Estándar | 0,60 | 27,6 k | 29,3 k | 30,9 k | −6 / 0 / +6 % |
| Estándar | 0,80 | 34,5 k | 36,8 k | 37,7 k | −5 / +1 / +4 % |
| Estándar | 0,92 | 40,2 k | 41,4 k | 42,3 k | −3 / 0 / +2 % |
| Difícil | 0,60 | 34,4 k | 37,1 k | 35,0 k | −3 / +5 / −1 % |
| Difícil | 0,80 | 55,4 k | 60,3 k | 60,2 k | −6 / +3 / +3 % |
| Difícil | 0,92 | 71,5 k | 74,6 k | 74,8 k | −3 / +1 / +2 % |
| Experto | 0,60 | 31,8 k | 36,2 k | 38,3 k | −10 / +2 / +8 % |
| Experto | 0,80 | 73,6 k | 77,4 k | 83,0 k | −6 / −1 / +6 % |
| Experto | 0,92 | 110,2 k | 116,0 k | 119,2 k | −4 / +1 / +4 % |

- **Supervivencia** (niveles alcanzados de 21, habilidad 0,6): Estándar 20,0 / 19,5 / 19,3 · Difícil 16,5 / 16,8 / 15,4 ·
  Experto 11,1 / 12,2 / 11,5 (Lía / Jean / Juth). Jean es el más seguro; Lía, con +5 turnos, ya no queda atrás.
- **Lía** es la apuesta: la Llamarada solo compensa cuando el jugador confía en hacer Perfecto (el jugador simulado la
  enciende por valor esperado: pide ~97 % de confianza al principio y ~75 % en el último tablero).
- La única celda floja es Experto con habilidad 0,4–0,6 (Lía −9/−10 %), un perfil que rara vez llega a desbloquear Experto.

Máximo teórico (todos los tableros en Perfecto, mejores Bendiciones y Pactos, sin Desafíos):

| Modificador | Lía | Jean | Juth |
| --- | --- | --- | --- |
| Estándar | 94,6 k | 89,4 k | 89,4 k |
| Difícil | 170,9 k | 159,8 k | 159,8 k |
| Experto | 284,0 k | 263,4 k | 263,4 k |

## 3. Modificadores de dificultad

Multiplicador de puntos: Estándar ×1 · Difícil ×1,3 · Experto ×1,7, además de tableros más largos y menos margen.

| hab. | Estándar | Difícil | Experto | Difícil / Estándar | Experto / Estándar |
| --- | --- | --- | --- | --- | --- |
| 0,60 | 29,3 k | 35,5 k | 35,4 k | 1,2× | 1,2× |
| 0,80 | 36,3 k | 58,6 k | 78,0 k | 1,6× | 2,1× |
| 0,92 | 41,3 k | 73,6 k | 115,1 k | 1,8× | 2,8× |

(Media de los tres héroes.) El máximo teórico sube igual: 1,8× y 3,0×. Para un jugador medio, Difícil y Experto dan poco
más que Estándar pero terminan muchas menos partidas (43 % y 12 % frente a 83 %): subir de dificultad es una apuesta que
solo rinde jugando bien, que es lo buscado.

## 4. Cartas del destino

60 cartas: **30 Bendiciones · 18 Pactos · 12 Desafíos**. Cada trío trae una de cada categoría, y la Bendición y el Pacto
son de familias distintas (puntaje frente a margen). Pasan 18 por partida; cada carta sale en ~30 % de las partidas. La
lista completa, con el efecto en el tramo 1 y en el 6 y el impacto medido de cada una, está en `docs/cartas-de-efecto.md`.

**Escala por tramo.** Las ganancias de Bendiciones y Pactos se multiplican ×1 · ×1,1 · ×1,25 · ×1,5 · ×2 · ×3 según el
tramo en que se eligen (los costos no cambian). Las apuestas de los Desafíos, al revés: ×2 · ×1,5 · ×1,2 · ×1 · ×0,85 ·
×0,7, porque son un % de los puntos actuales y al principio hay pocos.

Impacto medio (cuánto sube el puntaje de la partida tomando solo esa carta, media de héroes, modificadores y habilidades):

| Categoría | Tramo 1 | Tramo 3 | Tramo 6 | Tramo 6 / tramo 1 |
| --- | --- | --- | --- | --- |
| Bendiciones | +8,8 % | +7,3 % | +3,1 % | 0,36 |
| Pactos | +10,5 % | +9,9 % | +5,5 % | 0,52 |
| Desafíos | +3,3 % | +6,6 % | +8,1 % | 2,4 |

- Sin la escala, una Bendición del tramo 6 rendía ~15 % de lo que rinde en el tramo 1; con ella, ~36 % (con 6 veces más
  poder por tablero). Las tempranas siguen pesando más en total: definen el estilo de la partida.
- Los Desafíos ganan peso al final: es el momento de apostar.
- **Por habilidad** (Desafíos tomados en el tramo 4, hab. 0,6 / 0,8 / 0,92): +1,8 / +7,2 / +13,2 % de media. Los que
  terminan la partida al fallar castigan al jugador medio: Todo o nada −5 % en el tramo 1, Sangre fría −10 %.

Más fuertes y más flojas (impacto en el tramo 1 / tramo 6):

| Categoría | Más fuertes | Más flojas |
| --- | --- | --- |
| Bendiciones | Corona +17 / +7 % (solo desde el tramo 4) · Reloj de oro +15 / +6 % · Gema +15 / +7 % · Gran tablero +11 / +10 % | Alba +3 / 0 % · Impulso +3 / 0 % · Fénix +1 / −3 % · Vínculo 0 % sola |
| Pactos | Juramento +34 / +10 % · Temerario +22 / +10 % · Cuerda floja +18 / +12 % · Codicia +16 / +12 % | Hoguera +1 / −1 % · Péndulo roto 0 % · Trueque −3 / −1 % · Reencarnación −3 / −2 % |
| Desafíos | Promesa +13 / +10 % · Racha de fuego +11 / +8 % · Voto de silencio +6 / +7 % | Balanza +2 / +3 % · Sin red +3 / +4 % |

Las «flojas» de margen (Fénix, Reencarnación, Trueque, Péndulo roto, Hoguera) apenas suben el puntaje medio porque su
valor es sobrevivir: rinden en jugadores de habilidad baja y en Experto. Vínculo solo vale con Pactos.

## 5. Estrategia de elección de cartas

Media de héroes, habilidades 0,6–0,92:

| Elección | Estándar | Difícil | Experto |
| --- | --- | --- | --- |
| Sobrevivir | 20,5 niv · 31,1 k · 94 % gana | 19,5 · 51,2 k · 82 % | 17,4 · 71,9 k · 62 % |
| Puntos primero | 20,1 · 40,2 k · 89 % | 18,3 · 60,8 k · 67 % | 15,6 · 80,6 k · 46 % |
| Al azar | 19,7 · 40,1 k · 84 % | 17,7 · 60,3 k · 58 % | 15,1 · 78,5 k · 40 % |

Buscar puntos da +12–29 % de puntaje pero termina muchas menos partidas en Difícil y Experto: los Pactos y las apuestas
pesan de verdad. Ninguna estrategia domina.

## 6. Rango y medidor de fin de partida

El medidor muestra lo alcanzado frente al **máximo teórico de tu héroe en tu modificador** (sin Desafíos: ganar apuestas
permite llegar a él o pasarlo; el porcentaje topa en 100 %). La letra sale de ese porcentaje:

| Modificador | S+ | S | A | B |
| --- | --- | --- | --- | --- |
| Estándar | 72 % | 64 % | 54 % | 42 % |
| Difícil | 72 % | 64 % | 53 % | 40 % |
| Experto | 71 % | 63 % | 52 % | 36 % |

En una población mixta (25 % hab. 0,6 · 35 % 0,8 · 28 % 0,92 · 12 % perfectos): S+ 0,8–1,2 % · S 1,7–1,9 % · A 8–10 % ·
B 27–30 % de las partidas. Un jugador perfecto que elige por puntos llega a S+ en 8–15 % de sus partidas y a S o más en
21–45 %, con cualquier héroe.

## 7. Desafío diario

15 tableros (mínimos 3 a 17, 150 movimientos) con 152 turnos en total y un «Rehacer tablero» por Desafío. Probabilidad de
llegar a cada tablero de premio:

| hab. | 13 tableros | 14 | los 15 |
| --- | --- | --- | --- |
| 0,60 | 91 % | 42 % | 0,5 % |
| 0,80 | 99 % | 85 % | 9 % |
| 0,90 | 100 % | 97 % | 34 % |
| 0,95 | 100 % | 99 % | 62 % |

Completar los 15 exige jugar casi perfecto, como debe ser para el sello dorado.

## 8. Pendiente

- **Logros con nombres viejos**: «Brasa intacta» (25 tableros) ahora cuenta tableros ganados con la Llamarada, y
  «Baraja completa» pide 31 cartas distintas pero la marca solo registra las 31 primeras del mazo (las 29 nuevas no
  cuentan). Conviene renombrar el primero y ampliar la marca del segundo.
- **QR a mitad de partida**: el código de guardado no lleva los Desafíos activos ni los turnos de Hoguera.
- El modelo infravalora los usos extra de poder (Eco del poder) y las cartas de supervivencia en puntaje medio:
  conviene contrastarlo con partidas reales.

## Historial

- **Fases 1–5**: rango con techo por camino y héroe; desbloqueos reescalados al Desafío de 15 tableros; ajustes de
  Cosecha, Juramento, Temerario, Respiro, Eco del poder, Abismo y Constelación.
- **Reliquias unidas a los héroes** (`70bb0a0`): cada héroe lleva su don de serie; nace la Llamarada de Lía.
- **Aventura directa a héroes** (`3daef3a`): modificadores Difícil y Experto, cuenta única de puntaje, kit
  Poder / Bendición / Pacto. Medido después: techo de Lía ×2 sobre Jean y brechas de −20 a −60 % en habilidad media.
- **Balance de héroes y 60 cartas** (`17372e0`): kit actual de los tres héroes, simulador con las reglas reales, escala por
  tramo, tres categorías de cartas, Desafíos como apuestas, máximos y rango recalibrados.
- **Controles del tablero** (`678ff92`): Pista · Poder · Ayuda en una fila de íconos (sin efecto en el balance).
