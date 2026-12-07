import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { form, FormField, required } from '@angular/forms/signals';
import { ZOption, ZOptionGroup } from './option-group';

const STUFEN: readonly ZOption[] = [
  {
    value: '2',
    title: '2 GB',
    description: 'etwa 5 Spieler',
    disabled: true,
    disabledReason: 'zu wenig für 1.21',
  },
  { value: '4', title: '4 GB', description: 'etwa 10 Spieler', badge: 'Empfohlen' },
  { value: '6', title: '6 GB', description: 'etwa 15 Spieler', price: '11,74 €' },
];

@Component({
  imports: [ZOptionGroup],
  template: `<z-option-group
    legend="Arbeitsspeicher"
    [hint]="hinweis()"
    [options]="stufen"
    [(value)]="ram"
    [compact]="kompakt()"
    [disabled]="gesperrt()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ModellHost {
  readonly stufen = STUFEN;
  readonly ram = signal('4');
  readonly hinweis = signal('Spielerzahlen sind Richtwerte');
  readonly kompakt = signal(false);
  readonly gesperrt = signal(false);
}

@Component({
  imports: [ZOptionGroup, ReactiveFormsModule],
  template: `<z-option-group
    legend="Arbeitsspeicher"
    [options]="stufen"
    [formControl]="steuerung"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FormControlHost {
  readonly stufen = STUFEN;
  readonly steuerung = new FormControl('6');
}

@Component({
  imports: [ZOptionGroup, FormField],
  template: `<z-option-group
    legend="Arbeitsspeicher"
    [options]="stufen"
    [formField]="formular.ram"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SignalFormsHost {
  readonly stufen = STUFEN;
  readonly modell = signal({ ram: '4' });
  readonly formular = form(this.modell);
}

@Component({
  imports: [ZOptionGroup, ReactiveFormsModule],
  template: `<z-option-group
    legend="Arbeitsspeicher"
    [options]="stufen"
    [formControl]="steuerung"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AbweisenderHost {
  readonly stufen = STUFEN;
  readonly steuerung = new FormControl('4');

  constructor() {
    // A form that keeps its own value, the way a rule or a server would.
    this.steuerung.valueChanges.subscribe((wert) => {
      if (wert !== '4') {
        this.steuerung.setValue('4', { emitEvent: false });
      }
    });
  }
}

@Component({
  imports: [ZOptionGroup],
  template: `<z-option-group
    legend="Arbeitsspeicher"
    [options]="stufen"
    [(value)]="ram"
    compact
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ZahlenHost {
  readonly stufen: ZOption<number>[] = [
    { value: 2, title: '2 GB' },
    { value: 4, title: '4 GB' },
    { value: 8, title: '8 GB' },
  ];
  readonly ram = signal(4);
}

const METHODEN: readonly ZOption[] = [
  { value: 'sepa', title: 'SEPA-Lastschrift' },
  { value: 'paypal', title: 'PayPal', description: 'Weiterleitung zu PayPal' },
  { value: 'rechnung', title: 'Rechnung' },
];

@Component({
  imports: [ZOptionGroup],
  template: `<z-option-group
    legend="Bezahlmethode"
    [options]="methoden"
    [(value)]="methode"
    [required]="pflicht()"
    [invalid]="fehlerhaft()"
    [touched]="beruehrt()"
    [ariaDescribedby]="beschreibung()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PflichtHost {
  readonly methoden = METHODEN;
  readonly methode = signal('');
  readonly pflicht = signal(false);
  readonly fehlerhaft = signal(false);
  readonly beruehrt = signal(true);
  readonly beschreibung = signal('');
}

@Component({
  imports: [ZOptionGroup, FormField],
  template: `<z-option-group
    legend="Bezahlmethode"
    [options]="methoden"
    [formField]="formular.bezahlung"
    ariaDescribedby="bezahlung-fehler"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SignalFormsPflichtHost {
  readonly methoden = METHODEN;
  readonly modell = signal({ bezahlung: '' });
  readonly formular = form(this.modell, (pfad) => {
    required(pfad.bezahlung, { message: 'Wähle eine Bezahlmethode, um fortzufahren.' });
  });
}

function radios(fixture: { nativeElement: HTMLElement }): HTMLInputElement[] {
  return Array.from(fixture.nativeElement.querySelectorAll('input[type="radio"]'));
}

describe('ZOptionGroup', () => {
  it('renders a fieldset with a legend and one label per option', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const feld: HTMLElement = fixture.nativeElement.querySelector('fieldset.z-options');
    const karten = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('label.z-option'),
    );

    expect(feld.querySelector('legend.z-options__legend')?.textContent).toContain(
      'Arbeitsspeicher',
    );
    expect(feld.querySelector('.z-options__legend small')?.textContent?.trim()).toBe(
      'Spielerzahlen sind Richtwerte',
    );
    expect(karten).toHaveLength(3);
    expect(
      karten.map((karte) => karte.querySelector('.z-option__title')?.textContent?.trim()),
    ).toEqual(['2 GB', '4 GB', '6 GB']);
  });

  it('is one radio group: same name, exactly one checked', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const alle = radios(fixture);

    expect(new Set(alle.map((einer) => einer.name)).size).toBe(1);
    expect(alle.filter((einer) => einer.checked).map((einer) => einer.value)).toEqual(['4']);
  });

  it('moves the value with the arrow keys, which the native radios do themselves', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const alle = radios(fixture);

    // The browser checks the next enabled radio of the group and fires change;
    // that path is what the component listens to.
    alle[2].checked = true;
    alle[2].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.ram()).toBe('6');
    expect(
      radios(fixture)
        .filter((einer) => einer.checked)
        .map((e) => e.value),
    ).toEqual(['6']);
  });

  it('follows a value written from outside', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();

    fixture.componentInstance.ram.set('6');
    fixture.detectChanges();

    expect(radios(fixture)[2].checked).toBe(true);
  });

  it('locks a single option and ties its reason to the radio', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const erste = radios(fixture)[0];
    const karte = fixture.nativeElement.querySelectorAll('label.z-option')[0] as HTMLElement;
    const grund = karte.querySelector('.z-option__desc') as HTMLElement;

    expect(erste.disabled).toBe(true);
    // The reason replaces the description, the way the reference card shows it.
    expect(grund.textContent?.trim()).toBe('zu wenig für 1.21');
    expect(erste.getAttribute('aria-describedby')).toBe(grund.id);
    expect(radios(fixture)[1].disabled).toBe(false);
  });

  it('shows badge and price the way the options ask for', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const karten = fixture.nativeElement.querySelectorAll('label.z-option');
    const badge = karten[1].querySelector('z-badge') as HTMLElement;

    expect(badge.textContent?.trim()).toBe('Empfohlen');
    expect(badge.classList.contains('z-badge--info')).toBe(true);
    expect(badge.classList.contains('z-option__badge')).toBe(true);
    expect(karten[2].querySelector('.z-option__price')?.textContent?.trim()).toBe('11,74 €');
    expect(karten[0].querySelector('z-badge')).toBeNull();
  });

  it('names each radio by title, price and badge, and keeps the description out of the name', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const alle = radios(fixture);
    const text = (ids: string | null) =>
      (ids ?? '')
        .split(' ')
        .map((id) => fixture.nativeElement.querySelector(`#${id}`)?.textContent?.trim())
        .join(' ');

    expect(text(alle[0].getAttribute('aria-labelledby'))).toBe('2 GB');
    expect(text(alle[1].getAttribute('aria-labelledby'))).toBe('4 GB Empfohlen');
    expect(text(alle[2].getAttribute('aria-labelledby'))).toBe('6 GB 11,74 €');
    for (const radio of alle) {
      const beschreibung = radio.getAttribute('aria-describedby') ?? '';
      const name = radio.getAttribute('aria-labelledby') ?? '';
      expect(beschreibung).toMatch(/^z-options-\d+-\d$/);
      expect(name.split(' ')).not.toContain(beschreibung);
    }
    expect(text(alle[2].getAttribute('aria-describedby'))).toBe('etwa 15 Spieler');
  });

  it('adds z-options--compact only while compact holds', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();
    const feld: HTMLElement = fixture.nativeElement.querySelector('fieldset.z-options');

    expect(feld.classList.contains('z-options--compact')).toBe(false);

    fixture.componentInstance.kompakt.set(true);
    fixture.detectChanges();

    expect(feld.classList.contains('z-options--compact')).toBe(true);
  });

  it('leaves the legend addition out without a hint', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();

    fixture.componentInstance.hinweis.set('');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.z-options__legend small')).toBeNull();
  });

  it('works with a reactive FormControl, in both directions', () => {
    const fixture = TestBed.createComponent(FormControlHost);
    fixture.detectChanges();

    expect(radios(fixture)[2].checked).toBe(true);

    const zweite = radios(fixture)[1];
    zweite.checked = true;
    zweite.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.steuerung.value).toBe('4');
  });

  it('locks the whole group through the form', () => {
    const fixture = TestBed.createComponent(FormControlHost);
    fixture.detectChanges();

    fixture.componentInstance.steuerung.disable();
    fixture.detectChanges();

    expect(radios(fixture).every((einer) => einer.disabled)).toBe(true);
  });

  it('writes the model back into the radios when the caller refuses a change', () => {
    const fixture = TestBed.createComponent(AbweisenderHost);
    fixture.detectChanges();

    expect(radios(fixture).map((einer) => einer.checked)).toEqual([false, true, false]);

    // The browser checks the third radio before anyone is asked; the form says
    // no. Without the mirror the DOM would keep a selection the model has not.
    const dritte = radios(fixture)[2];
    dritte.checked = true;
    dritte.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.steuerung.value).toBe('4');
    expect(radios(fixture).map((einer) => einer.checked)).toEqual([false, true, false]);
  });

  it('locks the whole group through the disabled input', () => {
    const fixture = TestBed.createComponent(ModellHost);
    fixture.detectChanges();

    expect(radios(fixture)[1].disabled).toBe(false);

    fixture.componentInstance.gesperrt.set(true);
    fixture.detectChanges();

    expect(radios(fixture).every((einer) => einer.disabled)).toBe(true);
  });

  it('carries numbers as values, not their spelling', () => {
    const fixture = TestBed.createComponent(ZahlenHost);
    fixture.detectChanges();
    const alle: HTMLInputElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('input[type="radio"]'),
    );

    expect(alle[1].checked).toBe(true);

    alle[2].checked = true;
    alle[2].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.ram()).toBe(8);
  });

  it('works with Signal Forms through [formField]', () => {
    const fixture = TestBed.createComponent(SignalFormsHost);
    fixture.detectChanges();

    expect(radios(fixture)[1].checked).toBe(true);

    const dritte = radios(fixture)[2];
    dritte.checked = true;
    dritte.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.modell().ram).toBe('6');
  });
});

