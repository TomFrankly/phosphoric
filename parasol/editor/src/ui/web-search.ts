/**
 * Search the web for the selected words, from the page's right-click menu:
 * an address template with `%s` where the words go, as a browser's search engines
 * are written. DuckDuckGo unless the app picks another (its Settings, from `WEB_SEARCH_ENGINES`).
 */

export type WebSearchEngine = { id: string; label: string; url: string };

/** The engines an app's setting can offer, DuckDuckGo first (the default). */
export const WEB_SEARCH_ENGINES: readonly WebSearchEngine[] = [
	{ id: 'duckduckgo', label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
	{ id: 'google', label: 'Google', url: 'https://www.google.com/search?q=%s' },
	{ id: 'bing', label: 'Bing', url: 'https://www.bing.com/search?q=%s' },
];

/** The template used when the app turns the item on without one of its own. */
export const WEB_SEARCH_URL = WEB_SEARCH_ENGINES[0].url;

/** The most of the selection a search takes: the start of a long passage is what is looked up. */
const MAX_QUERY = 400;

/** The selected text as a query: its words on one line, cut to a length a search takes. */
export const searchQuery = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY).trim();

/**
 * The address that searches for `query`: the template's `%s` (or, without one, its end) becomes the
 * query, encoded. Null for a template that isn't a web address, or an empty query.
 */
export function webSearchUrl(template: string, query: string): string | null {
	const q = searchQuery(query);
	if (!q || !/^https?:\/\//i.test(template.trim())) return null;
	const words = encodeURIComponent(q);
	const t = template.trim();
	return t.includes('%s') ? t.split('%s').join(words) : t + words;
}

/** The menu item's words: the query in quotes, cut short, as a browser's menu says it. */
export function searchLabel(query: string, max = 24): string {
	const q = searchQuery(query);
	return `Search the web for “${q.length > max ? `${q.slice(0, max - 1).trimEnd()}…` : q}”`;
}
