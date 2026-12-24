/**
 * Upload in a picker of pictures (the picture picker's, the icon picker's). With the app's
 * `onupload`, the file goes to the app, which stores it and picks it. Without one, nowhere keeps
 * the file, so the picture is kept inside the document as a `data:` URL (an object URL would be
 * gone after a reload): only a raster picture, read from its bytes, and only a small one
 * (`INLINE_PICTURE_MAX_BYTES`, 1 MB). An SVG, a file that isn't what it's named, or a bigger
 * picture is turned away with the usual message, by the upload rule, before anything is made.
 */
import { formatBytes, INLINE_PICTURE_MAX_BYTES, pictureDataUrl, type MetadataLevel, type UploadRule } from '@parasolui/uploads'

/** What Upload says it takes when the app stores the file. */
export const PICTURES_ABOUT = 'Supported formats: JPG, PNG, WebP, GIF, SVG'

/** The rule for a picture the app stores: one, of any kind a page draws. */
export const PICTURE_RULE: UploadRule = { kinds: ['image', 'svg'], maxFiles: 1 }

/** The rule for a picture kept in the document: one raster picture, at most 1 MB. */
export const INLINE_PICTURE_RULE: UploadRule = { kinds: ['image'], maxFiles: 1, maxBytes: INLINE_PICTURE_MAX_BYTES }

export type PictureUpload = { about: string; rule?: UploadRule; onfile: (file: File) => void | Promise<void> }

/**
 * Upload for a picker: the file to `onupload` when the app gives one, else to `keep` as a data URL.
 * It's checked and cleaned first; `metadata` says what of a photo's own goes (its location, by default).
 */
export function pictureUpload(onupload: ((file: File) => void) | undefined, keep: (src: string, file: File) => void, metadata?: MetadataLevel): PictureUpload {
	if (onupload) return { about: PICTURES_ABOUT, onfile: onupload, ...(metadata && { rule: { ...PICTURE_RULE, metadata } }) }
	return {
		about: `Supported formats: JPG, PNG, WebP, GIF, up to ${formatBytes(INLINE_PICTURE_MAX_BYTES)}`,
		rule: metadata ? { ...INLINE_PICTURE_RULE, metadata } : INLINE_PICTURE_RULE,
		onfile: async (file) => {
			const src = await pictureDataUrl(file)
			if (src) keep(src, file)
		},
	}
}
