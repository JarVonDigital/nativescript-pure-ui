import type { IconName } from './icons.ts';

/** Apple's names for icons, and the drawing `installIcons()` shows for each. An app adds its own to these. */
export const APPLE_NAMES: Record<string, IconName> = {
  // Places and pages
  house: 'home-simple-door', calendar: 'calendar', tray: 'chat-lines', 'person.2': 'group', 'person.3': 'community', 'person.3.fill': 'community',
  'dollarsign.circle': 'cash', megaphone: 'megaphone', gearshape: 'settings', checklist: 'task-list', shippingbox: 'box-iso', iphone: 'smartphone-device',
  'wrench.and.screwdriver': 'wrench', 'doc.text': 'page', signature: 'design-nib', book: 'open-book', 'book.pages': 'open-book', 'book.closed': 'book',
  'text.book.closed': 'book', 'book.closed.fill': 'book-solid', 'books.vertical': 'book-stack', 'books.vertical.fill': 'book-stack', 'note.text': 'notes',
  'note.text.badge.plus': 'notes', 'arrow.left.arrow.right': 'data-transfer-both', 'chart.bar.doc.horizontal': 'reports', 'lock.doc': 'privacy-policy',
  'person.crop.rectangle.stack': 'user-square', 'building.columns': 'bank', 'building.2': 'building', 'photo.on.rectangle': 'media-image-list', photo: 'media-image',
  magnifyingglass: 'search', envelope: 'mail', 'person.badge.key': 'user-badge-check', moon: 'half-moon', 'sun.max': 'sun-light', 'sun.max.fill': 'sun-light',
  'clock.arrow.circlepath': 'clock-rotate-right', graduationcap: 'graduation-cap', 'questionmark.circle': 'help-circle', 'questionmark.bubble': 'chat-bubble-question', globe: 'globe',
  // A selected tab is tinted, so it keeps its line where Iconoir has no filled drawing.
  'house.fill': 'home-simple-door', 'person.2.fill': 'group', 'gearshape.fill': 'settings',
  // What a button does
  plus: 'plus', minus: 'minus', ellipsis: 'more-horiz', 'ellipsis.circle': 'more-horiz', 'line.3.horizontal': 'menu', 'line.3.horizontal.decrease': 'filter-list', 'slider.horizontal.3': 'filter-list',
  sparkles: 'sparks', mic: 'microphone', phone: 'phone', message: 'chat-bubble-empty', 'arrow.triangle.turn.up.right.diamond': 'map-pin', pencil: 'edit-pencil',
  highlighter: 'edit-pencil', printer: 'printer', 'doc.on.doc': 'copy', trash: 'trash', 'square.and.pencil': 'edit', 'square.and.arrow.up': 'share-ios',
  'square.and.arrow.down': 'download', 'arrow.down.circle': 'download-circle', 'arrow.clockwise': 'refresh', 'arrow.triangle.2.circlepath': 'refresh-double', 'arrow.counterclockwise': 'undo-circle',
  'arrow.uturn.backward': 'undo', 'arrow.uturn.forward': 'redo', repeat: 'repeat', play: 'play', 'play.fill': 'play-solid', pause: 'pause', 'pause.fill': 'pause-solid',
  bookmark: 'bookmark', 'bookmark.fill': 'bookmark-solid', pin: 'pin', 'pin.fill': 'pin-solid', target: 'target', paperplane: 'send', archivebox: 'archive', folder: 'folder', 'folder.badge.plus': 'folder-plus',
  link: 'link', 'personalhotspot.slash': 'link-slash', lock: 'lock', eye: 'eye', 'eye.slash': 'eye-closed', 'plus.magnifyingglass': 'zoom-in', viewfinder: 'maximize',
  'arrow.up.left.and.arrow.down.right': 'enlarge', 'arrow.down.right.and.arrow.up.left': 'reduce', 'sidebar.left': 'sidebar-collapse', 'sidebar.right': 'sidebar-expand', 'square.grid.2x2': 'view-grid',
  textformat: 'text', 'textformat.size': 'text-size', bold: 'bold', italic: 'italic', 'list.bullet': 'list', 'text.alignleft': 'align-left', 'text.aligncenter': 'align-center', 'text.alignright': 'align-right',
  crop: 'crop', paintpalette: 'palette', 'drop.halffull': 'fill-color', 'circle.lefthalf.filled': 'droplet-half', 'arrow.up.and.down.and.arrow.left.and.right': 'drag',
  'rectangle.split.2x2': 'view-structure-up', aspectratio: 'frame-simple', 'plus.square.on.square': 'copy', 'stop.fill': 'square', 'calendar.day.timeline.left': 'calendar',
  // Facts and small signs
  person: 'user', 'person.crop.circle': 'profile-circle', mappin: 'map-pin', clock: 'clock', doc: 'empty-page', 'info.circle': 'info-circle', checkmark: 'check', 'checkmark.circle': 'check-circle',
  'exclamationmark.triangle': 'warning-triangle', xmark: 'xmark', star: 'star', 'star.fill': 'star-solid', square: 'square', circle: 'circle', triangle: 'triangle', 'checkmark.seal': 'badge-check', 'arrow.up': 'arrow-up', 'arrow.down': 'arrow-down', 'arrow.left': 'arrow-left', 'arrow.right': 'arrow-right',
  'chevron.left': 'nav-arrow-left', 'chevron.backward': 'nav-arrow-left', 'chevron.right': 'nav-arrow-right', 'chevron.forward': 'nav-arrow-right', 'chevron.up': 'nav-arrow-up', 'chevron.down': 'nav-arrow-down',
  'chevron.up.chevron.down': 'arrow-separate-vertical',
};

/** Signs drawn small in the middle of their square. In a page they lose the empty edge, or they would look tiny beside Apple's sizes. */
export const SMALL: ReadonlySet<string> = new Set(['xmark', 'check', 'nav-arrow-left', 'nav-arrow-right', 'nav-arrow-up', 'nav-arrow-down']);
