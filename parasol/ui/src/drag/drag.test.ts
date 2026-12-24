import { afterEach, describe, expect, it, vi } from 'vitest'
import { dragFrom, dropIndex, holdsTouch, LONG_PRESS_MS } from './drag'
import { dropLine, dropLook, liftGhost, LIFTED, setDropLook } from './ghost'
import { dragRow } from './row-drag'

function pointer(type: string, clientX = 0, clientY = 0) {
	return Object.assign(new Event(type), { clientX, clientY }) as PointerEvent
}

/** Ends a press that a test left open and lets its click guard lapse, so neither reaches the next test. */
afterEach(async () => {
	window.dispatchEvent(pointer('pointerup'))
	await new Promise((r) => setTimeout(r, 0))
	document.body.innerHTML = ''
})

describe('dragFrom', () => {
	it("doesn't call move before the pointer has moved past the slop", () => {
		const start = vi.fn()
		const move = vi.fn()
		dragFrom(pointer('pointerdown', 10, 10), { start, move, end: () => {} })
		window.dispatchEvent(pointer('pointermove', 12, 12))
		expect(start).not.toHaveBeenCalled()
		expect(move).not.toHaveBeenCalled()
		window.dispatchEvent(pointer('pointermove', 10, 14))
		expect(start).toHaveBeenCalledTimes(1)
		expect(move).toHaveBeenCalledTimes(1)
		// Once dragging, every move counts, even one back inside the slop.
		window.dispatchEvent(pointer('pointermove', 10, 10))
		expect(start).toHaveBeenCalledTimes(1)
		expect(move).toHaveBeenCalledTimes(2)
	})

	it('takes its own slop, and drags at once when it is 0', () => {
		const move = vi.fn()
		dragFrom(pointer('pointerdown'), { slop: 20, move, end: () => {} })
		window.dispatchEvent(pointer('pointermove', 19, 0))
		expect(move).not.toHaveBeenCalled()
		window.dispatchEvent(pointer('pointermove', 20, 0))
		expect(move).toHaveBeenCalledTimes(1)
		window.dispatchEvent(pointer('pointerup'))

		const start = vi.fn()
		const end = vi.fn()
		dragFrom(pointer('pointerdown'), { slop: 0, start, move: () => {}, end })
		expect(start).toHaveBeenCalledTimes(1)
		window.dispatchEvent(pointer('pointerup'))
		expect(end).toHaveBeenCalledWith(true, expect.anything(), false)
	})

	it('tells end whether it dragged', () => {
		const end = vi.fn()
		dragFrom(pointer('pointerdown'), { move: () => {}, end })
		window.dispatchEvent(pointer('pointermove', 1, 1))
		window.dispatchEvent(pointer('pointerup', 1, 1))
		expect(end).toHaveBeenCalledTimes(1)
		expect(end.mock.calls[0][0]).toBe(false)

		const end2 = vi.fn()
		dragFrom(pointer('pointerdown'), { move: () => {}, end: end2 })
		window.dispatchEvent(pointer('pointermove', 30, 0))
		const up = pointer('pointerup', 30, 0)
		window.dispatchEvent(up)
		expect(end2).toHaveBeenCalledWith(true, up, false)
	})

	it.each(['pointerup', 'pointercancel', 'blur'])('ends on %s and stops listening', (type) => {
		const move = vi.fn()
		const end = vi.fn()
		dragFrom(pointer('pointerdown'), { move, end })
		window.dispatchEvent(pointer(type))
		expect(end).toHaveBeenCalledTimes(1)
		window.dispatchEvent(pointer('pointermove', 50, 50))
		window.dispatchEvent(pointer('pointerup'))
		expect(move).not.toHaveBeenCalled()
		expect(end).toHaveBeenCalledTimes(1)
	})

	it('swallows the click that follows a drag, but not the one that follows a press', () => {
		const click = vi.fn()
		const button = document.body.appendChild(document.createElement('button'))
		button.addEventListener('click', click)

		dragFrom(pointer('pointerdown'), { move: () => {}, end: () => {} })
		window.dispatchEvent(pointer('pointerup'))
		button.click()
		expect(click).toHaveBeenCalledTimes(1)

		dragFrom(pointer('pointerdown'), { move: () => {}, end: () => {} })
		window.dispatchEvent(pointer('pointermove', 30, 0))
		window.dispatchEvent(pointer('pointerup', 30, 0))
		button.click()
		expect(click).toHaveBeenCalledTimes(1)
	})
})

