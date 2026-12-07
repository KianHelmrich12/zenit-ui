import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Counts up once per row, so the generated title `id` stays unique. */
let laufendeNummer = 0;

/**
 * One row of a settings list: title, configuration key and effect on the left,
 * the control itself on the right as projected content.
 *
 * Renders the class `z-setting` on the host and inside it a
 * `div.z-setting__text` with `span.z-setting__title`, optionally the key in
 * `span.z-subtle.z-mono.caption` and the description in `span.z-muted`. The
 * projected control follows that block. Key and description only appear when
 * they are not empty.
 *
 * Accessibility: the title always carries an `id`, {@link titleId} when it is
 * set and a generated `z-setting-<n>` otherwise, and a non-empty description
 * carries `<id>-description`. A projected `z-toggle` picks both up by itself
 * as `aria-labelledby` and `aria-describedby`, so the row needs no id wiring.
 * Native controls such as `select` or `input zInput` do not; for them pass a
 * {@link titleId} and point their `aria-labelledby` at it. The native `title`
 * attribute is suppressed on the host, so the browser does not hang its own
 * tooltip on the whole row because of the {@link title} input.
 *
 * @example
 * ```html
 * <z-setting title="PvP" key="pvp" description="Spieler können sich gegenseitig angreifen.">
 *   <z-toggle [(checked)]="pvp" />
 * </z-setting>
 * ```
 */
@Component({
  selector: 'z-setting',
  template: `
    <div class="z-setting__text">
      <span class="z-setting__title" [attr.id]="titelId()">{{ title() }}</span>
      @if (key()) {
        <span class="z-subtle z-mono caption">{{ key() }}</span>
      }
      @if (description()) {
        <span class="z-muted" [attr.id]="beschreibungId()">{{ description() }}</span>
      }
    </div>
    <ng-content />
  `,
  host: {
    class: 'z-setting',
    // Otherwise the browser hangs its own tooltip on the whole row because of
    // the static attribute title="…".
    '[attr.title]': `null`,
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZSetting {
  /**
   * Name of the setting in normal capitalization, without an icon.
   *
   * @default ''
   */
  readonly title = input('');

  /**
   * Configuration key belonging to the setting, for example `pvp`. Shown in the
   * mono face below the title; empty renders nothing.
   *
   * @default ''
   */
  readonly key = input('');

  /**
   * One sentence on what the setting does. If the change only takes effect
   * after a restart, that belongs here. Empty renders nothing.
   *
   * @default ''
   */
  readonly description = input('');

  /**
   * `id` written onto the title, so a native control in the row can name
   * itself through `aria-labelledby`. A non-empty {@link description} then
   * gets the `id` `<titleId>-description` for `aria-describedby`. Empty means
   * a generated `id` of the form `z-setting-<n>`; a projected `z-toggle` is
   * wired to it by itself.
   *
   * @default ''
   */
  readonly titleId = input('');

  /** Fallback for the title `id` while {@link titleId} is empty. */
  private readonly ersatzId = `z-setting-${++laufendeNummer}`;

  /**
   * `id` of the title: {@link titleId}, or the generated `z-setting-<n>` while
   * that is empty. A projected `z-toggle` uses it as `aria-labelledby`.
   *
   * @internal Wiring between `z-setting` and the control inside it, not meant
   * to be read by applications.
   */
  readonly titelId = computed(() => this.titleId() || this.ersatzId);

  /**
   * `id` of the description, `<title id>-description`, or `null` while
   * {@link description} is empty and no description element is rendered. A
   * projected `z-toggle` uses it as `aria-describedby`.
   *
   * @internal Wiring between `z-setting` and the control inside it, not meant
   * to be read by applications.
   */
  readonly beschreibungId = computed(() =>
    this.description() ? `${this.titelId()}-description` : null,
  );
}
