import { defineConfig } from '@playwright/test'

// Tests the block's build, on its own made-up pages and in Notion's dev shell: run `npm run notion:build` first.
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	workers: 3,
	timeout: 60_000,
	use: {
		viewport: { width: 1100, height: 760 },
		launchOptions: { executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
	},
	webServer: [
		{ command: 'npm run notion:preview', cwd: '..', port: 5436, reuseExistingServer: true },
		{ command: 'node node_modules/@notionhq/custom-blocks-dev-shell/bin/cli.js --worker . --port 9880', port: 9880, reuseExistingServer: true },
	],
})
