import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { ZButton } from '../button';
import { ZIcon } from '../icon';
import { injectZLabels } from '../labels';
import { ZToast, ZToastItem } from './toast';

/**
 * Stands once in the root template and renders the toasts of the `ZToast`
 * service. Sits `position: fixed` in the bottom right corner, on mobile at the
 * bottom across the full width.
 *
 * Renders a host with the class `z-toast-outlet` holding two permanent
 * `div.z-toast-outlet__live` regions, and per toast a `div.z-toast` plus
 * `z-toast--info`, `--success`, `--warning` or `--danger`, an optional `z-icon`,
 * the text, an optional `button.z-toast__action` and the close button
 * `button.z-toast__close` (ghost, `sm`, icon only).
 *
 * Without a title the text is a bare `span`, as it has always been. With a
 * title the two lines share one column: `div.z-toast__text` with
 * `span.z-toast__title` above `span.z-toast__body`, the same structure as
 * `z-alert`. For every status except `neutral` the text starts with a
 * `span.z-visually-hidden` holding the status word and a colon: the first
 * child of `div.z-toast__text`, or of the bare `span`.
 *
 * Accessibility: a screen reader announces a change *inside* an existing live
 * region, not a region that appears together with its content. The outlet
 * therefore renders the two regions from the start, empty, and puts each toast
 * into the matching one: `role="status"` with `aria-live="polite"` for neutral,
 * info, success and warning, `role="alert"` with `aria-live="assertive"` for
 * danger, because only a failure is worth interrupting for. The option `live`
 * of a toast overrides that, for example to announce a warning assertively.
 * The status word comes first, so a screen reader announces "Fehler: Backup
 * fehlgeschlagen" and not only the sentence; it comes from the label registry
 * keys `statusInfo`, `statusSuccess`, `statusWarning` and `statusDanger`. The toast
 * elements carry no `role` of their own, because a live region nested in a live
 * region is announced twice. Both regions set `aria-atomic="false"`, which
 * overrides the `true` implied by `status` and `alert`: with up to three toasts
 * open, only the one that was just added is read out instead of all of them.
 * The `aria-label` of the close button comes from the label registry, key
 * `toastClose`: German without a provider, English with
 * `provideZenitLabels(Z_LABELS_EN)`, and `closeLabel` on this component wins
 * over both. Using the action runs it and closes that toast.
 *
 * While the pointer is over a toast or the focus is inside it, its timer is
 * paused, and it restarts with the time that was left once both have gone
 * (WCAG 2.2.1). A toast with `duration: 0` has no timer and stays as it is.
 * A paused toast is not closed to make room for a new one.
 *
 * When the close button or the action is used from the keyboard while the
 * focus is inside the toast, the focus does not fall back to `<body>` (WCAG
 * 2.4.3): it moves to the close button of the next toast in the visual order,
 * else of the previous one, else back to the element that had the focus before
 * it entered the outlet, if that is still in the document. A pointer click
 * leaves the focus to the browser, so the next toast is not paused by it, and
 * an action that moves the focus itself keeps that focus.
 *
 * Both regions are `display: contents`, so the toasts stay the grid items of
 * `.z-toast-outlet`; the `order` bound per toast keeps the visual sequence of
 * the service list (newest at the bottom) across the two regions.
 *
 * @example
 * ```html
 * <z-toast-outlet />
 * <z-toast-outlet closeLabel="Close" />
 * ```
 */
