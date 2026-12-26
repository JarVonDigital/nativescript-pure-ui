# Apple bars

Native Apple tab bar, toolbar and split view for NativeScript, with Angular directives. The system draws and places the
bars (Liquid Glass, side placement on iPhone Duo, overflow); pure-ui only configures them.

## What it is

| Tag (class) or export | Use for |
| --- | --- |
| `<pure-tab-bar>` (`AppleTabBar`) | `UITabBarController`: symbols, badges, reselect, minimise, traits |
| `<pure-toolbar>` (`AppleToolbar`) | `UINavigationController` around one content view: title, `leading` / `center` / `trailing` groups, menus, overflow |
| `<pure-split-view>` (`AppleSplitView`) | `UISplitViewController`, two columns, one navigation stack per column, zoom push, slide-over list |
| `<pure-sidebar>` (`AppleSidebar`) | Apple's sidebar list beside one content view, its bar (a Mac window's toolbar), an optional scale of ticks, lines between groups (`starts`) and a row held at the foot (`setFoot`) |
| `FloatingControlHost` | glass controls that float above the tab bar |
| `readTraits`, `observeTraits`, `availabilityReport` | size class, bar edge, accessibility settings, available iOS APIs |
| `validateToolbar`, `validateTabItems` | the HIG checks below, as pure functions |

Exact types: `src/bars/common/types.ts` and the `index.d.ts` in each folder. Android has simple fallbacks.

## Install

Not published yet. An app uses the source through aliases in its `tsconfig.json` and `webpack.config.js`:
`@jarvondigital/pure-ui`.

## Quick start

```ts
import { AppleBarsModuleImports, type AppleToolbarConfig } from '@jarvondigital/pure-ui'; // also registers the elements

@Component({
  standalone: true, imports: [...AppleBarsModuleImports], schemas: [NO_ERRORS_SCHEMA],
  template: `
    <pure-tab-bar>
      <pure-toolbar *pureTab="{ tabId: 'study', title: 'Study', symbol: 'highlighter' }" [config]="bar" (itemTap)="onItem($event)">
        <GridLayout><!-- the screen --></GridLayout>
      </pure-toolbar>
    </pure-tab-bar>`,
})
class Shell {
  bar: AppleToolbarConfig = {
    title: 'Study', edgeToEdge: true,
    trailing: [{ id: 'main', items: [{ id: 'add', title: 'Add', symbol: 'plus', prominent: true }] }],
  };
  onItem(e: { id: string }) {}
}
```

## Options worth knowing

- `zoomInColumns="true"` on `pure-split-view`: pages with a `zoomSource` also zoom while two columns show.
- `arrange(primary, secondary, animated, zoomFrom)`: exactly these pages in each column. One page more is a push, and with `zoomFrom` it grows out of that view and the swipe back
  returns it there. `pressedCard()` gives that view: the card or picture with the class `zooms` that was just pressed.
- `hold()` before `arrange`: the change is a fade in place, for pages at the same level. With Reduce Motion every `arrange` fades like this. On Android pages change at once: `zoomFrom` and `hold()` do nothing.
- An iPhone's bottom bar shows icons without names and is slim (44 points, not 62); the name shows while a finger is on the bar. `[iconOnly]="false"` on `pure-tab-bar` shows the names. On an iPad and a Mac names show unless `iconOnly` is set.

## Edge to edge

`AppleToolbarConfig.edgeToEdge` (default `false`, iOS only) extends the content beneath the navigation and tab bars.
Safe-area insets still keep controls in the readable area; scroll views should use automatic content-inset adjustment.

## iPhone Duo

The system decides whether bars sit at the side. Read `verticalBarEdge` from the traits; never move a bar yourself.
Give items a `visibilityPriority`, and set `verticalCompression` to `'task'` to minimise the tab bar before toolbar items
go to the overflow menu.

## HIG rules enforced by validation

`validation` is `'warn'`, `'throw'` or `'off'`. Checked: every item has a title, and a symbol unless it is text or a system
item; ids are unique; at most three groups; one prominent action, trailing; no ellipsis symbol (reserved for overflow);
Back and Close through `navigation`, not text buttons; titles of at most 15 characters and not the app name; tab count and icons.

## Floating control

`new FloatingControlHost(tabBar, options)`, then `set(spec)` per control, `remove(id)` and `onButtonTap`. It follows the tab
bar's `contentLayoutGuide`. `bottomClearance()` says how much of the bottom edge the controls cover. Call `dispose()` when done.

## iOS versions

Newer APIs are used only when the object responds to them (`src/bars/ios/api.ios.ts`), so older systems skip them. Keep it that
way: check the selector, not the version.
