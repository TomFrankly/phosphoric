<!-- The terminal: a status line, the pages, the page being written, and the function keys. -->
<script lang="ts">
	import { keptBlocks } from './kept'
	import { onMount, tick } from 'svelte'
	import type { Node } from 'prosemirror-model'
	import { PageEditor, type PageEditorHandle } from '@parasolui/editor'
	import { MarkdownSource } from '@parasolui/editor/source'
	import type { Monitor } from '../surface'
	import { type Amount, PHOSPHORS, PRESETS, presetOf, SCENES } from '../tube/knobs'
	import type { Ask, Command } from './ask'
	import Commands from './Commands.svelte'
	import { Ambiance } from './ambiance'
	import { dashFor } from './dash'
	import { FACES, faceOf, installed, stackOf } from './faces'
	import { type PageInfo, type PageStore, toDoc, toText } from './pages'
	import { type Board, BOARDS, KeySounds } from './keys'
	import { shrink } from './pictures'
	import { byRows } from './rows'
	import Settings, { type Row } from './Settings.svelte'

	let { monitor, store }: { monitor: Monitor; store: PageStore } = $props()

	const VIEW = 'phosphoric:view'
	const SIZES = [18, 20, 22, 24, 28, 32]
	type View = { page?: string; files: boolean; face: string; own: string; size: number; rows: boolean; sound: boolean; ambiance: boolean; board: Board }
	const view: View = $state({ files: window.innerWidth > 760, face: 'vt323', own: '', size: 24, rows: true, sound: false, ambiance: false, board: 'buckling', ...remembered() })
	function remembered(): Partial<View> {
		try {
			return JSON.parse(localStorage.getItem(VIEW) ?? '{}')
		} catch {
			return {}
		}
	}
	/** Notes which block is at the top of the page, and how much of it is past. What it gives puts that back, unless the page has been scrolled since. */
	function hold(): () => void {
		const el = scroller
		if (!el?.scrollTop) return () => {}
		const { top } = el.getBoundingClientRect()
		const block = [...el.querySelectorAll('.ProseMirror > *, .cm-line')].find((b) => b.getBoundingClientRect().bottom > top + 1)
		if (!block) return () => {}
		const was = block.getBoundingClientRect()
		const past = (top - was.top) / was.height
		let at = el.scrollTop
		return () => {
			if (!block.isConnected || Math.abs(el.scrollTop - at) > 1) return
			const now = block.getBoundingClientRect()
			// Between blocks, the gap is kept as it was; inside one, the share of it.
			el.scrollTop += now.top - el.getBoundingClientRect().top + (past > 0 ? past * now.height : top - was.top)
			at = el.scrollTop
		}
	}
	$effect(() => {
		const back = hold()
		const face = faceOf(view.face, view.own)
		const { style } = document.documentElement
		style.setProperty('--face', stackOf(face))
		style.setProperty('--text', `${view.size * face.scale}px`)
		const font = `${view.size * face.scale}px ${stackOf(face)}`
		const measure = () => {
			const ctx = document.createElement('canvas').getContext('2d')!
			ctx.font = font
			style.setProperty('--cell', `${ctx.measureText('0').width}px`)
		}
		measure()
		style.setProperty('--row-px', `${Math.round(view.size * 1.2)}px`)
		back()
		let current = true
		void document.fonts
			.load(font)
			.then(async () => {
				const dash = await dashFor(face.family, stackOf(face)).catch(() => '')
				if (!current) return
				if (dash) style.setProperty('--face', `"${dash}", ${stackOf(face)}`)
				measure()
				back()
			})
			.catch(() => {})
		try {
			localStorage.setItem(VIEW, JSON.stringify(view))
		} catch {
			// The view just isn't remembered.
		}
		return () => (current = false)
	})

	let pages = $state.raw<PageInfo[]>([])
	let open = $state.raw<{ page: PageInfo; doc: Node; source: string | null; turn: number } | null>(null)
	const name = $derived(pages.find((p) => p.id === open?.page.id)?.name ?? '')
	let status = $state('')
	let words = $state(0)
	let ask = $state.raw<Ask | null>(null)
	let editor: PageEditorHandle | undefined
	/** The page as last handed back: what the source view and a copy read. */
	let latest: Node | null = null
	let turn = 0
	let scroller = $state<HTMLElement>()
	let time = $state(clock())
	function clock() {
		return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	}

	const trouble = (e: unknown): string => store.trouble?.(e) ?? 'storage is full'
	const SAVING = 'Saving…'
	/** How long until a save that failed is tried again, where that can help. */
	const AGAIN = 5000
	let saving = 0
	/** The newest of each page that the store hasn't said it has. */
	const unsaved = new Map<string, Node>()
	async function save(doc: Node | null, id: string, from?: Node) {
		const now = doc ?? toDoc('')
		const base = from ?? latest
		if (id === open?.page.id) latest = now
		unsaved.set(id, now)
		saving++
		status = SAVING
		try {
			await store.write(id, now, base)
			if (unsaved.get(id) === now) unsaved.delete(id)
			// Unless the store had something to say about it.
			if (saving === 1 && status === SAVING) status = 'Saved'
		} catch (e) {
			console.error('The page couldn’t be saved.', e)
			status = `NOT SAVED: ${trouble(e)}`
			// What has been written since goes with a save of its own.
			if (store.shared) setTimeout(() => unsaved.get(id) === now && void save(now, id, base), AGAIN)
		} finally {
			saving--
		}
	}
	const failed = (e: unknown): void => {
		console.error(e)
		status = `That didn’t work: ${trouble(e)}`
	}

	/** The page asked for last: one that comes late doesn't take its place. */
	let wanted = 0
	async function show(page: PageInfo, source = false) {
		editor?.flush()
		const mine = ++wanted
		status = 'Reading…'
		const doc = unsaved.get(page.id) ?? (await store.read(page.id)) ?? toDoc('')
		if (mine !== wanted) return
		editor = undefined
		latest = doc
		if (status === 'Reading…') status = ''
		// The word count comes from the page's editor; the source view has none.
		if (source) words = 0
		open = { page, doc, source: source ? (store.source ? store.source.write(page.id, doc) : toText(doc)) : null, turn: ++turn }
		view.page = page.id
		scroller?.scrollTo(0, 0)
		pages = await store.list()
	}
	async function first() {
		pages = await store.list()
		const page = pages.find((p) => p.id === view.page) ?? pages[0]
		if (page) await show(page)
		else if (store.shared) status = 'No pages yet. F3 makes one'
		else await show(await store.create('untitled'))
	}
	/** The open page changed somewhere else. The editor joins the two around the caret; the source view when it's next opened. */
	async function changed(id: string) {
		if (id !== open?.page.id || open.source !== null) return
		const doc = await store.read(id)
		if (!doc || id !== open?.page.id) return
		latest = doc
		open = { ...open, doc }
	}
	function doublePress(e: MouseEvent) {
		const view = store.pressed && editor?.view
		const at = view?.posAtCoords({ left: e.clientX, top: e.clientY })
		if (!at) return
		for (const pos of [at.inside, at.pos]) {
			const node = pos >= 0 ? view.state.doc.nodeAt(pos) : null
			if (node?.type.name.startsWith('unsupported')) return store.pressed(node.attrs.json)
		}
	}
	const toggleFiles = (): void => {
		view.files = !view.files
	}
	const toggleSource = (): void => {
		if (open) void show(open.page, open.source === null)
	}

	const create = (): void => {
		ask = { kind: 'line', title: 'New page', value: store.words?.untitled ?? 'untitled.md', done: (name) => void store.create(name).then((p) => show(p), failed) }
	}
	const rename = (): void => {
		const page = open?.page
		if (page) ask = { kind: 'line', title: 'Rename page', value: name, done: (to) => void store.rename(page.id, to).then(async () => (pages = await store.list()), failed) }
	}
	const remove = (): void => {
		const page = open?.page
		if (!page) return
		const gone = async () => {
			editor?.flush()
			await store.remove(page.id)
			unsaved.delete(page.id)
			open = null
			editor = undefined
			await first()
		}
		ask = { kind: 'list', title: `Delete ${name}? ${store.words?.gone ?? 'This can’t be undone'}`, commands: [{ label: 'Keep it', run: focus }, { label: 'Delete it', run: () => void gone().catch(failed) }] }
	}
	async function copy() {
		editor?.flush()
		try {
			await navigator.clipboard.writeText(toText(latest))
			status = 'Copied as Markdown'
		} catch {
			status = 'The browser didn’t allow the copy'
		}
	}
	let picker: HTMLInputElement
	async function bring(files: FileList | null) {
		let last: PageInfo | undefined
		try {
			for (const file of files ?? []) last = await store.create(file.name.replace(/\.(markdown|txt)$/i, ''), await file.text())
		} catch (e) {
			failed(e)
		}
		picker.value = ''
		if (last) await show(last)
	}

	/** Counts the monitor's changes, so what shows its knobs follows them. */
	let turned = $state(0)
	const knobs = $derived.by(() => {
		void turned
		return { ...monitor.knobs }
	})
	const keyboard = new KeySounds()
	const strike = (code: string, down: boolean): void => {
		if (view.sound && monitor.on) keyboard.play(view.board, monitor.knobs.volume, code, down)
	}
	$effect(() => {
		if (view.sound) void keyboard.load(view.board)
	})
	const toggleSound = (): void => {
		view.sound = !view.sound
		status = `Key sounds ${view.sound ? 'on' : 'off'}`
	}
	const toggleRows = (): void => {
		view.rows = !view.rows
	}
	const room = new Ambiance()
	/** Switched off, the monitor silences everything, the room's lights too. */
	const hear = (): void => {
		if (!monitor.on) for (const player of document.querySelectorAll('video')) player.pause()
		const { lights, hum } = monitor.knobs
		const heard = view.ambiance && monitor.on
		room.set({ lights: heard ? lights : 0, monitor: heard ? hum : 0 })
	}
	$effect(() => {
		void turned
		hear()
	})
	const toggleAmbiance = (): void => {
		view.ambiance = !view.ambiance
	}
	const next = <T,>(all: readonly T[], at: T, by: number): T => all[(all.indexOf(at) + by + all.length) % all.length]
	const nextPhosphor = (): void => monitor.set({ phosphor: next(PHOSPHORS, monitor.knobs.phosphor, 1) })
	const ownFace = (): void => {
		ask = {
			kind: 'line',
			title: 'Name of a font on this computer',
			value: view.own,
			done: (name) => {
				if (!installed(name.trim())) return void (status = 'No font by that name here')
				view.own = name.trim()
				view.face = 'own'
			},
		}
	}
	const resize = (by: number): void => {
		view.size = SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(view.size) + by))] ?? 24
	}
	const capital = (text: string): string => text[0].toUpperCase() + text.slice(1)
	const amount = (group: string, label: string, name: Amount): Row => ({
		group,
		label,
		value: `${Math.round(knobs[name] * 100)}%`,
		amount: knobs[name],
		step: (by) => monitor.set({ [name]: Math.min(1, Math.max(0, Math.round((knobs[name] + by * 0.05) * 100) / 100)) }),
		set: (value) => monitor.set({ [name]: value }),
	})
	const looks = Object.keys(PRESETS)
	const boards = Object.keys(BOARDS) as Board[]
	const settings = $derived.by((): Row[] => {
		const look = presetOf({ ...knobs })
		const faces = [...FACES.map((f) => f.id), ...(view.own ? ['own'] : [])]
		const sounds = ['off', ...boards]
		return [
			{ group: 'Look', label: 'Preset', value: look ?? 'Your own', step: (by) => monitor.set(PRESETS[look ? next(looks, look, by) : looks[0]]) },
			{ group: 'Look', label: 'Phosphor', value: capital(knobs.phosphor), step: (by) => monitor.set({ phosphor: next(PHOSPHORS, knobs.phosphor, by) }) },
			{ group: 'Look', label: 'Reflection', value: capital(knobs.scene), step: (by) => monitor.set({ scene: next(SCENES, knobs.scene, by) }) },
			...(knobs.scene === 'none' ? [] : [amount('Look', 'Reflection strength', 'mirror')]),
			{ group: 'Text', label: 'Typeface', value: faceOf(view.face, view.own).label, step: (by) => void (view.face = next(faces, faceOf(view.face, view.own).id, by)) },
			{ group: 'Text', label: 'Size', value: String(view.size), step: resize },
			{ group: 'Text', label: 'Scrolling', value: view.rows ? 'By line' : 'Smooth', step: toggleRows },
			{
				group: 'Sound',
				label: 'Keyboard',
				value: view.sound ? BOARDS[view.board].label : 'Off',
				step: (by) => {
					const to = next(sounds, view.sound ? view.board : 'off', by)
					view.sound = to !== 'off'
					if (to !== 'off') view.board = to as Board
				},
			},
			...(view.sound ? [amount('Sound', 'Key volume', 'volume')] : []),
			amount('Sound', 'Switch and buttons', 'clicks'),
			{ group: 'Sound', label: 'Ambiance', value: view.ambiance ? 'On' : 'Off', step: toggleAmbiance },
			...(view.ambiance ? [amount('Sound', 'Light hum', 'lights'), amount('Sound', 'Monitor hum', 'hum')] : []),
			amount('Tube', 'Brightness', 'bright'),
			amount('Tube', 'Glow', 'glow'),
			amount('Tube', 'Trail', 'trail'),
			amount('Tube', 'Scan lines', 'lines'),
			amount('Tube', 'Curve', 'curve'),
			amount('Tube', 'Lit background', 'lit'),
			amount('Tube', 'Room light', 'room'),
			amount('Faults', 'Snow', 'snow'),
			amount('Faults', 'Jitter', 'jitter'),
			amount('Faults', 'Flicker', 'flicker'),
			amount('Faults', 'Rolling band', 'roll'),
		]
	})
	let setting = $state(false)
	const openSettings = (): void => {
		ask = null
		setting = !setting
		if (!setting) focus()
	}
	const commands = (): Command[] => [
		...(store.commands?.() ?? []),
		{ label: 'New page', hint: 'F3', run: create },
		{ label: open?.source == null ? 'Show Markdown' : 'Show page', hint: 'F4', run: toggleSource },
		{ label: view.files ? 'Hide pages' : 'Show pages', hint: 'F2', run: toggleFiles },
		{ label: 'Rename page', run: rename },
		{ label: 'Copy as Markdown', run: () => void copy() },
		{ label: 'Open a Markdown file', run: () => picker.click() },
		{ label: 'Delete page', run: remove },
		{ label: 'Settings', hint: 'F10', run: openSettings },
		{ label: 'Next phosphor', hint: 'F8', run: nextPhosphor },
		...PHOSPHORS.map((p) => ({ label: `Phosphor: ${p}`, run: () => monitor.set({ phosphor: p }) })),
		...Object.keys(PRESETS).map((name) => ({ label: `Look: ${name}`, run: () => monitor.set(PRESETS[name]) })),
		...FACES.map((f) => ({ label: `Typeface: ${f.label}`, run: (): void => void (view.face = f.id) })),
		{ label: 'Typeface: one on this computer', run: ownFace },
		{ label: view.sound ? 'Turn key sounds off' : 'Turn key sounds on', hint: 'F9', run: toggleSound },
		{ label: view.ambiance ? 'Turn ambiance off' : 'Turn ambiance on', run: toggleAmbiance },
		{ label: view.rows ? 'Scroll smoothly' : 'Scroll by line', run: toggleRows },
		{ label: 'Larger text', run: () => resize(1) },
		{ label: 'Smaller text', run: () => resize(-1) },
		{ label: 'Power off', run: () => monitor.power() },
		...pages.filter((p) => p.id !== open?.page.id).map((p): Command => ({ label: `Go to ${p.name}`, run: () => void show(p) })),
	]
	const palette = (): void => {
		setting = false
		ask = { kind: 'list', title: 'Commands', commands: commands() }
	}

	/** Those with no label work, but aren't in the bar. */
	const KEYS: { key: string; label?: string; run: () => void }[] = [
		{ key: 'F1', label: 'Commands', run: palette },
		{ key: 'F2', label: 'Pages', run: toggleFiles },
		{ key: 'F3', label: 'New', run: create },
		{ key: 'F4', label: 'Markdown', run: toggleSource },
		{ key: 'F8', run: nextPhosphor },
		{ key: 'F9', run: toggleSound },
		{ key: 'F10', label: 'Settings', run: openSettings },
	]
	function key(e: KeyboardEvent) {
		// A key held down sounds once.
		if (!e.repeat) strike(e.code, true)
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
		const found = KEYS.find((k) => k.key === e.key)
		if (!found) return
		e.preventDefault()
		found.run()
	}
	function focus() {
		// One command box can open another, which then has the keys.
		void tick().then(() => ask || setting || document.querySelector<HTMLElement>('.ProseMirror, .cm-content')?.focus({ preventScroll: true }))
	}
	const close = () => {
		ask = null
		focus()
	}

	onMount(() => {
		store.start?.({
			ask: (question) => {
				setting = false
				ask = question
			},
			show: (page) => show(page).then(focus),
			tell: (message) => void (status = message),
			listed: () => void store.list().then((all) => (pages = all), failed),
			changed: (id) => void changed(id).catch(failed),
		})
		void first().catch(failed)
		const timer = setInterval(() => (time = clock()), 5000)
		const forget = monitor.watch(() => turned++)
		return () => {
			clearInterval(timer)
			forget()
		}
	})
