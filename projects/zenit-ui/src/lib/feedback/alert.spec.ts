import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Z_LABELS, Z_LABELS_EN } from '../labels';
import { ZAlert, ZAlertAction, ZAlertStatus } from './alert';

@Component({
  imports: [ZAlert],
  template: `<z-alert [status]="status()" [title]="titel()" [icon]="icon()"
    >Der Speicher ist zu 95 % belegt.</z-alert
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AlertHost {
  readonly status = signal<ZAlertStatus>('neutral');
  readonly titel = signal('');
  readonly icon = signal('');
}

@Component({
  imports: [ZAlert, ZAlertAction],
  template: `<z-alert status="danger" title="Backup fehlgeschlagen" icon="error"
    >Der Speicher ist voll. Lösche alte Backups und starte erneut.<button
      zAlertAction
      type="button"
    >
      Speicher ansehen
    </button></z-alert
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AktionHost {}

@Component({
  imports: [ZAlert],
  template: `<z-alert status="danger" title="Backup failed">The disk is full.</z-alert>`,
  providers: [{ provide: Z_LABELS, useValue: Z_LABELS_EN }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class EnglischHost {}

describe('ZAlert', () => {
  it('carries z-alert and no modifier for neutral', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('z-alert');

    expect(alert.classList.contains('z-alert')).toBe(true);
    expect(alert.className).toBe('z-alert');
  });

  it('sets its own class per status and no second one', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('z-alert');
    const stati: ZAlertStatus[] = ['info', 'success', 'warning', 'danger'];

    for (const status of stati) {
      fixture.componentInstance.status.set(status);
      fixture.detectChanges();

      expect(alert.classList.contains(`z-alert--${status}`)).toBe(true);
      for (const andere of stati.filter((eine) => eine !== status)) {
        expect(alert.classList.contains(`z-alert--${andere}`)).toBe(false);
      }
    }

    fixture.componentInstance.status.set('neutral');
    fixture.detectChanges();

    expect(alert.className).toBe('z-alert');
  });

  it('shows the projected text and no title without title', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.z-alert__title')).toBeNull();
    expect(fixture.nativeElement.querySelector('.z-alert__body').textContent.trim()).toBe(
      'Der Speicher ist zu 95 % belegt.',
    );
  });

  it('shows the title from title in front of the text', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.componentInstance.titel.set('Speicher wird knapp');
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('.z-alert__text');

    expect(text.querySelector('.z-alert__title').textContent.trim()).toBe('Speicher wird knapp');
    expect(text.firstElementChild.classList.contains('z-alert__title')).toBe(true);
  });

  it('shows the icon from icon and none without icon', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('z-icon')).toBeNull();

    fixture.componentInstance.icon.set('warning');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('z-icon').textContent.trim()).toBe('warning');
  });

  it('reads the status as a hidden word before the title, and none for neutral', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.componentInstance.titel.set('Installation fehlgeschlagen');
    fixture.detectChanges();
    const text = (): HTMLElement => fixture.nativeElement.querySelector('.z-alert__text');

    expect(text().querySelector('.z-visually-hidden')).toBeNull();

    const woerter: [ZAlertStatus, string][] = [
      ['info', 'Hinweis'],
      ['success', 'Erfolg'],
      ['warning', 'Warnung'],
      ['danger', 'Fehler'],
    ];
    for (const [status, wort] of woerter) {
      fixture.componentInstance.status.set(status);
      fixture.detectChanges();
      const erstes = text().firstElementChild;

      expect(erstes?.classList.contains('z-visually-hidden')).toBe(true);
      expect(erstes?.textContent).toBe(`${wort}: `);
      expect(text().textContent?.trim().startsWith(`${wort}: Installation fehlgeschlagen`)).toBe(
        true,
      );
    }
  });

  it('takes the status word from the label registry', () => {
    const fixture = TestBed.createComponent(EnglischHost);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('.z-alert__text .z-visually-hidden').textContent,
    ).toBe('Error: ');
  });

  it('carries no role on the host', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.componentInstance.status.set('danger');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('z-alert').hasAttribute('role')).toBe(false);
  });

  it('keeps no native title attribute on the host despite title', () => {
    const fixture = TestBed.createComponent(AlertHost);
    fixture.componentInstance.titel.set('Speicher wird knapp');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('z-alert').hasAttribute('title')).toBe(false);
  });

  it('projects the zAlertAction slot next to the text, not into it', () => {
    const fixture = TestBed.createComponent(AktionHost);
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('z-alert');
    const button = alert.querySelector('button[zAlertAction]');

    expect(button.textContent.trim()).toBe('Speicher ansehen');
    expect(button.parentElement).toBe(alert);
    expect(alert.querySelector('.z-alert__text button')).toBeNull();
    expect(alert.querySelector('.z-alert__body').textContent.trim()).toBe(
      'Der Speicher ist voll. Lösche alte Backups und starte erneut.',
    );
  });
});