describe('dragFrom: a touch held first (hold)', () => {
	const touch = (type: string, clientX = 0, clientY = 0) => Object.assign(pointer(type, clientX, clientY), { pointerType: 'touch' })
	afterEach(() => vi.useRealTimers())

	it('a swipe before the hold is the scroll: it never drags, and ends cancelled, not a click', () => {
		vi.useFakeTimers()
		const start = vi.fn()
		const end = vi.fn()
		const onhold = vi.fn()
		dragFrom(touch('pointerdown'), { hold: onhold, start, move: () => {}, end })
		window.dispatchEvent(touch('pointermove', 0, 40))
		expect(start).not.toHaveBeenCalled()
		expect(end).toHaveBeenCalledWith(false, expect.anything(), true)
		vi.advanceTimersByTime(LONG_PRESS_MS)
		expect(onhold).not.toHaveBeenCalled()
	})

	it('a tap stays a click', () => {
		vi.useFakeTimers()
		const end = vi.fn()
		const onhold = vi.fn()
		dragFrom(touch('pointerdown'), { hold: onhold, move: () => {}, end })
		vi.advanceTimersByTime(100)
		window.dispatchEvent(touch('pointerup'))
		expect(end).toHaveBeenCalledWith(false, expect.anything(), false)
		vi.advanceTimersByTime(LONG_PRESS_MS)
		expect(onhold).not.toHaveBeenCalled()
	})

	it('held still, it does the long press; let go, it is not a click', () => {
		vi.useFakeTimers()
		const end = vi.fn()
		const onhold = vi.fn()
		dragFrom(touch('pointerdown'), { hold: onhold, move: () => {}, end })
		vi.advanceTimersByTime(LONG_PRESS_MS)
		expect(onhold).toHaveBeenCalledTimes(1)
		window.dispatchEvent(touch('pointerup'))
		expect(end).toHaveBeenCalledWith(false, expect.anything(), true)
	})

	it('held, then moved, it drags: the long press is undone, the page does not scroll, and the drop is not cancelled', () => {
		vi.useFakeTimers()
		const area = document.body.appendChild(document.createElement('div'))
		const off = holdsTouch(area)
		const undo = vi.fn()
		const start = vi.fn()
		const end = vi.fn()
		dragFrom(touch('pointerdown'), { hold: () => undo, start, move: () => {}, end })
		vi.advanceTimersByTime(LONG_PRESS_MS)
		const scroll = new Event('touchmove', { bubbles: true, cancelable: true })
		area.dispatchEvent(scroll)
		expect(scroll.defaultPrevented).toBe(true)
		window.dispatchEvent(touch('pointermove', 0, 40))
		expect(undo).toHaveBeenCalledTimes(1)
		expect(start).toHaveBeenCalledTimes(1)
		window.dispatchEvent(touch('pointerup', 0, 40))
		expect(end).toHaveBeenCalledWith(true, expect.anything(), false)
		// Once the press is over, a touch scrolls again.
		const after = new Event('touchmove', { bubbles: true, cancelable: true })
		area.dispatchEvent(after)
		expect(after.defaultPrevented).toBe(false)
		off()
	})

	it("keeps the browser's own long-press menu from opening a second one", () => {
		vi.useFakeTimers()
		dragFrom(touch('pointerdown'), { hold: true, move: () => {}, end: () => {} })
		const menu = new Event('contextmenu', { bubbles: true, cancelable: true })
		document.body.dispatchEvent(menu)
		expect(menu.defaultPrevented).toBe(true)
	})

	it('a mouse press drags at once, as without hold', () => {
		const start = vi.fn()
		dragFrom(pointer('pointerdown'), { hold: true, start, move: () => {}, end: () => {} })
		window.dispatchEvent(pointer('pointermove', 0, 10))
		expect(start).toHaveBeenCalledTimes(1)
	})

	it('a press the browser takes (pointercancel) ends cancelled', () => {
		const end = vi.fn()
		dragFrom(pointer('pointerdown'), { move: () => {}, end })
		window.dispatchEvent(pointer('pointermove', 30, 0))
		window.dispatchEvent(pointer('pointercancel', 30, 0))
		expect(end).toHaveBeenCalledWith(true, expect.anything(), true)
	})
})

