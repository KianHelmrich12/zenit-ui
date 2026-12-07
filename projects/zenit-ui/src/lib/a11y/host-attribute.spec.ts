import { ChangeDetectionStrategy, Component, Directive, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZField } from '../field/field';
import { ZInput } from '../field/input';
import { leiheAttribut, ZTokenAttribut } from './host-attribute';

@Component({
  imports: [ZField, ZInput],
  template: `<z-field label="Servername" for="name" [hint]="hinweis()"
    ><input zInput id="name"
  /></z-field>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FeldHost {
  readonly hinweis = signal('Nur Buchstaben und Ziffern');
}

@Directive({ selector: '[zTestLeihe]' })
class Leihe {
  readonly wert = signal<string | null>(null);

  constructor() {
    leiheAttribut('role', () => this.wert());
  }
}

@Component({
  imports: [Leihe],
  template: `<div zTestLeihe role="note"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class LeiheHost {
  readonly leihe = viewChild.required(Leihe);
}

/** Lets the MutationObserver deliver the records queued so far. */
const beobachterLaeuft = (): Promise<void> => new Promise((fertig) => setTimeout(fertig));

describe('leiheAttribut', () => {
  function erzeuge() {
    const fixture = TestBed.createComponent(LeiheHost);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('div');
    const setze = (wert: string | null): void => {
      fixture.componentInstance.leihe().wert.set(wert);
      fixture.detectChanges();
    };
    return { el, setze };
  }

  it('leaves the attribute alone while it never had a value', () => {
    const { el, setze } = erzeuge();
    setze(null);

    expect(el.getAttribute('role')).toBe('note');
  });

  it('keeps the value to give back when the library value changes while borrowed', () => {
    const { el, setze } = erzeuge();
    setze('status');
    setze('alert');

    expect(el.getAttribute('role')).toBe('alert');

    setze(null);

    expect(el.getAttribute('role')).toBe('note');
  });

  it('ignores a caller writing the value that already stands', async () => {
    const { el, setze } = erzeuge();
    setze('status');
    el.setAttribute('role', 'status');
    await beobachterLaeuft();

    expect(el.getAttribute('role')).toBe('status');

    setze(null);

    expect(el.getAttribute('role')).toBe('note');
  });

  it('re-asserts its value against a caller write and gives that write back later', async () => {
    const { el, setze } = erzeuge();
    setze('status');
    el.setAttribute('role', 'region');
    await beobachterLaeuft();

    expect(el.getAttribute('role')).toBe('status');

    setze(null);

    expect(el.getAttribute('role')).toBe('region');
  });

  it('gives back a caller write that landed before the observer ran', () => {
    const { el, setze } = erzeuge();
    setze('status');
    el.setAttribute('role', 'region');
    setze(null);

    expect(el.getAttribute('role')).toBe('region');
  });

  it('takes a caller write as its latest word when the library value changes first', () => {
    const { el, setze } = erzeuge();
    setze('status');
    el.removeAttribute('role');
    setze('alert');

    expect(el.getAttribute('role')).toBe('alert');

    setze(null);

    expect(el.hasAttribute('role')).toBe(false);
  });
});

describe('ZTokenAttribut', () => {
  it('writes its token without a MutationObserver, as on the server', () => {
    // The observer used to be created from the first change detection run, not
    // from a DOM event, so a field with a hint threw on the server.
    vi.stubGlobal('MutationObserver', undefined);
    try {
      const fixture = TestBed.createComponent(FeldHost);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('input').getAttribute('aria-describedby')).toBe(
        'name-hint',
      );

      fixture.componentInstance.hinweis.set('');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('input').hasAttribute('aria-describedby')).toBe(
        false,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refuses a second writer on the same end of the same attribute', () => {
    const el = document.createElement('input');
    const erster = new ZTokenAttribut(el, 'aria-describedby', 'vorn');
    const zweiter = new ZTokenAttribut(el, 'aria-describedby', 'vorn');
    erster.setze('a');

    expect(() => zweiter.setze('b')).toThrowError(/two writers keep the front/);

    // The other end is free, and so is the same end once the first lets go.
    expect(() => new ZTokenAttribut(el, 'aria-describedby', 'hinten').setze('c')).not.toThrow();
    erster.setze(null);

    expect(() => zweiter.setze('b')).not.toThrow();
  });

  it('removes an attribute that held only whitespace and its own token', () => {
    const el = document.createElement('input');
    el.setAttribute('aria-describedby', '  ');
    const schreiber = new ZTokenAttribut(el, 'aria-describedby', 'hinten');
    schreiber.setze('a');

    expect(el.getAttribute('aria-describedby')).toBe('a');

    el.setAttribute('aria-describedby', ' a ');
    schreiber.setze(null);

    expect(el.hasAttribute('aria-describedby')).toBe(false);
  });

  it('skips the claim check in production, where it is compiled away', () => {
    vi.stubGlobal('ngDevMode', false);
    try {
      const el = document.createElement('input');
      const erster = new ZTokenAttribut(el, 'aria-describedby', 'vorn');
      const zweiter = new ZTokenAttribut(el, 'aria-describedby', 'vorn');
      erster.setze('a');

      expect(() => zweiter.setze('b')).not.toThrow();
      // Both writers stop observing before ngDevMode comes back; two live writers on the
      // same end would otherwise answer each other and the dev check would throw later.
      erster.loese();
      zweiter.loese();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
