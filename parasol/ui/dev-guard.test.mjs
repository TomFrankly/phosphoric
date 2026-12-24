// @vitest-environment node
// What a plugin serves from the dev server, asked over real HTTP the way another website would.
import { request } from 'node:http'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fromOwnPage, guarded, hostAllowed } from './dev-guard.mjs'

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'parasol-guard-')))
let server
let port
const plugin = {
	name: 'guard-test',
	configureServer(s) {
		s.middlewares.use('/open', guarded(s, (_req, res) => res.end('open')))
		s.middlewares.use('/own', guarded(s, (_req, res) => res.end('own'), { ownPages: true }))
		s.middlewares.use('/throws', guarded(s, async () => { throw new Error('broken') }))
		s.middlewares.use('/decodes', guarded(s, async (req, res) => res.end(decodeURIComponent(req.url))))
	},
}
beforeAll(async () => {
	server = await createServer({ configFile: false, root: dir, logLevel: 'silent', appType: 'custom', plugins: [plugin], server: { host: '127.0.0.1', port: 0, ws: false, hmr: false, allowedHosts: ['.tunnel.example'] } })
	await server.listen()
	port = server.httpServer.address().port
})
afterAll(async () => {
	await server?.close()
	rmSync(dir, { recursive: true, force: true })
})

const ask = (path, headers = {}) =>
	new Promise((done, fail) => {
		const req = request({ host: '127.0.0.1', port, path, headers }, (res) => {
			let body = ''
			res.on('data', (c) => (body += c))
			res.on('end', () => done({ status: res.statusCode, body }))
		})
		req.on('error', fail)
		req.end()
	})

describe('guarded', () => {
	it('answers under the names Vite answers', async () => {
		for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`, `docs.localhost:${port}`, 'x.tunnel.example']) expect(await ask('/open', { host }), host).toEqual({ status: 200, body: 'open' })
	})
	it('leaves a website that points its own name at this machine to Vite, which refuses it', async () => {
		for (const path of ['/open', '/own']) {
			const host = `evil.example:${port}`
			const r = await ask(path, { host, origin: `http://${host}` })
			expect(r.status).toBe(403)
			expect(r.body).toContain('allowedHosts')
		}
	})
	it('refuses another site’s page where only the app’s own pages may ask', async () => {
		const host = `localhost:${port}`
		expect((await ask('/own', { host, 'sec-fetch-site': 'cross-site' })).status).toBe(403)
		expect((await ask('/own', { host, 'sec-fetch-site': 'same-site' })).status).toBe(403)
		expect((await ask('/own', { host, origin: 'https://evil.example' })).status).toBe(403)
		expect((await ask('/own', { host, origin: 'null' })).status).toBe(403)
		expect((await ask('/own', { host, 'sec-fetch-site': 'same-origin' })).status).toBe(200)
		expect((await ask('/own', { host, origin: `http://${host}` })).status).toBe(200)
	})
	it('fails one request, not the server, when a handler throws', async () => {
		const host = `localhost:${port}`
		expect((await ask('/throws', { host })).status).toBe(500)
		expect((await ask('/decodes/%', { host })).status).toBe(400)
		expect((await ask('/open', { host })).status).toBe(200)
	})
})

describe('hostAllowed', () => {
	it('follows the config', () => {
		expect(hostAllowed({ server: { allowedHosts: true } }, 'evil.example')).toBe(true)
		expect(hostAllowed({ server: { allowedHosts: [], https: {} } }, 'evil.example')).toBe(true)
		expect(hostAllowed({ server: { allowedHosts: [] }, additionalAllowedHosts: ['my.box'] }, 'my.box:80')).toBe(true)
		expect(hostAllowed({ server: { allowedHosts: ['.a.example'] } }, 'b.example')).toBe(false)
		expect(hostAllowed({ server: { allowedHosts: true }, preview: { allowedHosts: [] } }, 'evil.example', true)).toBe(false)
		for (const host of [undefined, '', '[evil', '[evil]', 'localhost.evil.example', '127.0.0.1.evil.example']) expect(hostAllowed({ server: { allowedHosts: [] } }, host), String(host)).toBe(false)
	})
})

it('fromOwnPage takes a request that comes from no page', () => {
	expect(fromOwnPage({ headers: { host: 'localhost' } })).toBe(true)
})