describe('ZOptionGroup required, invalid and ariaDescribedby', () => {
  function erzeuge() {
    const fixture = TestBed.createComponent(PflichtHost);
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, alle: radios(fixture) };
  }

  it('writes nothing extra by default', () => {
    const { alle } = erzeuge();

    for (const radio of alle) {
      expect(radio.required).toBe(false);
      expect(radio.hasAttribute('aria-invalid')).toBe(false);
    }
    expect(alle[0].hasAttribute('aria-describedby')).toBe(false);
    expect(alle[1].getAttribute('aria-describedby')).toMatch(/^z-options-\d+-1$/);
  });

  it('marks every radio as required', async () => {
    const { fixture, host, alle } = erzeuge();

    host.pflicht.set(true);
    await fixture.whenStable();

    expect(alle.every((radio) => radio.required)).toBe(true);
    expect(alle[0].matches(':invalid')).toBe(true);
  });

  it('writes aria-invalid on every radio while invalid, without Signal Forms touched defaults to true', async () => {
    const { fixture, host, alle } = erzeuge();

    host.fehlerhaft.set(true);
    await fixture.whenStable();

    expect(alle.every((radio) => radio.getAttribute('aria-invalid') === 'true')).toBe(true);

    host.beruehrt.set(false);
    await fixture.whenStable();

    expect(alle.some((radio) => radio.hasAttribute('aria-invalid'))).toBe(false);
  });

  it('adds ariaDescribedby after the sentence of the card', async () => {
    const { fixture, host, alle } = erzeuge();

    host.beschreibung.set('bezahlung-fehler bezahlung-hinweis');
    await fixture.whenStable();

    expect(alle[0].getAttribute('aria-describedby')).toBe('bezahlung-fehler bezahlung-hinweis');
    expect(alle[1].getAttribute('aria-describedby')).toMatch(
      /^z-options-\d+-1 bezahlung-fehler bezahlung-hinweis$/,
    );
  });
});

