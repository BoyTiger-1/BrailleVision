/** A grayscale picture, one float per pixel, 0 (black) to 255. */
export interface Gray { data: Float32Array; w: number; h: number }

/** One braille cell found on a page, in the pixel coordinates of the picture it was found in. */
export interface Cell {
  x: number; y: number;
  /** From the left dot column to the right one. */
  u: [number, number];
  /** From one dot row to the next. */
  v: [number, number];
  /** Probability that each of dots 1-6 is raised. */
  p: number[];
  /** Probability that there is a cell here at all. */
  score: number;
}

/** A cell with its place in the text. `dots` is a bit mask: dot 1 = 1, dot 2 = 2, dot 3 = 4 ... */
export interface PlacedCell extends Cell {
  dots: number;
  /** Estimated chance that this whole cell was read correctly. */
  conf: number;
  /** Empty cells between the previous cell on the line (or the margin) and this one. */
  gap: number;
}

export interface Line { cells: PlacedCell[]; /** true when a new paragraph starts here */ breakBefore: boolean; column: number }

export type Side = 'front' | 'back';
/** How the photo has to be turned to be read: quarter turns, then an optional mirror for the back of the sheet. */
export interface View { turns: 0 | 1 | 2 | 3; mirror: boolean; /** light came from below, so bumps looked like dents */ lowLight: boolean }
