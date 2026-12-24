
Welcome to the {{app.name}} Docs.

Every block the docs can hold, one after another, then a page written the way a real guide reads. Edit it freely: it stays a draft, so it never reaches the published site.

This is a change.

## Text

A plain paragraph runs long enough to wrap at least twice, so the line height, the measure and the space between paragraphs all show. The app puts your photos in a grid, sizes it for where it's going and exports it as one picture.

Marks in a line: **bold**, *italic*, <u>underline</u>, ~~strikethrough~~, `inline code`, a [link to the guides](/guides/youtube-thumbnail-grid/) and an [outside link](https://example.com). **Bold with *italic inside* it**, and a line with a break after it\
that carries on here.

### A smaller heading

Under a third-level heading, which shows indented in On This Page.

## Lists

- A bulleted point
- Another, long enough to wrap onto a second line so the hanging indent shows where the text lines up under the first word
  - Nested one level
    - And two
- Back at the top

1. The first step
2. The second step
   1. A step inside it
3. The third step

- [x] A finished task
- [ ] A task still to do
- [ ] Another, with **bold** in it

## Quote

> A quote, for something someone said or a note worth setting apart. It wraps like a paragraph does.

## Code

```ts
// A code block keeps its spacing and scrolls when a line is wide.
export function cellSize(width: number, columns: number, gap: number) {
	return (width - gap * (columns - 1)) / columns;
}
```

## Callouts

> [!NOTE]
> A note, for something worth knowing on the way.

> [!TIP]
> A tip: hold Shift while dragging to keep a picture's shape.

> [!IMPORTANT]
> Something the reader needs before going on.

> [!WARNING]
> A warning, for a step that's easy to get wrong.

> [!CAUTION]
> A caution, for something that can't be undone.

## Table

| Size              | Width | Height |
| :---------------- | ----: | :----: |
| YouTube thumbnail |  1280 | 720    |
| Instagram post    |  1080 | 1350   |
| Story             |  1080 | 1920   |

## Footnotes

A sentence with a footnote[^grid], and another one later[^size].

## Toggles

<details>
<summary>A toggle, with *italic* and `code` in its summary</summary>

Its blocks show when it opens: a paragraph long enough to wrap, so the indent under the summary shows where the text lines up.

- A point inside
- And another

<details>
<summary>A toggle inside a toggle</summary>

Hidden twice over.

</details>

</details>

<details>
<summary>A toggle with nothing inside</summary>
</details>

## Divider

Above the line.

---

Below the line.

## A Reference answer

::answer[canvas-size]

## Picture

![The docs site, showing the YouTube thumbnail guide](media/block-test-page.webp)

## YouTube

![video](https://www.youtube.com/watch?v=aqz-KE-bpKQ)

## Vimeo

![video](https://vimeo.com/76979871)

## A realistic page

Below, a section laid out the way a real guide reads, mixing the blocks above.

### Pick a size first

Start with where the grid is going. Open the **Size** menu in the Grid tab and pick a preset; the canvas takes that size and the layout fits inside it.

::answer[canvas-size]

If none fits, type a width and leave the height on Auto. The height follows the layout as you add photos.

### Add your photos

Drop them anywhere on the page. With Auto on, the app picks the columns and rows for the photos you have.

1. Drag photos from Finder or Explorer onto the page.
2. Drag a cell onto another to swap them.
3. Drop a photo on a cell to replace what's there.

> Not sure how many photos you'll use? Start with more than you need. Leaving one out is quicker than finding another.

### Export it

Open **Export**, pick a format (PNG, JPG, WebP, PSD, SVG or PDF) and download. Screen keeps the grid's own pixels; a higher resolution makes every part sharper.

[^grid]: A grid is any layout of cells, even a single row.
[^size]: Sizes are in pixels.
