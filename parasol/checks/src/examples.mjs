/**
 * One small example per lint: code the lint flags (`bad`) and the same thing done right (`good`),
 * in a file of the kind it reads. They are what the catalog shows on each check's page and what
 * `parasol-check explain <lint>` prints; checks.test.ts runs every lint over its own pair, so an
 * example can't drift from what the lint really catches.
 */
export const EXAMPLES = {
	'field-height': {
		file: 'ConnectorsSettings.svelte',
		bad: `<Input class="field" type="password" placeholder="API key" />\n\n<style>\n\t.row :global(.field) {\n\t\theight: var(--parasol-control-h-sm);\n\t}\n</style>`,
		good: `<Input class="field" type="password" placeholder="API key" />\n\n<style>\n\t.row :global(.field) {\n\t\theight: var(--parasol-control-h-md);\n\t}\n</style>`,
	},
	'no-dashed-borders': {
		file: 'DropZone.svelte',
		bad: `<style>\n\t.drop {\n\t\tborder: 1px dashed var(--border);\n\t}\n</style>`,
		good: `<style>\n\t.drop {\n\t\tborder: 1px solid var(--border);\n\t\tbackground: var(--muted);\n\t}\n</style>`,
	},
	'text-roles': {
		file: 'Hint.svelte',
		bad: `<p class="text-parasol-gray-500">Saved a moment ago</p>`,
		good: `<p class="text-muted-foreground">Saved a moment ago</p>`,
	},
	'hardcoded-text-color': {
		file: 'Hint.svelte',
		bad: `<style>\n\t.hint {\n\t\tcolor: #6b7280;\n\t}\n</style>`,
		good: `<style>\n\t.hint {\n\t\tcolor: var(--muted-foreground);\n\t}\n</style>`,
	},
	'sidebar-icon-column': {
		file: 'FolderRow.svelte',
		bad: `<style>\n\t.folder-row :global(.parasol-sidebar-icon) {\n\t\tmargin-inline: var(--parasol-space-1);\n\t\tbox-shadow: 0 0 0 var(--parasol-space-1) var(--tile);\n\t}\n</style>`,
		good: `<style>\n\t.folder-row :global(.parasol-sidebar-icon) {\n\t\tbox-shadow: 0 0 0 var(--parasol-space-1) var(--tile);\n\t}\n</style>`,
	},
	'hover-text-edge': {
		file: 'Button.svelte',
		bad: `<style>\n\t.button:hover {\n\t\tborder-color: var(--muted-foreground);\n\t}\n</style>`,
		good: `<style>\n\t.button:hover {\n\t\tbackground: var(--parasol-tint-hover);\n\t}\n</style>`,
	},
	'hover-over-selected': {
		file: 'Row.svelte',
		bad: `<style>\n\t.row[aria-selected='true'] {\n\t\tbackground: var(--parasol-tint-active);\n\t}\n\t.row:hover {\n\t\tbackground: var(--parasol-tint-hover);\n\t}\n</style>`,
		good: `<style>\n\t.row[aria-selected='true'] {\n\t\tbackground: var(--parasol-tint-active);\n\t}\n\t.row:hover:not([aria-selected='true']) {\n\t\tbackground: var(--parasol-tint-hover);\n\t}\n</style>`,
	},
	'layout-transition': {
		file: 'Drawer.svelte',
		bad: `<style>\n\t.drawer {\n\t\ttransition: width 200ms ease;\n\t}\n</style>`,
		good: `<style>\n\t.drawer {\n\t\ttransition: transform 200ms ease;\n\t}\n</style>`,
	},
	'no-scrollbar-track': {
		file: 'list.css',
		bad: `.list {\n\toverflow-y: auto;\n\tscrollbar-width: thin;\n}`,
		good: `.list {\n\toverflow-y: auto;\n}\n.list::-webkit-scrollbar {\n\twidth: 10px;\n}`,
	},
	'unstyled-scrollbar': {
		file: 'list.css',
		options: { scrollbarsStyled: false },
		bad: `.list {\n\toverflow-y: auto;\n}`,
		good: `.list {\n\toverflow-y: auto;\n}\n::-webkit-scrollbar {\n\twidth: 10px;\n}\n::-webkit-scrollbar-track {\n\tbackground: transparent;\n}`,
	},
	'shortcut-keys': {
		file: 'Hint.svelte',
		bad: `<span>Search <kbd>⌘K</kbd></span>`,
		good: `<span>Search <ShortcutKeys keys={['⌘', 'K']} /></span>`,
	},
	'pointer-intent': {
		file: 'Menu.svelte',
		bad: `<div role="option" aria-selected={i === active} onmouseenter={() => (active = i)}>{item.label}</div>`,
		good: `<div role="listbox" {@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)) })}>\n\t<div role="option" aria-selected={i === active} data-index={i}>{item.label}</div>\n</div>`,
	},
	'native-tooltip': {
		file: 'Toolbar.svelte',
		bad: `<button title="Save" aria-label="Save"><Icon name="save" /></button>`,
		good: `<button aria-label="Save" {@attach shellTooltip('Save')}><Icon name="save" /></button>`,
	},
	'hover-reveal': {
		file: 'Row.svelte',
		bad: `<div class="group">\n\t<span>Report.pdf</span>\n\t<button class="opacity-0 group-hover:opacity-100" aria-label="Delete">…</button>\n</div>`,
		good: `<div class="group">\n\t<span>Report.pdf</span>\n\t<button class="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" aria-label="Delete">…</button>\n</div>`,
	},
	'outline-none': {
		file: 'Chip.svelte',
		bad: `<style>\n\t.chip:focus {\n\t\toutline: none;\n\t}\n</style>`,
		good: `<style>\n\t.chip:focus-visible {\n\t\toutline: 2px solid var(--ring);\n\t\toutline-offset: 2px;\n\t}\n</style>`,
	},
	'focus-halo': {
		file: 'Chip.svelte',
		bad: `<button class="focus-visible:ring-2 focus-visible:ring-ring">Filter</button>`,
		good: `<button class="parasol-focus">Filter</button>`,
	},
	'field-ring': {
		file: 'Field.svelte',
		bad: `<style>\n\t.field:has(input:focus-visible) {\n\t\toutline: 2px solid var(--ring);\n\t}\n</style>`,
		good: `<style>\n\t:root[data-focus-source='keyboard'] .field:has(input:focus-visible) {\n\t\toutline: 2px solid var(--ring);\n\t}\n</style>`,
	},
	'search-clear': {
		file: 'Filter.svelte',
		bad: `<input type="search" bind:value={query} placeholder="Find a font" aria-label="Find a font" />`,
		good: `<input type="search" bind:this={field} bind:value={query} placeholder="Find a font" aria-label="Find a font" />
{#if query}<button type="button" aria-label="Clear search" onclick={() => ((query = ''), field.focus())}>×</button>{/if}`,
	},
	'bare-search-placeholder': {
		file: 'Toolbar.svelte',
		bad: `<input type="search" placeholder="Search" aria-label="Search" />`,
		good: `<input type="search" placeholder="Search fonts" aria-label="Search fonts" />`,
	},
	'placeholder-ellipsis': {
		file: 'Inspector.svelte',
		bad: `<input class="w-40" placeholder="Search Fast fall's sections and settings" aria-label="Search Fast fall's sections and settings" />`,
		good: `<input class="w-40 truncate" placeholder="Search Fast fall's sections and settings" aria-label="Search Fast fall's sections and settings" />`,
	},
	'icon-button-name': {
		file: 'Toolbar.svelte',
		bad: `<Button size="icon" onclick={close}><Icon name="x" /></Button>`,
		good: `<Button size="icon" aria-label="Close" onclick={close}><Icon name="x" /></Button>`,
	},
	'no-dead-key-handler': {
		file: 'Card.svelte',
		bad: `<div role="button" tabindex="0" onclick={open} onkeydown={() => null}>Open</div>`,
		good: `<button type="button" onclick={open}>Open</button>`,
	},
	'listbox-button': {
		file: 'Picker.svelte',
		bad: `<div role="listbox">\n\t<div role="option" aria-selected="true">Inbox</div>\n\t<button onclick={add}>New folder</button>\n</div>`,
		good: `<div role="listbox">\n\t<div role="option" aria-selected="true">Inbox</div>\n</div>\n<button onclick={add}>New folder</button>`,
	},
	virtualize: {
		file: 'Log.svelte',
		bad: `<div role="listbox" aria-label="Log">\n\t{#each rows as row (row.id)}<div role="option" aria-selected={row.id === picked}>{row.title}</div>{/each}\n</div>`,
		good: `<ListPane items={rows} key={(row) => row.id} label="Log">\n\t{#snippet row(r)}<ListRow title={r.title} />{/snippet}\n</ListPane>`,
	},
	'app-raw-value': {
		file: 'Panel.svelte',
		bad: `<style>\n\t.panel {\n\t\tpadding: 12px;\n\t}\n</style>`,
		good: `<style>\n\t.panel {\n\t\tpadding: var(--parasol-space-3);\n\t}\n</style>`,
	},
	'app-outline': {
		file: 'Card.svelte',
		bad: `<style>\n\t.card:focus-visible {\n\t\toutline: 2px solid var(--ring);\n\t}\n</style>`,
		good: `<button class="card parasol-focus-inset">Open</button>`,
	},
	'app-button-hover': {
		file: 'Toolbar.svelte',
		bad: `<button class="pin" role="tab" aria-label="Pin">…</button>\n\n<style>\n\t.pin:hover {\n\t\tbackground: var(--muted);\n\t}\n</style>`,
		good: `<Button variant="ghost" size="icon-sm" aria-label="Pin"><ParasolIcon name="lucide:pin" /></Button>`,
	},
	'type-scale': {
		file: 'Title.svelte',
		bad: `<style>\n\t.title {\n\t\tfont-size: 15px;\n\t}\n</style>`,
		good: `<style>\n\t.title {\n\t\tfont-size: var(--parasol-type-title);\n\t}\n</style>`,
	},
	'color-literal': {
		file: 'Banner.svelte',
		bad: `<style>\n\t.banner {\n\t\tbackground: #fef3c7;\n\t}\n</style>`,
		good: `<style>\n\t.banner {\n\t\tbackground: var(--parasol-status-warn-bg);\n\t}\n</style>`,
	},
	'unguarded-link': {
		file: 'Row.svelte',
		bad: `<a href={row.website} target="_blank">{row.website}</a>`,
		good: `<script>\n\timport { webHref } from '@parasolui/ui/value'\n\tconst safe = $derived(webHref(row.website))\n</script>\n\n{#if safe}<a href={safe} target="_blank" rel="noopener noreferrer">{row.website}</a>{:else}{row.website}{/if}`,
	},
	'min-text-size': {
		file: 'StatusBar.svelte',
		bad: `<span class="text-[10px] uppercase">649 rows</span>`,
		good: `<span class="text-caption text-muted-foreground">649 rows</span>`,
	},
	'toolbar-fit': {
		file: 'ViewBar.svelte',
		bad: `<div class="bar flex items-center gap-2">\n\t<SegmentedControl options={layouts} bind:value={layout} />\n\t<Button variant="ghost">Filter</Button>\n\t<Button variant="ghost">Sort</Button>\n</div>`,
		good: `<script>\n\timport { fitBar } from '@parasolui/ui/toolbar'\n\tlet step = $state(0)\n</script>\n\n<div class="bar flex items-center gap-2" {@attach fitBar({ steps: 2, step: () => step, set: (n) => (step = n) })}>\n\t<SegmentedControl options={layouts} bind:value={layout} labels={step >= 1 ? 'hide' : 'show'} collapsed={step >= 2} />\n\t<Button variant="ghost">Filter</Button>\n\t<Button variant="ghost">Sort</Button>\n</div>`,
	},
	'locked-root': {
		file: 'app.css',
		bad: `html,\nbody {\n\tmargin: 0;\n\theight: 100%;\n}`,
		good: `html,\nbody {\n\tmargin: 0;\n\theight: 100%;\n\toverflow: hidden;\n\toverscroll-behavior: none;\n}`,
	},
	'pane-bar-height': {
		file: 'StatusBar.svelte',
		bad: `<footer class="status">…</footer>\n\n<style>\n\t.status {\n\t\tdisplay: flex;\n\t\talign-items: center;\n\t\tmin-height: calc(var(--parasol-control-h-md) + var(--parasol-inset) / 2);\n\t}\n</style>`,
		good: `<footer class="status">…</footer>\n\n<style>\n\t.status {\n\t\tdisplay: flex;\n\t\talign-items: center;\n\t\theight: var(--parasol-pane-foot-h);\n\t}\n</style>`,
	},
	'ui-text-selectable': {
		file: 'FolderRow.svelte',
		bad: `<div class="folder-row">\n\t<span class="folder-label">{folder.name}</span>\n</div>\n\n<style>\n\t.folder-label {\n\t\tuser-select: text;\n\t}\n</style>`,
		good: `<div class="folder-row">\n\t<span class="folder-label">{folder.name}</span>\n</div>\n\n<!-- The kit's base CSS keeps chrome unselectable; a value worth copying gets data-selectable. -->\n<span data-selectable>{folder.path}</span>`,
	},
	'label-now': {
		file: 'actions.ts',
		bad: `actions.register({\n\tid: 'view.captions',\n\tlabel: 'Toggle captions',\n\trun: () => (captions = !captions),\n})`,
		good: `actions.register({\n\tid: 'view.captions',\n\tlabel: 'Captions on or off',\n\tlabelNow: () => (captions ? 'Hide captions' : 'Show captions'),\n\trun: () => (captions = !captions),\n})`,
	},
	'label-standard': {
		file: 'sort.ts',
		bad: `const orders = [\n\t{ id: 'manual', label: 'Hand-placed' },\n\t{ id: 'count', label: 'Number of items', dirs: ['Fewest first', 'Most first'] },\n]`,
		good: `const orders = [\n\t{ id: 'manual', label: 'Manual' },\n\t{ id: 'count', label: 'Number of items', dirs: ['Low → High', 'High → Low'] },\n]`,
	},
	'us-spelling': {
		file: 'ColorMenu.svelte',
		bad: `<script>\n\tconst groups = [{ id: 'colour', label: 'Text colour' }]\n</script>\n\n<Button aria-label="Colour">Customise</Button>`,
		good: `<script>\n\t// The id is a stored key: it keeps its spelling.\n\tconst groups = [{ id: 'colour', label: 'Text color' }]\n</script>\n\n<Button aria-label="Color">Customize</Button>`,
	},
	'raw-button': {
		file: 'Toolbar.svelte',
		bad: `<button type="button" class="save" onclick={save}>Save</button>`,
		good: `<Button onclick={save}>Save</Button>`,
	},
	'own-menu-row': {
		file: 'SlashMenu.svelte',
		bad: `<Button role="option" aria-selected={i === active} class={i === active ? 'bg-muted' : ''}>{item.label}</Button>`,
		good: `<div role="option" aria-selected={i === active} data-highlighted={i === active ? '' : undefined} class="{menuItemClass} {menuActionTextClass}">{item.label}</div>`,
	},
	'single-choice-menu': {
		file: 'SortMenu.svelte',
		bad: `<DropdownMenu.Content>\n\t{#each SORTS as s (s.id)}\n\t\t<DropdownMenu.Item onSelect={() => (sort = s.id)}>\n\t\t\t{s.label}\n\t\t\t{#if s.id === sort}<ParasolIcon name="lucide:check" />{/if}\n\t\t</DropdownMenu.Item>\n\t{/each}\n</DropdownMenu.Content>`,
		good: `<DropdownMenu.Content>\n\t<DropdownMenu.RadioGroup bind:value={sort}>\n\t\t{#each SORTS as s (s.id)}\n\t\t\t<DropdownMenu.RadioItem value={s.id}>{s.label}</DropdownMenu.RadioItem>\n\t\t{/each}\n\t</DropdownMenu.RadioGroup>\n</DropdownMenu.Content>`,
	},
	'menu-width': {
		file: 'RowMenu.svelte',
		bad: `<DropdownMenu.Content align="end" class="w-44">\n\t<DropdownMenu.Item>Open in new tab</DropdownMenu.Item>\n</DropdownMenu.Content>`,
		good: `<DropdownMenu.Content align="end" class="min-w-44">\n\t<DropdownMenu.Item>Open in new tab</DropdownMenu.Item>\n</DropdownMenu.Content>`,
	},
	'raw-img': {
		file: 'EntryHeader.svelte',
		bad: `<img src={entry.art} alt={entry.name} class="w-full max-w-64 aspect-square" />`,
		good: `<Media src={entry.art} alt={entry.name} maxSize="16rem" lightbox />`,
	},
}
