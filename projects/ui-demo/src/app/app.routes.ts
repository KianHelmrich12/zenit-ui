import { Routes } from '@angular/router';

/**
 * Document title of a demo page: the name of its link in the demo navigation
 * (`seiten` in app.ts), then the name of the demo (WCAG 2.4.2).
 */
function titel(name: string): string {
  return `${name} | zenit-ui Demo`;
}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'grundlage' },
  {
    path: 'grundlage',
    title: titel('Grundlage'),
    loadComponent: () => import('./pages/grundlage/grundlage.page').then((m) => m.GrundlagePage),
  },
  {
    path: 'formulare',
    title: titel('Formulare'),
    loadComponent: () => import('./pages/formulare/formulare.page').then((m) => m.FormularePage),
  },
  {
    path: 'navigation',
    title: titel('Navigation'),
    loadComponent: () => import('./pages/navigation/navigation.page').then((m) => m.NavigationPage),
  },
  {
    path: 'daten',
    title: titel('Daten'),
    loadComponent: () => import('./pages/daten/daten.page').then((m) => m.DatenPage),
  },
  {
    path: 'rueckmeldung',
    title: titel('Rückmeldung'),
    loadComponent: () =>
      import('./pages/rueckmeldung/rueckmeldung.page').then((m) => m.RueckmeldungPage),
  },
  {
    path: 'overlays',
    title: titel('Overlays'),
    loadComponent: () => import('./pages/overlays/overlays.page').then((m) => m.OverlaysPage),
  },
  {
    path: 'werkzeuge',
    title: titel('Werkzeuge'),
    loadComponent: () => import('./pages/werkzeuge/werkzeuge.page').then((m) => m.WerkzeugePage),
  },
  {
    path: 'konfigurator',
    title: titel('Konfigurator'),
    loadComponent: () =>
      import('./pages/konfigurator/konfigurator.page').then((m) => m.KonfiguratorPage),
  },
  {
    path: 'themes',
    title: titel('Themes'),
    loadComponent: () => import('./pages/themes/themes.page').then((m) => m.ThemesPage),
  },
  {
    path: 'muster/dashboard',
    title: titel('Dashboard'),
    loadComponent: () => import('./pages/muster/dashboard.page').then((m) => m.MusterDashboardPage),
  },
  {
    path: 'muster/server-panel',
    title: titel('Server-Panel'),
    loadComponent: () =>
      import('./pages/muster/server-panel.page').then((m) => m.MusterServerPanelPage),
  },
  {
    path: 'muster/startseite',
    title: titel('Startseite'),
    loadComponent: () =>
      import('./pages/muster/startseite.page').then((m) => m.MusterStartseitePage),
  },
  {
    path: 'muster/server-erstellen',
    title: titel('Server erstellen'),
    loadComponent: () =>
      import('./pages/muster/server-erstellen.page').then((m) => m.MusterServerErstellenPage),
  },
  {
    path: 'muster/preisrechner',
    title: titel('Preisrechner'),
    loadComponent: () =>
      import('./pages/muster/preisrechner.page').then((m) => m.MusterPreisrechnerPage),
  },
  // The two routes below stay out of the demo navigation and out of the generic
  // route lists of the e2e suites (decision of the master): a link in the
  // navigation would change every full-page screenshot, and both pages break
  // the style rules those suites check, on purpose. Each has a suite of its own.
  // Their titles take the heading of the page.
  // A measuring page for the header at small widths, e2e/kopfzeile.spec.ts.
  {
    path: 'muster/kopfzeile',
    title: titel('Kopfzeile'),
    loadComponent: () => import('./pages/muster/kopfzeile.page').then((m) => m.KopfzeilePage),
  },
  // A page with an old stylesheet of its own, e2e/legacy.spec.ts.
  {
    path: 'muster/legacy',
    title: titel('Legacy'),
    loadComponent: () => import('./pages/muster/legacy.page').then((m) => m.LegacyPage),
  },
];
