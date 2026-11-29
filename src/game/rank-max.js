/* Máximo de puntos por dificultad: mejor héroe, el don del héroe y 6 cartas con los 21 tableros perfectos.
 * Generado por `npm run rank-max` (scripts/rank-max.mjs); no se edita a mano.
 * `byHero` = el máximo de cada héroe (con su don y sus mejores cartas): el rango se mide contra el de tu héroe. */
export const MAX_SCORE = {
  1: {
    score: 132834,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'cosecha'],
    byHero: {
      lia: {
        score: 132834,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'cosecha'],
      },
      jean: {
        score: 68380,
        relic: 'purse',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'cuerda-floja'],
      },
      van: {
        score: 83108,
        relic: 'lantern',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'maestria'],
      },
    },
  },
  50: {
    score: 235971,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'cuerda-floja'],
    byHero: {
      lia: {
        score: 235971,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'cuerda-floja'],
      },
      jean: {
        score: 120244,
        relic: 'purse',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'vidrio'],
      },
      van: {
        score: 146350,
        relic: 'lantern',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'brillo'],
      },
    },
  },
  75: {
    score: 377334,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'brillo'],
    byHero: {
      lia: {
        score: 377334,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'carga', 'brillo'],
      },
      jean: {
        score: 190891,
        relic: 'purse',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'power-echo'],
      },
      van: {
        score: 232561,
        relic: 'lantern',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'racha-firme'],
      },
    },
  },
};
