import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Three dots while someone is typing. Show it only where that is really known. */
@Component({
  selector: 'pure-typing',
  template: `<span class="face" aria-hidden="true">{{ initials() }}</span><span class="dots"><i></i><i></i><i></i></span>@if (name()) {<span class="name" aria-hidden="true">{{ name() }}</span>}`,
  styles: `
    :host { display: flex; align-items: flex-end; gap: 8px; margin-top: 14px; }
    .face { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--pure-done); font-size: 0.8rem; font-weight: 650; }
    .dots { display: flex; align-items: center; gap: 5px; height: 42px; padding: 0 16px; border-radius: 20px 20px 20px 6px; background: var(--pure-bubble); }
    .name { align-self: center; font-size: 0.87rem; color: var(--pure-muted); }
    i { width: 8px; height: 8px; border-radius: 50%; background: var(--pure-muted); animation: pure-dot 1.2s ease-in-out infinite; }
    i:nth-child(2) { animation-delay: 0.16s; }
    i:nth-child(3) { animation-delay: 0.32s; }
    @keyframes pure-dot { 0%, 60%, 100% { transform: none; opacity: 0.45; } 30% { transform: translateY(-5px); opacity: 1; } }
  `,
  host: { role: 'status', '[attr.aria-label]': 'label()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureTyping {
  readonly initials = input('');
  /** Who is typing, in a chat with more than two people. */
  readonly name = input('');
  protected readonly label = computed(() => (this.name() ? `${this.name()} is typing` : 'Typing'));
}
