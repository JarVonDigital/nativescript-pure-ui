# Pure UI

**Native Apple interfaces for NativeScript and Angular.**

Pure UI is a component library for people who want a NativeScript app to feel like it belongs on iPhone, iPad and Mac.
Navigation is Apple's own: real tab bars, toolbars, sidebars and split views, drawn by the system in Liquid Glass. What Apple
does not provide, such as sheets with a header, desktop tables, gestures and motion, is built to the same principles.

> **Status:** early. The library runs in two apps today, but its public API can still change before 1.0.

## Why Pure UI

- **The system does the drawing.** Bars and split views are `UITabBarController`, `UINavigationController` and
  `UISplitViewController`, not lookalikes. Blur, scrolling behavior, VoiceOver and new iOS features come with them.
- **One layout, every size.** Screens respond to size class, not to a device name: iPhone, iPad windows, both displays of
  iPhone Duo, and the Mac through Mac Catalyst.
- **Motion with a purpose.** Every duration and spring lives in one file. Reduce Motion is respected throughout.
- **Accessible by default.** Controls carry VoiceOver names, targets are 44 points, and the bars follow the person's text size,
  contrast and transparency settings because the system draws them.
- **Guided by the Human Interface Guidelines.** The bars check their own setup during development and warn about a missing
  title, too many groups or a second prominent button.
- **Yours to style.** Plain CSS classes, and `--pure-*` variables for color. The library holds no app code.

## What is inside

One package, [`@jarvondigital/pure-ui`](packages/pure-ui):

| Part | What it holds |
| --- | --- |
| [Bars](packages/pure-ui/BARS.md) | Apple's tab bar, toolbar, sidebar and split view, with Angular directives |
| [Components](packages/pure-ui/README.md) | Components, directives, motion, sheets, haptics and device helpers |

## Requirements

| | Version |
| --- | --- |
| NativeScript | 9.1 or later |
| Angular | 22 or later |
| iOS and iPadOS | 26 or later |
| Mac | Apple silicon, through Mac Catalyst |

## Install

The package is not on npm yet, so build it once from this repository:

```bash
git clone https://github.com/JarVonDigital/nativescript-pure-ui.git
cd nativescript-pure-ui
npm ci && npm run build
npm pack ./dist/pure-ui
```

Then, in your app, install the file it made:

```bash
npm install ../nativescript-pure-ui/jarvondigital-pure-ui-0.1.0.tgz
```

Set `IPHONEOS_DEPLOYMENT_TARGET = 26.0;` in `App_Resources/iOS/build.xcconfig`. Nothing else is needed: it works in a new app
from `ns create`.

## A first screen

A tab with Apple's toolbar, a prominent button and an empty state:

```ts
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { AppleBarsModuleImports, EmptyStateComponent, showToast, type AppleToolbarConfig } from '@jarvondigital/pure-ui';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [...AppleBarsModuleImports, EmptyStateComponent],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <pure-tab-bar>
      <pure-toolbar *pureTab="{ tabId: 'notes', title: 'Notes', symbol: 'note.text' }"
        [config]="bar" (itemTap)="add()">
        <GridLayout>
          <pure-empty icon="sys://note.text" title="No notes yet" body="Notes you write appear here."
            action="New note" (act)="add()"></pure-empty>
        </GridLayout>
      </pure-toolbar>
    </pure-tab-bar>
  `,
})
export class ShellComponent {
  bar: AppleToolbarConfig = {
    title: 'Notes',
    trailing: [{ id: 'main', items: [{ id: 'add', title: 'New note', symbol: 'plus', prominent: true }] }],
  };

  add(): void { showToast('Note added', { title: 'Undo', run: () => {} }); }
}
```

Import the styles first in `app.css`, so your own classes can override them:

```css
@import '@jarvondigital/pure-ui/src/ui.css';
```

## Every part at a glance

**Navigation:** `pure-tab-bar`, `pure-toolbar`, `pure-split-view`, `pure-sidebar`, and floating glass controls that follow the tab bar.

**Components:** sheet headers, empty states, media rows, a playback scrubber, a text editing sheet, and a desktop table with
sorting, keyboard selection and right-click menus.

**Directives:** `purePressable`, `pureGlass`, `pureFadeIn`, `pureScrollTop`, `pureExtendBottom`, `pureStableRows`, `pureTicks`
and drag and drop with `pureCarry`.

**Services and helpers:** native sheets, live size classes and fold progress, haptics, toasts with an action, springs and named moves.

The [component guide](packages/pure-ui/README.md) lists every part with its inputs and events.

## Icons

The library comes with 181 [Iconoir](https://iconoir.com) drawings, the same on iPhone, iPad, Mac and the web. One call before the
app starts shows them wherever the app asks for an icon by Apple's name, in bars, menus and pages:

```ts
import { installIcons, registerIcons } from '@jarvondigital/pure-ui';

