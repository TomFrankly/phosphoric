/**
 * The check in front of everything a Vite plugin serves from the dev server. A plugin's own
 * middleware runs before Vite's host check, so without this a website that points its own name at
 * this machine (DNS rebinding) could call it as if it were the app's page.
 *
 *   server.middlewares.use('/__app/save', guarded(server, (req, res, next) => { … }, { ownPages: true }))
 *
 * - A request under a host name Vite wouldn't answer is passed on, and Vite refuses it with its own
 *   message (`server.allowedHosts` adds a name, as for the rest of the app).
 * - `ownPages: true` also refuses a request another site's page sends (403).
 * - A handler that throws, or rejects, fails its one request; it can't end the dev server.
 */
import { isIP } from 'node:net'

/** Whether Vite answers this Host header: the same rule as its own check, for the dev server or `preview`. */
export function hostAllowed(config, host, preview = false) {
	const { allowedHosts = [], https } = (preview ? config.preview : config.server) ?? {}
	// Vite makes no check over https: a rebound name has no certificate.
	if (allowedHosts === true || https) return true
	const given = (host ?? '').trim()
	if (!given) return false
	if (given[0] === '[') return isIP(given.slice(1, given.indexOf(']'))) === 6
	const name = given.split(':')[0]
	if (isIP(name) === 4 || name === 'localhost' || name.endsWith('.localhost')) return true
	if ((config.additionalAllowedHosts ?? []).includes(name)) return true
	return allowedHosts.some((allowed) => allowed === name || (allowed[0] === '.' && (allowed.slice(1) === name || name.endsWith(allowed))))
}

/** Whether a request comes from a page on this server, or from no page at all (a script, curl). */
export function fromOwnPage(req) {
	const site = req.headers['sec-fetch-site']
	if (site) return site === 'same-origin'
	const { origin, host } = req.headers
	if (!origin) return true
	try {
		return new URL(origin).host === host
	} catch {
		return false
	}
}

/** `handle` behind the check. `preview` when `server` is `vite preview`'s. */
export function guarded(server, handle, { ownPages = false, preview = false } = {}) {
	return async (req, res, next) => {
		if (!hostAllowed(server.config, req.headers.host, preview)) return next()
		if (ownPages && !fromOwnPage(req)) {
			res.statusCode = 403
			res.setHeader('content-type', 'application/json')
			return res.end(JSON.stringify({ error: 'Only this app’s own pages can ask for this.' }))
		}
		try {
			await handle(req, res, next)
		} catch (e) {
			if (res.headersSent) return res.destroy()
			// An address that can't be read (`/%`) is the request's fault, not the plugin's.
			if (!(e instanceof URIError || e?.code === 'ERR_INVALID_URL')) return next(e)
			res.statusCode = 400
			res.end()
		}
	}
}
