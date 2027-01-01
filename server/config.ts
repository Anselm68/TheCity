// [Romance] age limits and the heat cap of romantic talk (env-overridable). Only what server/naehe.ts needs.

/** the age from which intimacy, affairs and frank talk about love count as adult matters */
export const ROMANCE_ADULT_AGE = Number(process.env.ROMANCE_ADULT_AGE) > 0 ? Number(process.env.ROMANCE_ADULT_AGE) : 18;
/** highest heat of romantic talk: 0 tender and discreet, 1 frank and earthy (never graphic; there is no higher level here) */
export const ROMANCE_HEAT_MAX: 0 | 1 = process.env.ROMANCE_HEAT_MAX?.trim() === "0" ? 0 : 1;
/** the age from which two people may court each other (16–17 year olds: innocent courtship among themselves only) */
export const DATING_MIN_AGE = Number(process.env.DATING_MIN_AGE) >= 16 ? Number(process.env.DATING_MIN_AGE) : 16;
/** last age at which a woman can still conceive (birth roll, talk seeds) */
export const FERTILE_MAX_AGE = 44;
