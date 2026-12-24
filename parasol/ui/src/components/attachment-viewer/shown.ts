/**
 * A file shown once and kept: `showFileUrl` runs `showFile` (@parasolui/uploads/show) and makes
 * the object URL of the blob it hands back, so an app can cache the result per attachment and give
 * it to AttachmentViewer's `shown` each time that attachment opens, with no new read or URL.
 *
 *   const shown = await showFileUrl(bytes, 'Report.pdf')   // keep it, keyed by the attachment
 *   <AttachmentViewer shown={shown} name="Report.pdf" />
 *   URL.revokeObjectURL(shown.url)                        // when the app drops it from its cache
 *
 * The viewer takes `shown.url` as it is only from an object this function made (a WeakSet records
 * them). Anything else handed to `shown` is treated as raw bytes and goes through `showFile` again,
 * with a URL of the viewer's own, so a URL that didn't come from `showFile` is never drawn.
 */
import { showFile, type Shown } from '@parasolui/uploads/show'

/** `showFile`'s result and the object URL of its blob. The app that asked for it revokes the URL. */
export type ShownFile = Shown & { readonly url: string }

const made = new WeakSet<object>()

/** A class, not a plain object, so a `$state` holding one keeps it as it is (Svelte proxies only plain objects). */
class Showing implements ShownFile {
	constructor(
		readonly as: Shown['as'],
		readonly blob: Blob,
		readonly url: string,
	) {
		Object.freeze(this)
	}
}

/** Shows `raw` (a file named `name`) safely and makes the URL to draw it from. */
export async function showFileUrl(raw: Blob, name: string = raw instanceof File ? raw.name : ''): Promise<ShownFile> {
	const shown = await showFile(raw, name)
	// link-ok: an object URL of showFile's blob, typed so the browser draws it and runs nothing.
	const out = new Showing(shown.as, shown.blob, URL.createObjectURL(shown.blob))
	made.add(out)
	return out
}

/** Whether `shown` came from `showFileUrl`, so its URL can be drawn as it is. */
export const isShownFile = (shown: unknown): boolean => typeof shown === 'object' && shown !== null && made.has(shown)