describe('dragFrom: Esc', () => {
	const esc = () => {
		const k = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
		document.body.dispatchEvent(k)
		return k
	}

	it('cancels a drag: end once with canceled, and nothing after', () => {
		const move = vi.fn()
		const end = vi.fn()
		const outside = vi.fn()
		document.addEventListener('keydown', outside)
		dragFrom(pointer('pointerdown'), { move, end })
		window.dispatchEvent(pointer('pointermove', 30, 0))
		const k = esc()
		expect(end).toHaveBeenCalledTimes(1)
		expect(end.mock.calls[0][0]).toBe(true)
		expect(end.mock.calls[0][2]).toBe(true)
		// The key is the drag's: a popover the drag is in doesn't also close.
		expect(k.defaultPrevented).toBe(true)
		expect(outside).not.toHaveBeenCalled()
		window.dispatchEvent(pointer('pointermove', 60, 0))
		window.dispatchEvent(pointer('pointerup', 60, 0))
		expect(move).toHaveBeenCalledTimes(1)
		expect(end).toHaveBeenCalledTimes(1)
		document.removeEventListener('keydown', outside)
	})

	it("leaves Esc alone before the press is a drag, and after it's over", () => {
		const end = vi.fn()
		dragFrom(pointer('pointerdown'), { move: () => {}, end })
		expect(esc().defaultPrevented).toBe(false)
		expect(end).not.toHaveBeenCalled()
		window.dispatchEvent(pointer('pointerup'))
		expect(end).toHaveBeenCalledWith(false, expect.anything(), false)
		expect(esc().defaultPrevented).toBe(false)
	})

	it("swallows the click of the release that follows a cancel", async () => {
		const click = vi.fn()
		const button = document.body.appendChild(document.createElement('button'))
		button.addEventListener('click', click)
		dragFrom(pointer('pointerdown'), { move: () => {}, end: () => {} })
		window.dispatchEvent(pointer('pointermove', 30, 0))
		esc()
		window.dispatchEvent(pointer('pointerup', 30, 0))
		button.click()
		expect(click).not.toHaveBeenCalled()
	})
})

describe('dragRow: Esc', () => {
	it('puts the row back: ends with null, as a press that never moved', async () => {
		const rows = [0, 1, 2].map((i) => {
			const el = document.body.appendChild(document.createElement('div'))
			el.getBoundingClientRect = () => new DOMRect(0, i * 20, 100, 20)
			return el
		})
		const move = vi.fn()
		const end = vi.fn()
		dragRow(pointer('pointerdown', 10, 5), rows, 0, { move, end })
		window.dispatchEvent(pointer('pointermove', 10, 50))
		await new Promise((r) => requestAnimationFrame(r))
		expect(move).toHaveBeenLastCalledWith(2)
		const k = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
		document.body.dispatchEvent(k)
		expect(k.defaultPrevented).toBe(true)
		expect(end).toHaveBeenCalledWith(null)
		window.dispatchEvent(pointer('pointerup', 10, 50))
		expect(end).toHaveBeenCalledTimes(1)
	})
})

