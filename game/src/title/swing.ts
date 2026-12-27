// The timing of the mining on the title: four blows crack a block, it breaks, its ore pops out, and a new block
// takes its place. Pure functions of the time, so the scene and the tests read the same clock.

export const BLOWS = 4;
/** Seconds from one blow to the next, and before the first. */
export const BLOW_S = 0.82;
const FIRST_S = 0.7;
/** How long the block is gone, and the length of the whole round. */
export const GONE_S = 2.2;
export const ROUND_S = FIRST_S + BLOWS * BLOW_S + GONE_S;
/** The part of each blow spent raising the hammer; it falls much faster. */
const RAISE = 0.72;

/** When blow `k` (0 to BLOWS - 1) lands, seconds into the round. */
export const landing = (k: number) => FIRST_S + (k + 1) * BLOW_S - BLOW_S * (1 - RAISE) * 0.5;

export interface MiningState {
  /** The hammer: 0 resting on the rock, 1 raised overhead. */
  raised: number;
  /** Blows landed so far in this round: the cracks in the block. */
  blows: number;
  /** Seconds since the block broke, or -1 while it stands. */
  broken: number;
}

/** The state of the mining at `t` seconds. */
export function mining(t: number): MiningState {
  const s = ((t % ROUND_S) + ROUND_S) % ROUND_S;
  let blows = 0;
  while (blows < BLOWS && s >= landing(blows)) blows++;
  const last = landing(BLOWS - 1);
  let raised = 0;
  const inBlow = (s - FIRST_S) / BLOW_S;
  if (inBlow >= 0 && inBlow < BLOWS) {
    const p = inBlow % 1, fall = (1 - RAISE) * 0.5;
    if (p < RAISE) raised = 0.5 - 0.5 * Math.cos((Math.PI * p) / RAISE);
    else if (p < RAISE + fall) raised = 1 - ((p - RAISE) / fall) ** 2;
  }
  return { raised, blows, broken: blows === BLOWS ? s - last : -1 };
}
