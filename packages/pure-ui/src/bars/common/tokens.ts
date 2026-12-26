// Constants with provenance.
// HIG-VERIFIED = stated in the Human Interface Guidelines. UNVERIFIED = convention.
// MEASURE items (bar heights, tab bar height, symbol point sizes, minimise thresholds, floating tab
// geometry, safe-area insets) are intentionally NOT constants: read them at runtime from
// contentLayoutGuide / safeAreaInsets / navigationBar.frame (HIG section 10).

export const HIT_TARGET_MIN = 44;          // HIG-VERIFIED section 8
export const HIT_TARGET_ABSOLUTE_MIN = 28; // HIG-VERIFIED section 8 (never used for layout)
export const PADDING_BEZELED = 12;         // HIG-VERIFIED section 8
export const PADDING_UNBEZELED = 24;       // HIG-VERIFIED section 8
export const SPACE_1 = 4, SPACE_2 = 8, SPACE_3 = 12, SPACE_4 = 16, SPACE_5 = 24, SPACE_6 = 32;
export const FONT_BODY = 17;               // HIG-VERIFIED section 6
export const FONT_MIN = 11;                // HIG-VERIFIED section 6
export const TITLE_MAX_GRAPHEMES = 15;     // HIG-VERIFIED section 2
export const MAX_TOOLBAR_GROUPS = 3;       // HIG-VERIFIED section 2
export const MAX_PROMINENT = 1;            // HIG-VERIFIED section 2
export const MAX_TABS_BEFORE_MORE = 5;     // UNVERIFIED convention (HIG sections 3, 10)
export const CLEAR_GLASS_DIM_ALPHA = 0.35; // HIG-VERIFIED section 4
export const CONTRAST_TEXT_SMALL = 4.5;    // HIG-VERIFIED section 8
export const CONTRAST_TEXT_LARGE = 3.0;    // HIG-VERIFIED section 8
export const ACCENT_LIGHT = '#7C3AED';     // app chrome accent
export const ACCENT_DARK = '#C4A1FF';      // app chrome accent
export const ACCENT_LIGHT_HC = '#6D28D9';  // darker purple for high contrast
export const ACCENT_DARK_HC = '#D5B8FF';   // lighter purple for high contrast
export const SYMBOL_STYLE_TAB = 'fill';        // HIG-VERIFIED sections 3, 7
export const SYMBOL_STYLE_TOOLBAR = 'outline'; // HIG-VERIFIED section 7
export const CORNER_RULE = 'concentric: innerRadius = outerRadius - inset'; // HIG-VERIFIED section 2
export const RADIUS_SM = 8, RADIUS_MD = 12, RADIUS_LG = 20, RADIUS_CARD = 16; // design-tokens.scss, app cards only
export const MOTION_FAST = 0.15; // seconds; 0 or fade under Reduce Motion (HIG section 8)
export const MOTION_BASE = 0.25;
export const RESERVED_ELLIPSIS_SYMBOLS = ['ellipsis', 'ellipsis.circle', 'ellipsis.circle.fill']; // HIG-VERIFIED section 1
