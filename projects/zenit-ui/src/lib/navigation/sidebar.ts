import {
  AfterContentInit,
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ZSelect } from '../field';
import { ZIcon } from '../icon';

/** `Node.TEXT_NODE`, spelled out because the server has no `Node` global. */
const TEXTKNOTEN = 3;
/** `Node.ELEMENT_NODE`, see {@link TEXTKNOTEN}. */
const ELEMENTKNOTEN = 1;

/** Text of all descendants of `knoten` except the icon and the counter. */
function textOhneZusatz(knoten: Node): string {
  let text = '';
  for (const kind of Array.from(knoten.childNodes)) {
    if (kind.nodeType === TEXTKNOTEN) {
      text += kind.textContent ?? '';
    } else if (kind.nodeType === ELEMENTKNOTEN) {
      const element = kind as Element;
      const zusatz =
        element.nodeName.toLowerCase() === 'z-icon' ||
        (element.getAttribute('class') ?? '').split(/\s+/).includes('z-side__count');
      if (!zusatz) {
        text += textOhneZusatz(element);
      }
    }
  }
  return text;
}

/**
 * One entry of the sidebar, a Material Icon plus a noun. Sits on a `<button>`
 * or on an `<a>` through the attribute `zSidebarItem`, so links keep their
 * `href` and their routing.
 *
 * Renders the class `z-side__item` on the host and inside it the optional
 * `z-icon`, the projected text and, when {@link count} is not `null`, a
 * `span.z-side__count`.
 *
 * Accessibility: the active entry carries `aria-current="page"` and is the only
 * one whose icon is coloured; the active surface is `surface-hover`, never a
 * green or red fill.
 *
 * @example
 * ```html
 * <a zSidebarItem icon="dashboard" routerLink="/server/1" [active]="true">Übersicht</a>
 * <a zSidebarItem icon="report" routerLink="/server/1/abstuerze" [count]="3">Abstürze</a>
 * ```
 */