describe('dropIndex', () => {
	const box = (top: number, left: number) => {
		const el = document.createElement('div')
		el.getBoundingClientRect = () => new DOMRect(left, top, 100, 20)
		return el
	}

	it('is the first whose middle is past the pointer, or the end', () => {
		const rows = [box(0, 0), box(20, 0), box(40, 0)]
		expect(dropIndex(rows, 5, 'y')).toBe(0)
		expect(dropIndex(rows, 15, 'y')).toBe(1)
		expect(dropIndex(rows, 45, 'y')).toBe(2)
		expect(dropIndex(rows, 55, 'y')).toBe(3)
		expect(dropIndex([], 5, 'y')).toBe(0)
		const cols = [box(0, 0), box(0, 100)]
		expect(dropIndex(cols, 60, 'x')).toBe(1)
	})
})

describe('liftGhost and dropLine', () => {
	it('copies what is held without its marks, counts several, and cleans up on drop', () => {
		const row = document.body.appendChild(document.createElement('div'))
		row.id = 'a'
		row.dataset.testid = 'row'
		row.dataset.id = 'a'
		row.textContent = 'Alpha'
		const ghost = liftGhost([row], pointer('pointerdown'), { count: 3, strip: ['data-id'] })
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.textContent).toContain('Alpha')
		expect(el.querySelector('.parasol-drag-ghost-count')?.textContent).toBe('3')
		expect(el.querySelector('#a, [data-id], [data-testid="row"]')).toBeNull()
		expect(document.documentElement.classList.contains('parasol-dragging')).toBe(true)
		ghost.drop()
		expect(document.querySelector('[data-testid="drag-ghost"]')).toBeNull()
		expect(document.documentElement.classList.contains('parasol-dragging')).toBe(false)
	})

	it('steps clear of a small thing the drop goes inside, and comes back off it', async () => {
		const row = document.body.appendChild(document.createElement('div'))
		row.getBoundingClientRect = () => new DOMRect(300, 100, 200, 40)
		const folder = document.body.appendChild(document.createElement('div'))
		folder.getBoundingClientRect = () => new DOMRect(0, 200, 180, 30)
		const ghost = liftGhost([row], pointer('pointerdown', 320, 120))
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		const moveTo = async (x: number, y: number) => {
			ghost.move(pointer('pointermove', x, y))
			await new Promise((r) => requestAnimationFrame(r))
		}
		folder.setAttribute('data-drop-inside', '')
		await moveTo(60, 215)
		// The ghost's box was at 40, 195: it goes under the folder and past the pointer.
		const [x, y] = el.style.translate.split(' ').map(parseFloat)
		expect(195 + y).toBeGreaterThanOrEqual(230)
		expect(40 + x).toBeGreaterThan(60)
		folder.removeAttribute('data-drop-inside')
		await moveTo(60, 216)
		expect(el.style.translate).toBe('')
		ghost.drop()
	})

	it('never takes the pointer, even where the copy had pointer-events: auto inline', () => {
		const row = document.body.appendChild(document.createElement('div'))
		const child = row.appendChild(document.createElement('span'))
		child.style.pointerEvents = 'auto'
		row.style.pointerEvents = 'auto'
		const ghost = liftGhost([row], pointer('pointerdown'))
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect([...el.querySelectorAll<HTMLElement>('*')].filter((x) => x.style.pointerEvents)).toEqual([])
		ghost.drop()
	})

	it("takes the held thing's corners and no fill of its own", () => {
		const card = document.body.appendChild(document.createElement('div'))
		card.style.borderRadius = '10px'
		card.style.background = 'rgb(255, 255, 255)'
		const ghost = liftGhost([card], pointer('pointerdown'))
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.style.borderRadius).toBe('10px')
		expect(el.style.background).toBe('')
		ghost.drop()
	})

	it('gives a see-through row the page behind it', () => {
		for (const fill of ['transparent', 'rgba(0, 0, 0, 0.04)']) {
			const row = document.body.appendChild(document.createElement('div'))
			row.style.background = fill
			const ghost = liftGhost([row], pointer('pointerdown'))
			expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.style.background).toBe('var(--background)')
			ghost.drop()
		}
	})

	it('leaves the dimming off the copy', () => {
		const row = document.body.appendChild(document.createElement('div'))
		row.classList.add(LIFTED)
		const ghost = liftGhost([row], pointer('pointerdown'))
		expect(document.querySelector(`[data-testid="drag-ghost"] .${LIFTED}`)).toBeNull()
		ghost.drop()
	})

	it('shows the line where it is put, and takes it away', () => {
		const row = document.body.appendChild(document.createElement('div'))
		const line = dropLine(row)
		const el = document.querySelector<HTMLElement>('[data-testid="drop-line"]')!
		expect(el.style.display).toBe('none')
		line.show({ x: 4, y: 8, w: 100, h: 2 })
		expect(el.style.cssText).toContain('display: block')
		expect(el.style.top).toBe('8px')
		expect(el.style.width).toBe('100px')
		line.hide()
		expect(el.style.display).toBe('none')
		line.remove()
		expect(document.querySelector('[data-testid="drop-line"]')).toBeNull()
	})
})

