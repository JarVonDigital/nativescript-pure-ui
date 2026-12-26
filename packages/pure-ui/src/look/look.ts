/** Sizes in CSS pixels on the web and points in the apps. Colors and fonts are the --pure-* variables of ui.css and web/pure.css. */

/** Four numbers of a CSS or Core Animation timing curve. */
export type Curve = readonly [number, number, number, number];

/** Space. The frame shows through `gap` between panels. */
export const SPACE = {
  gap: 8,
  /** The same on the web where the menu is at the side: more air, so nothing touches. */
  gapWide: 12,
  row: 16, panel: 24, picture: 28,
  /** Between two buttons, between a field and its button, and above a form's buttons. */
  buttons: 8, fieldButton: 12, formButtons: 24,
} as const;

/** Corners. `tail` is the small corner of a chat bubble that touches the next one. */
export const CORNER = { control: 9, block: 12, button: 16, panel: 22, phonePicture: 28, bubble: 20, tail: 6 } as const;

/** Heights and widths that repeat. */
export const SIZE = {
  /** The smallest thing anyone presses. */
  press: 44,
  /** The same for a finger on the web. */
  pressTouch: 48,
  /** A small button beside a row, for a mouse and for a finger. */
  small: 36, smallTouch: 44,
  /** A button that is only an icon. */
  icon: 40, iconTouch: 44,
  /** One line of the menu. */
  menuRow: 40, menuRowTouch: 44,
  /** Beside a button's words. */
  pad: 18, padSmall: 14,
  /** The one main button on a picture panel. */
  action: 48,
  row: 68,
  rowWide: 64,
  menuWidth: 216,
  /** The menu in a narrower window: icons only, one under the other. */
  railWidth: 56,
  /** The row of tabs over a page. Its buttons keep clear of the line under it. */
  strip: 56,
  pictureWidth: 372,
} as const;

/** The thermostat menu: 1 wide ticks every 9, and a needle at the open page. */
export const TICKS = { every: 9, thick: 1, long: 7, needleLong: 16, needleThick: 3, rowMark: 12 } as const;

/** Glass blur, for things that float. `small` is for buttons and tags on a photo. */
export const GLASS = { blur: 22, saturate: 1.7, smallBlur: 14, smallSaturate: 1.5 } as const;

/** Seconds and curves for everything that moves. */
export const MOVE = {
  /** Panels that change place or size. No bounce. */
  panel: { seconds: 0.42, curve: [0.25, 0.2, 0.2, 0.95] as Curve },
  /** The side menu, open to folded and back. */
  fold: 0.34,
  /** The only thing that bounces. */
  needle: { seconds: 0.4, curve: [0.3, 1.35, 0.5, 1] as Curve },
  /** Words inside a panel that stays: the old ones leave, then the new ones come in. */
  wordsOut: 0.09,
  wordsIn: 0.2,
  /** One page's photo fading into the next, in place. */
  photo: 0.45,
} as const;

const curve = (c: Curve) => `cubic-bezier(${c.join(', ')})`;

/** The same values as CSS variables for the web. */
export function lookVars(): Record<`--pure-${string}`, string> {
  return {
    '--pure-gap': `${SPACE.gap}px`,
    '--pure-gap-wide': `${SPACE.gapWide}px`,
    '--pure-press': `${SIZE.press}px`,
    '--pure-press-small': `${SIZE.small}px`,
    '--pure-icon-button': `${SIZE.icon}px`,
    '--pure-menu-row': `${SIZE.menuRow}px`,
    '--pure-press-touch': `${SIZE.pressTouch}px`,
    '--pure-press-small-touch': `${SIZE.smallTouch}px`,
    '--pure-pad': `${SIZE.pad}px`,
    '--pure-pad-small': `${SIZE.padSmall}px`,
    '--pure-action': `${SIZE.action}px`,
    '--pure-row': `${SIZE.rowWide}px`,
    '--pure-menu-width': `${SIZE.menuWidth}px`,
    '--pure-rail-width': `${SIZE.railWidth}px`,
    '--pure-strip': `${SIZE.strip}px`,
    '--pure-picture-width': `${SIZE.pictureWidth}px`,
    '--pure-radius': `${CORNER.block}px`,
    '--pure-radius-small': `${CORNER.control}px`,
    '--pure-radius-button': `${CORNER.button}px`,
    '--pure-radius-panel': `${CORNER.panel}px`,
    '--pure-glass-blur': `blur(${GLASS.blur}px) saturate(${GLASS.saturate})`,
    '--pure-glass-blur-small': `blur(${GLASS.smallBlur}px) saturate(${GLASS.smallSaturate})`,
    '--pure-move': `${MOVE.panel.seconds}s ${curve(MOVE.panel.curve)}`,
    '--pure-move-needle': `${MOVE.needle.seconds}s ${curve(MOVE.needle.curve)}`,
    '--pure-words-out': `${MOVE.wordsOut}s linear`,
    '--pure-words-in': `${MOVE.wordsIn}s linear`,
    '--pure-photo': `${MOVE.photo}s linear`,
  };
}
