import { Application, IOSHelper, Utils, View } from '@nativescript/core';

/** Lay `content` out to the controller view's whole bounds (under the bars); scroll views inset themselves. */
function layoutFullBleed(controller: UIViewController, content: View): void {
  const layout = Utils.layout;
  const size = controller.view.bounds.size;
  const w = layout.round(layout.toDevicePixels(size.width));
  const h = layout.round(layout.toDevicePixels(size.height));
  View.measureChild(null, content, layout.makeMeasureSpec(w, layout.EXACTLY), layout.makeMeasureSpec(h, layout.EXACTLY));
  View.layoutChild(null, content, 0, 0, w, h);
}

/** The clock's color the app chose with `statusBarStyle` on its root view; iOS picks when it chose none. */
export function appStatusBarStyle(): UIStatusBarStyle {
  const style = Application.getRootView()?.statusBarStyle;
  return style === 'light' ? UIStatusBarStyle.LightContent : style === 'dark' ? UIStatusBarStyle.DarkContent : UIStatusBarStyle.Default;
}

/** Root view controller of the toolbar's UINavigationController; hosts the NativeScript content view. */
@NativeClass()
export class AppleBarContentController extends UIViewController {
  owner: WeakRef<any>;

  static initWithOwner(owner: WeakRef<any>): AppleBarContentController {
    const c = AppleBarContentController.new() as AppleBarContentController;
    c.owner = owner;
    return c;
  }

  /** Asked when the page's bar is hidden. */
  // @ts-expect-error The iOS typings call this a plain property; UIKit asks for it as a method.
  get preferredStatusBarStyle(): UIStatusBarStyle { return appStatusBarStyle(); }

  viewDidLoad(): void {
    super.viewDidLoad();
    this.extendedLayoutIncludesOpaqueBars = true;
  }

  viewWillLayoutSubviews(): void {
    super.viewWillLayoutSubviews();
    const tb = this.owner?.deref();
    const c = tb?.content;
    if (c) IOSHelper.updateConstraints(this, c);
  }

  viewDidLayoutSubviews(): void {
    super.viewDidLayoutSubviews();
    const tb = this.owner?.deref();
    const c = tb?.content;
    if (c && tb?.fullBleed?.()) layoutFullBleed(this, c);
    else if (c) IOSHelper.layoutView(this, c);
    tb?._onRootLayout?.();
  }

  // The content is placed by the safe area, which also changes without a resize (a tab bar that hides).
  viewSafeAreaInsetsDidChange(): void {
    super.viewSafeAreaInsetsDidChange();
    this.view.setNeedsLayout();
  }

  viewWillAppear(animated: boolean): void {
    super.viewWillAppear(animated);
    const tb = this.owner?.deref();
    if (tb) {
      IOSHelper.updateAutoAdjustScrollInsets(this, tb);
      tb._attachScrollView?.();
    }
  }

  viewDidDisappear(animated: boolean): void {
    super.viewDidDisappear(animated);
  }
}
