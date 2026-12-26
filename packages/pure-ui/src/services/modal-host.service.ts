import { Injectable, Type, ViewContainerRef } from '@angular/core';
import { ModalDialogService } from '@nativescript/angular';

/** Presents Angular components as native sheets (see `presentation`). */
@Injectable({ providedIn: 'root' })
export class ModalHostService {
  host: ViewContainerRef | null = null;
  /** Wide screens: 'form' is a card, 'page' a larger sheet. Full width on a phone either way. */
  presentation: 'form' | 'page' = 'form';
  constructor(private modal: ModalDialogService) {}

  /** From inside an open sheet pass that sheet's own `host`: UIKit refuses a second sheet from the shell. */
  show<T = any>(component: Type<any>, context?: any, fullscreen = false, host = this.host): Promise<T | undefined> {
    return this.modal.showModal(component, {
      viewContainerRef: host ?? undefined,
      context,
      fullscreen,
      animated: true,
      ios: fullscreen || this.presentation === 'form' ? undefined : { presentationStyle: 1 /* PageSheet */ },
    } as any) as Promise<T | undefined>;
  }

  /**
   * Transparent full-screen overlay for a component that draws its own bottom sheet (dim, 80 % card, its own gestures), so the
   * card's corners can follow the display exactly, which a native sheet cannot. The component animates itself in and out.
   */
  showSheet<T = any>(component: Type<any>, context?: any): Promise<T | undefined> {
    return this.modal.showModal(component, {
      viewContainerRef: this.host ?? undefined,
      context,
      fullscreen: false,
      animated: false,
      ios: { presentationStyle: 5 /* OverFullScreen */ },
    } as any) as Promise<T | undefined>;
  }
}
