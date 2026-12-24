/** The block's build: the app's own code, started on Notion's pages in place of the browser's (main.ts). */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
	root: here('.'),
	base: './',
	publicDir: false,
	plugins: [svelte({ configFile: false }), tailwindcss(), parasol({ icons: here('../../src/app-icons.ts') })],
	optimizeDeps: { entries: ['index.html'] },
	server: { port: Number(process.env.PORT) || 5436, strictPort: true, fs: { allow: [here('../..')] } },
	build: { target: 'esnext', modulePreload: { polyfill: false }, outDir: here('./dist'), emptyOutDir: true },
})
