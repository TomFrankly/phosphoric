/** The Worker that publishes the block. It runs nothing itself: Notion serves the built page. */
import { Worker } from '@notionhq/workers'

const worker = new Worker()
export default worker

worker.customBlock('phosphoric', {
	name: 'Phosphoric',
	description: 'Notion pages in a CRT terminal',
	path: './block',
	command: 'npx vite build',
	output: 'dist',
	slashCommand: 'phosphoric',
	dataSources: { pages: { name: 'Pages', properties: { title: { name: 'Name', type: 'title' } } } },
	grants: [
		...['page.read', 'page.insert', 'page.update'].map((action) => ({ action, resource: 'data_source:pages' })),
		// Pages' text: the SDK has no way to read or write it.
		{ action: 'network.fetch', resource: 'https://api.notion.com' },
		// Stills of YouTube videos.
		{ action: 'network.fetch', resource: 'https://i.ytimg.com' },
	],
})
