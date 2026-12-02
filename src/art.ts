// Written by tools/make_art.py: do not edit. How the animations are cut up, in frames (25 a second).
// rise, up and preview are followed in the file by PAD frames of their last picture; the lengths here leave them out.

export const PAD = 25;
export const LOOP = 100;
export const TRANS = 200;
export const FADE_IN = 200;
export const DAWN_STAGES = 24;
export const DUSK_STAGES = 12;
export const RISE = 400;
export const UP = 400;
export const DAY = 100;
export const PREVIEW = 700;
/** The preview's frame where the light reaches the alarm's full warm white. */
export const PREVIEW_SUN = 550;
export const MOON = 200;
export const MOST_STARS = 12;

type Rgb = readonly [number, number, number];
/** The light behind the time (bottom left) at each stage of the dawn and of Wind down, and in the morning. */
export const DAWN_BEHIND_TEXT: readonly Rgb[] = [[1, 0, 0], [7, 1, 0], [27, 4, 1], [55, 10, 1], [78, 17, 2], [102, 24, 3], [126, 34, 5], [143, 41, 6], [162, 52, 8], [179, 62, 10], [193, 72, 12], [205, 82, 15], [214, 92, 19], [225, 106, 25], [234, 119, 32], [242, 133, 39], [247, 148, 50], [250, 163, 62], [252, 179, 76], [254, 195, 93], [255, 210, 115], [255, 224, 136], [255, 236, 161], [255, 245, 190]];
export const DUSK_BEHIND_TEXT: readonly Rgb[] = [[255, 245, 190], [255, 224, 136], [254, 195, 93], [250, 163, 62], [242, 133, 39], [225, 106, 25], [193, 72, 12], [162, 52, 8], [126, 34, 5], [78, 17, 2], [22, 3, 0], [1, 0, 0]];
export const MORNING_BEHIND_TEXT: Rgb = [255, 254, 241];
