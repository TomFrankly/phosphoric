/**
 * Whether the browser thinks it's online, kept up to date (`@parasolui/ui/sync`).
 * `navigator.onLine` is a hint (true can still mean a dead network), so treat a failed fetch as
 * the real signal and this as the reason to show: "Offline" beats "Couldn't load".
 *
 *   {#if !connection.online}<Notice tone="warn" icon="lucide:wifi-off">Offline. Showing what's loaded.</Notice>{/if}
 */
class Connection {
	// Outside a browser (SSR, Node tests) it reads as online and listens for nothing.
	online = $state(typeof navigator === 'undefined' ? true : navigator.onLine)

	constructor() {
		if (typeof addEventListener === 'undefined') return
		addEventListener('online', () => (this.online = true))
		addEventListener('offline', () => (this.online = false))
	}
}

export const connection = new Connection()