@Component({
  // The API table prescribes the selector `[zSidebarItem]` without an element:
  // the entry is a `<button>` or an `<a>`. Icon and counter need a template,
  // hence a component instead of a directive.
  selector: '[zSidebarItem]',
  imports: [ZIcon],
  // No whitespace between the parts: .z-side__item is flex with gap, so every
  // text node would otherwise be an item of its own in the row.
  template: `@if (icon()) {
      <z-icon [name]="icon()" />
    }
    <ng-content />
    @if (count() !== null) {
      <span class="z-side__count">{{ count() }}</span>
    }`,
  host: {
    class: 'z-side__item',
    '[attr.aria-current]': `active() ? "page" : null`,
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZSidebarItem {
  /**
   * Name of the Material Icon in front of the text. Empty renders no icon.
   *
   * @default ''
   */
  readonly icon = input('');

  /**
   * Marks the entry as the current page: `aria-current="page"`, coloured icon,
   * `surface-hover` behind it. At most one entry per sidebar. Boolean
   * attribute.
   *
   * @default false
   */
  readonly active = input(false, { transform: booleanAttribute });

  /**
   * Counter at the right edge of the entry, for example the number of crashes.
   * `null` renders nothing, `0` renders the digit.
   *
   * @default null
   */
  readonly count = input<number | null>(null);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Group the entry stands in, or `null` outside a `z-sidebar-group`. Gives the
   * select below 900px its `<optgroup>`.
   *
   * @internal Read by `ZSidebar`; not part of the documented API.
   */
  // ZSidebarGroup is declared further down; the field only runs once an entry
  // is created, by when the class exists.
  readonly gruppe: ZSidebarGroup | null = inject(ZSidebarGroup, { optional: true });

  /**
   * Visible text without icon and counter, for the select below 900px. The
   * projected text nodes are read first; if they are empty because the label
   * sits inside an element, the text of every descendant counts except that of
   * `z-icon` and `.z-side__count`. Whitespace is collapsed. Uses only
   * `childNodes`, `nodeType` and `textContent`, so it also works on the server.
   *
   * @internal Read by `ZSidebar` to mirror the entries; not part of the
   * documented API.
   */
  beschriftung(): string {
    const wirt = this.el.nativeElement;
    const direkt = Array.from(wirt.childNodes)
      .filter((knoten) => knoten.nodeType === TEXTKNOTEN)
      .map((knoten) => knoten.textContent ?? '')
      .join('');
    return (direkt.trim() ? direkt : textOhneZusatz(wirt)).replace(/\s+/g, ' ').trim();
  }

  /**
   * Triggers the entry when it is picked in the select below 900px, by
   * clicking the host element, so a `routerLink` or a click handler on it runs
   * as if the user had hit the entry itself.
   *
   * @internal Called by `ZSidebar`; not part of the documented API.
   */
  klicke(): void {
    this.el.nativeElement.click();
  }
}

/**
 * Group of sidebar entries with one word as its heading. At most four groups
 * per sidebar.
 *
 * Renders the class `z-side__group` on the host, inside it the optional
 * `span.z-side__label` and the projected entries. The first group normally has
 * no label. In the select below 900px a group with a label becomes an
 * `<optgroup>` of that label, which only shows in the opened list, so a group
 * heading must never carry meaning the entries do not.
 *
 * @example
 * ```html
 * <z-sidebar-group label="Betrieb">
 *   <a zSidebarItem icon="backup" routerLink="/server/1/backups">Backups</a>
 * </z-sidebar-group>
 * ```
 */
@Component({
  selector: 'z-sidebar-group',
  template: `@if (label()) {
      <span class="z-side__label">{{ label() }}</span>
    }
    <ng-content />`,
  host: { class: 'z-side__group' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZSidebarGroup {
  /**
   * Heading of the group, one word in normal capitalization. Empty renders no
   * heading, which is how the first group usually stands.
   *
   * @default ''
   */
  readonly label = input('');
}

/**
 * Navigation inside a server panel: at most four groups with 12 to 14 entries
 * together.
 *
 * Renders `nav.z-side` with the projected groups and entries, and next to it a
 * `z-select` holding a native `<select>`. The stylesheet shows exactly one of
 * the two: above 900px the list, below it the select over the content. The
 * select mirrors the same entries, one `<option>` per `[zSidebarItem]` in
 * document order, and on a change it triggers the click of the chosen entry,
 * so routing works the same in both. Right after that the select goes back to
 * the active entry, so it always shows the current page and an action entry
 * can be chosen again. The entries of a group with a label stand in an
 * `<optgroup>` of that label, entries of a group without one or outside any
 * group are plain options. The closed select shows only the chosen entry,
 * which is why a group heading must not be the only carrier of a fact.
 *
 * Accessibility: {@link ariaLabel} names both the `nav` and the select, so the
 * navigation is announced with a name at either width. The entry labels are
 * projected text, read from the DOM: once after the content is bound, which
 * also happens on the server, so server-rendered options carry their text,
 * then after the first render in the browser and from then on whenever a
 * `MutationObserver` reports a change below the sidebar, which is how a label
 * that changes at runtime still reaches the select.
 *
 * @example
 * ```html
 * <z-sidebar ariaLabel="Server-Navigation">
 *   <z-sidebar-group>
 *     <a zSidebarItem icon="dashboard" routerLink="/server/1" [active]="true">Übersicht</a>
 *   </z-sidebar-group>
 *   <z-sidebar-group label="Spiel">
 *     <a zSidebarItem icon="group" routerLink="/server/1/spieler">Spieler</a>
 *   </z-sidebar-group>
 * </z-sidebar>
 * ```
 */
@Component({
  selector: 'z-sidebar',
  imports: [ZSelect],
  template: `
    <nav class="z-side" [attr.aria-label]="ariaLabel() || null"><ng-content /></nav>
    <z-select>
      <select [attr.aria-label]="ariaLabel() || null" (change)="waehle($event)">
        @for (abschnitt of abschnitte(); track $index) {
          @if (abschnitt.label) {
            <optgroup [label]="abschnitt.label">
              @for (zeile of abschnitt.zeilen; track zeile.eintrag) {
                <option
                  [selected]="zeile.eintrag.active()"
                  [textContent]="beschriftungen()[zeile.index]"
                ></option>
              }
            </optgroup>
          } @else {
            @for (zeile of abschnitt.zeilen; track zeile.eintrag) {
              <option
                [selected]="zeile.eintrag.active()"
                [textContent]="beschriftungen()[zeile.index]"
              ></option>
            }
          }
        }
      </select>
    </z-select>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZSidebar implements AfterContentInit {
  /**
   * `aria-label` of the navigation, written onto the `nav` as well as onto the
   * select, for example "Server-Navigation". Empty writes no attribute.
   *
   * @default ''
   */
  readonly ariaLabel = input('');

  protected readonly eintraege = contentChildren(ZSidebarItem, { descendants: true });
  protected readonly beschriftungen = signal<string[]>([]);

  /**
   * The entries cut into runs of the same group, in document order. A run of
   * a group with a label becomes an `<optgroup>`, every other run plain
   * options. `index` is the position among all entries, which is also the
   * `selectedIndex` of its option, since optgroups do not count there.
   */
  protected readonly abschnitte = computed(() => {
    const abschnitte: {
      gruppe: ZSidebarGroup | null;
      label: string;
      zeilen: { eintrag: ZSidebarItem; index: number }[];
    }[] = [];
    this.eintraege().forEach((eintrag, index) => {
      const letzter = abschnitte.at(-1);
      if (letzter && letzter.gruppe === eintrag.gruppe) {
        letzter.zeilen.push({ eintrag, index });
      } else {
        const gruppe = eintrag.gruppe;
        abschnitte.push({ gruppe, label: gruppe?.label() ?? '', zeilen: [{ eintrag, index }] });
      }
    });
    return abschnitte;
  });

  constructor() {
    const wirt = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const zerstoerung = inject(DestroyRef);
    // The labels are projected text in the DOM, hence the detour through a
    // signal. ngAfterContentInit gives the first read, on the server as well:
    // the projected text is bound by then and the select is not yet rendered.
    // An interpolated label changes without the item query changing, and the
    // only thing that can change it is text or child nodes below the sidebar:
    // a MutationObserver reports exactly that and costs nothing in between,
    // while a callback after every render of the application would walk every
    // item every time. The result is only written back when it really
    // differs, otherwise every write would schedule the next render.
    // afterNextRender reads once more after the items have rendered and keeps
    // the observer out of the server.
    afterNextRender(() => {
      this.lies();
      const beobachter = new MutationObserver(() => this.lies());
      beobachter.observe(wirt, { characterData: true, childList: true, subtree: true });
      zerstoerung.onDestroy(() => beobachter.disconnect());
    });
  }

  /** First read of the labels, before the select renders, on server and browser. */
  ngAfterContentInit(): void {
    this.lies();
  }

  private lies(): void {
    const neu = this.eintraege().map((eintrag) => eintrag.beschriftung());
    const alt = this.beschriftungen();
    if (neu.length !== alt.length || neu.some((text, i) => text !== alt[i])) {
      this.beschriftungen.set(neu);
    }
  }

  /**
   * Triggers the chosen entry, then puts the select back on the entry that is
   * active. The `[selected]` bindings only write when `active` changes, so an
   * entry whose click leaves `active` alone (a button for an action, a link
   * whose navigation a guard cancels) would otherwise stay shown as the
   * current page and could not be chosen again, since picking the shown
   * option fires no `change`. A navigation that succeeds later flips `active`,
   * and the bindings move the select to the new entry.
   */
  protected waehle(ereignis: Event): void {
    const ziel = ereignis.target as HTMLSelectElement;
    const eintraege = this.eintraege();
    eintraege[ziel.selectedIndex]?.klicke();
    ziel.selectedIndex = eintraege.findIndex((eintrag) => eintrag.active());
  }
}
