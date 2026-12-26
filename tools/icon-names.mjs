// Which Iconoir drawings (https://iconoir.com) the library ships, under Iconoir's own names. After a change: `node tools/make-icons.mjs`.
export const REGULAR = `
  home-simple-door calendar chat-lines group community cash megaphone settings task-list box-iso smartphone-device wrench design-nib book
  open-book book-stack data-transfer-both reports privacy-policy bank building user-badge-check half-moon sun-light clock-rotate-right
  graduation-cap help-circle chat-bubble-question globe user-square notes
  plus minus xmark check search menu filter-list sparks microphone phone mail chat-bubble-empty map-pin edit-pencil edit printer copy
  trash download download-circle upload share-ios refresh refresh-double restart repeat play pause maximize archive send more-horiz bookmark pin
  user profile-circle clock empty-page page info-circle check-circle minus-circle warning-triangle star
  nav-arrow-left nav-arrow-right nav-arrow-up nav-arrow-down arrow-separate-vertical arrow-left arrow-right arrow-up arrow-down
  media-image-list media-image movie text text-size bold italic list align-left align-center align-right undo redo undo-circle link link-slash
  lock eye eye-closed folder folder-plus view-grid enlarge reduce zoom-in sidebar-collapse sidebar-expand square circle
  triangle crop palette fill-color droplet-half badge-check drag view-structure-up frame-simple kanban-board
  comp-align-left align-horizontal-centers comp-align-right comp-align-top align-vertical-centers comp-align-bottom
  align-horizontal-spacing align-vertical-spacing cursor-pointer union intersect exclude square-dashed paste-clipboard cut
  design-pencil ease-curve-control-points prohibition hexagon code-brackets-square drag-hand-gesture component magnet ruler key cpu
  color-picker flip
`.trim().split(/\s+/);

/** Filled drawings, named with "-solid" at the end. */
export const SOLID = ['book', 'bookmark', 'pin', 'play', 'pause', 'star'];

/** What Iconoir has no drawing for, drawn on its 24 by 24 square and in its line. */
export const OWN = {
  'page-down': 'M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25L20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4ZM16 2V6H20M12 10V17M9 14L12 17L15 14',
  target: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12.01L12.01 12',
  // For a drawing tool: order, groups, paths and shapes.
  layers: 'M12 3L2.5 8L12 13L21.5 8ZM2.5 12L12 17L21.5 12M2.5 16L12 21L21.5 16',
  shapes: 'M12 3L16.5 10H7.5ZM3.5 14H10V20.5H3.5ZM14 17.25a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0-6.5 0',
  'bring-to-front': 'M8 8H16V16H8ZM4 11V4H11M20 13V20H13',
  'send-to-back': 'M3.5 3.5H10.5V10.5H3.5ZM13.5 13.5H20.5V20.5H13.5ZM14 6H18V10M6 14V18H10',
  'group-objects': 'M3 7V3H7M17 3H21V7M21 17V21H17M7 21H3V17M7 7H13V12H7ZM16 11H17V17H10V15',
  'ungroup-objects': 'M4 4H12V11H4ZM12 14H20V20H12Z',
  'arrow-big-right': 'M3 9H12V4.5L20.5 12L12 19.5V15H3Z',
  'square-round-corner': 'M3 3H11A10 10 0 0 1 21 13V21H3Z',
  'lock-open': 'M8 12V8C8 5.33 9.2 4 12 4C14 4 15.2 4.8 15.7 6.2M6.6 12H17.4C17.73 12 18 12.27 18 12.6V19.4C18 19.73 17.73 20 17.4 20H6.6C6.27 20 6 19.73 6 19.4V12.6C6 12.27 6.27 12 6.6 12Z',
  'folder-down': 'M2 19.4V4.6C2 4.27 2.27 4 2.6 4H8.78C8.92 4 9.06 4.05 9.17 4.14L12.33 6.86C12.44 6.95 12.58 7 12.72 7H21.4C21.73 7 22 7.27 22 7.6V19.4C22 19.73 21.73 20 21.4 20H2.6C2.27 20 2 19.73 2 19.4ZM12 10.5V16.5M9.5 14L12 16.5L14.5 14',
  slash: 'M4 20L20 4',
  'flip-vertical': 'M3 9.5L20.5 9.5L20.5 3ZM3 14.5H6M9 14.5H12M15 14.5H18M20.5 14.5V17M20.5 19.5V21L18 20.1M15 19L12 17.9M9 16.7L6 15.6',
  'spline-pointer': 'M3 15C3 8 8 3 15 3M1.5 15H4.5V18H1.5ZM15 1.5H18V4.5H15ZM10 10L21 13.5L16.2 16.2L13.5 21Z',
  brush: 'M9.5 14.5L18.6 3.6A1.6 1.6 0 0 1 21 5.8L11.5 16.2ZM9.5 14.5C6.5 14 5 15.5 5 17.5C5 19 4 20 2.5 20.3C6 22.3 11.5 21 11.5 16.2',
  contrast: 'M3.5 3.5H20.5V20.5H3.5ZM7 3.5V20.5M10.5 3.5V20.5M15 3.5V20.5',
  slice: 'M3 21L14.5 9.5M12.5 7.5L18 2.5C22 6 21.5 10.5 16.5 13.5Z',
  subtract: 'M3.6 3H14.4A.6 .6 0 0 1 15 3.6V9H9V15H3.6A.6 .6 0 0 1 3 14.4V3.6A.6 .6 0 0 1 3.6 3ZM18 9H21V12M21 18V21H18M12 21H9V18',
  'square-split-horizontal': 'M9.5 4H4V20H9.5M14.5 4H20V20H14.5M12 2.5V21.5',
  tangent: 'M2 9H22M12 9A6.5 6.5 0 1 0 12.01 9M2 7.5V10.5M22 7.5V10.5',
  combine: 'M3 3H14V10H21V21H10V14H3ZM6 7L8.5 9.5M15.5 14.5L18 17',
  'grid-3x3': 'M3.5 3.5H20.5V20.5H3.5ZM9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5',
  'vector-square': 'M6.5 5H17.5M6.5 19H17.5M5 6.5V17.5M19 6.5V17.5M3.5 3.5H6.5V6.5H3.5ZM17.5 3.5H20.5V6.5H17.5ZM3.5 17.5H6.5V20.5H3.5ZM17.5 17.5H20.5V20.5H17.5Z',
};
