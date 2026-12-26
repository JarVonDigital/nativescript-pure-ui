/**
 * iPhone Duo outer-display geometry per interface orientation. Pure functions (no NativeScript), so it is unit tested.
 *
 * Measured on the Duo simulator (folded, 466x678 pt portrait):
 * - The display's large corners (about 59 pt) are the two on the device's right edge in portrait; the other two are small.
 *   Turning the device moves them with it: portrait -> right edge, landscapeRight -> bottom, landscapeLeft -> top,
 *   upside down -> left edge.
 * - The system column (84 pt safe-area inset) holds the camera circle. Portrait and landscapeRight: right column;
 *   landscapeLeft and upside down: left column. The camera sits at the bottom end of the column in landscapeRight and
 *   upside down, so a corner control must not go in that bottom corner.
 *
 * Reuse: anything that sits in a screen corner on the outer display (docks, floating buttons) takes its corner radii and its
 * side from here instead of hard-coding one pose.
 */

export type Edge = 'top' | 'right' | 'bottom' | 'left';
export type Side = 'left' | 'right';

/** UIInterfaceOrientation raw values. */
export const ORIENTATION = { portrait: 1, portraitUpsideDown: 2, landscapeLeft: 3, landscapeRight: 4 } as const;

export interface DuoPose {
  /** The screen edge whose two corners are the display's large ones. */
  bigEdge: Edge;
  /** Which bottom corner a corner control takes: the one away from the camera. */
  dockSide: Side;
}

export interface CornerRadii { topLeft: number; topRight: number; bottomRight: number; bottomLeft: number }

/** The card's own corner radius, and the display's small corner on the Duo. */
export const SMALL_CORNER = 22;

/** The Duo outer display's small corners are square. */
export const DUO_SMALL_CORNER = 0;

/** The Duo outer display's large corner radius (pt), measured on the simulator; used where the OS does not report it. */
export const DUO_LARGE_CORNER = 59;

/** Distance (pt) from the screen edge to the centre line of the status controls in the system column (camera, clock, ring), measured on the simulator. */
export const COLUMN_CENTER = 48;

/** The tab rail's capsule in the system column (pt), measured on the simulator: sheets put their own buttons in the same place. */
export const RAIL_WIDTH = 48;
export const RAIL_STEP = 50;
export const RAIL_BOTTOM = 24;

/** A side inset difference at least this big (pt) means the display has a system column on one side only: the Duo. */
export const COLUMN_INSET = 60;

/** Pose for an interface orientation (unknown values read as portrait). */
export function duoPose(orientation: number): DuoPose {
  switch (orientation) {
    case ORIENTATION.landscapeRight: return { bigEdge: 'bottom', dockSide: 'left' };
    case ORIENTATION.landscapeLeft: return { bigEdge: 'top', dockSide: 'right' };
    case ORIENTATION.portraitUpsideDown: return { bigEdge: 'left', dockSide: 'right' };
    default: return { bigEdge: 'right', dockSide: 'right' };
  }
}

/**
 * True when the safe-area insets show a Duo-style system column (one side much larger than the other). Ordinary phones are
 * symmetric (portrait 0/0, landscape notch side both equal), so they get one uniform radius instead.
 */
export function isColumnDisplay(insets: { left: number; right: number }): boolean {
  return Math.abs(insets.left - insets.right) >= COLUMN_INSET;
}

/** Radii for a rectangle that fills the screen. `bigEdge` null: every corner is `big` (symmetric display); else the other two are `small` (square on the Duo). */
export function cornerRadii(bigEdge: Edge | null, big: number, small: number = DUO_SMALL_CORNER): CornerRadii {
  if (!bigEdge) return { topLeft: big, topRight: big, bottomRight: big, bottomLeft: big };
  return {
    topLeft: bigEdge === 'top' || bigEdge === 'left' ? big : small,
    topRight: bigEdge === 'top' || bigEdge === 'right' ? big : small,
    bottomRight: bigEdge === 'bottom' || bigEdge === 'right' ? big : small,
    bottomLeft: bigEdge === 'bottom' || bigEdge === 'left' ? big : small,
  };
}

/**
 * Radii for a control tucked into the `side` bottom corner: its outer corner is the display's corner (square where the
 * display is square), the other three are `inner` (the card's own 22 pt).
 */
export function dockRadii(bigEdge: Edge | null, side: Side, big: number, displaySmall: number = DUO_SMALL_CORNER, inner: number = SMALL_CORNER): CornerRadii {
  const screen = cornerRadii(bigEdge, big, displaySmall);
  return {
    topLeft: inner,
    topRight: inner,
    bottomLeft: side === 'left' ? screen.bottomLeft : inner,
    bottomRight: side === 'right' ? screen.bottomRight : inner,
  };
}

/**
 * Radii for a card that is flush with the bottom and side edges of the screen but stops short of the top (an 80 % sheet):
 * the top corners are the sheet's own (`top`), the bottom corners are the display's.
 */
export function sheetRadii(bigEdge: Edge | null, big: number, top: number = SMALL_CORNER, displaySmall: number = DUO_SMALL_CORNER): CornerRadii {
  const screen = cornerRadii(bigEdge, big, displaySmall);
  return { topLeft: top, topRight: top, bottomLeft: screen.bottomLeft, bottomRight: screen.bottomRight };
}
