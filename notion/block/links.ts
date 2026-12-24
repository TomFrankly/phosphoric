/** Notion's frame lets a page open no windows, so every way a link can be opened goes to `go`. */
const web = (href: string) => /^(https?|mailto):/i.test(href)

export function followLinks(go: (url: string) => void): void {
	window.open = (url) => {
		const href = String(url ?? '')
		if (web(href)) go(href)
		return null
	}
	// Last in line, so whatever the editor does with a click comes first.
	window.addEventListener('click', (e) => {
		if (e.defaultPrevented || !(e.target instanceof Element)) return
		const link = e.target.closest<HTMLAnchorElement>('a[href]')
		if (!link || !web(link.href) || link.isContentEditable) return
		e.preventDefault()
		go(link.href)
	})
}
