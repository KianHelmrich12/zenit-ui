# Toast

Confirms that something happened and disappears by itself.

## When to use

- After a short action that succeeded: "Eigenschaften gespeichert", "Adresse kopiert".
- For an action that can be undone, with "Rückgängig" as the extra action.
- For an error in a background operation that needs no action on the page.
- For a hint or a warning about something that is about to happen: `info(...)` and `warning(...)`,
  with a `title` when the message needs a heading above it.

## When not to use

- For an error that requires an action on the page. That is `z-alert`.
- For a permanent state. That is `z-badge`.

## Import

```ts
import { provideZenitToast, ZToast, ZToastOutlet, ZToastStatus } from 'zenit-ui';
```

## API

### `z-toast-outlet`

| Input        | Type     | Default       | Description                                                                   |
| ------------ | -------- | ------------- | ----------------------------------------------------------------------------- |
| `closeLabel` | `string` | `'Schließen'` | `aria-label` of the close button on every toast. German default, overridable. |

No outputs, no content projection. The outlet stands exactly once in the root template and renders
the toasts of the `ZToast` service.

### `ZToast` service

Provided in root, so `inject(ZToast)` works anywhere.

| Method                    | Returns                         | Description                                                                                                                                     |
| ------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `show(text, options?)`    | `number`                        | Shows a toast and returns its id. While three toasts are visible the oldest one that is not standing is closed first; see "How many at a time". |
| `info(text, options?)`    | `number`                        | Status `info` with the icon `info`, both overridable. Duration and live region as for a neutral toast.                                          |
| `success(text, options?)` | `number`                        | Status `success` with the icon `check_circle`, both overridable through `options`.                                                              |
| `warning(text, options?)` | `number`                        | Status `warning` with the icon `warning`, both overridable. Duration and live region as for a neutral toast.                                    |
| `error(text, options?)`   | `number`                        | Status `danger`, the icon `error` and `duration: 0`, so it stays until it is closed. All three overridable.                                     |
| `dismiss(id?)`            | `void`                          | Closes that toast and stops its timer, or takes it out of the queue. Without an id all toasts are closed, the waiting ones included.            |
| `toasts`                  | `Signal<readonly ZToastItem[]>` | The visible toasts, oldest first. Read by the outlet. Waiting toasts are not in it.                                                             |

`ZToastOptions`:

| Option        | Type                                                        | Default                                     | Description                                                                                                   |
| ------------- | ----------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `status`      | `'neutral' \| 'info' \| 'success' \| 'warning' \| 'danger'` | `'neutral'`                                 | Colour and announcement. Only `danger` is `role="alert"`; the other four are polite.                          |
| `title`       | `string`                                                    | none                                        | Line above the message. Without it the toast stays a single line.                                             |
| `icon`        | `string`                                                    | none                                        | Material Icons ligature.                                                                                      |
| `actionLabel` | `string`                                                    | none                                        | Label of the extra action, for example `Rückgängig`.                                                          |
| `action`      | `() => void`                                                | none                                        | Called when the action is used. The toast closes afterwards.                                                  |
| `duration`    | `number`                                                    | `5000`, or `8000` with `actionLabel`        | Milliseconds visible. `0` keeps it until it is closed. A waiting toast's time starts when it becomes visible. |
| `live`        | `'polite' \| 'assertive'`                                   | `'assertive'` for `danger`, else `'polite'` | Live region the toast is announced in. `'assertive'` puts a `warning` into the `role="alert"` region.         |

### `provideZenitToast(config)`

Application root only; `ZToast` is a root service and reads the config of the root injector once.
Without the provider the defaults apply.

| Field        | Type                   | Default     | Description                                                                                                                                           |
| ------------ | ---------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxVisible` | `number`               | `3`         | How many toasts are visible at a time, at least 1.                                                                                                    |
| `overflow`   | `'replace' \| 'queue'` | `'replace'` | While every place is taken: `'replace'` closes the oldest toast that is not standing, `'queue'` never closes one and lets the new toast wait instead. |

### How many at a time

A toast is **standing** when it has `duration: 0` or an action. A standing toast is never closed to
make room, in either mode: it holds something the customer still has to read or use, "Neue Version
verfügbar" with "Aktualisieren" for example.

- `'replace'`, the default: a fourth toast closes the oldest visible toast that is not standing,
  exactly as before for timed toasts without an action. A toast the pointer is over or the focus is
  inside is paused and does not give way either. Only when every visible toast is standing or
  paused does the new one wait. One new toast frees at most one place, and only a visible toast gives way:
  a waiting toast is never dropped, it moves in before the newer ones.
- `'queue'`: nothing is closed early. A toast beyond `maxVisible` waits and moves in, oldest first,
  as soon as a place is free.

A waiting toast is not in `toasts`, its duration starts only when it becomes visible, and
`dismiss(id)` takes it out of the queue before it is ever shown.

Only `error()` sets `duration: 0`. `info()` and `warning()` use the same 5000ms as a neutral toast,
8000ms with an action, because a warning that has to be read is an alert on the page, not a toast.

## Examples

The outlet, once in the root template:

```html
<z-toast-outlet />
```

Success and failure of a save:

```ts
import { inject } from '@angular/core';
import { ZToast } from 'zenit-ui';

