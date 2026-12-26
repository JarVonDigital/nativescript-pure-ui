/** Keeps a word with a hyphen, such as "tune-up", on one line in a narrow card. A word joiner after the hyphen shows nothing. */
export const wholeWords = (text: string): string => text.replace(/(\w)-(?=\w)/g, '$1-\u2060');
