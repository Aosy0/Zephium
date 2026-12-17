/** The shortest the thumb gets: a 32px capsule between its transparent borders. */
export const MIN_THUMB = 40;

/** Where the thumb is drawn, in the scroller's own coordinates. */
export type ThumbMark = { length: number; offset: number };

/**
 * The thumb's length and offset for where the scroller now stands.
 *
 * Chromium paints a thumb as long as the ratio of the view to the content, so
 * a space holding a thousand tabs gets a sliver. The floor below keeps the bar
 * a hand can aim at without taking the ratio away: the length still grows with
 * the view and shrinks with the list, and the thumb still travels the whole
 * track because the room it moves through is the view minus its own length.
 */
export function thumbMark(
  view: { top: number; height: number; content: number },
  min = MIN_THUMB,
): ThumbMark | null {
  if (view.height <= 0 || view.content <= view.height) return null;
  const length = Math.min(Math.max((view.height * view.height) / view.content, min), view.height);
  const reach = view.content - view.height;
  const room = view.height - length;
  const offset = (room * Math.min(Math.max(view.top, 0), reach)) / reach;
  return { length, offset };
}
