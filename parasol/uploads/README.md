# @parasolui/uploads

The one way files come in. Every drop zone, paste handler and file picker hands its event (or
input) to `takeFiles` with the kinds it wants, and gets back only clean files:

```ts
import { takeFiles, acceptOf, rejectionMessage } from '@parasolui/uploads';

const PHOTOS = { kinds: ['image', 'svg'], maxFiles: 50 } as const;

async function ondrop(e: DragEvent) {
	e.preventDefault();
	const { files, rejected } = await takeFiles(e, PHOTOS); // files are read before the first await
	const problem = rejectionMessage(rejected);
	if (problem) toast(problem);
	add(files);
}
// <input type="file" accept={acceptOf(PHOTOS.kinds)} onchange={(e) => take(e)}>
```

Each file:

1. **Count and size.** At most `maxFiles`; none empty; within the kind's `maxBytes` and the rule's.
2. **Real type.** Read from the first bytes (`sniffType`), never from the name or the browser's
   type. A kind can also require extensions, for formats that share a type (a `.sketch` file is a zip).
3. **Cleaned.** SVG goes through DOMPurify's SVG profile plus stricter link and CSS rules
   (`sanitizeSvg`: no scripts, handlers, `foreignObject`, animated links, outside links, doctype
   entities, or CSS that loads another file, however it's written; an SVG whose `<use>` copies would
   hang a browser is refused). JSON must parse. Photos and clips lose where they were made without
   being encoded again; see [Metadata](#metadata). A picture's size in pixels isn't limited, so check it before
   drawing one on a server.
4. **Renamed.** No folders, unsafe characters or marks that don't show, at most 120 characters, and the extension of
   what the file really is (or another name for it: a `voice.m4a` that is an MP4 inside stays
   `.m4a`, as do `.m4b`, `.m4v`, `.opus`, `.oga`, `.ogv`, `.weba` and `.mkv`).

Files fetched from the web go through `cleanFile(blob, name, rule)`.

`cleanAny(blob, name, { metadata })` is for an app that decides for itself what it keeps. It cleans
what can be cleaned and lets the rest through, whatever its kind or size: the page editor and the
chat composer run every file through it before the app's own code gets it. It turns away only a file
named as a picture, a clip or a PDF that is really text, an SVG that can't be cleaned, and a file
that can't be read. Cleaning a file twice changes nothing.

Built-in kinds: `image` (PNG, JPEG, GIF, WebP, AVIF, BMP, ICO), `svg`, `psd`, `pdf`, `video`,
`audio`, `font`, `json`, `text`, `zip`, `recording` (m4a, m4b, opus, oga, ogv, weba, mkv),
`document` (zip-based office files, e-books and design files: docx, xlsx, pptx, odt, epub,
pages, key, sketch, fig and more), `photo` (HEIC and TIFF) and
`source` (code, logs, subtitles, and HTML or XML kept as plain text). An app adds its own as an
`UploadKind` object.

A rule turns away any file none of its kinds takes. With `others: 'keep'` it keeps it instead,
as a folder of notes keeps any file dropped in: typed `application/octet-stream` (downloaded,
never opened as a page), with only its metadata cleaned, under a safe name, at most `OTHERS_MAX_BYTES` (2 GB, or the rule's
`maxBytes`). A file whose name claims a kind the checks know but whose bytes aren't that kind is
still turned away: "“photo.png” isn’t really a PNG file".

## Metadata

A photo or a clip can say where it was made. A rule's `metadata` says what goes:

| `metadata` | What goes |
| --- | --- |
| `location` (default) | GPS, XMP, IPTC, comments, and a track that records the place |
| `all` | Everything but what drawing or playing it needs, and which way up it is |
| `keep` | Nothing |

JPEG, PNG, WebP, AVIF, HEIC, MP4, MOV, M4V and M4A are cleaned. The first three get shorter; the
others keep their length, with the bytes blanked, since their tables point into them. A clip is
read in slices (its index, never its pictures or sound), so its size doesn't matter. A TIFF, PSD,
PDF or WebM keeps its metadata, as do captions with a place written in them.

To keep it, for a photo map say:

```ts
const { files } = await takeFiles(event, { kinds: ['image', 'video'], metadata: 'keep' });
```

Anyone who can open the file can then read where it was made.

`stripFile(blob, type, level)` does the same to one blob whose type you know, and
`stripMetadata(bytes, type, level)` to its bytes.

## Showing a file

A blob URL has the page's origin, so a user's file opened from one (in an `<iframe>`, a new
tab, or a link) runs with the app's full access if the browser treats it as a page: HTML, XHTML,
XML, or an SVG opened on its own. Make every object URL of a user's file from `showFile`:

```ts
import { showFile, opensInTab } from '@parasolui/uploads/show';

const { as, blob } = await showFile(file, name); // as: 'image' | 'svg' | 'pdf' | 'audio' | 'video' | 'text' | 'file'
const url = URL.createObjectURL(blob); // blob.type is one of INERT_TYPES
if (opensInTab(as)) window.open(url, '_blank', 'noopener');
```

It reads the type from the bytes, never the name, and retypes the blob: pictures, PDF, audio and
video as what they are, an SVG only after `sanitizeSvg`, any text (an HTML page included) as
`text/plain;charset=utf-8`, and everything else as `application/octet-stream`, which the browser
downloads. `textPreview(blob, max)` gives a text file's first `max` bytes (256 KB by default),
cut at a line, and whether there's more. The kit's `AttachmentViewer` (`@parasolui/ui/attachment-viewer`)
and the page editor's stored pictures and clips go through it.

## Keeping a picture in the document

With nowhere to store files, `pictureDataUrl(blob)` makes a `data:` URL of a picture, saved with
the page (an object URL is gone after a reload). Only a raster picture read from its bytes (PNG,
JPEG, GIF, WebP, AVIF, BMP, ICO), never an SVG, and at most `INLINE_PICTURE_MAX_BYTES` (1 MB):
the URL is the bytes in base64, a third larger, sent with every save of the page. Anything else
gives null. Check files with `takeFiles({ kinds: ['image'], maxBytes: INLINE_PICTURE_MAX_BYTES })`
first, which says why one is turned away. The kit's picture and icon pickers do this when the app
gives no `onupload`.

## Serving a stored file

A server or Worker that hands stored user files back sends `headersFor(type, name)`, with the
type `sniffType` read from the bytes: that type, `X-Content-Type-Options: nosniff`,
`Content-Disposition: attachment` for anything not in `INERT_TYPES`, and
`Content-Security-Policy: sandbox` on everything but a PDF (the browser's PDF viewer won't open
in a sandbox).

```ts
import { headersFor, sniffType, SNIFF_BYTES } from '@parasolui/uploads/sniff';

const type = sniffType(new Uint8Array(await object.slice(0, SNIFF_BYTES).arrayBuffer()));
return new Response(object, { headers: headersFor(type, name) });
```

`@parasolui/uploads/sniff` has no DOM and doesn't import DOMPurify, so it runs in a Worker.
`@parasolui/uploads/svg` is the SVG cleaning alone, for the browser.

## SVG needs a DOM

`sanitizeSvg` (and so `takeFiles` with the `svg` kind) parses with DOMPurify, which needs a DOM.
In the browser it uses `window`. In Node or a worker, pass a window first:

```ts
import { JSDOM } from 'jsdom';
import { setSvgWindow, type SvgWindow } from '@parasolui/uploads';

setSvgWindow(new JSDOM('').window as unknown as SvgWindow);
```

Without one, `sanitizeSvg` throws rather than letting an SVG through unchecked. Everything else in
the package (type sniffing, limits, metadata stripping) needs no DOM.
