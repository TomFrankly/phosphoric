/** A recording built into the app as a data address: Notion's blocks can load none from outside. */
export function decoded(url: string, rate = 44100): Promise<AudioBuffer> {
	const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
	return new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.buffer)
}