describe('dropLine: clipped to its scroller', () => {
	it('ends at the scroller’s edge, and hides when the spot is out of it', () => {
		const board = at(document.body.appendChild(document.createElement('div')), 100, 0, 400, 600)
		const line = dropLine(board, board)
		const el = document.querySelector<HTMLElement>('[data-testid="drop-line"]')!
		// A column half behind a pane beside the board: the line stops where the board does.
		line.show({ x: 420, y: 50, w: 260, h: 2 })
		expect([el.style.left, el.style.width]).toEqual(['420px', '80px'])
		line.show({ x: 520, y: 50, w: 260, h: 2 })
		expect(el.style.display).toBe('none')
		line.remove()
		board.remove()
	})
})

describe('dragFrom: scrolling across', () => {
	it('scrolls a wide scroller sideways while the pointer is near or past its edge, faster nearer it', async () => {
		const s = at(document.body.appendChild(document.createElement('div')), 0, 0, 400, 300)
		Object.defineProperties(s, { scrollWidth: { value: 900 }, clientWidth: { value: 400 } })
		const by: number[] = []
		s.scrollBy = ((x: number) => by.push(x)) as typeof s.scrollBy
		dragFrom(pointer('pointerdown', 200, 150), { slop: 0, scroller: s, move: () => {}, end: () => {} })
		const frame = () => new Promise((r) => requestAnimationFrame(r))
		window.dispatchEvent(pointer('pointermove', 200, 150))
		await frame()
		await frame()
		expect(by).toEqual([])
		window.dispatchEvent(pointer('pointermove', 340, 150))
		await frame()
		await frame()
		const near = by.at(-1)!
		expect(near).toBeGreaterThan(0)
		window.dispatchEvent(pointer('pointermove', 600, 150))
		await frame()
		await frame()
		expect(by.at(-1)!).toBeGreaterThan(near)
		window.dispatchEvent(pointer('pointerup', 600, 150))
		s.remove()
	})
})

describe('liftGhost and dropLine: in a shell inside a contained box', () => {
	it('place the ghost and the line against the box, not the window', async () => {
		// An embedder's `contain: strict` (or a transform) is what a fixed element is placed
		// against, so viewport pixels have to be taken from the box's corner.
		const frame = document.body.appendChild(document.createElement('div'))
		frame.style.contain = 'strict'
		at(frame, 200, 400, 800, 600)
		const shell = frame.appendChild(document.createElement('div'))
		shell.className = 'parasol-desktop'
		const row = at(shell.appendChild(document.createElement('div')), 260, 450)
		const ghost = liftGhost([row], pointer('pointerdown', 270, 460))
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.parentElement).toBe(shell)
		expect([el.style.left, el.style.top]).toEqual(['60px', '50px'])
		ghost.drop()
		const line = dropLine(row)
		line.show({ x: 260, y: 479, w: 100, h: 2 })
		const bar = document.querySelector<HTMLElement>('[data-testid="drop-line"]')!
		expect([bar.style.left, bar.style.top, bar.style.width]).toEqual(['60px', '79px', '100px'])
		line.remove()
		frame.remove()
	})
})