describe('ZOptionGroup required with Signal Forms', () => {
  function erzeuge() {
    const fixture = TestBed.createComponent(SignalFormsPflichtHost);
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, alle: radios(fixture) };
  }

  it('takes required from the schema onto every radio and leaves every card unchecked', () => {
    const { alle } = erzeuge();

    expect(alle.every((radio) => radio.required)).toBe(true);
    expect(alle.some((radio) => radio.checked)).toBe(false);
  });

  it('sets aria-invalid only once the invalid field is touched, and clears it after a choice', async () => {
    const { fixture, host, alle } = erzeuge();

    expect(host.formular.bezahlung().invalid()).toBe(true);
    expect(alle.some((radio) => radio.hasAttribute('aria-invalid'))).toBe(false);

    alle[0].dispatchEvent(new Event('blur'));
    await fixture.whenStable();

    expect(host.formular.bezahlung().touched()).toBe(true);
    expect(alle.every((radio) => radio.getAttribute('aria-invalid') === 'true')).toBe(true);

    alle[2].checked = true;
    alle[2].dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(host.modell().bezahlung).toBe('rechnung');
    expect(alle.some((radio) => radio.hasAttribute('aria-invalid'))).toBe(false);
  });

  it('puts ariaDescribedby onto every radio', () => {
    const { alle } = erzeuge();

    expect(alle[0].getAttribute('aria-describedby')).toBe('bezahlung-fehler');
    expect(alle[1].getAttribute('aria-describedby')).toMatch(/^z-options-\d+-1 bezahlung-fehler$/);
  });
});
