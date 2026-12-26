/**
 * Where a photo goes so it covers a panel and `focus` (0 to 100, how far across the person stands) stays in view.
 * It hangs from the top. Pass the tallest height the panel has had, so the photo keeps its size while the panel folds.
 */
export function photoFit(photo: { width: number; height: number }, panel: { width: number; height: number }, focus: number): { width: number; height: number; left: number } {
  if (!(photo.width > 0) || !(photo.height > 0)) return { width: panel.width, height: panel.height, left: 0 };
  const scale = Math.max(panel.width / photo.width, panel.height / photo.height);
  const width = photo.width * scale;
  const past = Math.min(100, Math.max(0, focus)) / 100;
  return { width, height: photo.height * scale, left: (panel.width - width) * past || 0 };
}