const toast = inject(ZToast);

toast.success('Eigenschaften gespeichert');
toast.error('Eigenschaften nicht gespeichert. Der Server hat nicht geantwortet.');
```

A toast with an action, which gets 8 seconds instead of 5:

```ts
toast.show('Datei gelöscht', {
  actionLabel: 'Rückgängig',
  action: () => wiederherstellen(),
});
```

A hint and a warning, each with a title above the message:

```ts
toast.info('Der Host wird für etwa 15 Minuten neu gestartet', {
  title: 'Wartung am 22.09.2026, 03:00',
});

toast.warning('Danach wird Beispiel-Server 1 gesperrt', {
  title: 'Dein Guthaben reicht noch 6\u00a0Tage',
  actionLabel: 'Guthaben aufladen',
  action: () => guthabenOeffnen(),
});
```

An app whose own service carries a title, a message and a type of its own maps all three onto one
call; no information is lost:

```ts
type AppToastTyp = 'info' | 'erfolg' | 'warnung' | 'fehler';

const STATUS: Record<AppToastTyp, ZToastStatus> = {
  info: 'info',
  erfolg: 'success',
  warnung: 'warning',
  fehler: 'danger',
};

function zeigen(titel: string, meldung: string, typ: AppToastTyp): void {
  toast.show(meldung, { title: titel, status: STATUS[typ] });
}
```

`show` sets no icon. To keep the icons of `info()`, `success()`, `warning()` and `error()`, call
those methods instead and pass the title through the options.

An app whose own service announced warnings as urgently as errors and must not lose any toast:

```ts
// app.config.ts
providers: [provideZenitToast({ overflow: 'queue' })];

