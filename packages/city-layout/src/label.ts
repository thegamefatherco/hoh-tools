const LOWER_UPPER = /(?<lower>[a-z])(?<upper>[A-Z])/gu;

/** "Arabia_Petra" -> "Arabia · Petra". Apart from the game data, which is large. */
export const cityLabel = (id: string): string =>
  id.replaceAll("_", " · ").replaceAll(LOWER_UPPER, "$<lower> $<upper>");
