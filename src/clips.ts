// Written by tools/make_sounds.py: do not edit. How long each of the app's sounds lasts, in ms.

export const CLIP_MS = {
  chimes1: 2202,
  chimes2: 2498,
  chimes3: 3244,
  chimes4: 3288,
  birds1: 497,
  birds2: 2020,
  birds3: 3061,
  birds4: 3900,
  set: 824,
  off: 826,
  night: 2580,
  okay: 1501,
} as const;

export type Clip = keyof typeof CLIP_MS;
