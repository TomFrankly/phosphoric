/**
 * A picture as a file: a PNG of it for the clipboard (which every app pastes), and the name to
 * save it under. Shared by the picture actions (picture/actions.ts) and the lightbox's toolbar.
 */
export function rasterToPng(blob: Blob): Promise<Blob> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(blob);
		const image = new Image();
		image.onload = () => {
			const canvas = document.createElement('canvas');
			canvas.width = image.naturalWidth || 1;
			canvas.height = image.naturalHeight || 1;
			const context = canvas.getContext('2d');
			if (!context) {
				URL.revokeObjectURL(url);
				reject(new Error('Canvas unavailable.'));
				return;
			}
			context.drawImage(image, 0, 0);
			canvas.toBlob((png) => {
				URL.revokeObjectURL(url);
				if (png) resolve(png);
				else reject(new Error('PNG export failed.'));
			}, 'image/png');
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Image decode failed.'));
		};
		image.src = url;
	});
}

/**
 * A picture's bytes from `src`, read as `showFile` (@parasolui/uploads/show) reads any user's
 * file: retyped from what the bytes are, never from the name or the type they came with, so an
 * object URL made of `blob` never runs as a page (an HTML file is text, an SVG is cleaned).
 * `picture` is false when the bytes aren't a picture. Throws when they can't be read.
 */
export async function readPicture(src: string): Promise<{ blob: Blob; picture: boolean }> {
	// The page's own cookies go only to its own site (an app's media that needs them), never to another, which isn't told the page either.
	const response = await fetch(src, { credentials: 'same-origin', referrerPolicy: 'no-referrer' });
	if (!response.ok) throw new Error(String(response.status));
	const raw = await response.blob();
	const { showFile } = await import('@parasolui/uploads/show');
	const shown = await showFile(raw, downloadName(src, '', raw.type));
	return { blob: shown.blob, picture: shown.as === 'image' || shown.as === 'svg' };
}

export function downloadName(src: string, alt: string, mime: string): string {
	let base = '';
	try {
		// A blob or data address names nothing: the alt text does.
		const path = /^(blob|data):/i.test(src) ? '' : new URL(src).pathname.split('/').pop() || '';
		base = decodeURIComponent(path);
	} catch {
		base = '';
	}
	if (!base || base === '/') base = alt.trim() || 'image';
	if (!base.includes('.') && mime.startsWith('image/')) {
		const ext = mime.slice('image/'.length).replace('jpeg', 'jpg').split('+')[0];
		if (ext) base = `${base}.${ext}`;
	}
	return base.replace(/[^\w.\- ]+/g, '_') || 'image';
}