/** A box at (x, y), for jsdom, which lays nothing out. */
function at(el: HTMLElement, x: number, y: number, w = 100, h = 30) {
	el.getBoundingClientRect = () => new DOMRect(x, y, w, h)
	return el
}

// Lift and settle (flourish 26, flourishes/drag-lift.css): its CSS gives the settling ghost its
// timing; the ghost reads it, so with the piece off or under reduced motion it goes at once.
describe('liftGhost: settle', () => {
	const style = () => {
		const s = document.head.appendChild(document.createElement('style'))
		s.textContent = '.parasol-drag-ghost.parasol-drag-settle { transition-property: transform, scale; transition-duration: 40ms, 40ms; }'
		return s
	}
	const frame = () => new Promise((r) => requestAnimationFrame(r))

	it('goes at once when settling takes no time (the piece off, reduced motion)', () => {
		const row = at(document.body.appendChild(document.createElement('div')), 0, 0)
		liftGhost([row], pointer('pointerdown')).drop(() => row)
		expect(document.querySelector('[data-testid="drag-ghost"]')).toBeNull()
	})

	it('springs onto where the held thing landed, hiding it until it is there', async () => {
		const s = style()
		const row = at(document.body.appendChild(document.createElement('div')), 10, 20)
		const ghost = liftGhost([row], pointer('pointerdown', 15, 25))
		const landed = at(document.body.appendChild(document.createElement('div')), 10, 200)
		ghost.drop(() => landed)
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.classList.contains('parasol-drag-settle')).toBe(true)
		expect(document.documentElement.classList.contains('parasol-dragging')).toBe(false)
		await frame()
		expect(el.style.transform).toBe('translate(0px, 180px)')
		expect(landed.classList.contains('parasol-drag-landing')).toBe(true)
		await new Promise((r) => setTimeout(r, 80))
		expect(document.querySelector('[data-testid="drag-ghost"]')).toBeNull()
		expect(landed.classList.contains('parasol-drag-landing')).toBe(false)
		s.remove()
	})

	it("goes back where it started after Esc ('start'), and stays on its axis", async () => {
		const s = style()
		const row = at(document.body.appendChild(document.createElement('div')), 10, 20)
		const ghost = liftGhost([row], pointer('pointerdown'), { axis: 'y' })
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.dataset.axis).toBe('y')
		ghost.drop('start')
		await frame()
		expect(el.style.transform).toBe('translate(0px, 0px)')
		const row2 = at(document.body.appendChild(document.createElement('div')), 10, 20)
		const ghost2 = liftGhost([row2], pointer('pointerdown'), { axis: 'y' })
		const el2 = [...document.querySelectorAll<HTMLElement>('[data-testid="drag-ghost"]')].at(-1)!
		ghost2.drop(() => at(document.createElement('div'), 300, 90))
		await frame()
		expect(el2.style.transform).toBe('translate(0px, 70px)')
		s.remove()
	})
})

