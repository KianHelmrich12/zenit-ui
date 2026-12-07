import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ZButton } from '../button';
import { injectZLabels } from '../labels';

/**
 * Severity of a log line. `warn` is coloured `warning`, `error` is `danger`,
 * `cmd` marks a command the user sent and is coloured `text`; everything else
 * stays `text-muted`.
 */
export type ZConsoleLevel = 'info' | 'warn' | 'error' | 'cmd';

/** One log line. */
export interface ZConsoleLine {
  /** Timestamp, already formatted by the caller, for example `12:07:15`. */
  time: string;
  /** The message itself. Long lines wrap, the console never scrolls sideways. */
  text: string;
  /**
   * Severity of the line. Without it the line renders in the neutral `info`
   * style.
   *
   * @default 'info'
   */
  level?: ZConsoleLevel;
}

/**
 * Live log of a server with a command line underneath.
 *
 * Renders `<pre class="z-console__log">` with one `<span>` per line (timestamp
 * in `.z-log__time`, the level as `z-log--warn`, `z-log--error` or
 * `z-log--cmd`; `warn` and `error` lines also start with a visually hidden
 * word from {@link ZLabels.consoleWarn} or {@link ZLabels.consoleError}),
 * the "Zum Ende" button while the log is scrolled up, and a
 * `<label class="z-console__input">` holding the input. The host carries
 * `z-console`. With an empty {@link lines} the log shows the projected content
 * instead, which is where the empty state belongs.
 *
 * The log follows new lines as long as the view sits at the bottom, with four
 * pixels of slack. Scroll up and it stays put and the button appears; pressing
 * it scrolls back down and moves focus into the input, or onto the log while
 * the input is disabled. The button also goes away once there is nothing left
 * to jump to, for instance when the lines shrink to fit; if it had the focus,
 * the focus moves onto the log instead of falling back to the page.
 *
 * Accessibility: the `<pre>` is a `role="log"` tab stop with an `aria-label`, so
 * the log can be scrolled by keyboard; the input is labelled by
 * {@link inputLabel}. `role="log"` implies a polite live region, which
 * {@link announce} turns off by default, see there. A `warn` or `error` line
 * starts with a visually hidden "Warnung: " or "Fehler: ", so the level is
 * read out and not only shown as a colour. Enter emits
 * {@link command}, Arrow Up and Arrow Down walk the commands of this session and
 * suppress the browser's caret movement. What was typed but not sent is kept
 * as a draft and comes back after the newest command. While an input method
 * (IME) is composing, Enter and the arrows belong to it and do nothing here.
 *
 * @example
 * ```html
 * <z-console [lines]="zeilen()" placeholder="Befehl eingeben, Enter sendet" (command)="sende($event)">
 *   Das Log ist leer. Neue Ausgaben erscheinen hier.
 * </z-console>
 * ```
 */
