# @parasolui/ui recipes

Whole examples of the parts an app puts together: the shell, its Settings, a list beside its
detail, a chat and the menus. Each code block is a file in `recipes/` (in an app, `node_modules/@parasolui/ui/recipes/`). <!-- ref-ok: a path in an app that installs the kit -->
`npm run check` compiles those files, and `src/recipes.test.ts` fails when a block here differs from
its file, so what you copy builds. Every part's props: [COMPONENTS.md](./COMPONENTS.md).

## The shell

`DesktopShell` is the window: the sidebar, then the main area, which is a flex column filling the room
the sidebar leaves. Put the page straight in it, or in wrappers that keep the chain (below).

- **Sidebar on a phone.** Draw a `Sidebar` on a desktop and a `SidebarDrawer` on a phone
  (`viewport.phone`), with the same rows. The page's header opens the drawer (`PageHeader`'s `onmenu`).
- **Snippets.** A `{#snippet}` written directly inside a component's tag is a prop of that component
  (`sidebar`, `overlay`, `footer` here). A snippet for your own use, such as `nav` drawn by both the
  Sidebar and the drawer, goes at the top level of the file; inside a component's tag svelte-check
  reports it as a prop the component doesn't have.
- **Overlay.** The `CommandPalette`, the `Toaster` and the app's dialogs go in the shell's `overlay`
  snippet. The Toaster sits over every pane there (a DockPane, a MasterDetail) and its buttons take
  clicks. Don't wrap it in an element of your own: a wrapper with `pointer-events: none` passes that
  on to the toasts, and one with its own `z-index` can put them under the panes.