// The calendar's event lost its tint and bar in the ghost: its look comes from
// `.dv-cal .dv-cal-item`, and the ghost hangs in the shell, outside `.dv-cal`.
describe('liftGhost: the copy keeps its look', () => {
	it('takes the look its original got from an ancestor', () => {
		const s = document.head.appendChild(document.createElement('style'))
		s.textContent = '.scope .item { background-color: rgb(1, 2, 3); border-left-width: 3px; border-left-style: solid; } .scope .item .label { color: rgb(9, 8, 7); }'
		const scope = document.body.appendChild(document.createElement('div'))
		scope.className = 'scope'
		const item = scope.appendChild(document.createElement('div'))
		item.className = 'item'
		const label = item.appendChild(document.createElement('span'))
		label.className = 'label'
		label.textContent = 'Event'
		const ghost = liftGhost([item], pointer('pointerdown'))
		const copy = document.querySelector<HTMLElement>('[data-testid="drag-ghost"] .item')!
		expect(getComputedStyle(copy).backgroundColor).toBe('rgb(1, 2, 3)')
		expect(getComputedStyle(copy).borderLeftWidth).toBe('3px')
		expect(getComputedStyle(copy.querySelector('.label')!).color).toBe('rgb(9, 8, 7)')
		ghost.drop()
		s.remove()
	})

	it('leaves a copy that already looks like its original alone', () => {
		const item = document.body.appendChild(document.createElement('div'))
		item.style.backgroundColor = 'rgb(1, 2, 3)'
		const ghost = liftGhost([item], pointer('pointerdown'))
		const copy = document.querySelector<HTMLElement>('[data-testid="drag-ghost"] > div > div')!
		expect(copy.style.getPropertyValue('color')).toBe('')
		ghost.drop()
	})
})

// A table column's ghost: the header cell is opaque, the body cells under it are not, and
// the stack ran down over the table's sticky summary row.
describe('liftGhost: a stacked column', () => {
	const cell = (y: number, fill: string) => {
		const el = at(document.body.appendChild(document.createElement('div')), 50, y, 100, 30)
		el.style.backgroundColor = fill
		return el
	}

	it('gets the page behind it when any held cell is see-through, not only the first', () => {
		const cells = [cell(0, 'rgb(240, 240, 240)'), cell(30, 'transparent'), cell(60, 'transparent')]
		const ghost = liftGhost(cells, pointer('pointerdown'), { axis: 'x', stack: true })
		expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.style.background).toBe('var(--background)')
		ghost.drop()
	})

	it('keeps an all-opaque stack without a fill of its own', () => {
		const cells = [cell(0, 'rgb(240, 240, 240)'), cell(30, 'rgb(255, 255, 255)')]
		const ghost = liftGhost(cells, pointer('pointerdown'), { axis: 'x', stack: true })
		expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.style.background).toBe('')
		ghost.drop()
	})

	it('is clipped top and bottom too, so it stops above a sticky footer', () => {
		const cells = [cell(0, 'transparent'), cell(30, 'transparent'), cell(60, 'transparent'), cell(90, 'transparent')]
		// The view starts at 10 and its summary row starts at 100: the stack runs 0–120.
		const ghost = liftGhost(cells, pointer('pointerdown'), { axis: 'x', stack: true, clip: new DOMRect(0, 10, 500, 90) })
		const el = document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!
		expect(el.style.top).toBe('10px')
		expect(el.style.height).toBe('90px')
		expect(el.style.overflow).toBe('hidden')
		expect((el.firstElementChild as HTMLElement).style.marginTop).toBe('-10px')
		ghost.drop()
	})

	it('keeps its own height when nothing clips it', () => {
		const ghost = liftGhost([cell(0, 'transparent'), cell(30, 'transparent')], pointer('pointerdown'), { stack: true })
		expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.style.height).toBe('')
		ghost.drop()
	})
})

describe('setDropLook', () => {
	afterEach(() => setDropLook('line'))

	it("is the line by default; 'offset' marks the ghost to hang off the pointer", () => {
		expect(dropLook()).toBe('line')
		const row = document.body.appendChild(document.createElement('div'))
		let ghost = liftGhost([row], pointer('pointerdown'))
		expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.dataset.look).toBeUndefined()
		ghost.drop()
		setDropLook('offset')
		ghost = liftGhost([row], pointer('pointerdown'))
		expect(document.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!.dataset.look).toBe('offset')
		ghost.drop()
	})
})
