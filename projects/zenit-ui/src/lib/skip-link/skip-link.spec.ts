import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZSkipLink } from './skip-link';

@Component({
  imports: [ZSkipLink],
  template: `<a zSkipLink [href]="ziel()">Zum Hauptinhalt springen</a>
    @if (mitZiel()) {
      <main id="inhalt" [attr.tabindex]="fokussierbar() ? '-1' : null">Inhalt</main>
    }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SkipHost {
  readonly ziel = signal('#inhalt');
  readonly mitZiel = signal(true);
  readonly fokussierbar = signal(true);
}

describe('ZSkipLink', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function baue(): { link: HTMLAnchorElement; host: SkipHost; warnungen: string[] } {
    const warnungen: string[] = [];
    vi.spyOn(console, 'warn').mockImplementation((text: string) => {
      warnungen.push(text);
    });
    const fixture = TestBed.createComponent(SkipHost);
    fixture.detectChanges();
    return {
      link: fixture.nativeElement.querySelector('a'),
      host: fixture.componentInstance,
      warnungen,
    };
  }

  it('carries the class the stylesheet needs and adds no markup', () => {
    const { link } = baue();

    expect(link.className).toBe('z-skip-link');
    expect(link.textContent?.trim()).toBe('Zum Hauptinhalt springen');
    expect(link.children.length).toBe(0);
  });

  it('stays silent for a target that can take focus', () => {
    const { link, warnungen } = baue();

    link.dispatchEvent(new FocusEvent('focus'));

    expect(warnungen).toEqual([]);
  });

  it('warns once when the target is not in the document', () => {
    const { link, host, warnungen } = baue();
    host.mitZiel.set(false);
    TestBed.tick();

    link.dispatchEvent(new FocusEvent('focus'));
    link.dispatchEvent(new FocusEvent('focus'));

    expect(warnungen.length).toBe(1);
    expect(warnungen[0]).toContain('#inhalt');
    expect(warnungen[0]).toContain('not in the document');
  });

  it('warns when the target cannot take focus', () => {
    const { link, host, warnungen } = baue();
    host.fokussierbar.set(false);
    TestBed.tick();

    link.dispatchEvent(new FocusEvent('focus'));

    expect(warnungen.length).toBe(1);
    expect(warnungen[0]).toContain('tabindex="-1"');
  });

  it('warns instead of throwing on a fragment that cannot be decoded', () => {
    const { link, host, warnungen } = baue();
    host.ziel.set('#%');
    TestBed.tick();

    expect(() => link.dispatchEvent(new FocusEvent('focus'))).not.toThrow();
    expect(warnungen.length).toBe(1);
    expect(warnungen[0]).toContain('not in the document');
  });

  it('warns when the href carries no fragment at all', () => {
    const { link, host, warnungen } = baue();
    host.ziel.set('/inhalt');
    TestBed.tick();

    link.dispatchEvent(new FocusEvent('focus'));

    expect(warnungen.length).toBe(1);
    expect(warnungen[0]).toContain('without a target fragment');
  });

  describe('click', () => {
    let base: HTMLBaseElement;

    beforeEach(() => {
      // Both applications set <base href="/">, which turns "#inhalt" into
      // "/#inhalt" for the browser. The directive must not let that through.
      base = document.createElement('base');
      base.href = '/';
      document.head.appendChild(base);
    });

    afterEach(() => {
      base.remove();
    });

    /**
     * Dispatches a click and reports whether the directive prevented the
     * default. A listener on the document cancels the click afterwards, so jsdom
     * does not try to follow the links the directive leaves to the browser.
     */
    function klick(
      link: HTMLAnchorElement,
      init: MouseEventInit = {},
    ): { defaultPrevented: boolean } {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
      let verhindert = false;
      const abfangen = (e: Event): void => {
        verhindert = e.defaultPrevented;
        e.preventDefault();
      };
      document.addEventListener('click', abfangen, { once: true });
      link.dispatchEvent(event);
      document.removeEventListener('click', abfangen);
      return { defaultPrevented: verhindert };
    }

    it('moves the focus to the target and keeps the URL', () => {
      const { link } = baue();
      const vorher = location.href;
      const main = document.getElementById('inhalt') as HTMLElement;
      const scrollen = vi.fn();
      main.scrollIntoView = scrollen;

      const event = klick(link);

      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(main);
      expect(location.href).toBe(vorher);
      // focus() already scrolled; no second scroll.
      expect(scrollen).not.toHaveBeenCalled();
    });

    it('scrolls to a target that cannot take focus', () => {
      const { link, host } = baue();
      host.fokussierbar.set(false);
      TestBed.tick();
      const main = document.getElementById('inhalt') as HTMLElement;
      const scrollen = vi.fn();
      main.scrollIntoView = scrollen;

      const event = klick(link);

      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).not.toBe(main);
      expect(scrollen).toHaveBeenCalledTimes(1);
      expect(scrollen).toHaveBeenCalledWith();
    });

    it('leaves the click to the browser when the target is missing', () => {
      const { link, host } = baue();
      host.mitZiel.set(false);
      TestBed.tick();

      expect(klick(link).defaultPrevented).toBe(false);
    });

    it('leaves the click to the browser for an href without a fragment, with an empty one or with a path', () => {
      const { link, host } = baue();
      host.ziel.set('/inhalt');
      TestBed.tick();
      expect(klick(link).defaultPrevented).toBe(false);

      host.ziel.set('/andere-seite#inhalt');
      TestBed.tick();
      expect(klick(link).defaultPrevented).toBe(false);

      host.ziel.set('#');
      TestBed.tick();
      expect(klick(link).defaultPrevented).toBe(false);
    });

    it('leaves modifier clicks and other buttons to the browser', () => {
      const { link } = baue();
      const main = document.getElementById('inhalt') as HTMLElement;

      for (const init of [
        { ctrlKey: true },
        { metaKey: true },
        { shiftKey: true },
        { altKey: true },
        { button: 1 },
      ] satisfies MouseEventInit[]) {
        expect(klick(link, init).defaultPrevented).toBe(false);
      }
      expect(document.activeElement).not.toBe(main);
    });

    it('does nothing for a click another handler already prevented', () => {
      const { link } = baue();
      const main = document.getElementById('inhalt') as HTMLElement;
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      event.preventDefault();

      link.dispatchEvent(event);

      expect(document.activeElement).not.toBe(main);
    });

    it('does not throw on a fragment that cannot be decoded', () => {
      const { link, host } = baue();
      host.ziel.set('#%');
      TestBed.tick();

      let event: { defaultPrevented: boolean } | undefined;
      expect(() => (event = klick(link))).not.toThrow();
      expect(event?.defaultPrevented).toBe(false);
    });

    it('finds a target whose id needs decoding', () => {
      const { link, host } = baue();
      host.ziel.set('#%69nhalt');
      TestBed.tick();

      expect(klick(link).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(document.getElementById('inhalt'));
    });
  });
});
