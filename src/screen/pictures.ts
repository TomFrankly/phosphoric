/** Pictures are kept inside the page, so each is made small enough for the browser's storage. */
const WIDEST = 720

export async function shrink(file: File): Promise<string> {
	if (!file.type.startsWith('image/')) throw new Error('Only pictures can be added here')
	const url = URL.createObjectURL(file)
	try {
		const img = new Image()
		img.src = url
		await img.decode()
		const by = Math.min(1, WIDEST / (img.naturalWidth || WIDEST))
		const canvas = document.createElement('canvas')
		canvas.width = Math.max(1, Math.round((img.naturalWidth || WIDEST) * by))
		canvas.height = Math.max(1, Math.round((img.naturalHeight || WIDEST) * by))
		canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
		return canvas.toDataURL('image/jpeg', 0.72)
	} finally {
		URL.revokeObjectURL(url)
	}
}
