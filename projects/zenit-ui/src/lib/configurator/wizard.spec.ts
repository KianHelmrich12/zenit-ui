import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Z_LABELS, Z_LABELS_EN } from '../labels';
import { ZWizard, ZWizardState, ZWizardStep } from './wizard';

@Component({
  imports: [ZWizard, ZWizardStep],
  template: `<z-wizard>
    <z-wizard-step
      title="Inhalt"
      summary="Vanilla, neueste Version"
      [state]="erster()"
      (edit)="geaendert.set('Inhalt')"
    />
    <z-wizard-step title="Größe" [state]="zweiter()">
      <p class="inhalt">Arbeitsspeicher</p>
      <button zWizardActions type="button">Weiter</button>
    </z-wizard-step>
    <z-wizard-step title="Bezahlen" summary="Name, Laufzeit" [state]="dritter()">
      <p class="gesperrter-inhalt">Bezahlmethode</p>
    </z-wizard-step>
  </z-wizard>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly erster = signal<ZWizardState>('done');
  readonly zweiter = signal<ZWizardState>('current');
  readonly dritter = signal<ZWizardState>('locked');
  readonly geaendert = signal('');
}

@Component({
  imports: [ZWizard, ZWizardStep],
  template: `<button class="draussen" type="button">Draußen</button>
    <z-wizard>
      <z-wizard-step title="Inhalt" [state]="erster()" />
      <z-wizard-step title="Größe" [state]="zweiter()" />
    </z-wizard>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class LeererHost {
  readonly erster = signal<ZWizardState>('current');
  readonly zweiter = signal<ZWizardState>('locked');
}

function titel(fixture: ComponentFixture<unknown>, index: number): HTMLElement {
  return fixture.nativeElement.querySelectorAll('.z-wstep__title')[index];
}

function schritte(fixture: ComponentFixture<Host>): HTMLElement[] {
  return Array.from(fixture.nativeElement.querySelectorAll('z-wizard-step'));
}

describe('ZWizard', () => {
  it('is a list of list items, and numbers its steps itself', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const liste: HTMLElement = fixture.nativeElement.querySelector('z-wizard');

    expect(liste.getAttribute('role')).toBe('list');
    expect(liste.classList.contains('z-wizard')).toBe(true);
    expect(schritte(fixture).map((s) => s.getAttribute('role'))).toEqual([
      'listitem',
      'listitem',
      'listitem',
    ]);
    expect(
      schritte(fixture).map((s) => s.querySelector('.z-step__num')?.textContent?.trim()),
    ).toEqual(['1', '2', '3']);
  });

  it('collapses a finished step to summary and the change button', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const erster = schritte(fixture)[0];

    expect(erster.classList.contains('z-wstep--done')).toBe(true);
    expect(erster.hasAttribute('aria-current')).toBe(false);
    expect(erster.querySelector('.z-wstep__summary')?.textContent?.trim()).toBe(
      'Vanilla, neueste Version',
    );
    expect(erster.querySelector('.z-wstep__body')).toBeNull();

    const knopf = erster.querySelector('.z-wstep__edit') as HTMLButtonElement;
    const titel = erster.querySelector('.z-wstep__title') as HTMLElement;
    expect(knopf.textContent?.trim()).toBe('Ändern');
    // The name is the visible caption plus the step, so it starts with what is
    // written on the button (WCAG 2.5.3) and stays distinguishable.
    expect(knopf.getAttribute('aria-labelledby')).toBe(`${knopf.id} ${titel.id}`);

    knopf.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.geaendert()).toBe('Inhalt');
  });

  it('opens the current step with its content and its actions', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const zweiter = schritte(fixture)[1];

    expect(zweiter.getAttribute('aria-current')).toBe('step');
    expect(zweiter.querySelector('.z-wstep__body .inhalt')).not.toBeNull();
    expect(zweiter.querySelector('.z-wstep__actions button')?.textContent?.trim()).toBe('Weiter');
    expect(zweiter.querySelector('.z-wstep__edit')).toBeNull();
    // The title is a heading the caller can move the focus to.
    expect(zweiter.querySelector('h3.z-wstep__title')?.getAttribute('tabindex')).toBe('-1');
  });

  it('renders no body at all for a locked step, so it holds no tab stop', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const dritter = schritte(fixture)[2];

    expect(dritter.classList.contains('z-wstep--locked')).toBe(true);
    expect(dritter.querySelector('.gesperrter-inhalt')).toBeNull();
    expect(dritter.querySelector('.z-wstep__body')).toBeNull();
    expect(dritter.querySelector('.z-wstep__summary')?.textContent?.trim()).toBe('Name, Laufzeit');
  });

  it('moves the states when the caller moves them', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    fixture.componentInstance.erster.set('current');
    fixture.componentInstance.zweiter.set('locked');
    fixture.detectChanges();

    expect(schritte(fixture)[0].getAttribute('aria-current')).toBe('step');
    expect(schritte(fixture)[1].classList.contains('z-wstep--locked')).toBe(true);
    expect(schritte(fixture)[1].querySelector('.inhalt')).toBeNull();
  });

  it('takes the caption of the change button from the label registry', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: Z_LABELS, useValue: Z_LABELS_EN }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const knopf = schritte(fixture)[0].querySelector('.z-wstep__edit') as HTMLElement;

    expect(knopf.textContent?.trim()).toBe('Change');
    // Still built from the caption, so a renamed button renames its own name.
    const titel = schritte(fixture)[0].querySelector('.z-wstep__title') as HTMLElement;
    expect(knopf.getAttribute('aria-labelledby')).toBe(`${knopf.id} ${titel.id}`);
  });

  it('says the state of every step as a word next to the title', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    expect(
      schritte(fixture).map((s) =>
        s.querySelector('.z-wstep__head > .z-visually-hidden')?.textContent?.trim(),
      ),
    ).toEqual(['erledigt', 'aktuell', 'offen']);
    // Outside the heading, so neither the title nor the name of "Ändern" changes.
    expect(titel(fixture, 0).textContent?.trim()).toBe('Inhalt');
  });

  it('takes the status words from the label registry', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: Z_LABELS, useValue: Z_LABELS_EN }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    expect(
      schritte(fixture).map((s) =>
        s.querySelector('.z-wstep__head > .z-visually-hidden')?.textContent?.trim(),
      ),
    ).toEqual(['done', 'current', 'upcoming']);
  });

  it('does not move the focus on the first render', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(document.body);
    fixture.nativeElement.remove();
  });

  it('moves the focus to the title of the new step when "Weiter" goes away', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    const weiter = schritte(fixture)[1].querySelector('.z-wstep__actions button') as HTMLElement;
    weiter.focus();
    expect(document.activeElement).toBe(weiter);

    fixture.componentInstance.zweiter.set('done');
    fixture.componentInstance.dritter.set('current');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(weiter.isConnected).toBe(false);
    expect(document.activeElement).toBe(titel(fixture, 2));
    fixture.nativeElement.remove();
  });

  it('moves the focus to the title after "Ändern"', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    const aendern = schritte(fixture)[0].querySelector('.z-wstep__edit') as HTMLElement;
    aendern.focus();
    fixture.componentInstance.erster.set('current');
    fixture.componentInstance.zweiter.set('locked');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(titel(fixture, 0));
    fixture.nativeElement.remove();
  });

  it('leaves focus alone that the caller put outside the wizard', async () => {
    const fixture = TestBed.createComponent(LeererHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    const draussen = fixture.nativeElement.querySelector('.draussen') as HTMLElement;
    draussen.focus();
    fixture.componentInstance.erster.set('done');
    fixture.componentInstance.zweiter.set('current');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(draussen);
    fixture.nativeElement.remove();
  });
});
