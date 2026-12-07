import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZSetting } from './setting';
import { ZToggle } from './toggle';

@Component({
  imports: [ZSetting, ZToggle],
  template: `<z-setting
    title="Automatischer Neustart"
    [key]="schluessel()"
    [description]="wirkung()"
    [titleId]="titelId()"
  >
    <z-toggle
      [(checked)]="an"
      ariaLabelledby="neustart-titel"
      ariaDescribedby="neustart-titel-description"
    />
  </z-setting>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SettingHost {
  readonly an = signal(false);
  readonly schluessel = signal('auto_restart');
  readonly wirkung = signal('Startet den Server nach einem Absturz neu.');
  readonly titelId = signal('neustart-titel');
}

@Component({
  imports: [ZSetting, ZToggle],
  template: `<z-setting title="PvP" key="pvp" [description]="wirkung()">
    <z-toggle [(checked)]="pvp" />
  </z-setting>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OhneIdsHost {
  readonly pvp = signal(false);
  readonly wirkung = signal('Spieler können sich gegenseitig angreifen.');
}

describe('ZSetting', () => {
  it('carries the class z-setting and renders the title with titleId', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
    const titel = zeile.querySelector('.z-setting__title');

    expect(zeile.classList.contains('z-setting')).toBe(true);
    expect(titel?.textContent?.trim()).toBe('Automatischer Neustart');
    expect(titel?.getAttribute('id')).toBe('neustart-titel');
  });

  // The browser hangs its own tooltip on a static title="…". Because title is
  // an input at the same time, the component clears the attribute away.
  it('keeps no native title attribute on the host', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('z-setting').hasAttribute('title')).toBe(false);
  });

  it('renders the key in mono and the effect as the description', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
    const schluessel = zeile.querySelector('.z-mono');

    expect(schluessel?.textContent?.trim()).toBe('auto_restart');
    expect(schluessel?.classList.contains('z-subtle')).toBe(true);
    expect(zeile.querySelector('.z-muted')?.textContent?.trim()).toBe(
      'Startet den Server nach einem Absturz neu.',
    );
  });

  it('leaves key and description out when they are empty', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.componentInstance.schluessel.set('');
    fixture.componentInstance.wirkung.set('');
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');

    expect(zeile.querySelector('.z-mono')).toBeNull();
    expect(zeile.querySelector('.z-muted')).toBeNull();
  });

  it('projects the control and lets its ariaLabelledby point at the title', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
    const schalter = zeile.querySelector('z-toggle input');

    expect(schalter).not.toBeNull();
    expect(schalter?.getAttribute('aria-labelledby')).toBe('neustart-titel');
    expect(zeile.querySelector('.z-setting__title')?.getAttribute('id')).toBe(
      schalter?.getAttribute('aria-labelledby'),
    );
  });

  it('gives the description the id <titleId>-description for ariaDescribedby', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
    const beschreibung = zeile.querySelector('.z-muted');
    const schalter = zeile.querySelector('z-toggle input');

    expect(beschreibung?.getAttribute('id')).toBe('neustart-titel-description');
    expect(schalter?.getAttribute('aria-describedby')).toBe('neustart-titel-description');
  });

  it('generates a title id and derives the description id from it without titleId', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.componentInstance.titelId.set('');
    fixture.detectChanges();
    const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
    const id = zeile.querySelector('.z-setting__title')?.getAttribute('id');

    expect(id).toMatch(/^z-setting-\d+$/);
    expect(zeile.querySelector('.z-muted')?.getAttribute('id')).toBe(`${id}-description`);
  });

  it('generates a different title id for every row', () => {
    const erste = TestBed.createComponent(SettingHost);
    const zweite = TestBed.createComponent(SettingHost);
    erste.componentInstance.titelId.set('');
    zweite.componentInstance.titelId.set('');
    erste.detectChanges();
    zweite.detectChanges();
    const id = (f: typeof erste) =>
      f.nativeElement.querySelector('.z-setting__title')?.getAttribute('id');

    expect(id(erste)).not.toBe(id(zweite));
  });

  it('renders no description element, and so no id, without a description', () => {
    const fixture = TestBed.createComponent(SettingHost);
    fixture.componentInstance.wirkung.set('');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#neustart-titel-description')).toBeNull();
  });

  describe('without any ids, as in the specification snippet', () => {
    it('names the toggle by the title and describes it by the description', () => {
      const fixture = TestBed.createComponent(OhneIdsHost);
      fixture.detectChanges();
      const zeile: HTMLElement = fixture.nativeElement.querySelector('z-setting');
      const titel = zeile.querySelector('.z-setting__title');
      const beschreibung = zeile.querySelector('.z-muted');
      const schalter = zeile.querySelector('z-toggle input');

      expect(titel?.id).toBeTruthy();
      expect(schalter?.getAttribute('aria-labelledby')).toBe(titel?.id);
      expect(beschreibung?.id).toBe(`${titel?.id}-description`);
      expect(schalter?.getAttribute('aria-describedby')).toBe(beschreibung?.id);
    });

    it('drops aria-describedby when the description goes away', () => {
      const fixture = TestBed.createComponent(OhneIdsHost);
      fixture.componentInstance.wirkung.set('');
      fixture.detectChanges();
      const schalter = fixture.nativeElement.querySelector('z-toggle input');

      expect(schalter.hasAttribute('aria-describedby')).toBe(false);
      expect(schalter.hasAttribute('aria-labelledby')).toBe(true);
    });
  });
});