registerIcons({ kite: 'M12 2L20 10L12 22L4 10Z' });   // your own, on a 24 by 24 grid
installIcons({ wind: 'kite' });                       // Apple's name, and the drawing to show for it

declare module '@jarvondigital/pure-ui/src/icons/icons' {
  interface OwnIcons { kite: true }                   // now the compiler knows the name, and refuses a misspelled one
}
```

`symbol: 'calendar'` and `sys://calendar` stay as they are, and `sys://` takes Iconoir's names too, such as `sys://book-solid`.
A name without a drawing shows Apple's symbol. Leave out the call to keep Apple's symbols everywhere. On the web, use
`<pure-icon name="calendar" />`, or `<button pureIcon="trash" label="Delete">` for a button that is only an icon: its name shows on
hover, focus and press and hold. To add more of Iconoir, put the name in `tools/icon-names.mjs` and run `node tools/make-icons.mjs`.

## On the web

The web parts are plain Angular components. They need no NativeScript.

```ts
import { PureStatus, PureLineRow } from '@jarvondigital/pure-ui/web';
```

`pure-page-header` is the line at the top of a page: the place's name, its pages with a line under the open one, and icons at the
end. It is flat, 56 pixels high, and needs no router: give each page an `href` and go there yourself on `(opened)`.

In the apps the names are the same, in one of two places. Where Apple's bar has room (a Mac, a full iPad window), give the bar a
`head`: name, thin line and pages, and Back, the buttons and the search field stay Apple's. On a phone a row under the name
(`<pure-page-header [photo]="true">` on a picture) has the pages, and the bar only the name. Why not one bar of our own on every
device: it would lose what Apple's does by itself, such as the overflow menu, Back and the room it leaves for the clock.

Add `@jarvondigital/pure-ui/web/pure.css` to your styles and put the parts inside an element with the class `pure`. Set the
`--pure-*` variables on that element to use your own colors. See every part with `npm run gallery:web`, then serve `dist/gallery`.

## Platforms

| Platform | Support |
| --- | --- |
| iPhone, iPad, iPhone Duo | Full |
| Mac (Mac Catalyst) | Full, with a native sidebar, window toolbar and tables |
| Android | Simple fallbacks, so an app still runs. Not a design target |
| Web | Matching Angular components for lists, messages, menus, dialogs and more, from `@jarvondigital/pure-ui/web`. Same sizes and timings, light and dark. The navigation bars are native only |

## Design principles

1. **Native first.** If Apple provides it, use it. Draw something new only when the system has no answer.
2. **Icons in bars, words on pages.** An icon always has a name that VoiceOver can read.
3. **Show what is needed now.** Choices that wait belong in a menu or a sheet.
4. **Movement explains.** It shows where something came from or went, then gets out of the way.
5. **Test on the real thing.** Gestures and glass are judged on a device, not in a screenshot.

## Development

```bash
npm test
npm run check:web
npm run build       # writes the package to dist/pure-ui
```

The tests cover the logic that needs no device: layout, bar planning, motion and table rules. Check visual changes on a
simulator, on iPhone and iPad at least.

A part belongs here when a second screen needs it and it takes plain inputs: no services, routes, wording or icons from an app.

## Acknowledgements

The icons are from [Iconoir](https://iconoir.com) by Luca Burgio, under the MIT license.

Built on [NativeScript](https://nativescript.org) and [Angular](https://angular.dev). Apple, iPhone, iPad, Mac and SF Symbols are
trademarks of Apple Inc. This project is not affiliated with or endorsed by Apple.

## License

[MIT](LICENSE), copyright 2026 JarvonDigital LLC.
