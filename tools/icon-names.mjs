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
  triangle crop palette fill-color droplet-half badge-check drag view-structure-up frame-simple
`.trim().split(/\s+/);

/** Filled drawings, named with "-solid" at the end. */
export const SOLID = ['book', 'bookmark', 'pin', 'play', 'pause', 'star'];

/** What Iconoir has no drawing for, drawn on its 24 by 24 square and in its line. */
export const OWN = {
  'page-down': 'M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25L20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4ZM16 2V6H20M12 10V17M9 14L12 17L15 14',
  target: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12.01L12.01 12',
};