@Component({
  selector: 'z-console',
  imports: [ZButton],
  template: `<pre
      #log
      class="z-console__log"
      tabindex="0"
      role="log"
      [attr.aria-live]="announce() ? 'polite' : 'off'"
      [attr.aria-label]="logText()"
      (scroll)="aufScroll()"
    >@for (zeile of lines(); track $index; let letzte = $last) {<span
        [class.z-log--warn]="zeile.level === 'warn'"
        [class.z-log--error]="zeile.level === 'error'"
        [class.z-log--cmd]="zeile.level === 'cmd'"
      >@if (stufenWort(zeile.level); as wort) {<span class="z-visually-hidden">{{ wort }}: </span>}<span
          class="z-log__time"
          >{{ zeile.time }}</span
        > {{ zeile.text
      }}{{ letzte ? '' : umbruch }}</span>} @empty {<ng-content />}</pre>
    @if (!amEnde()) {
      <div class="z-console__end">
        <button #ende type="button" zBtn="secondary" size="sm" (click)="zumEnde()">
          {{ endeText() }}
        </button>
      </div>
    }
    <label class="z-console__input"
      ><span aria-hidden="true">&gt;</span
      ><input
        #feld
        [attr.aria-label]="feldText()"
        [placeholder]="placeholder()"
        [disabled]="disabled()"
        (keydown.enter)="senden($event)"
        (keydown.arrowup)="verlauf($event, -1)"
        (keydown.arrowdown)="verlauf($event, 1)"
    /></label>`,
  host: { class: 'z-console' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZConsole {
  /**
   * The log lines in display order, oldest first. The component keeps no
   * buffer: the caller owns the list and caps its length.
   *
   * @default []
   */
  readonly lines = input<ZConsoleLine[]>([]);

  /**
   * Disables the input, for instance while the server is stopped. The log stays
   * readable and scrollable.
   *
   * @default false
   */
  readonly disabled = input(false, { transform: booleanAttribute });

  /**
   * Placeholder of the input. A placeholder is not a label, the accessible name
   * comes from {@link inputLabel}.
   *
   * @default ''
   */
  readonly placeholder = input('');

  /**
   * Lets a screen reader read out every new log line as it arrives, by
   * switching the `aria-live` of the log from `off` to `polite`.
   *
   * Off by default, deliberately: a game server writes several lines per
   * second, and the polite live region that `role="log"` implies would turn
   * each of them into an announcement and bury everything else on the page. The
   * log stays a `role="log"` tab stop with an accessible name, so it can be read
   * on demand at any time. Switch this on only for a console that stays quiet,
   * for example a step-by-step installer. Boolean attribute.
   *
   * @default false
   */
  readonly announce = input(false, { transform: booleanAttribute });

  /**
   * `aria-label` of the log region. Unset, the component uses
   * {@link ZLabels.consoleLog} from the label registry.
   *
   * @default undefined
   */
  readonly logLabel = input<string>();

  /**
   * `aria-label` of the input. Unset, the component uses
   * {@link ZLabels.consoleInput} from the label registry.
   *
   * @default undefined
   */
  readonly inputLabel = input<string>();

  /**
   * Caption of the button that jumps back to the end of the log. Unset, the
   * component uses {@link ZLabels.consoleJumpToEnd} from the label registry.
   *
   * @default undefined
   */
  readonly endLabel = input<string>();

  private readonly labels = injectZLabels();

  protected readonly logText = computed(() => this.logLabel() ?? this.labels.consoleLog);
  protected readonly feldText = computed(() => this.inputLabel() ?? this.labels.consoleInput);
  protected readonly endeText = computed(() => this.endLabel() ?? this.labels.consoleJumpToEnd);

  /** Visually hidden word for `warn` and `error`, empty for the other levels. */
  protected stufenWort(stufe: ZConsoleLevel | undefined): string {
    if (stufe === 'warn') {
      return this.labels.consoleWarn;
    }
    return stufe === 'error' ? this.labels.consoleError : '';
  }

  /**
   * Emits the entered command on Enter, trimmed and never empty. The input is
   * cleared right away; echoing the command as a `cmd` line is the caller's
   * job, as is everything the command does.
   */
  // (command) is what the API table calls for. Since the Commands proposal
  // there is a DOM event of the same name, which the rule reports.
  // eslint-disable-next-line @angular-eslint/no-output-native
  readonly command = output<string>();

  protected readonly umbruch = '\n';
  protected readonly amEnde = signal(true);

  private readonly logEl = viewChild.required<ElementRef<HTMLElement>>('log');
  private readonly feldEl = viewChild.required<ElementRef<HTMLInputElement>>('feld');
  private readonly endeEl = viewChild('ende', { read: ElementRef<HTMLButtonElement> });

  /**
   * Commands of this session, `zeiger` points at the entry currently recalled;
   * `bisher.length` is the draft, the text typed but not sent, kept in `entwurf`.
   */
  private readonly bisher: string[] = [];
  private zeiger = 0;
  private entwurf = '';

  constructor() {
    // Angular's docs forbid reading layout in the write phase, so the height
    // of the log is measured in earlyRead and only written afterwards.
    afterRenderEffect({
      earlyRead: () => {
        this.lines();
        const el = this.logEl().nativeElement;
        if (this.amEnde()) {
          return { hoehe: el.scrollHeight, nichtsMehr: false };
        }
        // Scrolled up, but the log may have shrunk below its own height, and
        // a shrinking log does not always fire a scroll event.
        return { hoehe: undefined, nichtsMehr: el.scrollHeight - el.clientHeight <= 4 };
      },
      write: (messung) => {
        const { hoehe, nichtsMehr } = messung();
        if (hoehe !== undefined) {
          this.logEl().nativeElement.scrollTop = hoehe;
        } else if (nichtsMehr) {
          this.endeErreicht();
        }
      },
    });
  }

  /** Four pixels of slack, because zoom and subpixels never hit the bottom exactly. */
  protected aufScroll(): void {
    const el = this.logEl().nativeElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 4) {
      this.endeErreicht();
    } else {
      this.amEnde.set(false);
    }
  }

  protected zumEnde(): void {
    const el = this.logEl().nativeElement;
    el.scrollTop = el.scrollHeight;
    this.amEnde.set(true);
    // A disabled input cannot take the focus, which would leave it on the
    // button that is about to disappear.
    if (this.disabled()) {
      el.focus();
    } else {
      this.feldEl().nativeElement.focus();
    }
  }

  /**
   * Hides the end button without a click. Should it hold the focus, the focus
   * moves onto the log first, since a removed element hands it to `<body>`.
   */
  private endeErreicht(): void {
    const knopf = this.endeEl()?.nativeElement;
    if (knopf && knopf.ownerDocument.activeElement === knopf) {
      this.logEl().nativeElement.focus();
    }
    this.amEnde.set(true);
  }

  protected senden(ereignis: Event): void {
    if (komponiert(ereignis)) {
      return;
    }
    const el = this.feldEl().nativeElement;
    const text = el.value.trim();
    if (!text) {
      return;
    }
    this.bisher.push(text);
    this.zeiger = this.bisher.length;
    this.entwurf = '';
    el.value = '';
    this.command.emit(text);
  }

  /** `richtung` is -1 for Arrow Up and 1 for Arrow Down. */
  protected verlauf(ereignis: Event, richtung: number): void {
    if (!this.bisher.length || komponiert(ereignis)) {
      return;
    }
    ereignis.preventDefault();
    const el = this.feldEl().nativeElement;
    if (this.zeiger === this.bisher.length) {
      this.entwurf = el.value;
    }
    this.zeiger = Math.min(Math.max(this.zeiger + richtung, 0), this.bisher.length);
    el.value = this.bisher[this.zeiger] ?? this.entwurf;
  }
}

/**
 * True while an input method is composing. Older Safari versions report the
 * Enter that commits a composition with `isComposing` already false but with
 * `keyCode` 229, so both are asked.
 */
function komponiert(ereignis: Event): boolean {
  const taste = ereignis as KeyboardEvent;
  return taste.isComposing === true || taste.keyCode === 229;
}
