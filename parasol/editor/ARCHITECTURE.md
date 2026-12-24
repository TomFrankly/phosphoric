# @parasolui/editor architecture

`@parasolui/editor` is the one ProseMirror editor for every project: Parasol UI's catalog and data views,
docs sites, apps with rich text fields, and writing apps.

The goal is one editor that is easy to keep improving: small files with one job each, every
behavior covered by a test, and no part that has to know about every other part.

## Layers

```
src/
  core/         the editor machine: extensions, schema building, keymap merging, commands, services
  model/        helpers over ProseMirror nodes: blocks, containers, flat lists, ids, normalizing, saved JSON
  extensions/   one folder per feature: its nodes and marks, commands, keys, input rules, plugins, views
  markdown/     Markdown in and out, run by the extensions' rules; the rules for some nodes (nodes/)
  presets/      lists of extensions: `page` (the document), `page-editor` (page + ui views)
  ui/           Svelte and DOM: PageEditor, PagePreview, the menus and bars, the node views that use the kit
  compat/       the older subpath modules (`/schema`, `/markdown-paste`, `/media`), over the code above
  import/       Markdown, HTML and Word files read into a page (`/import`)
  source/       a page's Markdown as text to edit, on CodeMirror (`/source`)
  guide/        the guides' tested examples, shown on their docs pages
  testing/      the test harness (doc builders, keys, paste) shared by every test
  behaviour/    the behavior spec: tests that cross extensions
  bench/        the long-page benchmark: pages of any size, and the steps it times
  index.ts      the public API
```

`model/`, `core/`, `markdown/` and `presets/page.ts` load in Node with no DOM, so a server can
build the schema and read or write Markdown (`compat/node.test.ts` loads every one of their modules
there).

What may import what (`core/imports.test.ts` checks each, on every file but the tests):

- `model/` imports only ProseMirror.
- `core/` imports only ProseMirror and `model/` (and `@parasolui/tree`'s types, which are erased).
- `markdown/` imports only ProseMirror, `core/` and `model/`, never an extension: it gets every
  rule from the schema. The rules for a node an extension adds (tables, toggles, callouts,
  footnotes, directives, HTML comments) live in `markdown/nodes/`, so the `/markdown` entry has them
  with no editor code.
- `extensions/*` import ProseMirror, the package's own dependencies, `core/`, `model/` and
  `markdown/`'s modules (their rules in `markdown/nodes/`, the helpers in `syntax.ts`, `parse.ts`,
  `attributes.ts`), never `markdown/index.ts`, the entry.
- Code reaches an extension only through its `index.ts`, which exports what others may use (lists
  are used by headings and quotes), never its internals. An extension's own files import each other.
- No code in `model/`, `core/`, `markdown/` or `extensions/` imports `presets/` or `compat/`, so
  none of it reads a module-level `schema`: it reads node and mark types from `state.schema` (or
  the `EditorContext`), and an extension works in any preset that includes what it needs. `ui/`
  and `testing/` use the presets.
- Only `ui/`, `presets/` and `source/` (and `index.ts`) import Svelte or `@parasolui/ui`.

## Extensions

An extension is a plain object. Every field is optional.

```ts
interface Extension {
  name: string                       // 'list', 'heading', 'clipboard'
  requires?: string[]                // other extensions it needs ('paragraph')
  replaces?: string[]                // extensions it stands in for, left out wherever they come (core/replaces.ts)
  nodes?: Record<string, NodeSpec>   // added to the schema in preset order
  marks?: Record<string, MarkSpec>
  blockAttrs?: Record<string, AttributeSpec>              // added to every node in the `block` group
  // The hooks with ctx get the EditorContext: { schema, options, services, commands }
  doc?(ctx): Node | null | undefined                      // the document to open with (a collaborative copy)
  remote?(tr): boolean                                    // a change from somewhere else (a collaborator's)
  keys?(ctx): Record<string, KeyBinding | KeyBinding[]>   // KeyBinding = { run: Command | 'command.name', priority?: number }
  inputRules?(ctx): Array<InputRule | { rule: InputRule; priority: number }>
  plugins?(ctx): Array<Plugin | { plugin: Plugin; priority: number }>
  nodeViews?(ctx): Record<string, NodeViewConstructor>
  commands?(ctx): Record<string, CommandSpec>             // named, see Commands
  slashItems?(ctx): SlashItem[]                           // with group, icon and keys
  barItems?(ctx): BarItem[]                               // the selection (format) bar
  keyboardItems?(ctx): KeyboardItem[]                     // the keyboard toolbar on a touch screen
  paste?(ctx): PasteHandler[]                             // each becomes a plugin at its priority
  ui?: UIComponent[]                                      // rendered beside the editor by PageEditor
  markdown?: MarkdownRules                                // read and written by markdown/, see Markdown
}
```

The types, with what each field does, are in `core/extension.ts` (`architecture.test.ts` checks
that this list names the same fields). `buildEditor(extensions, options)` (core/create.ts) builds
the schema (cached, so the same list gives the same schema instance), runs each hook with the
context, merges the keys and orders the plugins; `mountEditor` makes the view. The page editor's
`createEditor(mount, options)` (presets/page-editor.ts) is `mountEditor` with
`options.extensions ?? pageEditorExtensions`.

Per-editor state that isn't a plugin's (the context, the slash and bar items, the ui components)
lives in a prop-less `editor-runtime` plugin, read with `servicesOf(state)`, `commandsOf(state)`,
`slashItemsOf(state)`, `barItemsOf(state)`, `keyboardItemsOf(state)` and `uiOf(state)`.

### Keys are merged, not stacked

Every extension adds its own bindings. For each key, core chains the commands from all
extensions in priority order (highest first; default 0; equal priorities keep the preset's order),
so Enter is one chain built from the page, media, table, paragraph, list, nest, toggle, callout,
heading, quote and code extensions instead of one file that knows them all. ProseMirror's base
keymap runs last. A binding's priority says why it's where it is, in a comment.

Priority bands (use these, don't invent new numbers without a reason):

| Band | Use |
|---|---|
| 1000 | must see the event first (caret flush, box selection while blocks are selected) |
| 500 | open menus (slash, mention) |
| 100 | atoms and special blocks (selected picture, code block, table cell) |
| 50 | containers (list rows, quotes, toggles) |
| 10 | ordinary text blocks (headings) |
| 0 | defaults |
| -100 | fallbacks (`splitBlock`, base keymap) |

`presets/page.test.ts` lists the page preset's chains (Enter, Backspace, Tab, the arrows and the
rest) with why each binding sits where it does, and the bindings PageEditor's options add
(footnotes, toggle headings, find), so a change to a chain is a deliberate one.

With blocks selected, block-select's plugin (410) takes Tab, Shift-Tab, Mod-d, Mod-a, Mod-Shift-↑ ↓
and Mod-Alt-0…8 for all of them (7 only where the schema has toggles), and Mod-Enter for the selected
toggles (`toggle.flip`: all open if any is closed, else all closed) before the keymap sees them; box
select (400) takes the rest (its Mod-Enter checks the selected to-dos when no toggle is selected).

macOS: ⌘⌥ and a digit sends the character ⌥ makes as `event.key` (⌥1 is ¡, ⌥9 is ª).
prosemirror-keymap (and block-select's `keydownHandler`) falls back on `event.keyCode` when a
modifier is held, so `Mod-Alt-1` matches; bind the digit, never the character.

Where the keys show: the block menu's Turn into rows (`TURN_INTO`'s `key`, which block-select's
⌘⌥ digits are built from), its Duplicate and Move rows, the format bar's tooltips (a bar item's
first key, Link's ⌘K, Color's ⌘⇧H) and the grip's ⌘/. The `/` menu shows the Markdown shortcut
(`hint`), as Notion's does.

List commands work on a row's container (any container, model/blocks.ts) through `rowContext` (list/rows.ts),
so lists in a quote indent, number and turn to text as they do outside.

