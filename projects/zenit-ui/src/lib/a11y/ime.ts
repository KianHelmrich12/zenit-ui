/**
 * True while an input method (IME) is composing. The Enter that commits a
 * Japanese or Chinese composition, and the arrows that move through its
 * candidates, belong to the input method and never to the field. Older Safari
 * versions report the Enter that commits a composition with `isComposing`
 * already false but with `keyCode` 229, so both are asked.
 *
 * Internal helper, not exported from the public API.
 */
export function komponiert(ereignis: Event): boolean {
  const taste = ereignis as KeyboardEvent;
  return taste.isComposing === true || taste.keyCode === 229;
}
