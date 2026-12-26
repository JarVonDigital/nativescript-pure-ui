// Ambient declarations for iOS 26.x / 27.x UIKit symbols missing from @nativescript/types-ios 9.0 (iOS 26 SDK).
// Source: iPhoneOS 27.2 SDK headers (UIBarButtonItem.h, UINavigationItem.h, UIVerticalBarEdge.h, UIBarMinimization.h,
// UITabBarController.h). Everything here MUST be runtime-guarded (see api.ios.ts). No const enums are used:
// numeric literals live in api.ios.ts so isolatedModules builds are safe.

declare const UIBarButtonItemVisibilityPriorityStandard: number;
declare const UIBarButtonItemVisibilityPriorityLow: number;
declare const UIBarButtonItemVisibilityPriorityHigh: number;

declare class UIBarMinimization extends NSObject {
  static new(): UIBarMinimization;
  minimizationBehavior: number;
  safeAreaAdjustment: number;
  restorationBehavior: number;
}

interface UIBarButtonItem {
  visibilityPriority: number;
  paddingRemoved: boolean;
}
interface UINavigationItem {
  verticalBarCompressionBehavior: number;
  navigationBarMinimization: UIBarMinimization;
}
interface UITraitCollection {
  readonly verticalBarEdge: number;
}
interface UITabBarController {
  prominentTabIdentifier: string;
}
