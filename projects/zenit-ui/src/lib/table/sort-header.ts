import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { ZIcon } from '../icon';
import { injectZLabels } from '../labels';
import { ZSort, ZTable } from './table';

/**
 * Header cell that sorts its column. Sits on a `<th>` inside a
 * `table[zTable]` and renders a real `<button>` around the projected header
 * text, so the cell is reachable by keyboard, has a focus ring and is
 * announced as a button.
 *
 * A click cycles through three steps: {@link sortStart}, the opposite
 * direction, unsorted. The state lives on the table
 * ({@link ZTable.sort}), so only one column is ever sorted; this component
 * only reads and writes it. The library does not sort the rows, the caller
 * does, usually in a `computed()`.
 *
 * Accessibility: the `<th>` carries `aria-sort`, `ascending` or `descending`
 * on the sorted column and `none` on every other sortable one, which is the
 * WAI-ARIA pattern for a sortable table. Because the focus stays on the button
 * and screen readers do not announce a changed `aria-sort` on its ancestor,
 * every click also announces the new state politely through the CDK
 * `LiveAnnouncer`, with the header text in front ("Name, aufsteigend
 * sortiert"; label keys `sortAscending`, `sortDescending`, `sortNone`). The
 * accessible name of the button is
 * the header text itself, so no extra label and no `title` is needed. While
 * {@link disabled} is set the column takes no part in sorting: the button is
 * natively disabled and the cell carries no `aria-sort` at all, so it reads
 * like the plain header it is.
 *
 * @example
 * ```html
 * <table zTable [(sort)]="sortierung">
 *   <thead>
 *     <tr>
 *       <th zSortHeader="name">Name</th>
 *       <th zNum zSortHeader="groesse" sortStart="desc">Größe</th>
 *     </tr>
 *   </thead>
 *   <tbody>…</tbody>
 * </table>
 * ```
 */
@Component({
  selector: 'th[zSortHeader]',
  imports: [ZIcon],
  template: `<button type="button" class="z-table__sort" [disabled]="disabled()" (click)="weiter()">
    <ng-content />
    @if (richtung()) {
      <z-icon [name]="richtung() === 'asc' ? 'arrow_upward' : 'arrow_downward'" size="sm" />
    }
  </button>`,
  host: {
    '[attr.aria-sort]': 'sortierstand()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZSortHeader {
  /**
   * Key of this column, the value that ends up in {@link ZSort.key}. It only
   * has to be unique inside the table; the caller matches it against its own
   * field when it orders the rows.
   */
  readonly zSortHeader = input.required<string>();

  /**
   * Direction of the first click. `desc` suits columns where the largest value
   * is the interesting one, for example a size or an amount.
   *
   * @default 'asc'
   */
  readonly sortStart = input<'asc' | 'desc'>('asc');

  /**
   * Whether this column cannot be sorted. The button is natively disabled and
   * the cell carries no `aria-sort`.
   *
   * @default false
   */
  readonly disabled = input(false, { transform: booleanAttribute });

  private readonly tabelle = inject(ZTable);
  private readonly element: HTMLElement = inject(ElementRef).nativeElement;
  private readonly labels = injectZLabels();
  private readonly ansager = inject(LiveAnnouncer);

  /** Direction this column is sorted in, or `null` while it is not the sorted one. */
  protected readonly richtung = computed<'asc' | 'desc' | null>(() => {
    const sortierung = this.tabelle.sort();
    if (this.disabled() || sortierung?.key !== this.zSortHeader()) {
      return null;
    }
    return sortierung.direction;
  });

  /** `aria-sort` of the cell, left off entirely while the column is disabled. */
  protected readonly sortierstand = computed(() => {
    if (this.disabled()) {
      return null;
    }
    const richtung = this.richtung();
    if (!richtung) {
      return 'none';
    }
    return richtung === 'asc' ? 'ascending' : 'descending';
  });

  /** One step of the cycle: start direction, opposite direction, unsorted. */
  protected weiter(): void {
    const start = this.sortStart();
    const jetzt = this.richtung();
    const gegenrichtung = start === 'asc' ? 'desc' : 'asc';
    const naechste: ZSort | null =
      jetzt === null
        ? { key: this.zSortHeader(), direction: start }
        : jetzt === start
          ? { key: this.zSortHeader(), direction: gegenrichtung }
          : null;
    this.tabelle.sort.set(naechste);
    void this.ansager.announce(this.ansage(naechste?.direction ?? null), 'polite');
  }

  /** What a screen reader hears after a click: the header text and the new state. */
  private ansage(richtung: 'asc' | 'desc' | null): string {
    const spalte = this.spaltenname();
    if (richtung === 'asc') {
      return this.labels.sortAscending(spalte);
    }
    return richtung === 'desc' ? this.labels.sortDescending(spalte) : this.labels.sortNone(spalte);
  }

  /** Header text of the column, without the ligature name of the arrow icon. */
  private spaltenname(): string {
    const knopf = this.element.querySelector('.z-table__sort');
    let text = '';
    knopf?.childNodes.forEach((knoten) => {
      // Text and projected elements count; the arrow icon and Angular's comment
      // anchors do not.
      if (
        knoten.nodeType === Node.TEXT_NODE ||
        (knoten.nodeType === Node.ELEMENT_NODE && (knoten as Element).tagName !== 'Z-ICON')
      ) {
        text += knoten.textContent ?? '';
      }
    });
    return text.replace(/[\t\n\r ]+/g, ' ').trim();
  }
}
