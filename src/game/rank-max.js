/* Máximo de puntos por dificultad: mejor héroe, el don del héroe y 6 cartas con los 21 tableros perfectos.
 * Generado por `npm run rank-max` (scripts/rank-max.mjs); no se edita a mano.
 * `byHero` = el máximo de cada héroe (con su don y sus mejores cartas): el rango se mide contra el de tu héroe. */
export const MAX_SCORE = {
  1: {
    score: 106650,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'vidrio'],
    byHero: {
      lia: {
        score: 106650,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'vidrio'],
      },
      jean: {
        score: 75744,
        relic: 'purse',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'cuerda-floja'],
      },
      van: {
        score: 79428,
        relic: 'lantern',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'maestria'],
      },
    },
  },
  50: {
    score: 151469,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'brillo'],
    byHero: {
      lia: {
        score: 151469,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'brillo'],
      },
      jean: {
        score: 107188,
        relic: 'purse',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'vidrio'],
      },
      van: {
        score: 112409,
        relic: 'lantern',
        cards: ['temerario', 'juramento', 'racha-larga', 'destello', 'cosecha', 'brillo'],
      },
    },
  },
  75: {
    score: 195113,
    hero: 'lia',
    relic: 'sun',
    cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'brillo'],
    byHero: {
      lia: {
        score: 195113,
        relic: 'sun',
        cards: ['temerario', 'racha-larga', 'destello', 'frenesi', 'cosecha', 'brillo'],
      },
      jean: {
        score: 137796,
        relic: 'purse',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'power-echo'],
      },
      van: {
        score: 144518,
        relic: 'lantern',
        cards: ['juramento', 'temerario', 'racha-larga', 'destello', 'cosecha', 'racha-firme'],
      },
    },
  },
};
