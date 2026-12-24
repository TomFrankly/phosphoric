import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// The app's own tests: the kit's in parasol/ run in the kit's repo. The Svelte plugin compiles runes in
// a store (`.svelte.ts`), so its tests run here too.
export default defineConfig({ plugins: [svelte()], test: { include: ['src/**/*.test.ts', 'notion/block/**/*.test.ts', 'scripts/**/*.test.ts'] } })