</script>

<svelte:window onkeydowncapture={key} onkeyupcapture={(e) => (strike(e.code, false), hear())} onpointerupcapture={hear} />

<div class="screen">
	<header>
		<span class="name">{name}</span>
		<span class="status" role="status">{status}</span>
		{#if words}<span class="words">{words} {words === 1 ? 'word' : 'words'}</span>{/if}
		<span>{time}</span>
	</header>
	<div class="middle">
		{#if view.files}
			<nav aria-label="Pages">
				{#each pages as page (page.id)}
					<button type="button" class:at={page.id === open?.page.id} aria-current={page.id === open?.page.id ? 'page' : undefined} onclick={() => void show(page).then(focus)}>{page.name}</button>
				{/each}
				<button type="button" class="new" onclick={create}>+ New page</button>
			</nav>
		{/if}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the same pages open by a command) -->
		<main data-scroller bind:this={scroller} {@attach byRows(() => view.rows)} ondblclick={doublePress}>
			{#if open}
				{#key open.turn}
					<div class="page">
						{#if open.source === null}
							<PageEditor
								id={open.page.id}
								doc={open.doc}
								label={name}
								output="node"
								placeholder="Write, or type / for blocks"
								onchange={(doc, id) => void save(doc as Node | null, id)}
								onexit={(doc, id) => void save(doc as Node | null, id)}
								onready={(e) => {
									editor = e
									if (!ask) focus()
								}}
								onwords={(count) => (words = count.words)}
								services={{ uploads: { upload: (file) => (store.upload ?? shrink)(file) } }}
								extensions={store.kept ? [keptBlocks((block) => store.kept!(block))] : []}
								find
								footnotes
								toggleHeadings
								tableTools
							/>
						{:else}
							<MarkdownSource value={open.source} label="{name}, Markdown" spellcheck={false} onchange={(text) => void save(store.source ? store.source.read(text) : toDoc(text), open!.page.id)} onready={(e) => e.focus()} />
						{/if}
					</div>
				{/key}
			{/if}
		</main>
	</div>
	<footer>
		{#each KEYS.filter((k) => k.label) as { key, label, run } (key)}
			<button type="button" onclick={run}><b>{key}</b><span>{label}</span></button>
		{/each}
	</footer>
</div>
<input class="picker" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple tabindex="-1" aria-hidden="true" bind:this={picker} onchange={(e) => void bring(e.currentTarget.files)} />
{#if ask}{#key ask}<Commands {ask} {close} />{/key}{/if}
{#if setting}<Settings rows={settings} close={openSettings} />{/if}

<style>
	.screen {
		height: 100%;
		display: flex;
		flex-direction: column;
		/* Room for the glass's round corners. */
		padding: 1rem 1.5rem 0.9rem;
		box-sizing: border-box;
		line-height: 1.2;
	}
	header {
		display: flex;
		gap: 1.2rem;
		padding: 0 0.6rem;
		color: #000;
		background: var(--bar);
		font-weight: 600;
		white-space: nowrap;
	}
	.name {
		overflow: hidden;
	}
	.status {
		margin-right: auto;
	}
	.middle {
		flex: 1;
		min-height: 0;
		display: flex;
		/* Clear of the bar above, scroll bar and all. */
		padding-top: 0.5rem;
	}
	nav {
		width: calc(var(--cell) * 27);
		flex: none;
		overflow-y: auto;
		padding: 0.3rem 0.8rem 0.5rem 0;
		border-right: 2px solid #4a4a4a;
	}
	nav button {
		display: block;
		width: 100%;
		padding: 0.05rem 0.6rem;
		overflow: hidden;
		text-align: left;
		white-space: nowrap;
		color: #a8a8a8;
	}
	nav button:hover {
		background: #2e2e2e;
	}
	nav .at,
	nav .at:hover {
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
	nav .new {
		color: #777;
	}
	main {
		flex: 1;
		min-width: 0;
		overflow-y: auto;
		scrollbar-gutter: stable;
		/* A whole number of rows, so none is cut at the foot. */
		height: round(down, 100%, var(--row));
		padding: 0 0.6rem 0 2.4rem;
	}
	.page {
		max-width: calc(var(--cell) * 90);
		margin: 0 auto;
		padding-bottom: calc(var(--row) * 5);
	}
	footer {
		display: flex;
		gap: 1.1rem;
		padding-top: 0.45rem;
		overflow: hidden;
		white-space: nowrap;
	}
	footer button {
		display: flex;
		gap: 0.35rem;
	}
	footer b {
		padding: 0 0.3rem;
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
	footer button:hover span {
		color: #fff;
		text-decoration: underline;
	}
	button {
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.picker {
		position: fixed;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	@media (max-width: 640px) {
		.screen {
			padding: 0.8rem 0.7rem 0.7rem;
		}
		nav,
		.words {
			display: none;
		}
		main {
			padding-left: 1rem;
		}
		/* Taps, not keys: the pages are in Commands. */
		footer b,
		footer button:nth-child(2) {
			display: none;
		}
		footer {
			justify-content: space-between;
		}
	}
</style>
