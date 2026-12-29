/**
 * Draws the screen's document into a canvas: the picture the tube shows. The browser lays the page out,
 * as ever; this reads where everything went (boxes, borders, lines of text, icons, pictures, fields,
 * the selection and the caret) and draws it as a terminal would, with a block caret and inverse video.
 *
 * It draws what this app's stylesheet uses, not all of CSS: no gradients, shadows or rounded corners.
 * Marks a stylesheet makes with ::before and ::after are drawn here by name (`marks`).
 */
import { drawControls, watchControls } from './player'
import type { Surface } from '../surface'

type Box = { left: number; top: number; right: number; bottom: number }
type Line = { text: string; left: number; top: number; from: number; to: number }
type Laid = { data: string; key: string; lines: Line[] }
type Pass = { clip: Box; alpha: number; under: boolean; through: boolean }

const BLINK = 530
const meet = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) })
const empty = (b: Box) => b.right <= b.left || b.bottom <= b.top
const clear = (color: string) => color === 'transparent' || /^rgba\(.*, 0\)$/.test(color) || /\/ 0\)$/.test(color)
const px = (value: string) => parseFloat(value) || 0

/** From another site, whose leave a canvas needs. */
const foreign = (src: string) => /^(https?:)?\/\//.test(src) && new URL(src, document.baseURI).origin !== location.origin
type Lent = HTMLImageElement | HTMLVideoElement
const lent = (node: unknown): node is Lent => node instanceof HTMLImageElement || node instanceof HTMLVideoElement
/** Pictures and videos whose site doesn't let a canvas have them. They still load, which gives the frame its shape. */
const refused = new WeakSet<Lent>()
/**
 * Has a picture ask its site's leave with its own first request. A second request would be too late: the
 * browser can answer it from its cache, with the first answer, which gives no leave as none was asked.
 */
function borrow(node: Node) {
	if (!lent(node) || node.crossOrigin !== null || refused.has(node) || !foreign(node.src)) return
	node.crossOrigin = 'anonymous'
	// A picture starts again by itself. A video doesn't, once it has started.
	if (node instanceof HTMLVideoElement && node.networkState === HTMLMediaElement.NETWORK_LOADING) node.load()
}
function giveBack(from: EventTarget | null) {
	if (!lent(from)) return
	// Not there at all, with leave or without: it has no shape of its own (screen.css).
	if (from.crossOrigin === null || !foreign(from.src)) return from.setAttribute('data-missing', '')
	refused.add(from)
	from.removeAttribute('crossorigin')
	if (from instanceof HTMLVideoElement) from.load()
}

export class Painter implements Surface {
	readonly canvas = document.createElement('canvas')
	#ctx = this.canvas.getContext('2d', { alpha: false })!
	#scale = 1
	#dirty = true
	#lit = true
	/** When someone last typed or moved the caret: it stays lit for a moment after. */
	#touched = 0
	/** Set by events, and given a time by the next frame: this document's clock isn't the monitor's. */
	#touch = false
	#scroll = false
	scrolled = -Infinity
	#laid = new WeakMap<Text, Laid>()
	#ascents = new Map<string, { up: number; down: number; char: number }>()
	#range = document.createRange()
	#chosen: Range | null = null

