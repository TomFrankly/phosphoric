/**
 * Dragging things with the pointer: a press that becomes a drag once it moves a few pixels (else
 * it stays a click), scrolling the list when the drag nears its edge, a ghost of what is held
 * that follows the pointer, and a line where it will land. Plain DOM (no Svelte), so any list,
 * grid or table can use it. Its styles load with it.
 *
 * A list whose rows drag to reorder:
 *
 *   import { dragFrom, dropIndex, dropLine, liftGhost, LIFTED } from '@parasolui/ui/drag'
 *
 *   function press(e: PointerEvent, id: string) {
 *     const row = e.currentTarget as HTMLElement
 *     const rest = () => [...list.querySelectorAll<HTMLElement>('[data-id]')].filter((el) => el !== row)
 *     let ghost: ReturnType<typeof liftGhost> | undefined
 *     let line: ReturnType<typeof dropLine> | undefined
 *     let at = -1
 *     dragFrom(e, {
 *       scroller: list,
 *       start: () => {
 *         ghost = liftGhost([row], e, { axis: 'y' })
 *         line = dropLine(row)
 *         row.classList.add(LIFTED)
 *       },
 *       move: (ev) => {
 *         ghost?.move(ev)
 *         const els = rest()
 *         at = dropIndex(els, ev.clientY, 'y')
 *         const r = (els[at] ?? els[at - 1]).getBoundingClientRect()
 *         line?.show({ x: r.left, y: at < els.length ? r.top - 1 : r.bottom - 1, w: r.width, h: 2 })
 *       },
 *       // Esc cancels: `cancelled` is true and nothing moves.
 *       end: (dragged, _, cancelled) => {
 *         // It settles onto the row in its new place, or back where it was.
 *         ghost?.drop(dragged && !cancelled && at >= 0 ? () => row : 'start')
 *         line?.remove()
 *         row.classList.remove(LIFTED)
 *         if (dragged && !cancelled && at >= 0) moveTo(id, at)
 *       },
 *     })
 *   }
 *
 *   <li data-id={item.id} onpointerdown={(e) => press(e, item.id)}>…</li>
 */
/**
 * On a phone, a list that scrolls passes `hold` (true, or what a long press does, such as open the
 * row's menu) and attaches `holdsTouch` to the list: a swipe scrolls, a finger held still a moment
 * lifts the row, and moving it then drags it.
 */
export { dragFrom, dropIndex, holdsTouch, LONG_PRESS_MS, LONG_PRESS_SLOP, type DragOptions } from './drag/drag'
export { dropLine, dropLook, liftGhost, LIFTED, setDropLook, type DropLine, type DropLook, type Ghost, type GhostOptions, type Landing } from './drag/ghost'
/** A short list that reorders live as a row is dragged (the others slide aside with `animate:flip`). */
export { dragRow, draggedOrder, rowSlide, swallowClick } from './drag/row-drag'
/** The line with a + on the edge between two blocks that adds one there (the page editor's, Markup's). */
export { insertLine, nearestEdge, INSERT_HIT_PX, type InsertLine, type InsertLineOptions } from './drag/insert-line'