Plugins use the same bands for their order (stable: equal priorities keep the preset's order). In
the page preset, highest first: the runtime; Hemingway mode, then what must see an event before
anything else (the start of a paste, keyboards that send no key); clicks on media, page blocks,
mentions and links; the paste pipeline; the menus; the grip and the column and table handles;
block selection, then box selection; the clipboard and the last paste handlers; input rules; the
merged keymap; decorations (list markers, toggles, code, links, nesting, colors, marks, cursors);
history; scrolling; and last what settles or reads a finished change (the page blocks and the
tree, normalizing, block ids, the shown section, screen-reader announcements). `presets/page.test.ts`
lists every plugin with its priority and why, and the ones PageEditor's options add.

### Dragging blocks

The grip (`extensions/block-handles`) drags with mouse events, not the browser's drag and drop.
`drag.ts` runs one drag: the sources highlighted (decorations), a ghost drawn from the dragged
nodes by the schema's `toDOM` (`ghost.ts`), the line from `target.ts` (the gap by y, between a
quote's blocks over a quote, the depth of any block that nests by how far the pointer moved
sideways, a row's indent per step, held between the block below − 1 and the block above + 1),
Alt to copy.
`drop.ts` lands it as one transaction (`dropBlocks`, pure and tested in `behaviour/drag.test.ts`).
Every block in every container has a grip: `blockAtPoint` (geometry.ts) picks the inner
line when the pointer is right of where its grip would sit, else the container block, and holds
the block while the pointer is over its grip. A drag's set and its drop are block starts in one
container; the line goes into a container block unless that block (or one of its type) is
dragged, never inside a dragged block, and a container (not the page) whose every block is
dragged out goes with them. A box drawn from a press on a container's own padding selects among
that container's blocks (box-select/draw.ts).
Columns: over a column list, the drop goes into the column under the pointer by x
(`overColumns`, block-handles/columns.ts), its depth by x measured from that column's left
(`columnShift`); a block's right edge (its last 48px) or the page's margin past its grip drops
beside it with an upright line, and the two become a column list (`besideBlock`); a list's outer
edges and the gaps between columns add a column there. `DropTarget.beside` lands it
(block-handles/beside.ts, through `placeBeside` in extensions/columns). A column whose every block
is dragged out goes with them, as any container does; the normalizer unwraps a list of one.

### Commands are named

`commands` returns `{ 'list.indent': { run, label: 'Indent', keys: ['Tab'] } }`. Core collects them in
a registry (`view` → `editor.commands`) so menus, a command bar, a shortcuts list and tests use the
same names. Keys may also point at a named command.

### Services belong to the editor

Uploads (`upload`, `take`, `accept`, and `choose(kind)`, the app's own media chooser that the `/`
menu's Image and Video and PageEditor's `pick()` ask before the file picker: `extensions/media/choose.ts`), media paths, mentions, `pages` (the shape of `@parasolui/tree`'s
`PagesService`, a type import only) and the `comments` slot come in through `services` on `createEditor` and reach extensions as `ctx.services` (or
`servicesOf(state)`). Anything left out falls back to the global defaults, which the old setters
(`setUploader`, `setMediaPaths`, `setMentionSource`) still set, so current apps keep working.
An app's `upload` gets each file cleaned, one at a time (`cleanAny` in `@parasolui/uploads`, loaded with the
first file); `uploads.metadata` says what of a photo's own goes, and `uploads.raw` skips the cleaning.
Every picture is asked for with no referrer, and every address the page loads a picture or a clip from
goes through `mediaPaths.url`: blocks, posters, a video page's card, a page link's picture icon and the
fetch behind a copy (`extensions/media/remote-pictures.test.ts`). Players for video pages don't.
A `mediaPaths.blob(src)` that gives a picture's bytes (an app keeping files in IndexedDB or a
desktop folder) shows it through a shared object URL, counted and revoked after a grace period
(`extensions/media/object-urls.ts`).
`embeds` (`setEmbeds`) turns an embed's address into its player URL, and with `card(href)` (a still,
a title) an embed draws as a card with a Play button until it is clicked (`extensions/media/embed-view.ts`),
so a page of fifty embeds loads no player. `playback` (`setPlayback`, all off by default) is how
media behaves out of view: `pauseOffscreen` pauses a playing clip two screens away,
`loadEmbedsNearby` loads a card's player once it is a screen away and the page is idle, and
`unloadEmbedsAfter` (ms) puts a player out of view back to its card (it restarts where it was, from
the player's `infoDelivery` messages). A clip with a `poster` draws its still and a Play button,
and becomes a `<video preload="none">` when played (or, with `loadClipsNearby`, near the screen once
the page is idle; off by default, as making players mid-scroll drops frames) (`extensions/media/view.ts`,
`extensions/media/playback.ts`: one IntersectionObserver per margin, with `scrollMargin` so it works inside a
scrolling pane). Space plays or pauses a selected clip or embed (`extensions/media/play-key.ts`).
A file on its way holds a place in the page (`holdPlace`, `extensions/media/upload.ts`), mapped
through every change, an edit made elsewhere included: when its block is moved, turned into another
or deleted, the file goes in at the nearest place left. If the page was closed first, the editor
says so and hands the app the stored file (`uploads.unplaced(file, src)`).
Not yet per editor: the schema's `toDOM`/`parseDOM` and the clipboard's absolute URLs read the
global media paths and mention source, because a schema is shared between editors.

## Host extension points

What an app can add without forking:

- **Its own extensions**: `createEditor(mount, { extensions: [...pageEditorExtensions, mine] })`,
  or `<PageEditor extensions={mine}>`, which puts them after the page preset and the
  extensions its other props ask for (`find`, `footnotes`, …), read once when the editor is made.
  An extension adds nodes, `blockAttrs`, keys at a priority, plugins, node views, commands, slash
  items, bar items, paste handlers, UI and Markdown rules, as above; coming last, its command or
  node view of the same name replaces the preset's. Saved pages are read with that list's schema,
  so its blocks load as themselves, not as unsupported blocks. The same schema for a server's
  Markdown: `pageSchemaWith({ extensions: mine })` (with the same `directives`, `htmlComments`,
  `footnotes`). Previews (`@parasolui/editor/preview`, PagePreview, the views' cards) draw them after
  `setPreviewExtensions(mine)`. A data view's row page gets them from its source:
  `editorExtensions` and `editorServices` (ItemPage hands them to PageEditor).

  ```svelte
  <PageEditor {doc} {onchange} extensions={[cueBlock, speakerAttr, cutPlugin]} />
  ```

  A block attribute (`blockAttrs`) stays through Turn into, the ⌘⌥ digit keys, the `/` menu's
  Text and headings and Backspace that makes a heading or code block text again
  (`keptBlockAttrs`, `setBlockKeeping` in model/blocks.ts), as a block's color and depth do.
- **Slash, bar and keyboard items without an extension**: `setHostSlashItems(items)`,
  `setHostBarItems(items)` and `setHostKeyboardItems(items)` add rows after the extensions' own. A
  `SlashItem` has `group` ("Basic", "Media"), `icon` (`lucide:heading-1`) and `keys`; a `BarItem`
  has `mark` or `run`, `icon`, `keys` and `isActive`; a `KeyboardItem` has `run`, `icon`,
  `isActive` and `fits`, and shows before Undo on the keyboard toolbar (or a native shell's, as
  `item:<id>`). The bar's tooltip shows the first key (`ui/keys.ts` turns
  `Mod-Shift-s` into ⌘⇧S).
- **Command keys**: a `CommandSpec`'s `keys` are data for menus and shortcut lists; `keys()` binds
  them, and a binding may name a command (`{ run: 'blocks.menu' }`).
- **UI**: an extension's `ui` components are rendered by PageEditor beside the editor, each with
  `{ view }` (a find bar, a table menu).
- **Paste**: a `PasteHandler` (`{ name, priority, handlePaste?, handleDrop?, transformPastedHTML? }`)
  becomes its own plugin. The page preset's run start 1000, code 980, own type 970, external
  HTML 960, app lists 955, images 950, Markdown 290, fit 280 and `prosemirror` -1000; put one
  above or between them. `pasteTrace(view)` says which handlers were asked and which took the
  last paste. A container node can set `clipboardHTML(node, inner)` on its spec to say how a copy
  writes it; without it, the blocks inside go where its `toDOM` puts them.
- **Paste as menu** (paste/url-menu.ts): an address pasted at the caret lands as before (a
  block on an empty line, a link elsewhere) and, when it can be a block (Embed, Video, Image), the
  menu offers URL or that block. Its state is a plugin's (`urlPasteOf(state)`, opened with
  `openUrlPaste(tr, …)` on the paste's transaction, kept through appended transactions, closed by
  any other change, caret move, key or blur); the menus extension reports it as `MenuState.url`
  and ui/UrlPasteMenu.svelte draws it. `pickUrlForm(view, form)` is a row's click and its own undo
  step. Notion's Mention and Bookmark wait for a web-page mention and a bookmark block.
