import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({
	// Relative paths, so the build runs from any folder.
	base: './',
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' })],
	server: { port: Number(process.env.PORT) || 5433, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
