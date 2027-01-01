// The swipe from the left edge that goes back, as an iPhone does it: which finger movements are that swipe, and which are a scroll or a press.
const EDGE = 28, STARTS = 12, FAR = 70, FLICK = {dx: 30, vx: 0.4};

/** A movement under way (PanResponder's gesture) -> is it a swipe in from the left edge? Clearly sideways, so a scroll stays a scroll. `moveX - dx`: where the finger went down. */
export const fromEdge = ({moveX, dx, dy}) => moveX - dx <= EDGE && dx > STARTS && dx > Math.abs(dy) * 2;
/** The finger is up -> did it go far or fast enough to go back? One that came back does not. */
export const goesBack = ({dx, vx}) => dx > FAR || (dx > FLICK.dx && vx > FLICK.vx);
