import '@angular/compiler';
import { ChangeDetectionStrategy, Component, inject, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  PureAsk, PureAskDialog, PureBubble, PureConfirmItem, PureDeck, PureFigures, PureIcon, PureTimeTile, PureLineRow, PureLineTabs, PureMenu,
  PureMessageBox, PureMonthBars, PurePageHeader, PurePick, PurePicturePanel, PureQuickDialog, PureSavedItem, PureStatus, PureTickRing, PureTyping,
} from '../../packages/pure-ui/web';

const PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8fb8de"/><stop offset="1" stop-color="#e8c9a0"/></linearGradient></defs><rect width="800" height="1000" fill="url(#s)"/><circle cx="560" cy="260" r="90" fill="#fff3d6"/><path d="M0 700l220-240 200 210 140-150 240 250v230H0z" fill="#4d6a78"/><path d="M0 820l300-160 500 190v150H0z" fill="#33495a"/></svg>')}`;

@Component({
  selector: 'pure-gallery',
  imports: [PureAskDialog, PureBubble, PureConfirmItem, PureDeck, PureFigures, PureIcon, PureTimeTile, PureLineRow, PureLineTabs, PureMenu, PureMessageBox, PureMonthBars, PurePageHeader, PurePick, PurePicturePanel, PureQuickDialog, PureSavedItem, PureStatus, PureTickRing, PureTyping],
  template: `
    <pure-page-header name="Schedule" [pages]="[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'people', label: 'People' }]" [current]="view()" [tools]="[{ id: 'tasks', label: 'To do', icon: 'task-list' }, { id: 'phone', label: 'On your phone', icon: 'smartphone-device' }]" (opened)="$event.id === 'tasks' || $event.id === 'phone' || view.set($event.id)" />
    <div class="pure-stage">
      <pure-picture-panel [photo]="photo" title="Today" tag="Next up" heading="Design review" lead="Sam Lee." text="Walk through the new layout." action="Open" [facts]="[{ icon: 'clock', value: '10 AM', label: 'Starts' }, { icon: 'map-pin', value: 'Room 2', label: 'Where' }]">
        <button class="pure-top pure-glass-photo" type="button" top><pure-icon name="plus" />Add</button>
        <div class="tiles">
          <pure-time-tile time="8 AM" what="Stand-up" state="done" />
          <pure-time-tile time="10 AM" what="Design review" state="now" [chosen]="true" />
          <pure-time-tile time="2 PM" what="Follow-up call" />
        </div>
      </pure-picture-panel>
      <div class="side">
        <section class="sheet">
          <pure-figures [figures]="[{ value: 12, label: 'Open' }, { value: 2, label: 'Late', late: true }, { value: 5, label: 'Today' }, { value: 31, label: 'Finished' }]" />
          <pure-line-tabs [tabs]="['All', 'Late', 'Finished']" [(current)]="tab" />
          @for (r of rows; track r.heading) {
            <pure-line-row [heading]="r.heading" [sub]="r.sub" [cells]="[r.cell]" [status]="r.status" [tone]="r.tone" [chosen]="row() === r.heading" (pressed)="row.set(r.heading)" />
          }
        </section>
      </div>
    </div>

    <div class="cards">
      <section class="card">
        <h2>Deck</h2>
        <pure-deck heading="Notes" [count]="3" [(index)]="at"><ng-template let-i><h2>Note {{ i + 1 }}</h2><p>Pull, use the arrows or the arrow keys.</p></ng-template></pure-deck>
      </section>

      <section class="card">
        <h2>Messages</h2>
        <div>
          <pure-bubble initials="SL" by="Sam Lee" text="Can we move to Tuesday?" time="10:40 AM" [actions]="true" [open]="offer()" (pressed)="offer.set(!offer())" />
          <pure-bubble [mine]="true" text="Yes, Tuesday works." [quote]="{ who: 'Sam Lee', text: 'Can we move to Tuesday?' }" time="10:42 AM" [reactions]="[{ emoji: '👍', count: 2, mine: true }]" />
          <pure-bubble initials="SL" kind="file" text="Plan.pdf" detail="2 pages" />
          <pure-bubble [mine]="true" kind="voice" [seconds]="74" />
          <pure-bubble [mine]="true" text="See you then" state="failed" />
          <pure-typing initials="SL" name="Sam" />
        </div>
        <pure-message-box [(text)]="words" [canAttach]="true" [canTalk]="true" [quick]="['On my way', 'Call me']" />
        <pure-message-box [files]="[{ name: 'Plan.pdf', progress: 0.5 }, { name: 'Notes.txt', failed: true }]" [quote]="{ who: 'Sam Lee', text: 'Can we move to Tuesday?' }" text="Here it is" />
        <pure-message-box [recording]="true" [seconds]="7" />
      </section>

      <section class="card">
        <h2>Marks</h2>
        <div class="row">
          <pure-tick-ring [value]="1" [total]="4" label="tasks done" />
          <div class="row">
            <pure-status text="Going on" tone="now" /><pure-status text="Done" tone="good" /><pure-status text="Due" tone="due" /><pure-status text="Late" tone="late" /><pure-status text="Draft" />
          </div>
        </div>
        <pure-month-bars [values]="[2, 5, 3, 0, 6, 8, 4, 7, 2, 5, 9, 3]" summary="Items finished by day, busiest 9" />
      </section>

      <section class="card">
        <h2>Saved and to confirm</h2>
        <pure-saved-item label="Added a note" />
        <pure-saved-item label="Moved the review" state="undone" />
        <pure-saved-item label="Renamed the file" state="failed" />
        <pure-confirm-item title="Email Sam" details="Hi Sam,&#10;Tuesday at 10 works." action="Send email" />
        <pure-confirm-item title="Email Sam" action="Send email" state="done" result="Email sent" />
      </section>

      <section class="card">
        <h2>Choosing and asking</h2>
        <pure-pick label="Who" [options]="people" [(value)]="who" make="New person" />
        <div class="row">
          <button class="pure-btn" type="button" (click)="menu.toggle($event)">New</button>
          <pure-menu #menu label="New" [items]="[{ id: 'note', label: 'Note', about: 'A few words', icon: 'empty-page', key: 'N' }, { id: 'event', label: 'Event', icon: 'calendar' }, { id: 'remove', label: 'Delete list', icon: 'trash', danger: true }]" />
          <button class="pure-btn" type="button" id="ask" (click)="remove($event)">Delete file</button>
          <button class="pure-btn primary" type="button" id="book" (click)="book.open()">Book a time</button>
        </div>
        <pure-quick-dialog #book heading="Book a time" yes="Book" (done)="book.close()">
          <label class="pure-field">What<input value="" /></label>
          <label class="pure-field">Notes<textarea rows="3"></textarea></label>
        </pure-quick-dialog>
      </section>
    </div>
    <pure-ask />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Gallery {
  private readonly asking = inject(PureAsk);
  protected readonly photo = PHOTO;
  protected readonly view = signal('week');
  protected readonly tab = signal(0);
  protected readonly at = signal(0);
  protected readonly row = signal('Design review');
  protected readonly offer = signal(false);
  protected readonly words = signal('');
  protected readonly who = signal('2');
  protected readonly people = [{ id: '1', label: 'Alex Kim' }, { id: '2', label: 'Sam Lee', about: 'Design' }];
  protected readonly rows = [
    { heading: 'Design review', sub: 'Sam Lee, 10 AM', cell: 'Room 2', status: 'Going on', tone: 'now' as const },
    { heading: 'Send the plan', sub: 'Alex Kim', cell: 'Monday', status: '2 days late', tone: 'late' as const },
    { heading: 'Order supplies', sub: 'Jo Park', cell: 'Friday', status: 'Done', tone: 'good' as const },
  ];

  protected remove(event: Event): void {
    void this.asking.ask({ title: 'Delete "Plan"?', text: 'Its notes are kept.', yes: 'Delete file', no: 'Keep file', danger: true, at: event.currentTarget as Element });
  }
}

void bootstrapApplication(Gallery, { providers: [provideZonelessChangeDetection()] });