- **Link search** (ui/LinkField.svelte, extensions/link/search.ts): PageEditor's `linkSearch`
  (`(query, signal) => Promise<LinkSuggestion[]>`) makes the format bar's link field the search box
  for the app's own things, as WordPress's and Notion's are; ⌘K, the bar's Link button and Add
  link… all open that field. Typing asks after 150ms, a paste at once, an existing link's address
  when the field opens (its `match` is named under the field); a newer query aborts the older, and
  the last answer stays until the next comes. Text that `looksLikeAddress` gets a first row "Link
  to <text>", so Enter still sets an address as typed; the app recognizes its own addresses (a full
  URL, a slug, an old address) and answers them as suggestions. A pick is `setLink(view, href)`,
  the same step as a typed address. Without the option the field is the plain address field.
- **Right-click menu** (ui/EditorMenu.svelte): on text, the clipboard commands (Cut, Copy,
  Paste) and the paste extension's `paste.plain` (Paste as plain text, `pasteAsPlainText`), the
  link items, and Format (the bar items); on box-selected blocks or a block with no text, the block
  menu (BlockMenu.svelte, opened at the pointer). What it's on is `ui/context-target.ts`. A
  right-click keeps the box selection (`secondaryPress` in box-select). ⇧F10 and the menu key open
  it at the caret.
- **Attributes on every block**: `blockAttrs` on an extension (the block id and the block color
  are two, `depth` from nest a third; color and nest draw theirs with a node decoration, so no
  `toDOM` knows them); a node spec
  with `noBlockAttrs: true` opts out (an unsupported block). Turn into keeps them.
