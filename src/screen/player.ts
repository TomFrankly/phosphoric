/**
 * A video's controls. The browser draws its own over the video, where a canvas can't have them, so they'd
 * work without being seen. These are drawn by the painter: a click plays or pauses, and one on the bar at
 * the bottom goes to that moment.
 */

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const rowOf = (el: Element) => parseFloat(getComputedStyle(el).getPropertyValue('--row-px')) || 24

/** Where each video's line of time was drawn: its left end and its length. */
const bars = new WeakMap<HTMLVideoElement, [number, number]>()

/** Draws them. The context has the page's font already. */
export function drawControls(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, box: DOMRect, up: number) {
	// Only where they're drawn: without the painter, the browser's are seen.
	if (video.controls) video.controls = false
	const style = getComputedStyle(video)
	const [back, front, line] = ['--background', '--primary', '--border'].map((name) => style.getPropertyValue(name))
	const row = rowOf(video)
	const y = box.bottom - row
	const long = Number.isFinite(video.duration) ? video.duration : 0
	ctx.fillStyle = back
	ctx.fillRect(box.left, y, box.width, row)
	const said = `${video.paused ? 'PLAY ' : 'PAUSE'} ${time(video.currentTime)}/${time(long)}`
	ctx.fillStyle = front
	ctx.fillText(said, box.left + 8, y + up + (row - up) / 3)
	const from = box.left + 8 + ctx.measureText(said).width + 14
	const wide = box.right - 12 - from
	if (wide < 20) return
	bars.set(video, [from, wide])
	ctx.fillStyle = line
	ctx.fillRect(from, y + row / 2 - 2, wide, 4)
	ctx.fillStyle = front
	if (long) ctx.fillRect(from, y + row / 2 - 4, (wide * video.currentTime) / long, 8)
	if (!video.paused) return
	const [cx, cy, r] = [box.left + box.width / 2, box.top + (box.height - row) / 2, row]
	ctx.fillStyle = back
	ctx.fillRect(cx - r * 1.4, cy - r, r * 2.8, r * 2)
	ctx.strokeStyle = front
	ctx.lineWidth = 2
	ctx.strokeRect(cx - r * 1.4, cy - r, r * 2.8, r * 2)
	ctx.fillStyle = front
	ctx.beginPath()
	ctx.moveTo(cx - r * 0.45, cy - r * 0.6)
	ctx.lineTo(cx + r * 0.65, cy)
	ctx.lineTo(cx - r * 0.45, cy + r * 0.6)
	ctx.fill()
}
export function watchControls() {
	document.addEventListener('click', (e) => {
		const video = e.target
		if (!(video instanceof HTMLVideoElement) || video.controls) return
		const box = video.getBoundingClientRect()
		const [from, wide] = bars.get(video) ?? [0, 0]
		if (wide && Number.isFinite(video.duration) && e.clientY > box.bottom - rowOf(video) && e.clientX >= from - 6) {
			video.currentTime = Math.min(1, Math.max(0, (e.clientX - from) / wide)) * video.duration
		} else if (video.paused) void video.play().catch(() => {})
		else video.pause()
	})
}
