import { defineConfig } from '@playwright/test'

// Tests the build: run `npm run build` first. CHROMIUM names a browser to use in place of Playwright's own.
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	workers: 3,
	timeout: 45_000,
	use: {
		baseURL: 'http://localhost:5434',
		viewport: { width: 1000, height: 700 },
		launchOptions: { executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
	},
	webServer: [
		{ command: 'npx vite preview --port 5434 --strictPort', port: 5434, reuseExistingServer: true },
		{ command: 'node e2e/strict-server.mjs', port: 5435, reuseExistingServer: true },
	],
})