// the service of the app
toast.warning('Danach wird Beispiel-Server 1 gesperrt', { live: 'assertive' });
```

A permanent toast and closing it again by id:

```ts
const id = toast.show('Die Installation läuft', { icon: 'hourglass_top', duration: 0 });
// later
toast.dismiss(id);
```

Closing everything, for example when leaving a page:

```ts
toast.dismiss();
```

An outlet whose close button is named in another language:

```html
<z-toast-outlet closeLabel="Close" />
```

## States

| State       | How it looks                                                        | How to trigger it          |
| ----------- | ------------------------------------------------------------------- | -------------------------- |
| Neutral     | `surface-raised` with a 1px `border` and `shadow-overlay`           | `show(...)`                |
| Info        | icon in `info`, announced politely                                  | `info(...)`                |
| Success     | icon in `success`                                                   | `success(...)`             |
| Warning     | icon in `warning`, announced politely                               | `warning(...)`             |
| Error       | icon in `danger`, `role="alert"`, stays until closed                | `error(...)`               |
| With title  | a line in weight 600 above the message, the message in `text-muted` | `title`                    |
| With action | an extra text button in `accent-text` before the close button       | `actionLabel` and `action` |
| Permanent   | no timer                                                            | `duration: 0`              |

A status is never the colour alone. `info` and `warning` tint the icon only, the toast keeps the
plain surface of the reference, and the text says what happened.

At most three toasts at a time, the newest at the bottom; a fourth one closes the oldest one that is
not standing, or waits (see "How many at a time"). The toast itself has no visual hover, focus or
disabled state; the two buttons inside it have theirs. While the pointer is over a toast or the
focus is inside it, its timer is paused, and it closes after the time that was left once both have
gone.

## Accessibility

- A `danger` toast carries `role="alert"` and is announced at once; every other toast, `info` and
  `warning` included, carries `role="status"` and is announced politely. `live` overrides that per
  toast: `live: 'assertive'` puts a warning into the `role="alert"` region. Keep it for what really
  has to interrupt; an assertive announcement cuts off whatever the screen reader is saying.
- A toast that waits in the queue is announced when it moves in, not when it is created, because
  that is when it enters the live region.
- A standing toast is never closed to make room, so its action stays reachable by keyboard until the
  customer closes it or uses it.
- Every toast with a status other than `neutral` starts with a visually hidden status word and a
  colon, so the live region announces "Fehler: Backup fehlgeschlagen" and not only the sentence.
  The words come from the label registry: `statusInfo` (`Hinweis`), `statusSuccess` (`Erfolg`),
  `statusWarning` (`Warnung`) and `statusDanger` (`Fehler`), in English with
  `provideZenitLabels(Z_LABELS_EN)`. See [Labels](../labels.md).
- A title is read before the message, because both stand in the same live region and the title comes
  first in the dom. It needs no heading role; a toast is not a section of the page.
- The close button has an `aria-label` from `closeLabel`, with a German default that can be
  overridden.
- Using the action runs it and closes that toast.
- A toast does not disappear while someone reads or uses it (WCAG 2.2.1): the pointer over it or the
  focus inside it pauses its timer. Moving the focus from the action to the close button keeps the
  pause; leaving the toast with both pointer and focus restarts the timer with the remaining time,
  not the full duration. A toast with `duration: 0` has no timer and stays until it is closed.
- A paused toast is never closed to make room for a new one, so a toast someone reads or has
  focused cannot vanish under the pointer or take the focus with it.
- Closing a toast from the keyboard keeps the focus in the outlet (WCAG 2.4.3): when the close
  button or the action is used while the focus is inside the toast, the focus moves to the close
  button of the next toast in the visual order, else of the previous one. When no toast is left, it
  goes back to the element that had it before it entered the outlet, if that is still on the page.
  An action that moves the focus itself keeps that focus, and a pointer click leaves the focus to
  the browser, so the next toast is not paused by it.
- The outlet itself does not take pointer events; only the toasts inside it do, so the area next to
  them stays clickable.
- The text is one sentence without a full stop, in the past participle
  ("Eigenschaften gespeichert").

## Responsive

Above 640px the outlet sits fixed in the bottom right corner, `space-5` from both edges, with the
toasts capped at 420px wide. Below 640px it stretches across the full width with `space-4` of
margin and the toasts lose their width cap. The action and the close button do not shrink there,
and the action itself becomes 40px tall.

## Rendered classes and tokens

| Class              | Applies when                         |
| ------------------ | ------------------------------------ |
| `z-toast-outlet`   | on the outlet host                   |
| `z-toast`          | on each toast                        |
| `z-toast--info`    | status `info`                        |
| `z-toast--success` | status `success`                     |
| `z-toast--warning` | status `warning`                     |
| `z-toast--danger`  | status `danger`                      |
| `z-toast__text`    | `title` is set, around the two lines |
| `z-toast__title`   | `title` is set                       |
| `z-toast__body`    | `title` is set, around the message   |
| `z-toast__action`  | `actionLabel` is set                 |
| `z-toast__close`   | on the close button                  |

Without a title the message is a bare `span`, exactly as before; the three text classes appear only
with a title.

Tokens: `--space-1` to `--space-5` for gaps, padding and the distance from the edge, `--border`,
`--radius-md`, `--surface-raised` for the surface, `--shadow-overlay` as the only shadow in the
system, `--info`, `--success`, `--warning` and `--danger` for the icons, `--text-muted` for the
message under a title, `--accent-text` for the action, `--z-toast` for the stacking order,
`--control-md` for the mobile action height. The 420px width cap is a literal value from the
reference stylesheet.

## Deviations from the reference

Addition to the reference: below 640px the buttons inside a toast do not shrink and the action
itself becomes 40px tall, because click targets are at least 40px tall on mobile. The height of the
close button already comes from the rule for `z-btn--sm`.

Addition to the reference: the reference stylesheet knows `z-toast--success` and `z-toast--danger`
only and has no text column for a toast. `z-toast--info` and `z-toast--warning` mirror the two
existing rules, and `z-toast__text`, `__title` and `__body` are built like `z-alert__text`, so both
components stack a title over a message the same way. There is no tinted fill and no coloured frame;
the reference toast has neither.

## Do / Don't

- Do put exactly one `z-toast-outlet` in the root template.
- Do write one sentence without a full stop, in the past participle.
- Do let errors stay until they are closed; that is what `error()` already does.
- Don't use a toast for an error the customer has to act on; that is an alert.
- Don't show more than three at a time; the service already caps it.
- Do give a toast that must not get lost an action or `duration: 0`; it is then never pushed out.
- Don't animate a toast sliding in; it fades over 150ms.