- **Keys.** The registry runs every action's keys from `<svelte:window onkeydown={(e) => actions.handleKey(e)} />`;
  `palette.open` on Mod+K opens the palette. Open and close it with `bind:open`; `at` opens it on a
  page (`'theme.set'` is `themeAction`'s Set theme… page). `query` is not the field's text, which the
  palette keeps: it hands text in once (the palette opens with it, as if typed, and sets `query` back
  to null). Leave it null until then.
- **Theme.** `createTheme({ key })` keeps the choice in `localStorage` under `key` as JSON,
  `{"choice":"dark"}`: `'system'` or a theme id. Give the Vite plugin the same key
  (`parasol({ theme: { key } })`) so a reload paints in the saved theme. A test that should start in
  Dark sets that item before the page loads. `ThemeMenu` at the sidebar's foot is the control that
  opens the picker.
- **Toasts.** One `createToaster()` per app, drawn by the one `Toaster`. An action is
  `{ label, onClick }` (camel case: an `onclick` key isn't read); `undoKey` lets ⌘Z run an Undo action.
- **Settings.** Settings sits at the sidebar's foot, above Theme, in the `footer` snippet, so it
  stays there in a rail and in the drawer however many pages the app adds above it. ⌘, opens it too
  (`app.settings`), and `settingsActions` lists each of its pages in the palette. The dialog is the
  next recipe.

<!-- recipe: shell.svelte -->
```svelte
<!--
  Recipe: an app's shell. A Sidebar (a SidebarDrawer on a phone) with Settings and Theme at its foot,
  the page in the main area, and the CommandPalette, the Toaster and Settings in the shell's
  `overlay`. RECIPES.md quotes it.
-->
<script lang="ts">
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { CommandPalette, DesktopShell, PageHeader, Sidebar, SidebarDrawer, SidebarItem, SidebarSection, settingsActions, type SidebarMode } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'
	import { createLook } from '@parasolui/ui/look'
	import { createTheme, themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { viewport } from '@parasolui/ui/viewport'
	import Inbox from './inbox.svelte'
	import Settings, { SETTINGS_PAGES } from './settings.svelte'

	const theme = createTheme({ key: 'my-app:theme' })
	const look = createLook({ key: 'my-app:look', theme })
	const toaster = createToaster()
	const pages: { id: string; label: string; icon: IconName }[] = [
		{ id: 'inbox', label: 'Inbox', icon: 'lucide:mail' },
		{ id: 'archive', label: 'Archive', icon: 'lucide:archive' },
	]
	let page = $state('inbox')
	const current = $derived(pages.find((p) => p.id === page) ?? pages[0])
	let mode = $state<SidebarMode>('open')
	let drawer = $state(false)
	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)
	let themeOpen = $state(false)
	let settingsOpen = $state(false)
	let settingsPage = $state<string | null>(null)

	function go(id: string) {
		page = id
		drawer = false
	}
	function openSettings(id: string | null = null) {
		drawer = false
		settingsPage = id
		settingsOpen = true
	}

	const actions = new ActionRegistry().register(
		{
			id: 'palette.open',
			label: 'Command bar',
			group: 'View',
			icon: 'lucide:command',
			keys: ['Mod+K'],
			hidden: true,
			run: () => {
				paletteAt = null
				paletteOpen = true
			},
		},
		{ id: 'app.settings', label: 'Settings', group: 'View', icon: 'lucide:settings', keys: ['Mod+,'], inFields: true, run: () => openSettings() },
		...pages.map((p) => ({ id: `go.${p.id}`, label: `Go to ${p.label}`, group: 'Go to', icon: p.icon, run: () => go(p.id) })),
		...settingsActions(SETTINGS_PAGES, openSettings),
		themeAction(theme, () => {
			paletteAt = 'theme.set'
			paletteOpen = true
		}),
	)
</script>

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

<!-- Snippets the Sidebar and the drawer share live at the top level: one inside a component's tag would be that component's prop. -->
{#snippet nav()}
	<SidebarSection label="Mail">
		{#each pages as p (p.id)}
			<SidebarItem icon={p.icon} label={p.label} active={p.id === page} onclick={() => go(p.id)} />
		{/each}
	</SidebarSection>
{/snippet}

<!-- Settings and Theme stay at the foot, below the app's pages, however many pages there are. -->
{#snippet foot()}
	<SidebarSection>
		<SidebarItem icon="lucide:settings" label="Settings" onclick={() => openSettings()} />
		<ThemeMenu {theme} {look} bind:open={themeOpen} side={viewport.phone ? 'top' : 'right'} align={viewport.phone ? 'start' : 'end'}>
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
		</ThemeMenu>
	</SidebarSection>
{/snippet}

<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if viewport.phone}
			<SidebarDrawer bind:open={drawer} title="My app">
				{@render nav()}
				{#snippet footer()}{@render foot()}{/snippet}
			</SidebarDrawer>
		{:else}
			<Sidebar title="My app" bind:mode>
				{@render nav()}
				{#snippet footer()}{@render foot()}{/snippet}
			</Sidebar>
		{/if}
	{/snippet}

	<PageHeader title={current.label} onmenu={viewport.phone ? () => (drawer = true) : undefined} />
	{#if page === 'inbox'}<Inbox {toaster} />{/if}

	{#snippet overlay()}
		<CommandPalette {actions} bind:open={paletteOpen} bind:at={paletteAt} remember="my-app:palette" />
		<Toaster {toaster} undoKey />
		<Settings bind:open={settingsOpen} bind:page={settingsPage} {theme} {look} />
	{/snippet}
</DesktopShell>
```

## Settings

An app's Settings is the kit's `SettingsDialog`: a list of pages beside the open one, each page a column
of `SettingRow`s. It goes in the shell's `overlay`, opened from Settings at the sidebar's foot and ⌘,.

- **Pages.** List them once (`SETTINGS_PAGES`): the dialog draws the list, `settingsActions` makes the
  palette's "Appearance settings" from it, and a page's `keywords` (the names of the settings on it)
  let both searches find it. `content(page)` draws the open page.
- **Appearance.** `AppearanceSettings` is the page: Theme as a dropdown (System, Light, Dark and the
  other themes) and the look (`createLook`) under it. It takes the app's `theme` and `look`. With
  `oncustomize`, the look is one row whose Customize… opens the `ThemeMenu` on its Look page, beside
  the app, so each change shows as it's made (`apps/starter` does this).
- **A look on part of a page** (a demo app inside a landing page): `applyLook(look, element)`, and the
  app imports `parasol-nested-looks.css` in place of `parasol.css`.
- **A setting of your own** is a `SettingRow` with its control at the end: a `Select` for one of
  several options, a `Switch` for on or off, never a `SegmentedControl` (design rule 65).

<!-- recipe: settings.svelte -->
```svelte
<!--
  Recipe: an app's Settings. The kit's SettingsDialog, its pages listed once (SETTINGS_PAGES: the
  dialog's list and the palette's "Appearance settings"), and Appearance as the kit's
  AppearanceSettings. The shell recipe opens it from Settings at the sidebar's foot and from ⌘,.
  RECIPES.md quotes it.
-->
<script lang="ts" module>
	import type { SettingsPage } from '@parasolui/ui/desktop'

	export const SETTINGS_PAGES: SettingsPage[] = [{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette', keywords: ['Theme', 'Dark mode', 'Light mode', 'Look'] }]
</script>

<script lang="ts">
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import { SettingsDialog } from '@parasolui/ui/desktop'
	import type { LookState } from '@parasolui/ui/look'
	import type { ThemeState } from '@parasolui/ui/theme'

	let { open = $bindable(false), page = $bindable(null), theme, look }: { open?: boolean; page?: string | null; theme: ThemeState; look: LookState } = $props()
</script>

<SettingsDialog bind:open bind:page pages={SETTINGS_PAGES}>
	{#snippet content(p)}
		{#if p.id === 'appearance'}
			<AppearanceSettings {theme} {look} />
		{/if}
	{/snippet}
</SettingsDialog>
```

## A list beside its detail

`MasterDetail` puts a `ListPane` beside a `DetailPanel`, and stacks them on a phone (or wherever it's
narrower than `stackBelow`): `stacked` says which, and `open` slides the detail in.

- **Height.** MasterDetail, SplitPane and DockPane fill their parent with `flex: 1` and
  `min-height: 0`, so the parent has to be a flex container with a height. In the shell's main area
  (a flex column) that holds for a pane placed straight in it. Every element you put between them
  needs `flex min-h-0 flex-1` (and `flex-col` for a column); one plain `<div>` in the chain and the
  panes collapse to their content's height. A pane outside the shell needs a parent with a set
  height.
- **DockPane.** It goes beside the main content in a flex row that the app provides; the shell's main
  area is a column, so a DockPane put straight in it lies under the page instead of beside it. The row
  is `position: relative` (for `float` and `fill`) and fills the height:

  ```svelte
  <div class="relative flex min-h-0 flex-1">
  	<main class="min-w-0 flex-1">…</main>
  	<DockPane id="details" side="end" bind:open label="Details width">…</DockPane>
  </div>
  ```

  With `collapse` it shuts while the window is too narrow for it and the main area (a phone), and
  comes back when there's room.
- **Row height.** Every `ListPane` row is `rowHeight` tall (a CSS length, measured once); the default,
  `3.5rem`, fits a `ListRow` with a thumbnail and two lines (the title and `sub`). For one line use
  `var(--parasol-row-h)`; for three, `5rem`, as here.
- **`ListRow`'s `sub`** is one line: a flex row of tags, a sender, a status, cut at its end. Two
  elements in it sit side by side. For two lines under the title put one column in it, as here.
- **`DetailPanel`'s `footer`** is a bar one pane foot tall (`--parasol-pane-foot-h`), its content at
  the end: a few small buttons or a status. A reply box or anything taller goes under the DetailPanel,
  in a flex column around both, as here.

<!-- recipe: inbox.svelte -->
```svelte
<!--
  Recipe: a list beside its detail (MasterDetail, ListPane, ListRow, DetailPanel), a reply box under
  the detail and a DockPane beside them, in the shell's main area. RECIPES.md quotes it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DetailPanel, DockPane, ListPane, ListRow, MasterDetail, Prose } from '@parasolui/ui/desktop'
	import type { ToasterStore } from '@parasolui/ui/toast'
	import { Textarea } from '@parasolui/ui/textarea'

	let { toaster }: { toaster: ToasterStore } = $props()

	type Message = { id: string; from: string; subject: string; preview: string; date: string }
	let messages = $state<Message[]>([
		{ id: 'a', from: 'Ana Ruiz', subject: 'Refund for order 1042', preview: 'The parcel came back yesterday.', date: 'Mar 4' },
		{ id: 'b', from: 'Sam Lee', subject: 'Login link expired', preview: 'The link in the email says it has expired.', date: 'Mar 3' },
	])
	let selected = $state<string | null>('a')
	let open = $state(false)
	let stacked = $state(false)
	let details = $state(true)
	let reply = $state('')
	const index = $derived(messages.findIndex((m) => m.id === selected))
	const message = $derived(messages[index])

	function archive(m: Message) {
		const at = messages.indexOf(m)
		messages.splice(at, 1)
		toaster.show({ status: 'success', title: 'Archived', action: { label: 'Undo', onClick: () => messages.splice(at, 0, m) } })
	}
</script>

<!-- The row DockPane needs: a flex row, positioned, that fills the main area's height. -->
<div class="relative flex min-h-0 flex-1">
	<MasterDetail bind:open bind:stacked label="List width">
		{#snippet list()}
			<ListPane items={messages} key={(m) => m.id} bind:selected label="Messages" rowHeight="5rem" autoSelect={!stacked} onopen={() => (open = true)}>
				{#snippet row(m)}
					<ListRow title={m.from} meta={m.date}>
						{#snippet sub()}
							<span class="flex min-w-0 flex-col">
								<span class="truncate">{m.subject}</span>
								<span class="truncate text-muted-foreground">{m.preview}</span>
							</span>
						{/snippet}
					</ListRow>
				{/snippet}
			</ListPane>
		{/snippet}
		{#snippet detail()}
			{#if message}
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					<DetailPanel title={message.subject} subtitle={message.from} onback={stacked ? () => (open = false) : undefined}>
						{#snippet actions()}
							<Button size="sm" variant="ghost" onclick={() => archive(message)}>Archive</Button>
							<Button size="sm" variant="ghost" onclick={() => (details = !details)}>Details</Button>
						{/snippet}
						<Prose>{message.preview}</Prose>
					</DetailPanel>
					<form class="flex flex-col gap-2 border-t border-border p-3" onsubmit={(e) => (e.preventDefault(), (reply = ''))}>
						<Textarea bind:value={reply} placeholder="Write a reply" aria-label="Reply" rows={3} />
						<div class="flex justify-end"><Button type="submit" size="sm">Send</Button></div>
					</form>
				</div>
			{/if}
		{/snippet}
	</MasterDetail>
	<DockPane id="inbox-details" side="end" bind:open={details} collapse label="Details width">
		<div class="p-3"><Prose tone="muted">The customer, their orders and notes.</Prose></div>
	</DockPane>
</div>
```

## A chat

`ChatPane` is the log over the composer, filling its parent (which needs a height). Each question and
its answer is a `ChatTurn`.

- `asked` changes when the user sends (a counter), which eases the new question to the top of the log.
- `isEmpty` shows the `empty` snippet: an `EmptyState` and `ChatStarters` (`onpick` gets the text).
- `ChatAnswer` reveals streamed Markdown at an even pace; its `onreveal` calls the pane's `update()`
  so the log keeps up.
- `ChatToolCall` shows a tool the model used: `status` is `'running'`, `'done'` or `'failed'`, its
  details are its children.
- `ChatActions` under an answer has Copy (`copy`) and Ask again (`onagain`); under a question, in
  `ChatBubble`'s `actions` snippet with `align="end"`, Rewind (`onrewind`).
- `ChatComposer`'s `onsubmit` gets the text; while `running`, Send is Stop and calls `onstop`.
  Return the promise of a send that can fail: the text stays until it resolves, and stays put if it
  rejects or resolves to `false`. Clear the files you hold for it at the same point.

<!-- recipe: chat.svelte -->
```svelte
<!--
  Recipe: an LLM chat (ChatPane, ChatTurn, ChatBubble, ChatToolCall, ChatAnswer, ChatActions,
  ChatStarters, ChatComposer). `reply` stands in for the app's model. RECIPES.md quotes it.
-->
<script lang="ts">
	import { ChatActions, ChatAnswer, ChatBubble, ChatComposer, ChatPane, ChatStarters, ChatStatus, ChatToolCall, ChatTurn } from '@parasolui/ui/chat'
	import { EmptyState } from '@parasolui/ui/desktop'

	type Turn = { id: number; question: string; answer: string; streaming: boolean; tool?: 'running' | 'done' }

	let turns = $state<Turn[]>([])
	let asked = $state(0)
	let running = $state(false)
	let pane = $state<ReturnType<typeof ChatPane> | null>(null)
	let timer: ReturnType<typeof setInterval> | undefined

	/** The app's model goes here: it streams the answer into `turn.answer`. */
	function reply(turn: Turn) {
		running = true
		turn.answer = ''
		turn.streaming = true
		turn.tool = 'running'
		const words = 'Runes are compiler hints: **$state** makes a value reactive.'.split(' ')
		timer = setInterval(() => {
			turn.tool = 'done'
			turn.answer += (turn.answer ? ' ' : '') + words.shift()
			if (!words.length) stop()
		}, 120)
	}

	function stop() {
		clearInterval(timer)
		const turn = turns[turns.length - 1]
		if (turn) turn.streaming = false
		running = false
	}

	function ask(question: string) {
		turns.push({ id: Date.now(), question, answer: '', streaming: true })
		asked++
		reply(turns[turns.length - 1])
	}

	function rewind(i: number) {
		stop()
		turns.splice(i)
	}
</script>

<!-- ChatPane fills its parent, so the parent needs a height. -->
<div class="flex h-full min-h-0 flex-col">
	<ChatPane bind:this={pane} {asked} isEmpty={!turns.length}>
		{#snippet empty()}
			<EmptyState icon="lucide:sparkles" title="Ask about Svelte" align="start" />
			<ChatStarters items={[{ text: 'What are runes?', icon: 'lucide:sparkles' }, { text: 'Search the docs for $effect', icon: 'lucide:search' }]} onpick={ask} />
		{/snippet}
		{#each turns as turn, i (turn.id)}
			<ChatTurn id={String(turn.id)}>
				<ChatBubble>
					{turn.question}
					{#snippet actions()}<ChatActions align="end" copy={turn.question} onrewind={() => rewind(i)} />{/snippet}
				</ChatBubble>
				{#if turn.tool}
					<ChatToolCall name="Search docs" summary="“runes”" status={turn.tool}>
						<code class="text-label">2 pages: Runes, $state</code>
					</ChatToolCall>
				{/if}
				{#if turn.streaming && !turn.answer}
					<ChatStatus label="Thinking" />
				{:else}
					<ChatAnswer markdown={turn.answer} streaming={turn.streaming} onreveal={() => pane?.update()} />
					{#if !turn.streaming}
						<ChatActions copy={turn.answer} onagain={i === turns.length - 1 && !running ? () => reply(turn) : undefined} />
					{/if}
				{/if}
			</ChatTurn>
		{/each}
		{#snippet composer()}
			<ChatComposer placeholder="Ask about Svelte…" {running} onsubmit={ask} onstop={stop} />
		{/snippet}
	</ChatPane>
</div>
```

## Menus

`Select`, `DropdownMenu` and `ContextMenu` are built on Bits UI and take its props as well as the
kit's own. Bits UI's pages list them: [Select](https://bits-ui.com/docs/components/select),
[Dropdown Menu](https://bits-ui.com/docs/components/dropdown-menu).

- `Select.Root` needs `type="single"` (or `"multiple"`) and takes `bind:value`; the trigger shows
  what you put in it (the picked option's label).
- A `Trigger` draws your own button through Bits UI's `child` snippet: spread its `props` on the
  button.
- A choice of one goes in `DropdownMenu.RadioGroup` (`bind:value`) as `RadioItem`s; picking one closes
  the menu.
- `ContextMenu` is the kit's own, on DropdownMenu's rows. One `Root` serves a whole list: each row's
  `Trigger` (and `Grip`) has the row's `value`, and Root's `bind:value` says which row the menu was
  opened on.

<!-- recipe: menus.svelte -->
```svelte
<!--
  Recipe: Select, DropdownMenu and ContextMenu, which take Bits UI's props (`type="single"`, the
  `child` snippet) plus the kit's own. RECIPES.md quotes it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { ListRow } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'

	const PRIORITIES = [
		{ value: 'low', label: 'Low' },
		{ value: 'high', label: 'High' },
	]
	let priority = $state('low')
	let sort = $state('date')
	const files = [
		{ id: 'a', name: 'Report.pdf' },
		{ id: 'b', name: 'Budget.xlsx' },
	]
	let menuFor = $state<string | undefined>()
	let renaming = $state<string | undefined>()
</script>

<Select.Root type="single" bind:value={priority}>
	<Select.Trigger size="sm" aria-label="Priority">{PRIORITIES.find((p) => p.value === priority)?.label}</Select.Trigger>
	<Select.Content>
		{#each PRIORITIES as p (p.value)}<Select.Item value={p.value} label={p.label} />{/each}
	</Select.Content>
</Select.Root>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}<Button {...props} size="sm" variant="ghost">Sort</Button>{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="min-w-40">
		<DropdownMenu.RadioGroup bind:value={sort}>
			<DropdownMenu.RadioItem value="date">Date</DropdownMenu.RadioItem>
			<DropdownMenu.RadioItem value="name">Name</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<!-- One menu for the whole list: Root's `value` is the `value` of the row it was opened on. -->
<ContextMenu.Root bind:value={() => menuFor, (v) => (menuFor = v as string | undefined)}>
	{#each files as f (f.id)}
		<ContextMenu.Trigger value={f.id}>
			{#snippet child({ props })}<div {...props} class="w-full flex-1"><ListRow title={f.name} /></div>{/snippet}
		</ContextMenu.Trigger>
	{/each}
	<ContextMenu.Content class="min-w-40">
		<ContextMenu.Item onSelect={() => (renaming = menuFor)}><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
	</ContextMenu.Content>
</ContextMenu.Root>
```

## Icons

`ParasolIcon` draws an icon by its Iconify name (`lucide:search`) from the icons the app has
registered. The kit ships a base set, `@parasolui/ui/icons/base.json` (Iconify data: every icon the
packages themselves draw, mostly Lucide).

The app's icon module is a script, `src/app-icons.ts`, that the Vite plugin's `icons` option names:
`parasol({ icons: 'src/app-icons.ts' })`. ParasolIcon imports it as `#app-icons`, so it runs before the
first icon draws. It registers icon data with Iconify, and can declare the names so `IconName` props
only take those (as `apps/bench/src/app-icons.ts` does):

```ts
import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)

declare global {
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames extends Record<keyof typeof icons, true> {}
}
```

The data can come from JSON files (the base set, a copy of the few extra icons you use); the module is
always a script. (Design rule 5's `app-icons.json` is such a data file: the icon bundle an app's
module loads, not the module.) An icon that isn't registered is fetched from Iconify's API when it's first drawn,
and with no `icons` option every icon is. To draw an icon the base set doesn't have (`lucide:inbox`
isn't in it), add its data to the module.
