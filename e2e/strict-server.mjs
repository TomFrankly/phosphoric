/** The build under the policy a Notion custom block runs with: sandboxed, with no frames, workers or inline scripts. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const POLICY = ["default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "worker-src 'none'", "child-src 'none'", "frame-src 'none'", "object-src 'none'", "img-src 'self' data:", "font-src 'self' data:"].join('; ')

createServer(async (request, response) => {
	const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname))
	if (path === '/host') return response.setHeader('content-type', 'text/html').end('<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="/" style="border:0;width:100vw;height:100vh"></iframe>')
	try {
		const body = await readFile(join(dist, path === '/' ? 'index.html' : path))
		response.setHeader('content-type', TYPES[extname(path)] ?? 'text/html').setHeader('content-security-policy', POLICY).end(body)
	} catch {
		response.writeHead(404).end()
	}
}).listen(5435)
