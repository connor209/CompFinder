/**
 * Frame one of the splash: the state the launch image and the first painted DOM
 * frame must BOTH be in.
 *
 * On iOS the launch image is a static PNG the system draws before any of our
 * code runs, so the animation cannot start there; it starts from it. The
 * geometry lives here as numbers so the two can't drift apart. Frame one is
 * complete on its own (the name on white, nothing missing), because a slow
 * network leaves the visitor sitting on it.
 */
export const SPLASH = { ground: "#FFFFFF", tagline: "Real eBay UK sold prices" };

/** The mark's type size, as a share of the screen's width. Capped on a desktop, where no PNG comes first. */
export const MARK_SHARE = 0.115;
export const MARK_MAX = 64;
export const frame = (width) => ({ fontSize: Math.round(width * MARK_SHARE) });

/** Milliseconds: the black half tips and settles, the line fades in, the mark travels to the header. */
export const TIMELINE = { tip: 300, taglineIn: 700, handoff: 1500, handoffMs: 220 };

export default { SPLASH, MARK_SHARE, MARK_MAX, frame, TIMELINE };
