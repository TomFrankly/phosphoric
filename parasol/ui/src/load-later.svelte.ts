/**
 * A part of a component fetched the first time it's wanted (the icon picker, the cover's picture
 * picker), so a page that only might open it doesn't carry it. `current` is the loaded value and
 * `error` the last load's failure, both reactive; `load()` fetches it (again, after a failure) and
 * `preload()` starts it ahead, on a hover or focus, without throwing.
 */
export type LoadLater<T> = {
	readonly name: string
	readonly current: T | undefined
	readonly error: unknown
	readonly loading: boolean
	load: () => Promise<T | undefined>
	preload: () => void
}

export function loadLater<M, T>(fetch: () => Promise<M>, name: string, pick: (module: M) => T): LoadLater<T> {
	let current = $state.raw<T>()
	let error = $state.raw<unknown>()
	let loading = $state.raw<Promise<T | undefined>>()
	const load = (): Promise<T | undefined> => {
		if (current !== undefined) return Promise.resolve(current)
		error = undefined
		return (loading ??= fetch().then(
			(m): T => {
				loading = undefined
				return (current = pick(m))
			},
			(err): undefined => {
				loading = undefined
				error = err
				console.error(`${name} didn't load`, err)
				return undefined
			},
		))
	}
	return {
		name,
		get current() {
			return current
		},
		get error() {
			return error
		},
		get loading() {
			return !!loading
		},
		load,
		preload: () => {
			if (current === undefined && !error) void load()
		},
	}
}