@Component({
  selector: 'z-toast-outlet',
  imports: [ZButton, ZIcon],
  template: `
    @for (gruppe of gruppen(); track gruppe.rolle) {
      <div
        class="z-toast-outlet__live"
        [attr.role]="gruppe.rolle"
        [attr.aria-live]="gruppe.live"
        aria-atomic="false"
      >
        @for (eintrag of gruppe.toasts; track eintrag.toast.id) {
          @let toast = eintrag.toast;
          <div
            class="z-toast"
            [class.z-toast--info]="toast.status === 'info'"
            [class.z-toast--success]="toast.status === 'success'"
            [class.z-toast--warning]="toast.status === 'warning'"
            [class.z-toast--danger]="toast.status === 'danger'"
            [style.order]="eintrag.reihe"
            (mouseenter)="zeigerHinein(toast.id)"
            (mouseleave)="zeigerHinaus(toast.id)"
            (focusin)="fokusHinein(toast.id)"
            (focusout)="fokusHinaus(toast.id, $event)"
          >
            @if (toast.icon) {
              <z-icon [name]="toast.icon" />
            }
            @if (toast.title) {
              <div class="z-toast__text">
                @if (statusWort(toast); as wort) {
                  <span class="z-visually-hidden">{{ wort }}: </span>
                }
                <span class="z-toast__title">{{ toast.title }}</span>
                <span class="z-toast__body">{{ toast.text }}</span>
              </div>
            } @else {
              <!-- prettier-ignore -->
              <span>@if (statusWort(toast); as wort) {<span class="z-visually-hidden">{{ wort }}: </span>}{{ toast.text }}</span>
            }
            @if (toast.actionLabel) {
              <button type="button" class="z-toast__action" (click)="aufAktion(toast, $event)">
                {{ toast.actionLabel }}
              </button>
            }
            <button
              zBtn="ghost"
              size="sm"
              iconOnly
              type="button"
              class="z-toast__close"
              [attr.aria-label]="schliessenText()"
              (click)="schliessen(toast.id, $event)"
            >
              <z-icon name="close" size="sm" />
            </button>
          </div>
        }
      </div>
    }
  `,
  host: { class: 'z-toast-outlet', '(focusin)': 'fokusInsOutlet($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZToastOutlet {
  /**
   * `aria-label` of the close button on every toast. Unset, the component uses
   * {@link ZLabels.toastClose} from the label registry.
   *
   * @default undefined
   */
  readonly closeLabel = input<string>();

  private readonly labels = injectZLabels();

  protected readonly schliessenText = computed(() => this.closeLabel() ?? this.labels.toastClose);
  protected readonly dienst = inject(ZToast);

  /** Visually hidden word for the status of a toast, empty for `neutral`. */
  protected statusWort(toast: ZToastItem): string {
    switch (toast.status) {
      case 'info':
        return this.labels.statusInfo;
      case 'success':
        return this.labels.statusSuccess;
      case 'warning':
        return this.labels.statusWarning;
      case 'danger':
        return this.labels.statusDanger;
      default:
        return '';
    }
  }
  protected readonly toasts = this.dienst.toasts;

  /**
   * The two live regions with their toasts. `reihe` is the position in the
   * service list and becomes the CSS `order`, so splitting the list over two
   * regions does not change what the eye sees.
   */
  protected readonly gruppen = computed(() => {
    const mitReihe = this.toasts().map((toast, reihe) => ({
      toast,
      reihe,
      live: toast.live ?? (toast.status === 'danger' ? 'assertive' : 'polite'),
    }));
    return [
      {
        rolle: 'status',
        live: 'polite',
        toasts: mitReihe.filter((eintrag) => eintrag.live === 'polite'),
      },
      {
        rolle: 'alert',
        live: 'assertive',
        toasts: mitReihe.filter((eintrag) => eintrag.live === 'assertive'),
      },
    ];
  });

  /** Ids of the toasts the pointer is over. */
  private readonly unterZeiger = new Set<number>();
  /** Ids of the toasts the focus is inside. */
  private readonly mitFokus = new Set<number>();

  protected zeigerHinein(id: number): void {
    this.aufraeumen();
    this.unterZeiger.add(id);
    this.dienst.pausiere(id);
  }

  protected zeigerHinaus(id: number): void {
    this.unterZeiger.delete(id);
    this.fortsetzenWennFrei(id);
  }

  protected fokusHinein(id: number): void {
    this.aufraeumen();
    this.mitFokus.add(id);
    this.dienst.pausiere(id);
  }

  /** Focus moving between the two buttons of the same toast keeps the pause. */
  protected fokusHinaus(id: number, event: FocusEvent): void {
    const toast = event.currentTarget as HTMLElement | null;
    const ziel = event.relatedTarget as Node | null;
    if (toast && ziel && toast.contains(ziel)) {
      return;
    }
    this.mitFokus.delete(id);
    this.fortsetzenWennFrei(id);
  }

  /**
   * Forgets toasts that were closed while the pointer or focus was inside: a
   * removed element sends no `mouseleave` and not always a `focusout`.
   */
  private aufraeumen(): void {
    const sichtbar = new Set(this.toasts().map((t) => t.id));
    for (const menge of [this.unterZeiger, this.mitFokus]) {
      menge.forEach((id) => {
        if (!sichtbar.has(id)) {
          menge.delete(id);
        }
      });
    }
  }

  /** Restarts the timer only when neither the pointer nor the focus is in the toast. */
  private fortsetzenWennFrei(id: number): void {
    if (!this.unterZeiger.has(id) && !this.mitFokus.has(id)) {
      this.dienst.setzeFort(id);
    }
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** The element that had the focus before it moved into the outlet. */
  private vorherFokus: HTMLElement | null = null;

  /** Remembers where the focus came from when it enters the outlet from outside. */
  protected fokusInsOutlet(event: FocusEvent): void {
    const herkunft = event.relatedTarget;
    if (herkunft instanceof Node && this.host.nativeElement.contains(herkunft)) {
      return;
    }
    this.vorherFokus = herkunft instanceof HTMLElement ? herkunft : null;
  }

  protected schliessen(id: number, event: Event): void {
    this.fokusWeitergeben(event);
    this.dienst.dismiss(id);
  }

  protected aufAktion(toast: ZToastItem, event: Event): void {
    toast.action?.();
    this.fokusWeitergeben(event);
    this.dienst.dismiss(toast.id);
  }

  /**
   * Moves the focus out of a toast that is about to close, while the toast
   * and its neighbours are still in the dom. Only when the focus is inside that
   * toast and the click has `detail` 0, as Enter and Space give. A touch tap
   * and some screen reader activations report `detail` 1 and are treated like
   * a mouse click.
   */
  private fokusWeitergeben(event: Event): void {
    if (event instanceof MouseEvent && event.detail > 0) {
      return;
    }
    const knopf = event.currentTarget;
    const toast = knopf instanceof Element ? knopf.closest('.z-toast') : null;
    const aktiv = this.host.nativeElement.ownerDocument.activeElement;
    if (!toast || !aktiv || !toast.contains(aktiv)) {
      return;
    }
    // The visual order is the `order` of each toast, not the dom order of
    // the two live regions.
    const alle = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.z-toast')).sort(
      (a, b) => Number(a.style.order) - Number(b.style.order),
    );
    const stelle = alle.indexOf(toast as HTMLElement);
    const nachbar = alle[stelle + 1] ?? alle[stelle - 1];
    const ziel =
      nachbar?.querySelector<HTMLElement>('.z-toast__close') ??
      (this.vorherFokus?.isConnected && !this.host.nativeElement.contains(this.vorherFokus)
        ? this.vorherFokus
        : null);
    ziel?.focus();
  }
}
