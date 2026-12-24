import { getContext, setContext } from 'svelte'

// The ids that tie a kit Select's trigger to its list, which Bits UI leaves unlinked: the list is
// named by the trigger (aria-labelledby), and the trigger points at the list while it's open
// (aria-controls), as the APG select-only combobox does.

export class SelectIds {
	trigger = $state('')
	readonly content: string
	readonly open: () => boolean
	constructor(uid: string, open: () => boolean) {
		this.trigger = `${uid}-trigger`
		this.content = `${uid}-content`
		this.open = open
	}
}

const KEY = Symbol('parasol-select-ids')
export const setSelectIds = (ids: SelectIds) => setContext(KEY, ids)
export const selectIds = () => getContext<SelectIds | undefined>(KEY)
