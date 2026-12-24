/** The document inside the glass, on Notion's pages. */
import { open } from '../../src/screen/screen'
import { followLinks } from './links'
import { NotionPages } from './notion-pages'

void window.parent.phosphoricNotion!.then(
	({ rows, bodies }) => {
		const store = new NotionPages(rows, bodies)
		followLinks((url) => void store.follow(url))
		open(store)
	},
	(e: Error) => {
		console.error(e)
		document.body.textContent = `Notion couldn’t start the block. ${e.message}`
	},
)
