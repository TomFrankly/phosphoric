/**
 * Every Settings page as a palette action:
 * "Appearance settings" opens Settings on its Appearance page. Built from the same page list
 * SettingsDialog draws, so a page added there is in the palette too. The rows come after the
 * things you can run that match as well (`searchLast`), and a page is found by the names of the
 * settings on it (its `keywords`).
 *
 *   actions.register(settingsActions(pages, (id) => { settingsPage = id; settingsOpen = true }))
 */
import type { Action } from '../actions'
import type { SettingsPage } from './SettingsDialog.svelte'

export type SettingsActionsOptions = {
	/** The palette's heading for them (default "Settings"). */
	group?: string
	/** The id each action gets (default `settings.<page id>`). */
	id?: (page: SettingsPage) => string
	/** Its name (default "<Page> settings"). */
	label?: (page: SettingsPage) => string
}

export function settingsActions(pages: readonly SettingsPage[], open: (page: string) => void, options: SettingsActionsOptions = {}): Action[] {
	const { group = 'Settings', id = (p) => `settings.${p.id}`, label = (p) => `${p.label} settings` } = options
	return pages.map((page) => ({
		id: id(page),
		label: label(page),
		group,
		icon: page.icon,
		aliases: page.keywords?.length ? [...page.keywords] : undefined,
		searchLast: true,
		run: () => open(page.id),
	}))
}
