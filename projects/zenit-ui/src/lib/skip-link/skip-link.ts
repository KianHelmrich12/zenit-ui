import { Directive, ElementRef, inject } from '@angular/core';

declare const ngDevMode: boolean | undefined;

/**
 * The first tab stop of a page: a link that jumps past header and navigation
 * straight to the main content. Every page has one; it is the keyboard's way
 * out of a header that carries a dozen links.
 *
 * The directive adds the class `z-skip-link` and nothing else. Text, `href` and
 * position in the document belong to the caller, because only the application
 * knows what its main content is called and where it starts. Put the link first
 * in the body, before the header.
 *
 * The class is what makes it work: `.z-root a` weighs (0,1,1) and beats any
 * application class on a link (0,1,0), so a skip link styled by hand keeps
 * `accent-text` and ends up red on red. The library's own rule
 * `.z-root a.z-skip-link` weighs (0,2,1) and wins.
 *
 * The link is invisible until it takes focus; then it becomes a block at the
 * top left, above everything else on the page.
 *
 * **The target needs `tabindex="-1"`.** Without it the browser moves the
 * viewport but leaves the focus where it was, and the next Tab goes back to the
 * second link of the header. In dev mode the directive checks the target on the
 * first focus and warns when it is missing or cannot take focus.
 *
 * **The jump stays on the page.** With `<base href="/">`, which every Angular
 * application has, the browser resolves `href="#inhalt"` against the base to
 * `/#inhalt`, so on `/user/server` a plain click would load the start page. The
 * directive therefore handles a plain click itself when the target exists: it
 * prevents the navigation and moves the focus to the target. A click with a
 * modifier key or another button, and a fragment without a target, stay with
 * the browser.
 *
 * @example
 * ```html
 * <a zSkipLink href="#inhalt">Zum Hauptinhalt springen</a>
 * <header>…</header>
 * <main id="inhalt" tabindex="-1">…</main>
 * ```
 */
@Directive({
  selector: 'a[zSkipLink]',
  host: {
    class: 'z-skip-link',
    '(focus)': 'zielPruefen()',
    '(click)': 'springen($event)',
  },
})
export class ZSkipLink {
  private readonly element = inject<ElementRef<HTMLAnchorElement>>(ElementRef);

  /** The check runs once; a skip link is focused on every page visit. */
  private geprueft = false;

  /**
   * Moves the focus to the target without a navigation. Only a plain primary
   * click (which is also what Enter on the link fires) is taken over; a click
   * that opens a new tab or window stays with the browser.
   */
  protected springen(event: MouseEvent): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    // Only a pure fragment means "this page". An href with a path names another
    // document, and that navigation belongs to the browser.
    if (!(this.element.nativeElement.getAttribute('href') ?? '').startsWith('#')) {
      return;
    }
    const ziel = this.ziel();
    if (!ziel) {
      return;
    }
    event.preventDefault();
    // focus() scrolls the target into view. Without tabindex the element does
    // not take focus and nothing scrolls, so the viewport is moved by hand, as
    // the browser would have done for the fragment. No smooth behaviour: a jump
    // is instant, also without prefers-reduced-motion.
    ziel.focus({ preventScroll: false });
    if (ziel.ownerDocument.activeElement !== ziel) {
      ziel.scrollIntoView?.();
    }
  }

  /** The fragment of the href, or an empty string when there is none. */
  private fragment(): string {
    // getAttribute, not .hash: a router link writes the fragment through the
    // property, and both spellings end up in the attribute anyway. .hash would
    // also be resolved against <base href>.
    return (this.element.nativeElement.getAttribute('href') ?? '').split('#')[1] ?? '';
  }

  /** The element the fragment points at, or null. */
  private ziel(): HTMLElement | null {
    const fragment = this.fragment();
    if (!fragment) {
      return null;
    }
    // decodeURIComponent throws URIError on a broken escape such as "#%", and
    // this runs inside focus and click handlers, where an exception would
    // surface as an unhandled error while the user is only pressing a key. A
    // fragment that cannot be decoded is taken as written; the browser does not
    // resolve it either.
    let id = fragment;
    try {
      id = decodeURIComponent(fragment);
    } catch {
      // Keep the raw fragment.
    }
    return this.element.nativeElement.ownerDocument.getElementById(id);
  }

  /**
   * Dev-mode check of the link target, on the first focus. It runs that late on
   * purpose: the target usually lives in the same template, and at construction
   * time it is not in the document yet.
   */
  protected zielPruefen(): void {
    if (this.geprueft || (typeof ngDevMode !== 'undefined' && !ngDevMode)) {
      return;
    }
    this.geprueft = true;

    const element = this.element.nativeElement;
    const fragment = this.fragment();
    if (!fragment) {
      console.warn(
        `zenit-ui: zSkipLink without a target fragment (href="${element.getAttribute('href') ?? ''}").`,
      );
      return;
    }

    const ziel = this.ziel();
    if (!ziel) {
      console.warn(`zenit-ui: zSkipLink points at #${fragment}, which is not in the document.`);
      return;
    }

    // Anything that can take focus either is focusable by default or says so
    // with tabindex. A skip link target is a <main> or a <div>, so in practice
    // this is the missing tabindex="-1".
    const fokussierbar =
      ziel.hasAttribute('tabindex') ||
      ziel.matches(
        'a[href], area[href], button, input, select, textarea, iframe, [contenteditable]',
      );
    if (!fokussierbar) {
      console.warn(
        `zenit-ui: the target #${fragment} of zSkipLink cannot take focus. Give it tabindex="-1", otherwise only the viewport moves.`,
      );
    }
  }
}