	constructor(readonly focus: () => void) {
		const redraw = () => (this.#dirty = true)
		const touch = () => {
			this.#touch = true
			this.#dirty = true
		}
		new MutationObserver((changes) => {
			for (const { type, target, addedNodes } of changes) {
				if (type === 'attributes') borrow(target)
				for (const node of addedNodes) {
					borrow(node)
					if (node instanceof Element) node.querySelectorAll('img, video').forEach(borrow)
				}
			}
			redraw()
		}).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true })
		document.addEventListener('error', (e) => (giveBack(e.target), redraw()), { capture: true })
		for (const kind of ['scroll', 'pointerover', 'pointerout', 'load', 'transitionend', 'toggle', 'loadeddata', 'seeked', 'play', 'pause', 'timeupdate']) document.addEventListener(kind, redraw, { capture: true, passive: true })
		for (const kind of ['selectionchange', 'input', 'keydown', 'focusin', 'focusout', 'pointerdown', 'pointerup']) document.addEventListener(kind, touch, { capture: true, passive: true })
		document.addEventListener('scroll', () => (this.#scroll = true), { capture: true, passive: true })
		document.addEventListener('load', (e) => e.target instanceof HTMLImageElement && e.target.removeAttribute('data-missing'), { capture: true })
		watchControls()
		window.addEventListener('resize', redraw)
		window.addEventListener('blur', redraw)
		document.fonts.addEventListener('loadingdone', () => {
			this.#ascents.clear()
			this.#laid = new WeakMap()
			this.#dirty = true
		})
	}

	frame(now: number, scale: number): boolean {
		if (this.#touch) this.#touched = now
		if (this.#scroll) this.scrolled = now
		this.#touch = this.#scroll = false
		const lit = now - this.#touched < BLINK || Math.floor((now - this.#touched) / BLINK) % 2 === 0
		if (lit !== this.#lit) this.#dirty = true
		if (scale !== this.#scale) this.#dirty = true
		if (!this.#dirty) return false
		this.#lit = lit
		this.#scale = scale
		this.#dirty = false
		this.#paint()
		return true
	}

	#paint() {
		const w = window.innerWidth
		const h = window.innerHeight
		const [cw, ch] = [Math.max(1, Math.round(w * this.#scale)), Math.max(1, Math.round(h * this.#scale))]
		if (this.canvas.width !== cw || this.canvas.height !== ch) Object.assign(this.canvas, { width: cw, height: ch })
		const ctx = this.#ctx
		ctx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
		ctx.globalAlpha = 1
		ctx.globalCompositeOperation = 'source-over'
		ctx.fillStyle = '#000'
		ctx.fillRect(0, 0, w, h)
		ctx.textBaseline = 'alphabetic'
		// Any letter spacing at all turns ligatures off, which a terminal has none of.
		ctx.letterSpacing = '0.001px'
		const selection = document.getSelection()
		this.#chosen = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null
		this.#element(document.body, { clip: { left: 0, top: 0, right: w, bottom: h }, alpha: 1, under: false, through: false })
		this.#caret(selection)
	}

	#element(el: Element, was: Pass) {
		const style = getComputedStyle(el)
		if (style.display === 'none') return
		const alpha = was.alpha * Number(style.opacity)
		if (alpha < 0.02) return
		const pass: Pass = { ...was, alpha, under: was.under || style.textDecorationLine.includes('underline'), through: was.through || style.textDecorationLine.includes('line-through') }
		const box = el.getBoundingClientRect()
		// A block of the page that is scrolled away has nothing outside its box to show.
		if (el.parentElement?.classList.contains('ProseMirror') && (box.bottom < was.clip.top - 40 || box.top > was.clip.bottom + 40)) return
		const ctx = this.#ctx
		ctx.globalAlpha = alpha
		const seen = style.visibility === 'visible'
		if (seen && style.display !== 'contents') {
			this.#box(el, style, box)
			if (el instanceof SVGSVGElement) return this.#icon(el)
			if (el instanceof HTMLImageElement) return this.#image(el, style, box, was.clip)
			if (el instanceof HTMLVideoElement) return this.#video(el, style, box, was.clip)
			// Another document, which can't be read: a YouTube player, say.
			if (el instanceof HTMLIFrameElement) return this.#framed(el.title || 'embed', style, box)
			if (el instanceof HTMLAudioElement) return this.#framed(el.title || 'audio', style, box)
			if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return this.#field(el, style, box, was.clip)
			this.#marks(el, style, box)
		}

		const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible'
		if (clips) {
			pass.clip = meet(was.clip, box)
			if (empty(pass.clip)) return
			ctx.save()
			ctx.beginPath()
			ctx.rect(pass.clip.left, pass.clip.top, pass.clip.right - pass.clip.left, pass.clip.bottom - pass.clip.top)
			ctx.clip()
		}
		// What is positioned goes over what isn't, by its z-index, as in the browser. Below zero, it goes under.
		const under: { el: Element; z: number }[] = []
		const flow: (Text | Element)[] = []
		const over: { el: Element; z: number }[] = []
		for (const child of el.childNodes) {
			if (child instanceof Text) flow.push(child)
			else if (child instanceof Element && !(child instanceof HTMLScriptElement || child instanceof HTMLStyleElement)) {
				const s = getComputedStyle(child)
				const z = Number(s.zIndex) || 0
				if (s.position === 'static' || (s.position === 'relative' && s.zIndex === 'auto')) flow.push(child)
				else (z < 0 ? under : over).push({ el: child, z })
			}
		}
		for (const { el: child } of under.sort((a, b) => a.z - b.z)) this.#element(child, pass)
		for (const child of flow) {
			if (child instanceof Element) this.#element(child, pass)
			else if (seen) this.#text(child, style, pass)
		}
		for (const { el: child } of over.sort((a, b) => a.z - b.z)) this.#element(child, pass)
		if (clips) {
			ctx.restore()
			if (seen) this.#scrollbar(el, style, box)
		}
	}

	#box(el: Element, style: CSSStyleDeclaration, box: DOMRect) {
		const ctx = this.#ctx
		const filled = !clear(style.backgroundColor)
		const sides = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(px)
		const outline = style.outlineStyle !== 'none' ? px(style.outlineWidth) : 0
		if (!filled && !outline && !sides.some(Boolean)) return
		for (const r of style.display === 'inline' ? el.getClientRects() : [box]) {
			if (filled) {
				ctx.fillStyle = style.backgroundColor
				ctx.fillRect(r.left, r.top, r.width, r.height)
			}
			const [t, right, b, l] = sides
			const side = (width: number, kind: string, color: string, x: number, y: number, w: number, h: number) => {
				if (!width || kind === 'none' || clear(color)) return
				ctx.fillStyle = color
				ctx.fillRect(x, y, w, h)
			}
			side(t, style.borderTopStyle, style.borderTopColor, r.left, r.top, r.width, t)
			side(b, style.borderBottomStyle, style.borderBottomColor, r.left, r.bottom - b, r.width, b)
			side(l, style.borderLeftStyle, style.borderLeftColor, r.left, r.top, l, r.height)
			side(right, style.borderRightStyle, style.borderRightColor, r.right - right, r.top, right, r.height)
			if (outline) {
				const gap = px(style.outlineOffset) + outline / 2
				ctx.strokeStyle = style.outlineColor
				ctx.lineWidth = outline
				ctx.strokeRect(r.left - gap, r.top - gap, r.width + gap * 2, r.height + gap * 2)
			}
		}
	}

	/** The bullets, numbers, checkboxes and hints that the editor's stylesheet draws beside a block. */
	#marks(el: Element, style: CSSStyleDeclaration, box: DOMRect) {
		if (!(el instanceof HTMLElement)) return
		const first = (color: string, text: string, x: number, end = false) => {
			const line = px(style.lineHeight) || px(style.fontSize) * 1.3
			const { up, down } = this.#font(style)
			this.#ctx.fillStyle = color
			this.#ctx.textAlign = end ? 'right' : 'left'
			this.#ctx.fillText(text, x, box.top + px(style.paddingTop) + (line + up - down) / 2)
			this.#ctx.textAlign = 'left'
		}
		if (el instanceof HTMLHRElement) {
			this.#ctx.fillStyle = '#6a6a6a'
			this.#ctx.fillRect(box.left, Math.round(box.top + box.height / 2) - 1, box.width, 2)
		}
		if (el.classList.contains('flat-list-item')) {
			const { char } = this.#font(style)
			const start = box.left + px(style.paddingLeft)
			if (el.dataset.kind === 'ordered') first(style.color, `${el.dataset.ordinal}.`, start - char * 0.6, true)
			else if (el.dataset.kind === 'todo') first(style.color, el.dataset.checked === 'true' ? '[x]' : '[ ]', start - char * 3.9)
			else if (el.dataset.kind === 'bullet') {
				const line = px(style.lineHeight)
				const size = Math.round(char * 0.62)
				this.#ctx.fillStyle = style.color
				this.#ctx.fillRect(start - char * 2, box.top + (line - size) / 2, size, size)
			}
		}
		if (el.classList.contains('is-empty') && el.dataset.placeholder) first('#777', el.dataset.placeholder, box.left + px(style.paddingLeft))
	}

	#font(style: CSSStyleDeclaration) {
		const font = `${style.fontStyle === 'italic' ? 'italic ' : ''}${style.fontSize} ${style.fontFamily}`
		const ctx = this.#ctx
		ctx.font = font
		let got = this.#ascents.get(font)
		if (!got) {
			const m = ctx.measureText('0')
			got = { up: m.fontBoundingBoxAscent, down: m.fontBoundingBoxDescent, char: m.width }
			this.#ascents.set(font, got)
		}
		return got
	}

	/** A text's lines as the browser broke them, relative to its box. Kept until the text or its box changes. */
	#lines(node: Text, pre: boolean, box: DOMRect, rects: DOMRectList, font: string): Line[] {
		const key = `${rects.length}|${Math.round(box.width * 4)}|${Math.round(box.height * 4)}|${Math.round((rects[0].left - box.left) * 4)}|${font}|${pre}`
		const kept = this.#laid.get(node)
		if (kept && kept.key === key && kept.data === node.data) return kept.lines
		const { data } = node
		const range = this.#range
		const place = (i: number) => {
			range.setStart(node, i)
			range.setEnd(node, i + 1)
			const r = range.getClientRects()
			return r.length ? r[r.length - 1] : null
		}
		const tidy = (text: string) => (pre ? text.replace(/\t/g, '    ') : text.replace(/\s+/g, ' ')).replace(/\n/g, '')
		const lines: Line[] = []
		let from = 0
		while (from < data.length) {
			let first = place(from)
			while ((!first || (!pre && first.width === 0)) && from < data.length - 1) first = place(++from)
			if (!first) break
			// The last character on this line: each later one is on it or below, so halve the way there.
			let low = from
			let high = data.length - 1
			while (low < high) {
				const mid = (low + high + 1) >> 1
				const at = place(mid)
				if (!at || at.top < first.top + first.height * 0.6) low = mid
				else high = mid - 1
			}
			lines.push({ text: tidy(data.slice(from, low + 1)), left: first.left - box.left, top: first.top - box.top, from, to: low + 1 })
			from = low + 1
		}
		this.#laid.set(node, { data, key, lines })
		return lines
	}

	#text(node: Text, style: CSSStyleDeclaration, pass: Pass) {
		const pre = style.whiteSpace.startsWith('pre') || style.whiteSpace === 'break-spaces' || style.whiteSpaceCollapse === 'preserve' || style.whiteSpaceCollapse === 'break-spaces'
		if (!node.data || (!pre && !node.data.trim())) return
		const range = this.#range
		range.selectNodeContents(node)
		const rects = range.getClientRects()
		if (!rects.length) return
		const box = range.getBoundingClientRect()
		if (box.bottom < pass.clip.top || box.top > pass.clip.bottom || box.right < pass.clip.left || box.left > pass.clip.right) return
		const ctx = this.#ctx
		const { up } = this.#font(style)
		const bold = Number(style.fontWeight) >= 600
		const thin = /^("Em Dash \d+", )?"Glass TTY/.test(style.fontFamily)
		const upper = style.textTransform === 'uppercase'
		const size = px(style.fontSize)
		ctx.globalAlpha = pass.alpha
		ctx.fillStyle = style.color
		for (const line of this.#lines(node, pre, box, rects, ctx.font)) {
			const x = box.left + line.left
			const y = box.top + line.top + up
			if (y < pass.clip.top - size || y - size > pass.clip.bottom) continue
			const text = upper ? line.text.toUpperCase() : line.text
			ctx.fillText(text, x, y)
			// A terminal makes bold by striking twice.
			if (bold) ctx.fillText(text, x + Math.max(0.8, size * 0.035), y)
			// The VT220's letters are drawn as separate scan lines, too thin for a glass that adds its own.
			if (thin) ctx.fillText(text, x, y + size * 0.03)
			if (pass.under || pass.through) {
				const width = ctx.measureText(text.trimEnd()).width
				const thick = Math.max(1, size * 0.055)
				if (pass.under) ctx.fillRect(x, y + size * 0.1, width, thick)
				if (pass.through) ctx.fillRect(x, y - size * 0.24, width, thick)
			}
		}
		this.#inverse(node)
	}

	/** Selected text in inverse video. */
	#inverse(node: Text) {
		const chosen = this.#chosen
		if (!chosen?.intersectsNode(node)) return
		const from = chosen.startContainer === node ? chosen.startOffset : 0
		const to = chosen.endContainer === node ? chosen.endOffset : node.length
		if (to <= from) return
		this.#range.setStart(node, from)
		this.#range.setEnd(node, to)
		for (const r of this.#range.getClientRects()) this.#invert(r.left, r.top, Math.max(r.width, 2), r.height)
	}

	#invert(x: number, y: number, w: number, h: number) {
		const ctx = this.#ctx
		ctx.save()
		ctx.globalAlpha = 1
		ctx.globalCompositeOperation = 'difference'
		ctx.fillStyle = '#d8d8d8'
		ctx.fillRect(x, y, w, h)
		ctx.restore()
	}

	/** The caret is a block over the character it stands before. */
	#caret(selection: Selection | null) {
		const active = document.activeElement
		if (!this.#lit || !document.hasFocus() || !selection?.isCollapsed || !(active instanceof HTMLElement) || !active.isContentEditable) return
		const node = selection.focusNode
		const at = selection.focusOffset
		if (!node || !active.contains(node)) return
		const el = node instanceof Element ? node : node.parentElement!
		const style = getComputedStyle(el)
		const { char, up, down } = this.#font(style)
		const range = this.#range
		let r: DOMRect | undefined
		if (node instanceof Text) {
			range.setStart(node, Math.min(at, node.length))
			range.setEnd(node, Math.min(at + 1, node.length))
			r = range.getClientRects()[0]
			if (r && !r.width) {
				range.collapse(true)
				r = range.getClientRects()[0] ?? r
			}
		} else {
			const before = node.childNodes[at - 1]
			const after = node.childNodes[at]
			if (before instanceof Text || (before instanceof Element && !(before instanceof HTMLBRElement))) {
				range.selectNodeContents(before)
				const all = range.getClientRects()
				const end = all[all.length - 1]
				if (end) r = new DOMRect(end.right, end.top, 0, end.height)
			} else if (after instanceof Element && after.getClientRects()[0]?.height) r = after.getClientRects()[0]
		}
		if (!r) {
			const box = el.getBoundingClientRect()
			const line = px(style.lineHeight) || up + down
			r = new DOMRect(box.left + px(style.paddingLeft), box.top + px(style.paddingTop) + (line - up - down) / 2, 0, up + down)
		}
		const scroller = el.closest('[data-scroller]')?.getBoundingClientRect()
		if (scroller && (r.bottom < scroller.top + 2 || r.top > scroller.bottom - 2)) return
		this.#invert(r.left, r.top, r.width > 1 && r.width < char * 2.5 ? r.width : char, r.height)
	}

	#field(el: HTMLInputElement | HTMLTextAreaElement, style: CSSStyleDeclaration, box: DOMRect, clip: Box) {
		const ctx = this.#ctx
		if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio' || el.type === 'file')) return
		const { up, down, char } = this.#font(style)
		const left = box.left + px(style.paddingLeft) + px(style.borderLeftWidth)
		const inner = meet(clip, { left, top: box.top, right: box.right - px(style.paddingRight), bottom: box.bottom })
		if (empty(inner)) return
		const many = el instanceof HTMLTextAreaElement
		const line = px(style.lineHeight) || up + down
		const top = many ? box.top + px(style.paddingTop) + px(style.borderTopWidth) - el.scrollTop : box.top + (box.height - line) / 2
		const base = (line + up - down) / 2
		ctx.save()
		ctx.beginPath()
		ctx.rect(inner.left, inner.top, inner.right - inner.left, inner.bottom - inner.top)
		ctx.clip()
		ctx.fillStyle = el.value ? style.color : '#777'
		const room = Math.max(1, Math.floor((box.width - px(style.paddingLeft) - px(style.paddingRight)) / char))
		// A text area breaks at words, as the browser does with a font of one width.
		const rows: { text: string; from: number }[] = []
		let from = 0
		const value = el.type === 'password' ? '*'.repeat(el.value.length) : el.value
		for (const row of (value || el.placeholder).split('\n')) {
			let rest = row
			while (many && rest.length > room) {
				const cut = rest.lastIndexOf(' ', room)
				const take = cut > 0 ? cut + 1 : room
				rows.push({ text: rest.slice(0, take), from })
				from += take
				rest = rest.slice(take)
			}
			rows.push({ text: rest, from })
			from += rest.length + 1
		}
		rows.forEach(({ text }, i) => ctx.fillText(text, left - el.scrollLeft, top + i * line + base))
		if (document.activeElement === el) {
			const [a, b] = [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length]
			for (const [i, { text, from: start }] of rows.entries()) {
				const [s, e] = [Math.max(a - start, 0), Math.min(b - start, text.length)]
				const y = top + i * line + (line - up - down) / 2
				if (a !== b && e > s) this.#invert(left - el.scrollLeft + s * char, y, (e - s) * char, up + down)
				const last = i === rows.length - 1 || rows[i + 1].from > a
				if (a === b && this.#lit && a >= start && last && a - start <= text.length) this.#invert(left - el.scrollLeft + (a - start) * char, y, char, up + down)
			}
		}
		ctx.restore()
	}

	/** An icon: its shapes, where the browser put them. */
	#icon(svg: SVGSVGElement) {
		const ctx = this.#ctx
		for (const shape of svg.querySelectorAll<SVGGeometryElement>('path, line, circle, ellipse, rect, polyline, polygon')) {
			const to = shape.getScreenCTM()
			const style = getComputedStyle(shape)
			if (!to || style.display === 'none' || shape.closest('defs, clipPath, mask')) continue
			const n = (name: string) => px(shape.getAttribute(name) ?? '')
			let path = new Path2D()
			if (shape instanceof SVGPathElement) path = new Path2D(shape.getAttribute('d') ?? '')
			else if (shape instanceof SVGLineElement) (path.moveTo(n('x1'), n('y1')), path.lineTo(n('x2'), n('y2')))
			else if (shape instanceof SVGCircleElement) path.arc(n('cx'), n('cy'), n('r'), 0, 7)
			else if (shape instanceof SVGEllipseElement) path.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 7)
			else if (shape instanceof SVGRectElement) path.rect(n('x'), n('y'), n('width'), n('height'))
			else {
				const points = (shape.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number)
				for (let i = 0; i + 1 < points.length; i += 2) path.lineTo(points[i], points[i + 1])
				if (shape instanceof SVGPolygonElement) path.closePath()
			}
			ctx.save()
			ctx.transform(to.a, to.b, to.c, to.d, to.e, to.f)
			if (style.fill !== 'none' && !clear(style.fill)) {
				ctx.fillStyle = style.fill
				ctx.fill(path)
			}
			if (style.stroke !== 'none' && !clear(style.stroke)) {
				ctx.strokeStyle = style.stroke
				ctx.lineWidth = px(style.strokeWidth)
				ctx.lineCap = 'square'
				ctx.stroke(path)
			}
			ctx.restore()
		}
	}

	#image(img: HTMLImageElement, style: CSSStyleDeclaration, box: DOMRect, clip: Box) {
		if (box.bottom < clip.top || box.top > clip.bottom || box.width < 4) return
		const ctx = this.#ctx
		// A picture from another site would lock the canvas. Where the site doesn't allow a copy, it shows as a frame with its name.
		if (img.complete && img.naturalWidth && (img.crossOrigin !== null || !foreign(img.currentSrc))) {
			ctx.save()
			ctx.imageSmoothingQuality = 'high'
			const [w, h] = [img.naturalWidth, img.naturalHeight]
			// `cover` fills the box and cuts off what doesn't fit.
			const by = style.objectFit === 'cover' ? Math.max(box.width / w, box.height / h) : 0
			if (by) ctx.drawImage(img, (w - box.width / by) / 2, (h - box.height / by) / 2, box.width / by, box.height / by, box.left, box.top, box.width, box.height)
			else ctx.drawImage(img, box.left, box.top, box.width, box.height)
			ctx.restore()
			return
		}
		this.#framed(img.hasAttribute('data-missing') ? 'image didn’t load' : img.alt || 'picture', style, box)
	}

	#video(video: HTMLVideoElement, style: CSSStyleDeclaration, box: DOMRect, clip: Box) {
		if (box.bottom < clip.top || box.top > clip.bottom || box.width < 4) return
		if (video.hasAttribute('data-missing')) return this.#framed('video didn’t load', style, box)
		if (video.readyState < 2 || !video.videoWidth || (video.crossOrigin === null && foreign(video.currentSrc))) {
			this.#framed(video.title || 'video', style, box)
			return drawControls(this.#ctx, video, box, this.#font(style).up)
		}
		// It keeps its shape, in the middle of its box.
		const by = Math.min(box.width / video.videoWidth, box.height / video.videoHeight)
		const [w, h] = [video.videoWidth * by, video.videoHeight * by]
		this.#ctx.drawImage(video, box.left + (box.width - w) / 2, box.top + (box.height - h) / 2, w, h)
		drawControls(this.#ctx, video, box, this.#font(style).up)
		// While it plays, the next frame is new too.
		if (!video.paused && !video.ended) this.#dirty = true
	}

	/** What can't be drawn: a frame with its name. */
	#framed(name: string, style: CSSStyleDeclaration, box: DOMRect) {
		const ctx = this.#ctx
		ctx.strokeStyle = '#888'
		ctx.lineWidth = 1
		ctx.strokeRect(box.left + 0.5, box.top + 0.5, box.width - 1, box.height - 1)
		const { up } = this.#font(style)
		ctx.fillStyle = '#aaa'
		ctx.fillText(`[ ${name} ]`, box.left + 12, box.top + 10 + up, box.width - 24)
	}

	#scrollbar(el: Element, style: CSSStyleDeclaration, box: DOMRect) {
		if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(style.overflowY)) return
		const wide = el.offsetWidth - el.clientWidth - px(style.borderLeftWidth) - px(style.borderRightWidth)
		if (wide < 3) return
		const ctx = this.#ctx
		const x = box.right - px(style.borderRightWidth) - wide
		const y = box.top + px(style.borderTopWidth)
		const h = el.clientHeight
		ctx.fillStyle = '#1e1e1e'
		ctx.fillRect(x + wide * 0.3, y, wide * 0.4, h)
		const tall = Math.max(24, (h * h) / el.scrollHeight)
		ctx.fillStyle = '#9a9a9a'
		ctx.fillRect(x + wide * 0.2, y + ((h - tall) * el.scrollTop) / (el.scrollHeight - h), wide * 0.6, tall)
	}
}
