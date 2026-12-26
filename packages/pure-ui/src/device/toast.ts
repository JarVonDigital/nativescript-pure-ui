import { Application, Utils, isIOS } from '@nativescript/core';
import { FADE_DURATION, reduceMotion } from '../motion/motion';

const PAD = 18, GAP = 8, HOLD_MS = 1800;
let current: UIVisualEffectView | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let button: UIButton | null = null;

/** What the app's own menu takes at the bottom, over the safe area. The controllers are not asked: the tab controller may not be a child of the root. */
let menu = 0;
export const keepToastAbove = (height: number): void => { menu = height; };

export interface ToastAction { title: string; run: () => void; holdMs?: number }

/**
 * The safe bottom of everything on screen, above the tab bar and the home indicator. A sheet's page counts along with
 * the page under it: a toast shown as the sheet leaves would otherwise land on the tab bar it uncovers.
 */
function bottomInset(window: UIWindow): number {
  let bottom = (window.rootViewController?.view.safeAreaInsets.bottom ?? window.safeAreaInsets.bottom) + menu;
  for (let root = window.rootViewController; root; root = root.presentedViewController) {
    let c: UIViewController = root;
    for (;;) {
      const next: UIViewController | undefined = c instanceof UITabBarController ? c.selectedViewController
        : c instanceof UISplitViewController ? c.viewControllers.lastObject
        : c instanceof UINavigationController ? c.topViewController : c.childViewControllers?.lastObject;
      if (!next || next === c) break;
      c = next;
    }
    bottom = Math.max(bottom, c.view?.safeAreaInsets.bottom ?? 0);
  }
  return bottom;
}

/** The keyboard's last announced frame. */
let keys: CGRect | null = null;
if (isIOS) Application.ios.addNotificationObserver(UIKeyboardWillChangeFrameNotification, (n: NSNotification) => {
  keys = (n.userInfo.objectForKey(UIKeyboardFrameEndUserInfoKey) as NSValue).CGRectValue;
});

/** How much of the window's bottom the keyboard covers. */
function keyboard(window: UIWindow): number {
  const size = window.bounds.size;
  return keys && Math.abs(keys.size.width - size.width) < 1 ? Math.max(0, size.height - keys.origin.y) : 0;
}

/** A short, non-blocking confirmation: a glass capsule above the tab bar, with one optional action such as Undo. */
export function showToast(text: string, action?: ToastAction): void {
  if (!isIOS) return;
  // Not the key window: a sheet on the Mac is a window of its own, and takes the message with it as it closes.
  const window = Utils.ios.getWindow() as UIWindow | undefined;
  if (!window) return;
  clearTimeout(timer);
  current?.removeFromSuperview();

  // The glass is animated through `effect`: fading a visual effect view's alpha does not render it correctly.
  const toast = UIVisualEffectView.alloc().initWithEffect(null as unknown as UIVisualEffect);
  toast.cornerConfiguration = UICornerConfiguration.capsuleConfiguration();
  toast.userInteractionEnabled = !!action;
  const label = UILabel.new();
  label.text = text;
  label.font = UIFont.preferredFontForTextStyle(UIFontTextStyleSubheadline);
  label.textColor = UIColor.labelColor;
  label.alpha = 0;
  button = null;
  if (action) {
    button = UIButton.buttonWithTypePrimaryAction(UIButtonType.System, UIAction.actionWithTitleImageIdentifierHandler(action.title, null, null, () => {
      toast.removeFromSuperview();
      action.run();
    }));
    button.titleLabel.font = UIFont.preferredFontForTextStyle(UIFontTextStyleHeadline);
  }
  const buttonWidth = button ? Math.max(44, Math.ceil(button.intrinsicContentSize.width)) : 0;
  const extra = button ? buttonWidth + PAD : 0;
  const width = Math.min(Math.ceil(label.intrinsicContentSize.width) + PAD * 2 + extra, window.bounds.size.width - 32);
  // Two lines when it is long: the end often says when.
  label.numberOfLines = 2;
  const HEIGHT = Math.max(48, Math.ceil(label.sizeThatFits(CGSizeMake(width - PAD * 2 - extra, 200)).height) + 16);
  toast.frame = CGRectMake((window.bounds.size.width - width) / 2, window.bounds.size.height - Math.max(bottomInset(window), keyboard(window)) - HEIGHT - GAP, width, HEIGHT);
  label.frame = CGRectMake(PAD, 0, width - PAD * 2 - extra, HEIGHT);
  toast.contentView.addSubview(label);
  if (button) {
    button.frame = CGRectMake(width - PAD - buttonWidth, 0, buttonWidth, HEIGHT);
    toast.contentView.addSubview(button);
  }
  window.addSubview(toast);
  current = toast;

  const offset = CGAffineTransformMakeTranslation(0, reduceMotion() ? 0 : 8);
  toast.transform = offset;
  UIView.animateWithDurationAnimations(FADE_DURATION, () => {
    toast.effect = UIGlassEffect.effectWithStyle(UIGlassEffectStyle.Regular);
    toast.transform = CGAffineTransformMakeTranslation(0, 0);
    label.alpha = 1;
  });
  UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification, action ? `${text}. ${action.title} available.` : text);

  timer = setTimeout(() => {
    UIView.animateWithDurationAnimationsCompletion(FADE_DURATION, () => {
      toast.effect = null as unknown as UIVisualEffect;
      toast.transform = offset;
      label.alpha = 0;
      if (button) button.alpha = 0;
    }, () => toast.removeFromSuperview());
  }, action?.holdMs ?? HOLD_MS);
}
