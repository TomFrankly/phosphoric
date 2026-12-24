/**
 * API keys for sources. A plugin never sees where keys are kept: the core reads a source's key
 * from the app's KeyStore and adds it to that source's requests only (plugin.ts). Keys never go
 * into results, raw data or error messages.
 *
 * `vaultKeyStore` is the default store: keys
 * kept on this device only, in IndexedDB, encrypted with AES-GCM under a key the browser holds and
 * won't hand out (a non-extractable CryptoKey), so the saved data can't be read outside this app in
 * this browser. In a browser with no IndexedDB, keys work until the page closes.
 *
 * Each save is added to what's stored at that moment, so two tabs can each add a key. Keys that
 * can't be read are never written over: the save rejects, and so does one the browser couldn't
 * keep (its storage is full), so show the error by the field.
 */

export type KeyStore = {
	/** A source's key, or '' when it has none. */
	read(sourceId: string): Promise<string>
	/** Saves a source's key; '' removes it. Rejects when it couldn't be saved. */
	write(sourceId: string, key: string): Promise<void>
}

/** A store that keeps keys in memory only: tests, and apps that don't save keys. */
export function memoryKeyStore(start: Record<string, string> = {}): KeyStore {
	const keys = new Map(Object.entries(start))
	return {
		read: async (id) => keys.get(id) ?? '',
		write: async (id, key) => void (key ? keys.set(id, key) : keys.delete(id)),
	}
}

type Sealed = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }
type Vault = { key: CryptoKey; sealed?: Sealed }

const newVaultKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])

async function seal(key: CryptoKey, keys: Record<string, string>): Promise<Sealed> {
	const iv = crypto.getRandomValues(new Uint8Array(12))
	const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(keys)))
	return { iv, data }
}

async function unseal(key: CryptoKey, s: Sealed): Promise<Record<string, string>> {
	const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, key, s.data)
	return JSON.parse(new TextDecoder().decode(plain)) as Record<string, string>
}

/** What to say about keys that are there but can't be read. */
const UNREADABLE = 'The saved API keys couldn’t be read. Reload the page and try again.'

/** The encrypted on-device store, in its own IndexedDB database (one per app: pass the app's name). */
export function vaultKeyStore(dbName = 'parasol-source-keys'): KeyStore {
	if (typeof indexedDB === 'undefined') return memoryKeyStore()
	const STORE = 'vault'
	const RECORD = 'keys'
	let opened: Promise<IDBDatabase> | null = null
	const db = () =>
		(opened ??= new Promise<IDBDatabase>((resolve, reject) => {
			const req = indexedDB.open(dbName, 1)
			req.onupgradeneeded = () => req.result.createObjectStore(STORE)
			req.onsuccess = () => resolve(req.result)
			req.onerror = () => reject(req.error)
		}).catch((e: unknown) => {
			opened = null // the next call tries again
			throw e
		}))
	async function stored(): Promise<Vault | undefined> {
		const d = await db()
		return new Promise((resolve, reject) => {
			const req = d.transaction(STORE).objectStore(STORE).get(RECORD) as IDBRequest<Vault | undefined>
			req.onsuccess = () => resolve(req.result)
			req.onerror = () => reject(req.error)
		})
	}
	/** Stores `next`, unless another tab has saved since `seen` was read: then false, and nothing changes. */
	async function replace(seen: Vault | undefined, next: Vault): Promise<boolean> {
		const d = await db()
		return new Promise((resolve, reject) => {
			const tx = d.transaction(STORE, 'readwrite')
			const store = tx.objectStore(STORE)
			let put = false
			// The whole transaction, not the request: a full disk can turn it down at the end.
			tx.oncomplete = () => resolve(put)
			tx.onabort = () => reject(tx.error ?? new Error('The API key couldn’t be saved.'))
			const now = store.get(RECORD) as IDBRequest<Vault | undefined>
			now.onsuccess = () => {
				if (String(now.result?.sealed?.iv) !== String(seen?.sealed?.iv)) return
				store.put(next, RECORD)
				put = true
			}
		})
	}
	const open = (v: Vault | undefined): Promise<Record<string, string>> | Record<string, string> =>
		v?.sealed
			? unseal(v.key, v.sealed).catch((cause: unknown) => {
					throw new Error(UNREADABLE, { cause })
				})
			: {}
	return {
		async read(id) {
			return (await open(await stored()))[id] ?? ''
		},
		async write(id, key) {
			for (;;) {
				const seen = await stored()
				const { [id]: _, ...rest } = await open(seen)
				const k = seen?.key ?? (await newVaultKey())
				if (await replace(seen, { key: k, sealed: await seal(k, key ? { ...rest, [id]: key } : rest) })) return
			}
		},
	}
}
