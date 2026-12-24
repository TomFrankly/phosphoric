/**
 * The lightbox alone, for a page that isn't on the kit (a static site's article): plain DOM, its
 * own small stylesheet with fallbacks for the few tokens it uses, and its eight icons. No Svelte,
 * no Bits UI, no tokens.css, no icon set. Load it on the first click, so a page pays for it only
 * when a picture is opened:
 *
 *   document.addEventListener('click', async (e) => {
 *     const img = (e.target as Element).closest?.('img[data-lightbox]')
 *     if (!img) return
 *     const { openLightbox } = await import('@parasolui/ui/lightbox/standalone')
 *     openLightbox(img as HTMLImageElement)
 *   })
 *
 * An app on the kit imports `@parasolui/ui/lightbox`, which adds the `lightbox` attachment.
 */
export { createMediaLightbox, getSharedMediaLightbox, openLightbox, type LightboxImageData, type MediaLightbox } from './lightbox'