- **Containers**: a node spec with `container: true` (its content blocks, `block+`) makes its
  children blocks every block command acts on, as the page's are (model/blocks.ts). A
  child outside the `block` group (a toggle's summary) is the container's **head**: no block of
  its own, and a caret there is in the container block itself, so the grip, Turn into, moves and
  Tab act on the whole toggle from its summary.
- **A node's placeholder**: `placeholder: 'Toggle'` on a text block's spec is the text the
  placeholder extension shows while it's empty.
- **Unwrapping**: a node spec with `minChildren: n` is replaced by the blocks it holds when it has
  fewer children (a column list of one column), and one with `unwrapInside: ['column']` is when it
  sits inside a node of a named type (no columns in columns; `columnsWith({ nested: true })` leaves
  it out). model/normalize.ts does both.
- **Blocks with no text**: a node spec with `holdsNoText: true` (an embed, a divider) gets the
  + line between it and its neighbors (`holdsNoText(node)`, exported by insert-line).
- **Services**: `services` on `createEditor`, see above.
- **Options**: an extension adds its own options to `EditorOptions` by module augmentation
  (`declare module '../../core/options' { interface EditorOptions { blockMenu?: … } }`), the way
  `blockMenu`, `insertLine`, `toggleChevron` (a tooltip on each toggle's chevron: PageEditor's says
  Open or Close with ⌘↵), `onmenus` and `onslashkey` are added.
- **The page's title**: the title is the host's (a tree node's or a row's), never in the document.
  The `title` option (`{ has(), focus(x?) }`, extensions/page-title) is where Up from the first
  line and Backspace in an empty first paragraph go. PageShell (@parasolui/views) and PageEditor wire it
  for every page through `TitleFlow` (ui/title-flow.ts): the shell sets one in context with its
  title field, the first PageEditor under it joins as the body, and the field gets Enter (the text
  after the caret starts a new first paragraph), Down (the first line at the same x), Tab, Escape
  and one-line paste. A host's own `ontitlekeydown` runs first and keeps a key with preventDefault.
- **Undo from outside the editor**: PageEditor registers with `@parasolui/ui/undo`
  (ui/undo-surface.ts). In an app that calls `installUndoRouter()` at its shell, ⌘Z and ⇧⌘Z
  with focus outside any field undo the page when it was the last thing changed (a change that is
  an undo step), and put the caret at the change, as Notion; from inside a menu or dialog, focus stays.
- **Markdown rules**: an extension's `markdown` adds block rules, inline rules, node and mark
  writers, see Markdown below. A directive (`::answer[id]`, `{{name}}`) is an extension with a
  node and its rules.
- **Directives without an extension**: `<PageEditor directives={{ youtube: YouTube }}>` makes every
  `::name[label]{attributes}` line a block and draws the named ones with the app's components
  (Markdown, below). An app writes its own extension only for a directive that holds text or blocks.

## Scrolling

One scroller for everything (`extensions/scroll`), in the nearest scrolling ancestor or
the window, with one retargeting animation per scroller (150ms ease-out; reduced motion jumps):

- `tr.scrollIntoView()` (arrow keys, typing, commands) is a **block step**: once the caret is within
  48px of an edge, the caret's whole block comes into view with 48px to spare. Holding a key
  extends the running scroll instead of restarting it.
- `scrollToCaret(view, { mode })`, `scrollToPos(view, pos, { mode })`, `scrollToElement(el, { mode })`
  with `mode` `step` (default), `reveal` (only off screen, a jump to 30% in: undo and redo) or
  `centre` (jumps: find, footnotes, block links; 120ms + 7√px, at most 350ms). Each returns the
  animation's duration in ms, so a flash can land with it.
- An outside scroll each frame (a drag near the edge) calls `nudge(scroller, px)`, which moves a
  running animation along with it; `stopScroll(scroller)` stops one. A wheel or touch stops it too.
- **Reveal** (`extensions/scroll/reveal.ts`): an app pointing at a place from outside (a link
  checker's Jump, a search result) calls `reveal(target)` on PageEditor's handle, or
  `revealIn(element, target)` without one. The target is a position, `{ block: n }` or
  `{ href, nth }` (a link, picture, clip or embed by its address, a string or a test). It is
  centered, selected, and marked with `data-reveal` (a decoration: a link's element is redrawn when
  the caret goes into it) once the scroll ends, for 2.4s.

## Undo

Undo steps follow these rules on top of prosemirror-history (`extensions/history`):

- **Typing** makes phrase-sized steps: 10 changed characters, `.` `!` `?`, a caret moved elsewhere,
  or a 500ms pause close one (`steps.ts`). An IME composition is never split. A typed `/` or `@`
  starts a step, so the menu's pick can join just the query.
- **Every other change is atomic**: one step, closing the typing before it. A **named command**
  (`commands`) runs as one step however many transactions it dispatches, named by its `step`
  (default its `label`; `step: false` for Undo and Redo): core wraps it (`core/steps.ts`,
  `asStep`), and the steps plugin closes the step on its first change and joins the rest. A
  **paste** and a **drop** open one the same way (paste's start handler, ended in a microtask after
  every handler ran: "Paste", "Drag"). Code outside a command uses `inStep(label, work)` or
  `atomic(tr, label)`.
- **`/` and `@` picks** (`runSlash`, `runMention`) join the `/query`'s step (`joinStep`), and the
  undo list renames it for what the pick did ("Turn into Heading 2", "Insert Divider", "Mention").
- **Names** (`ui/history.svelte.ts`, said as "Undo: …"): a change's own (`atomic`'s label, then
  `changeLabel`: "Move block", "Turn into Heading 1"), else the command's, paste's or drop's
  (`STEP_LABEL`), else what the text did ("Typed “…”", "Deleted “…”").
- **Selection**: prosemirror-history puts the caret or text selection back as it was before the
  step; `extensions/box-select/undo.ts` does the same for selected blocks (by block id), and redo for what the
  step left selected.
- **Scrolling**: undo and redo scroll only when the change is off screen, jump, and land 30% in
  (`mode: 'reveal'`, see Scrolling). Loading a document (`loadDoc`, a new `doc`) never scrolls;
  an edit made elsewhere to the page on show (`reloadDoc`, PageEditor's `doc` changing) changes only
  what differs, so the caret, the selection and the scroll stay where they are, and undo still
  takes back what was typed here, never what came in.
- **A page that changes elsewhere while someone types** (`ui/PageEditor.svelte`, `core/merge.ts`,
  `ui/known-pages.ts`): the editor keeps the document its typing started from and its last several
  saves. A `doc` that is one of those saves is a late copy and is ignored. Any other is merged by
  block (`mergeDocs`): changes to different blocks are both kept; where both changed the same
  block, what was typed here stays and the other version goes to `onconflict`, or to the notice
  under the page (`ui/ChangedElsewhere.svelte`: Keep both, Keep mine). While that notice is
  unanswered, every page handed over holds both versions (`withBoth`), so closing at any moment loses
  neither; the page on show has this side's only, and one that comes back or in is shown without
  the copies (`join`, `ui/changed-elsewhere.ts`). That code loads when idle. Until it has, or when it
  can't, a page that came in is kept and nothing is saved over it; it's tried again at the next typing and
  on `online`, and a notice in the editor's own code offers **Save mine instead**. A page that can't be read is
  never saved over, by typing or by the page tree; words typed before it came are saved only with
  **Save mine instead**.
- **Handing back**: `onchange` runs after a 400 ms pause, and at least every 1.5 s while typing goes
  on. If it throws, the page is still unsaved, and is handed over again.
- **Leaving**: PageEditor saves typing not yet handed back and ends the typing step on `pagehide`,
  `beforeunload` and a hidden tab (`onPageLeave`, `endStep`). `onexit` gets the reason as its
  third argument: `'closing'` (send with keepalive) or `'hidden'` (the page is still there:
  save as usual, so the app keeps its own bookkeeping, a document's revision). With a page from
  elsewhere still waiting for the code that joins the two, it gets both in one, block by block
  (`bothPages`, `core/reload.ts`): a block changed on both sides is there twice.

## Markdown

`markdown/` reads and writes Markdown for any schema built from extensions, by their `markdown`
rules (types in `core/markdown.ts`). `buildSchema` keeps the extension list on `schema.cached`, so
`fromMarkdown(text, schema)`, `markdownToNodes(text, schema)` (paste), `inlineMarkdown(text, schema)`
(one paragraph's inline Markdown, no blocks: a list row's text, a table cell), `toMarkdown(parent)`
(a copy, no final new line) and `writeMarkdown(doc)` (a `.md` file) find the rules from the schema alone.
`writeMarkdownCached(doc)` (or either with `{ cache }`, a WeakMap) keeps each block's Markdown by node
and writes again only blocks that changed; a block whose writer reads `md.parent` or `md.index`
(a list row's number) is written every time.
It loads in Node; `@parasolui/editor/markdown` is the DOM-free entry for a server or a static site build.

```ts
type MarkdownRules = {
  blocks?: { name, priority?, starts(lines, at), escape?(line), parse(lines, at, md) → { node, lines } | null }[]
  inline?: { name, start: '[', priority?, parse(text, at, md) → { nodes?, text?, length } | null }[]
  write?: Record<nodeName, (node, md) => string>        // a block's lines, or an inline atom's text
  marks?: Record<markName, { open, close, rank, flanked?, span? }>
  column?: Record<nodeName, (node, md) => number>       // where the blocks nested under it start, past its indent (a row's marker; 2 if not given)
  settle?(blocks): Node[]                                // a container's blocks once read (a list's first number)
  tight?(node, md): boolean                              // no blank line before it (list rows, footnotes)
  prepare?(doc): Node                                    // before writing (footnotes go last)
}
```

- **Reading**: on each line the block rules are tried by priority; the first whose `starts` is true
  and whose `parse` returns something takes the lines. Lines no rule takes are a paragraph, which
  ends at a blank line or a line some rule `starts`. In a block's text, a `\` escape is text and
  each inline rule is tried only at its `start` characters. `md` (`MarkdownReader`) gives a rule
  `blocks(lines)` for a container's body, `inline(text)`, `text(lines)` (a paragraph's lines with
  their line breaks), `blockAt`, and for inline rules the marks around (`md.marks`) and `wrap`.
- **Writing**: each block by its node's writer, a blank line between blocks unless a `tight` says
  otherwise; inline text with marks opened and closed only where they change (by `rank`), spaces
  moved outside flanked marks, inline atoms by their writer. A paragraph line that a block rule
  `starts` is escaped (`escape`, or a `\` before it), so it reads back as text.
- **Nesting**: a nested block has every line indented to where the blocks under its
  parent start (a row's text, past its marker, by the list's `column`; any other block's start,
  two spaces in). Reading, a block is one deeper than the nearest block above it with less
  indent, and its rule reads its own lines (up to the first line indented less) with the indent
  taken off, so a rule never sees indentation. A list rule reads one row; CommonMark's paragraph
  under a list item reads as a paragraph nested under the row.
- **Columns**: container directives, as remark-directive reads them: `::::columns`, then a
  `:::column` … `:::` per column (`:::column{width=0.67}` when the columns aren't even: its share
  of the row), then `::::`. A column's blocks read as a page's; text between the columns becomes a
  column of its own; a code fence's colons are code.
- **Block priorities** (higher first), with every option on: `code` 100 (a fence), `database` 95
  (an inline database's `::database` line, before the directives), `directive` 90, `html-comment` 90,
  `columns` 85, `divider` 80, `heading` 70, `toggle` 60, `toggle-end` 60 (a stray `</details>` ends
  the paragraph above it), `callout` 55, `quote` 50, `media` 40 (a picture or clip alone on its line),
  `page` 35 (`[Title](page:<id>)` alone on a line), `footnote` 30, `verbatim` 25 (lines kept as
  written: below), `table` 20, `list` 10. Inline
  rules at `[`: `footnote-ref` 20, `mention` 10, `link` 0. `architecture.test.ts` checks these
  lists against the merged rules.
- **Tables**: GFM pipe tables with each column's alignment (`markdown/nodes/table.ts`, the
  table extension's `markdown`). A cell's paragraphs are written as one line joined by `<br>`; a
  table without a header row is written with an empty one, which reads back as none.
- **Toggles**: `<details>`, `<summary>text</summary>` (inline Markdown kept), a blank
  line, the blocks, a blank line, `</details>`, as GitHub draws it; `<details open>` and a summary
  on the `<details>` line read the same, and whether a toggle is open is never written. The toggle
  extension sets `toggleMarkdown` as its `markdown`.
- **Callouts**: GitHub's alerts, `> [!TIP]` on a quote's first line, then the callout's blocks
  quoted. Any `[!type]` reads, as Obsidian reads it, with an optional fold mark (`-`, `+`) and
  title: Obsidian's types take the nearest kind (`CALLOUT_TYPES`), any other is a note. The type as
  written (`marker`), the fold and the title (`summary`) are kept and written back as read while the
  kind stays the one the type reads as; a callout made here is written upper case. The callout
  extension sets `calloutMarkdown` as its `markdown`.
- **Line breaks**: `fromMarkdown(text, schema, { lineBreaks: 'paragraph' })` (and
  `markdownToNodes`) reads each line as a paragraph and a block's next line (a list row's) as a
  line break, as Obsidian shows a vault with Strict line breaks off; a line ending in `\` or two
  spaces goes on to the next, as in the default (`'space'`). Read this way, each block keeps the
  blank lines before it (`gap`, a block attribute from the paragraph extension) and each line break
  how its line ended (`lineEnd`), both null and unsaved otherwise; `writeMarkdown(doc, { lineBreaks:
  'paragraph' })` (and `toMarkdown`, `writeMarkdownCached`) writes them back, two paragraphs with no
  `gap` (one made here) on adjacent lines, and a blank line wherever one line break would join two
  blocks (a paragraph under a list row, `---` under a paragraph). Indentation of a row's next line
  is written under the row's text, and a line's trailing single space is dropped, as in the default.
- **Footnotes, directives, HTML comments**: their rules are in `markdown/nodes/` too (footnote
  definitions go last), set by the footnote, directive and HTML comment extensions as their
  `markdown`. `testing/markdown-nodes.ts` adds a docs host's directives, written the way a docs
  app writes its own.
- **Kept as written** (`markdown/verbatim.ts`): what a page has no block for is a paragraph holding
  its source, line for line, with nothing in it read as Markdown: a block of raw HTML, `$$` math, a
  container directive's fences (`:::warning` and its `:::`, the blocks between them read as usual), reference
  definitions (`[a]: https://…`) and front matter. It's known by its text alone, read or written, so
  one typed is written as it stands too. In a toggle or a column a fence needs the one that ends it
  beside it, or it's escaped. Plain words after a formula's closing `$$` are kept with it. A paragraph
  edited until it's no longer HTML or math (`Text<div>`) keeps its lines, with no `\` at their ends
  (read with `lineBreaks: 'paragraph'`; in the default they'd come back run together, so the `\` stays),
  but a tag that opens a line is escaped: typed text never becomes a tag that way. Math in a line (`$x$` as Pandoc reads it, `\(x\)`) is text, its
  backslashes kept.
- **Said by the file, not shown**: a heading of 4 to 6 is a Heading 3 with `written`, a fence's
  words after its language are the code block's `info`, a list that starts at 5 has `start` on its first
  row, a column's other attributes are its `directive`, a link's title and reference label are its
  `title` and `ref`. Each is null, and not saved, on a block or link made here.
- **A file's own format**: `markdownFormat(file)` gives its line endings, byte order mark and last
  new lines; `writeMarkdown(doc, { format })` writes them back. A page doesn't hold them.
- **What a save would change**: `markdownChanges(file, schema, { lineBreaks })` reads a file, writes
  it, and gives the lines that come out another way (`changes`) and any words that would be missing
  (`lost`). It's async, and its code loads when first called: an app that keeps `.md` files runs it
  once a file is on screen, never on the way to the first keystroke.
- **Not written**: block ids (Markdown never holds them). A block the editor can't show
  (`unsupported_block`) is written as its text, a paragraph per block inside it (a table's rows),
  escaped; Markdown is a reading copy of it and only the saved JSON keeps the block itself.
- **Attribute blocks**: Pandoc's `{…}` right after a link, after a picture alone on its line, or at
  a heading's end (`[text](href){rel="nofollow sponsored"}`, `![alt](src){align=right width=300}`,
  `## Title {#id}`). The link mark, the picture and the heading each keep theirs as written in an
  `attributes` attr (null: none), so a page nobody changed is written back byte for byte and a key
  the editor knows nothing about is never dropped. `markdown/attributes.ts` reads one key out of a
  block or changes one in place (`attributeOf`, `withAttribute`, `withAttributeWord`). The link's
  options (`setLinkOption`: `target="_blank"`, and `nofollow` and `sponsored` in `rel`; PageEditor's
  `linkOptions` shows them in the format bar) and a picture's side and width in pixels
  (`extensions/media/align.ts`; a resize writes the picture's own percent into the block) are read from it.
  Braces that aren't a block (`{js=d.createElement(s);…}`) stay text, text typed after a link or at
  a heading's end that would read as one is written `\{…}`, and a block one space after a link (an
  importer's slip) is read and written back right after it. A clip keeps no block: its line stays text.
- **Directive blocks** (extensions/directive, opt-in): a leaf directive as remark-directive reads
  one, `::name[label]{attributes}` alone on its line, is a `directive` node (an atom: selected,
  moved, deleted, never typed into) that keeps its name, its label and its attribute block as
  written, so it is written back byte for byte and its brackets are never escaped. Priority 90;
  three colons or more stay the columns'. A line that doesn't read as one (text after it, a
  bracket never closed) stays text. It is not in the page preset: `pageExtensionsWith({ directives:
  true })` / `pageSchemaWith(…)` (presets/page.ts, also on `@parasolui/editor/schema`) add it, and
  PageEditor's `directives` does the same and says what each name is: the Svelte component that
  draws it (ui/directive-view.svelte.ts, the `directiveViews` extension; it gets `DirectiveProps`
  and can change the label or the block with `update`, which is `setDirective`) and, with
  `insert`, its row in the `/` menu. A name with no component is a quiet box with its name and label.
- **HTML comments** (extensions/html-comment, opt-in the same way: `htmlComments`): a comment alone
  on its lines (it may run over several, and must end its last) is an `html_comment` node holding
  its source, written back as it was. `<!--more-->` shows as a Read more line, `<!--nextpage-->`
  as Page break, any other as Comment with its text. Other raw HTML, and a comment without the
  option, is text kept as written.
- **Addresses**: a link or picture address is kept as written (`cells.md` stays relative), another
  app's included (`obsidian://…`), unless it's a script's or a `data:` one that isn't a picture, clip
  or sound (`writtenHref` in `markdown/syntax.ts`). What a click may follow is narrower (`keptHref`:
  web, mail, phone, in the page), so the link mark draws the others with no `href`; `safeHref`, which
  adds `https://`, is only for addresses someone types.
- **Pictures**: `![alt](src "caption"){width=320}`; the caption and width are read and written only
  when the picture node declares `caption` and `width` attrs.
- The markdown tests in `markdown/` read and write byte for byte (an older `{{name}}` mention is
  the host's `variable`).

A host directive, all of it:

```ts
const answer: Extension = {
  name: 'answer',
  nodes: { answer: { group: 'block', atom: true, attrs: { id: { default: '' } } } },
  markdown: {
    blocks: [{
      name: 'answer', priority: 90,
      starts: (lines, at) => /^::answer\[[\w-]+\]\s*$/.test(lines[at]),
      parse: (lines, at, md) => ({ node: md.schema.nodes.answer.create({ id: /\[([\w-]+)\]/.exec(lines[at])![1] }), lines: 1 }),
    }],
    write: { answer: (node) => `::answer[${node.attrs.id}]` },
  },
};
```

## Input rules

Every extension owns its rules (`inputRules()`, usually a `rules.ts`); core runs them in one
prosemirror-inputrules plugin, sorted by priority (smart typing's are -10, so a Markdown shortcut
that ends the same way wins).

- **Refusing**: every rule asks `ruleRefused(state, start, end)` (core/input-rules.ts) first and
  stands back in a code block, in inline code (the matched text or the caret's marks), and inside
  any node whose spec says `inputRules: false`. A node where shortcuts make no sense (a toggle's
  title) sets that flag rather than each rule learning its name. `inputRules: 'inline'` (a table
  cell) refuses only block rules (headings, lists, quotes, dividers): mark, link and smart-typing
  rules pass `'inline'` as `ruleRefused`'s `kind` and still run. The `/` menu is off there too.
- **Mark rules** (`**b**`, `*i*`, `~~s~~`, `***both***`) fire on the space or punctuation after the
  closing marker and keep it, never on the marker, so `**` never flashes italic and markers inside
  URLs and email addresses stay as typed (`looksLikeAddress`). Inline code fires on its closing
  backtick.
- **Undo**: each rule is its own undo step (history/steps.ts treats the rules plugin's changes as
  atomic; mark and smart rules also label theirs with `atomic`). Backspace right after any rule
  takes it back, leaving what was typed with the caret right after it (`history.undoRule`,
  priority 1000; prosemirror-inputrules' own `undoInputRule` put the caret in the next block after
  a rule that replaced its whole block, a toggle or a list row). One exception (as
  Notion): the divider's `---` marks its change `keepOnBackspace`
  (core/input-rules.ts), so Backspace in the blank line under the new divider removes that line
  and selects the divider; ⌘Z still takes it back. An appended fix-up
  (normalize, block ids, the stored-code drop) carries the "a rule just ran" state on with
  `keepRuleState` (core/appended.ts), or Backspace would lose it.
- **Autolink** (link/autolink.ts): a typed `http(s)://` or `www.` address becomes a link on the
  space after it, by the same test as a pasted one (`standaloneUrl`); closing punctuation stays
  text. The `autolink: false` option turns it off. Not in code; its own undo step like any rule.
- **Format mode** (marks/sticky.ts): ⌘B at a bare caret keeps bold on
  for what's typed after it in that block, until ⌘B again; Enter, a caret move, undo or a change
  to the block's shape ends it. An IME composition gets the format when it ends.
- **Stored code**: the marks extension drops a stored code mark after a change that leaves the
  caret away from code (marks/stored-code.ts); ⌘E with a bare caret changes no text, so it stays.
- **IME**: a rule that keeps part of its match starts from `wholeMatch` (next section).
- **`"` and `>`** (as Notion): `" ` at a line's start makes a quote and `> ` a
  toggle (its text the summary, open, the caret staying in it). Smart typing (-10) curls a `"` at a
  line's start before the space comes, so the quote rule takes `“ ` as well as `" `; a `"` anywhere
  else is only ever a curly quote. Backspace right after either gives back `“ ` or `> `.
- Tests: `behaviour/input-rules.test.ts`, with every rule listed once in `EVERY_RULE` for its
  Backspace and undo step; a new rule gets a row there (a test types every row and fails on a
  rule of the page editor's that none of them fires).

## Composition and touch

- **IME composition** (Japanese, Chinese, the accent popup, dead keys, Android's keyboard): while
  `view.composing`, ProseMirror sends no keys to the keymaps and input rules stand back; nothing of
  ours may change the text around a composition (the mention's smart space checks it). When it ends,
  prosemirror-inputrules runs the rules on text that is **already in** the document; text may also
  arrive several characters at once (autocorrect). A rule that keeps part of its match starts from
  `wholeMatch(state, match, start, end)` (core/input-rules.ts); one that only deletes
  `start`..`end` works as it is. A composition's updates are one undo step (history/steps.ts).
- **Keyboards that send no key** (Android): extensions/soft-keyboard runs `insertParagraph` and
  `deleteContentBackward` through `handleKeyDown` when the keydown said only 229.
- **Touch screens**: the format bar docks above the on-screen keyboard (ui/touch-dock.svelte.ts),
  and the grip takes a 44px tap.
- Tests: `testing/compose.ts` (`compose`, `composing`, `endComposition`) in jsdom,
  `behaviour/composition.test.ts`; Chromium's real IME events and an emulated Pixel in
  `apps/catalog/tests/editor-ime.spec.ts`.

## Columns

`extensions/columns`: a `column_list` block (`column+`, isolating) of `column`s (`block+`,
`container: true`, isolating, `width`: its share of the row as a ratio, 1 by default, drawn as
its flex-grow by a NodeView). Made by the `/` menu's 2 columns and 3 columns (`insertColumns`: in
place of an empty line or after the caret's block, at its depth; not inside a column) or by a drop
beside a block (see Dragging blocks). The handle in the gap between two columns (resize.ts) resizes
the two beside it live, snapping to halves and thirds and never under 64px (`resizeAt`,
widths.ts), and lands as one undo step ("Resize columns"); Escape puts them back. Every block in a
column has its grip; the list's grip shows with the pointer in the margin left of its first column.
A narrow screen (under 640px) stacks the columns.

## Tables

`extensions/table`, on prosemirror-tables: a `table` block (`table_row+`, isolating, one block of
its container: a cell is not a container, so `blockAt` in a cell is the table, and the grip, box
select, drag and normalize treat it as one block) of `table_row`s of `table_header` / `table_cell`s
(`paragraph+`, `colspan`, `rowspan`, `colwidth`, `align`). The header row is a table-wide setting,
kept on the first row through every insert, duplicate, delete and paste (`keepHeader`); new tables
have one. Made by the `/` menu's Table (`insertTable`: 3 × 3, in place of an empty line or after the
caret's block, at its depth; not inside a table) or by a paste.

- **Keys** (keys.ts, 100): Tab / Shift-Tab cell to cell, Tab in the last cell adds a row; Enter the
  cell below, a new row under the last; Mod-Enter out to the line under the table (a new one if
  that isn't a text block); Up and Down along the column from a cell's top or bottom line, and into
  a table from the line next to it at the column under the caret; off the table's top or bottom
  they go on to the block there. Backspace at a cell's start and Delete at its end do nothing.
  `tableEditing` (90) does the rest: Left and Right across cells, Shift+arrows and a drag across
  cells (a `CellSelection`), copying and pasting cells, and evening out ragged rows.
- **Grips** (grips.ts): over a cell, one grip on the table's left edge beside its row and one on its
  top edge over its column. A click selects the row or column and opens its menu, which the host
  draws (menu.ts: `connectTableMenu(view, { open, dress })`; the page editor's is
  `ui/TableMenu.svelte`, through the `table-menu` UI extension). Without a menu connected the grips
  don't show. Row: Header row (on the first row), Insert row above / below, Duplicate row, Clear
  contents, Delete row. Column: Align left / center / right, Insert column left / right, Duplicate
  column, Clear contents, Delete column. Each is a named command (`table.rowAbove`, …), so one undo
  step; the last row or column can't be deleted.
- **Paste** (paste.ts): in a table (975) copied cells, an HTML table or a table in text fill the
  cells from the caret (prosemirror-tables' `handlePaste`); anything else lands in the cell as
  paragraphs, never splitting the table. Elsewhere (295) plain text that is one table (tabs, columns
  lined up with two spaces over three rows or more, pipe rows with no delimiter row:
  text-tables.ts) pastes as a table; a Markdown table is the Markdown paste's, an HTML one the
  HTML paste's.
- **Look**: a wide table scrolls sideways in its own box (`.pm-table`, scroll.ts keeps the caret in
  sight); the header row is muted; selected cells take the selection tint.
- **Saved JSON**: a cell holding text (an older `inline*` cell) is read with its
  text in a paragraph (model/migrate.ts).
- **Table tools** (`extensions/table-tools`, off by default, PageEditor's `tableTools`): drag a row
  or column by its grip to move it, the + strips on the right and bottom edges add a column or a
  row, and the row and column menus gain Move up / down, Move left / right and Sort A → Z / Z → A
  (a one-time sort of the rows). Moving and sorting do nothing in a table with merged cells.
- **Left out**: column widths (`colwidth` is kept, not drawn), a header column, merging cells from
  the UI (spans read, write and draw).

## Callouts

`extensions/callout`: a `callout` block (`block+`, `container: true`,
no head, `kind`: none or note, tip, important, warning or caution, GitHub's alerts; `icon`: an icon
value or none; `<div data-callout>`). A plain callout is just the box; the block menu turns on its
icon and its kind.
The page preset's nodes run `… toggle, toggle_summary, callout, table …`.

- **The head** (view.ts): the kind's icon and name above the blocks, out of the text. How it
  changes the kind is a `CalloutHead`: the page editor's (`pageViews`, ui/callout-head.svelte.ts)
  is the kit's menu of the five kinds; without it a click steps to the next kind. A read-only page
  never changes it. `setCalloutKind(kind)` (the caret's callout) and `setKindIn(tr, pos, kind)` are
  the commands, one undo step each.
- **Making one**: the `/` menu's Note … Caution callout put the caret's block (and the blocks
  nested under it) in a callout at its depth; in a callout they change its kind. A
  paste of `<div data-callout>` or Markdown's `> [!TIP]`.
- **Keys**: Enter on an empty last line (not the only one) leaves it; Backspace at the start of
  its first line unwraps it (its blocks take its place at its depth, as Notion turns a callout to
  text); Tab and Shift+Tab stay in the editor, as in a quote.
- **Look** (editor-doc.css): a box in the theme's `--border`. A kind's icon and name take its
  categorical hue's `-text` (Note blue, Tip green, Important purple, Warning yellow, Caution red),
  so each theme draws its own. A block background color (the block menu's Color) tints the box and
  draws its border in the same hue.
- Not yet: Turn into (the block menu) has no Callout row.

## Toggles

`extensions/toggle`: a `toggle` block (`toggle_summary block*`,
`container: true`, `<details>`) whose head is its `toggle_summary` (inline only, no group,
`inputRules: false`, `<summary>`). The page preset's nodes run `… column_list, column, toggle,
toggle_summary, callout …`.

- **Open or closed is the editor's, not the page's** (state.ts): a plugin's node decorations,
  mapped through every change. A page opens with its toggles closed; a toggle made here opens (Turn
  into, ⌘⌥7, `/`, a paste, an undo that brings one back); a moved or retyped one keeps its state (by
  block id, else its place, else the same node put back); one opens whenever the caret goes into
  its blocks. Opening and closing (`toggle.flip`, `toggle.all`, the chevron) are never edits or
  undo steps. `revealAt(state, tr, pos)` opens what hides a position; nothing calls it yet (find
  scrolls to a match but doesn't open a closed toggle around it).
- **The chevron** (view.ts): a button in the gutter as tall as the summary's first line,
  `aria-expanded`, labeled Open or Close, out of the tab order (⌘↵ in the summary is the
  keyboard's way); `options.toggleChevron` dresses it (PageEditor's tooltip). An open toggle with
  nothing inside says so, and a click there starts its first block.
- **Keys** (the chains are in `presets/page.test.ts`): Enter in a summary moves the text after the caret into the first
  line inside (and opens it); Enter on an empty last line inside leaves the toggle; Backspace at
  the summary's start unwraps it (the blocks nested under the line), and anywhere else in it just
  deletes a character; Backspace on the line after a closed toggle joins it into the summary; the
  arrows step over a closed toggle's blocks. `> ` at a line's start makes a toggle (`" ` a quote).
- **Delete at the end of a summary** brings the next block's text up into it,
  one undo step: an open toggle's first block (its nested blocks come out a level), else (closed,
  or nothing inside) the block under the toggle, which stays closed; that block's nested blocks
  stay where they are, nested under the toggle, as Backspace's join leaves them. Code, a quote, a
  table or another toggle doesn't join: the caret goes to its start. A divider, image or page
  block is selected (a second Delete removes it). With nothing to bring up, nothing happens: a
  closed toggle's hidden blocks are never joined.
- **Mod+Enter** opens or closes the toggle the caret is in (summary or blocks, nearest first) and
  the selected toggles with blocks selected. A to-do inside checks first (list's 50 is listed
  before toggle's); code, tables, media and page blocks keep theirs (100, 110).
- **Turn into**: Toggle (⌘⌥7) makes the line the summary (a list row's nested rows come inside; a
  quote's first line is the summary, the rest inside); a toggle turned to text, a heading or a
  list row is its summary with its blocks nested under it; to a quote, all of it in the quote.
  `turnIntoFor(schema)` leaves Toggle out of a schema without toggles.

## Sub-pages

A sub-page is a `page` block (extensions/page): `{ page, title }`, where `page` is a node
id in the app's tree (`@parasolui/tree`) and `title` only a copy for Markdown and plain text. The tree
owns which pages are inside which; the editor never holds structure. It needs `services.pages`
and `options.page` (the page it edits; PageEditor's `id` when it's given `services.pages`).

- Drawn by `ui/page-view.ts`: the page's icon and title from `pages.get`, live with `pages.watch`.
- Reported (sync.ts, after each change): a deleted block trashes its page, a block back (undo, a
  paste of a cut page) restores it, and then `place(page, ids)` orders the children to match the
  blocks and adopts a page whose block came from another page (cut there, pasted here: a move).
- A copy is never a second owner: a pasted copy of a page that still has its block becomes a page
  mention (`page:<id>`); a copy made without a paste (Duplicate) duplicates the page.
- Followed (`pages.watchChildren`, and on load): a page made inside elsewhere gets a block at the
  end, a block whose page was trashed or moved out elsewhere goes, a rename refreshes the title
  copy. These aren't undo steps. The editor doesn't reorder blocks when the tree is reordered
  elsewhere; the next edit's `place` makes the blocks' order the tree's.
- `/page` makes a child (after the page block above the caret) and opens it; a click on a block,
  or Enter on a selected one, opens its page. Markdown: `[Title](page:<id>)` alone on a line.

## Model

`model/` holds the ideas every feature shares. Most are pure functions of nodes; `insert.ts`
dispatches on a view. `flat.ts`, `ids.ts`, `normalize.ts`, `read.ts` and `migrate.ts` have tests of
their own; the rest are tested through the extensions and `behaviour/` that use them:

- `blocks.ts`: what a block is and where it is. A **container** holds blocks: the
  document, and any node whose spec says `container: true` (a quote, a column, a toggle, a
  callout). A container's child outside the `block` group is its **head** (a toggle's
  summary, `isBlockNode`): `containerAt` skips a container for a position in its head (the caret
  in a summary is in the toggle block), `blocksOf`, `blockIn`, `blockRange` and the drawn blocks
  leave it out, and `firstBlockIndex(c)` is the first block past it. To list/rows.ts a head is a
  fixed row at depth -1, so the first block after it can't nest. A column list isn't one: its columns are (each `container: true`), so a
  column's blocks are blocks and the list is a block of the container around it. A **block** is a child of a container. A block is addressed by its
  start position, a set of blocks is a list of starts in one container, and an index is only
  ever an index into one container. Containers: `isContainer`, `containerAt($pos)` (innermost),
  `outerContainer`, `holds`, `containers(doc)`, `docContainer`. Blocks: `blockAt($pos)`,
  `blockOf(doc, pos)`, `blockIn(c, i)`, `blocksOf(c)`, `blockStarts(c)`, `posOf(c, i)`,
  `siblings`, `childIndexAt(parent, offset)`, `selectionBlock`, `afterBlock($pos)` (where a block put after the caret's goes),
  `blockSet(doc, positions)` (one container's indices) and `blockRange($from, $to)` (the
  innermost container holding both ends, first and last index). `deleteBlockRanges` keeps one
  empty paragraph in a container emptied by a delete. All block code goes through these, never
  `doc.forEach`, `$from.node(1)`, `$pos.index(0)`, `$pos.before(1)` or `$pos.after(1)`, so moving, Tab, depth, ordinals, selection,
  the grip, the block menu, paste and inserts behave in a quote (and any later container) as
  on the page; `behaviour/containers.test.ts` runs the same operations on the page, in a quote
  and in a test-only container node. What is the page's own top level on purpose (sections and
  headings, footnote order, Hemingway mode's anchor, a page title, a Word file's blocks) says so
  with a `// top-level-ok: <reason>` comment on the line or the one above, and
  `architecture.test.ts` fails on such a read outside `model/` without one.
  Where each child of a node starts is kept per node (the **block index**): nodes never
  change, so a node's index is made once, the first time something asks, and `posOf`, `blockPos`
  and `childIndexAt` (a binary search) read it instead of counting the blocks before.
- `changes.ts`: where a change happened. `changedSpan(trs)` is the page's blocks a
  transaction (or several) touched, in the last one's document, with the block on each side when
  it starts or ends between two; attribute and mark steps count. `blocksInSpan` lists their blocks,
  a quote's lines too. The work after a change (decorations, normalizing, ids, what a screen
  reader hears) looks at those blocks, not the whole page: see "Speed on long pages".
- `flat.ts`: the flat outline: depth changes (Tab, Shift+Tab, a set of blocks), ordinals,
  children, settling. Pure: arrays of block descriptors (`{ list, depth, kind?, fixed? }`; a
  `fixed` block can't nest) in, arrays out.
- `depth.ts`: any block nests. Every node in the `block` group has a `depth` (the `nest`
  extension adds it through `blockAttrs`, so no node spec lists it; a list row declares its own);
  `nests(node)`, `depthOf`, `withDepth`, `keepDepth` (a new block's attrs at a depth). A block's
  children are the deeper blocks right after it, whatever they are, and move with it (Tab,
  Shift+Tab, drag, the block menu's Move). A node spec with `drawsDepth: true` draws its own indent
  (a list row); nest draws the rest.
- `insert.ts`: where inserted blocks go.
- `ids.ts`: block ids. Every node in the `block` group has an `id` attribute (the
  `block-ids` extension adds it through `blockAttrs`, so no node spec lists it): 10 characters of
  `[0-9a-z]`, unique in the document, never written to the DOM. `fixIds` runs after every change:
  a new block gets one, a block that changed type takes its old one back, a copy (Duplicate,
  paste) gets a new one, a moved block keeps its own. `findBlockById`, `blockIdAt`. `idFixes` is
  the same rules as a list; `withIds` gives a whole document its ids in one pass (on load).
- `normalize.ts`: the one normalizer, on load and after every change (the `normalize`
  extension): any block's depth at most one under the block above (0 first in a container), empty
  containers removed, nodes unwrapped by their spec's `minChildren` and `unwrapInside` (a column
  list of one column, a column list in a column), a newline in text outside code made a
  `hard_break`, never an empty page. `normalizeTr(tr, touched)`
  checks only the touched blocks of a document that was normal before (and the blocks after them
  whose depth they decide).
- `read.ts` and `migrate.ts`: saved JSON in and out. `readDoc(schema, json)` never drops
  what the schema can't read: an unknown node (another app's footnote; an
  unknown mark; an older `{ name }` mention) is kept whole in an `unsupported_block` or
  `unsupported_inline` (extensions/unsupported), and `docJSON(doc)` writes it back exactly as
  read. Nested `ul`/`ol` JSON becomes flat rows; an older mention becomes a `variable` when the
  schema has one. An attribute the schema doesn't have (a newer version's) is kept on its block or
  mark and written back too, and the block edits as usual; `readDoc` lists them in `unread`, as
  `type.attribute`. Then it normalizes and gives ids (seeded from the JSON, so the same JSON reads
  the same). Only a schema without the unsupported nodes loses anything; it says `readOnly`, and
  PageEditor then opens the page read-only with a note. **Save with `docJSON(doc)`, not
  `doc.toJSON()`** (PageEditor's `onchange` already does). `docJSON` also leaves out an unset
  `blockAttrs` attribute (a block with no color), so saved pages don't grow a `null` on every block.

## Speed on long pages

The benchmark (`src/bench`, `@parasolui/editor/bench`) opens a page of any size made of every kind of
block (headings, marked text, colors, rows at three depths, numbered rows, to-dos, quotes with
rows in them, code, dividers: `benchDoc(n)`) and times typing a letter, Enter, a 100-block paste and
its undo, the pointer over the page, a grip drag and its drop, and a box drawn from the margin
(`runEditorBench`). It runs in the catalog at `#/editor-bench` (Run, or `?blocks=20000&run=1`), in
Playwright (`EDITOR_BENCH=1 PORT=… npx playwright test tests/editor-bench.spec.ts` in apps/catalog,
with loose budgets that catch a step turning quadratic) and in jsdom (`EDITOR_BENCH=1 npx vitest run
packages/editor/src/bench`, the script's share only: nothing is laid out).

It also times the first letter typed after the page opens (`first`: anything worked out for
the whole page on the first edit), and a letter through to the frame that draws it (`frame`; `link`
with the caret in a link and the format bar showing): the microtasks the letter queued (a
MutationObserver's records, Svelte's effects), that frame's callbacks and the layout they leave.
`shell=1` (`EDITOR_BENCH_SHELL=1`) opens the page in PageShell, so its table of contents watches the
typing as it does in an app, and `pictures=50` (`EDITOR_BENCH_PICTURES`) spreads pictures through it.

What keeps a change's cost to the blocks it touched:

- **The block index** (model/blocks.ts): where each child starts, kept per node.
- **Decorations built only where a change happened** (`core/decorations.ts`: `redecorate`): nest,
  color, numbered rows (from where the count last started over to where it next does) and to-do
  boxes map their set and build again only over `changedSpan`. The hidden blocks of a shown
  section are moved through each change, not made again. `forView` gives the view a set whose
  `forChild` is a binary search (ProseMirror's scans every page-level decoration for each block on
  every update, which was most of a keystroke on a long page).
- **Normalizing and ids** check only the touched blocks of a page known to be right
  (`normalizeTr(tr, touched)`, block-ids' `fixTouched`); the first change, or a duplicate id,
  works out the whole page as before. On load `withIds` gives ids in one pass. The screen reader's
  "Turned into …" and "Checked" compare only the touched blocks.
- **Block boxes measured once per layout** (`core/rects.ts`): the grip, the drop line, the box and
  the + line read a container's boxes from a cache (elements found in one walk, not `nodeDOM` per
  block), kept until the document changes or the editor changes size, moved by a scroll, and
  binary-searched. A block with no box (outside a shown section) is passed over.
- **Selected and dragged blocks' boxes are a layer beside the editor** (`core/block-boxes.ts`), one
  element for a block and the selected blocks nested under it, placed from the cached boxes after a
  change to the selection, the document or the editor's size. A scroll moves the layer with the page.
- **The room for a numbered row's number** comes from two hidden samples a page
  (`extensions/list/number-width.ts`), reported by a ResizeObserver before the browser paints, so no
  row is measured and no layout is forced.
- NodeViews: every one (picture, media, mention, sub-page) is an atom with no content, so its
  `ignoreMutation: true` and `stopEvent` only ever cover its own UI; nothing to change.
- `content-visibility: auto` for far-off blocks was measured (`?cv=1`, `EDITOR_BENCH_CV=1`) and
  isn't used: Enter, paste and undo got about twice as fast on 20k blocks, but loading took 65 s.
  Measured again inside PageShell: loading is no longer slow (20k blocks 0.8 s against
  1.1 s) and a letter costs 10 ms against 14 ms at 20k (no change at 2k), but on `.pm-doc > *` it
  breaks four catalog tests: centering a block lands 250 px off (editor-scroll), the drag ghost
  loses a numbered list's markers (editor-drag), the caret in a paragraph made by the + line lands
  before the text typed into it, and the `/` menu doesn't open there (editor.spec). Still not used.

Chromium (Playwright, M-series Mac), median / 95th percentile in ms, before → after:

| Step | 1k blocks | 5k blocks | 20k blocks |
|---|---|---|---|
| Load | 142 → 115 | 1262 → 313 | 19218 → 1282 |
| Type a letter | 2.0 / 3.1 → 0.5 / 1.2 | 31 / 36 → 2.1 / 3.6 | 475 / 496 → 13 / 15 |
| Enter | 12.5 → 11.3 | 97 → 53 | 885 → 212 |
| Paste 100 blocks | 23 → 23 | 118 → 88 | 930 → 287 |
| Undo the paste | 14 → 15 | 90 → 66 | 622 → 336 |
| Pointer over the page | 1.4 → 0.1 | 35 → 0.2 | 520 → 0.7 |
| Drag (per move) | 1.1 → 0.1 | 28 → 0.4 | 402 → 1.6 |
| Drop | 17 → 16 | 128 → 91 | 1229 → 594 |
| Box select (per move) | 1.2 → 0.2 | 32 → 0.4 | 414 → 1.2 |

What's left is mostly the browser laying a long page out again after a block is added or removed
(Enter, paste, undo, drop): measured as nearly all of Enter at 20k blocks.

## Files

- One job per file: split a file when it does more than one job, not to meet a length.
- An extension folder looks like this, keeping only the files it needs:
  `index.ts` (the Extension object and the folder's exports), `schema.ts`, `commands.ts`,
  `rules.ts` (input rules), `plugin.ts`, `view.ts` (NodeViews), `*.test.ts`. A bigger feature
  splits by job instead (box-select: `state.ts`, `box-select.ts`, `draw.ts`).
- Other code reaches an extension only through its `index.ts` (see Layers).
- Start a file with a short comment when its purpose isn't obvious from its name: what it does
  and, if ported, where from, with the source file.
- `architecture.test.ts` checks the block-access rule (Model), the src/ tree (Layers), the
  Extension fields, the Markdown priorities and the subpaths below against this document.

## Tests

- `testing/` has the harness: build a doc with `doc(p('one<>two'))` markers for the caret and
  selection, make a real editor from a preset or a list of extensions, `press(view, 'Enter')`,
  `type(view, 'text')`, `paste(view, { html, text })`, and compare the doc and selection.
- Every key behavior has a test. Extension tests sit beside the extension; tests that cross
  extensions (Enter in a list in a quote) are in `src/behaviour/`.
- `npm test` (vitest, jsdom) for units; `apps/catalog/tests/editor*.spec.ts` (Playwright) for what
  needs a real browser: caret placement, drag, clipboard.

## Public API

`index.ts` is the package's main entry; `schema` there is the `page` preset's schema. The
subpaths, and nothing else: `@parasolui/editor/page-editor`, `/page-preview`, `/styles/editor.css`,
`/schema`, `/merge` (two versions of a page merged), `/markdown-paste`, `/markdown`, `/import` (Markdown, HTML and Word files read into a
page), `/media`, `/mention-core`, `/preview`, `/preview-json` (a stored page's first picture and
opening text, with no editor code), `/title-flow` (a page title's caret moves into and out
of the editor), `/bench` (the long-page benchmark), `/source` (a page's Markdown to edit as
text) and `/keyboard` (for a native shell: the keyboard inset, and a host that draws the keyboard
toolbar itself).

## Building on it

Every generic feature lands here as an extension (toggles, callouts, tables, code, find,
footnotes, comments, page links, smart input, sticky marks, more keys, click below). Anything
docs-shaped (screenshot blocks, answer embeds, `{{variables}}`, the Markdown directives) is a docs
app's own preset of extensions, and an app adds its plugins and config on top. That's the test of
this design: an app should need no fork, only extensions of its own.
