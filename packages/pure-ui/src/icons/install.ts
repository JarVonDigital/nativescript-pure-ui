import { ImageSource, isIOS } from '@nativescript/core';
import { APPLE_NAMES, SMALL } from './apple-names';
import { drawingOf, ICON_LINE, IconName } from './icons';

/** The drawings are on a 24-point square. Apple's bars show an image at its own size, and a Mac's are smaller. */
const GRID = 24;
const names: Record<string, IconName> = { ...APPLE_NAMES };
const drawn = new Map<string, UIImage>();

function add(path: UIBezierPath, d: string): UIBezierPath {
  for (const [, op, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const n = rest.trim().split(/\s+/).map(Number);
    if (op === 'M') path.moveToPoint(CGPointMake(n[0], n[1]));
    else if (op === 'L') path.addLineToPoint(CGPointMake(n[0], n[1]));
    else if (op === 'C') path.addCurveToPointControlPoint1ControlPoint2(CGPointMake(n[4], n[5]), CGPointMake(n[0], n[1]), CGPointMake(n[2], n[3]));
    else path.closePath();
  }
  return path;
}

/**
 * The drawing for one of Apple's names, or for a name from the set, `size` points square with `cut` of its 24-point edge
 * left off. Null when there is none. iOS only.
 */
export function drawIcon(name: string, size = NSProcessInfo.processInfo.macCatalystApp ? 20 : GRID, cut = 0): UIImage | null {
  const own = names[name] ?? name, d = drawingOf(own);
  if (!d) return null;
  const key = `${own} ${size} ${cut}`;
  let image = drawn.get(key);
  if (!image) {
    const scale = size / (GRID - 2 * cut), fit = CGAffineTransformMake(scale, 0, 0, scale, -cut * scale, -cut * scale);
    const line = add(UIBezierPath.bezierPath(), d.line);
    line.applyTransform(fit);
    line.lineWidth = ICON_LINE * scale;
    line.lineCapStyle = CGLineCap.kCGLineCapRound;
    line.lineJoinStyle = CGLineJoin.kCGLineJoinRound;
    const shapes = d.fill.map((f) => {
      const shape = add(UIBezierPath.bezierPath(), f);
      shape.usesEvenOddFillRule = true;
      shape.applyTransform(fit);
      return shape;
    });
    image = UIGraphicsImageRenderer.alloc().initWithSize(CGSizeMake(size, size)).imageWithActions(() => {
      for (const s of shapes) s.fill();
      line.stroke();
    }).imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate);
    drawn.set(key, image);
  }
  return image;
}

let installed = false;

/**
 * Shows the set in place of Apple's icons, everywhere the app asks for one by name: bars, menus and sidebar, and `sys://`
 * pictures in pages. `sys://` also takes the set's own names. A name with no drawing, and what Apple draws by itself, stay
 * Apple's. `more` adds or changes which drawing an Apple name shows. Call once, before the app starts.
 */
export function installIcons(more: Record<string, IconName> = {}): void {
  Object.assign(names, more);
  if (!isIOS || installed) return;
  installed = true;
  const named = UIImage.systemImageNamed, configured = UIImage.systemImageNamedWithConfiguration;
  UIImage.systemImageNamed = ((name: string) => drawIcon(name) ?? named.call(UIImage, name)) as typeof named;
  UIImage.systemImageNamedWithConfiguration = ((name: string, how: UIImageConfiguration) => drawIcon(name) ?? configured.call(UIImage, name, how)) as typeof configured;

  const pages = ImageSource as unknown as { systemImageWithConfig(name: string, view: { width?: unknown }): UIImage };
  const apple = pages.systemImageWithConfig;
  pages.systemImageWithConfig = (name, view) => {
    const size = typeof view?.width === 'number' && view.width > 0 ? view.width : GRID; // sharp at the size the page shows
    return drawIcon(name, size, SMALL.has(names[name] ?? name) ? 3 : 0) ?? apple.call(ImageSource, name, view);
  };
}
