import { AppleTabBarDirective, AppleTabDirective } from './tab-bar.directive';
import { AppleToolbarDirective } from './toolbar.directive';
import { AppleSplitViewDirective } from './split.directive';

export { registerAppleBars } from './register';
export { AppleTabBarDirective, AppleTabDirective } from './tab-bar.directive';
export { AppleToolbarDirective } from './toolbar.directive';
export { AppleSplitViewDirective } from './split.directive';
export { AppleBarTraitsService } from './traits.service';
export const AppleBarsModuleImports = [AppleTabBarDirective, AppleTabDirective, AppleToolbarDirective, AppleSplitViewDirective] as const;
