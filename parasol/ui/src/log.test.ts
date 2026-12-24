import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanLogSettings, Logger, redact, redactString } from './log'

describe('Logger', () => {
	afterEach(() => vi.restoreAllMocks())

	it('keeps nothing and builds no data until enabled', () => {
		const l = new Logger()
		const data = vi.fn(() => ({ a: 1 }))
		l.info('sync', 'hello', data)
		expect(l.snapshot()).toEqual([])
		expect(data).not.toHaveBeenCalled()
		l.enable()
		l.info('sync', 'hello', data)
		expect(data).toHaveBeenCalledOnce()
		expect(l.snapshot()).toMatchObject([{ id: 1, level: 'info', category: 'sync', message: 'hello', data: { a: 1 } }])
	})

	it('skips levels and categories that are off, but lists the categories', () => {
		const l = new Logger().enable({ settings: { levels: { debug: false, info: true, warn: true, error: true }, off: ['rows'] } })
		const data = vi.fn(() => 1)
		l.debug('sync', 'a', data)
		l.info('rows', 'b', data)
		l.warn('sync', 'c')
		expect(l.snapshot().map((e) => e.message)).toEqual(['c'])
		expect(data).not.toHaveBeenCalled()
		expect(l.categories).toEqual(['rows', 'sync'])
		expect(l.on('debug', 'sync')).toBe(false)
		expect(l.on('warn', 'sync')).toBe(true)
	})

	it('is a ring buffer of the last `size` events, and resizes keeping the newest', () => {
		const l = new Logger({ size: 50 }).enable()
		for (let i = 0; i < 120; i++) l.info('x', `m${i}`)
		const s = l.snapshot()
		expect(s).toHaveLength(50)
		expect(s[0].message).toBe('m70')
		expect(s.at(-1)!.message).toBe('m119')
		l.configure({ size: 60 })
		expect(l.snapshot()).toHaveLength(50)
		for (let i = 120; i < 130; i++) l.info('x', `m${i}`)
		expect(l.snapshot()).toHaveLength(60)
		l.configure({ size: 50 })
		expect(l.snapshot()[0].message).toBe('m80')
		l.clear()
		expect(l.snapshot()).toEqual([])
	})

	it('copies data when kept', () => {
		const l = new Logger().enable()
		const d = { n: 1 }
		l.info('x', 'm', d)
		d.n = 2
		expect(l.snapshot()[0].data).toEqual({ n: 1 })
	})

	it('mirrors to the console only when asked', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const l = new Logger().enable()
		l.warn('x', 'quiet')
		expect(warn).not.toHaveBeenCalled()
		l.configure({ console: true })
		l.warn('x', 'loud', { a: 1 })
		expect(warn).toHaveBeenCalledWith('[x] loud', { a: 1 })
	})

	it('tells subscribers, and a throwing one breaks nothing', () => {
		const l = new Logger().enable()
		const seen: string[] = []
		l.subscribe(() => {
			throw new Error('no')
		})
		const off = l.subscribe((e) => seen.push(e.message))
		l.info('x', 'a')
		off()
		l.info('x', 'b')
		expect(seen).toEqual(['a'])
	})

	it('remembers settings under a storage key', () => {
		const store = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
		try {
			new Logger().enable({ storageKey: 'k' }).configure({ off: ['sync'], size: 70 })
			const again = new Logger().enable({ storageKey: 'k' })
			expect(again.settings.off).toEqual(['sync'])
			expect(again.settings.size).toBe(70)
			again.disable()
		} finally {
			vi.unstubAllGlobals()
		}
	})
})

describe('redact', () => {
	it('redacts secret keys and secret-looking strings', () => {
		const out = redact({ token: 'abc', password: 'x', headers: { Authorization: 'Bearer abcdefghijkl', cookie: 'a=b' }, url: '/api/x?token=s3cr3t-value&y=1', jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijk', empty: '' })
		expect(out).toEqual({ token: '[redacted]', password: '[redacted]', headers: { Authorization: '[redacted]', cookie: '[redacted]' }, url: '/api/x?token=[redacted]&y=1', jwt: '[redacted]', empty: '' })
		expect(redactString('Authorization: Bearer abcdefghijklmnop')).toBe('Authorization: Bearer [redacted]')
	})

	it('redacts secrets inside a string of JSON, an address and at the cut of a long string', () => {
		const body = JSON.stringify({ user: 'ann', password: 'hunter2-long', access_token: 'tok-12345', note: 'hi there' })
		for (const s of [body, JSON.stringify({ body })]) {
			const out = redactString(s)
			expect(out).not.toMatch(/hunter2|tok-12345/)
			expect(out).toContain('hi there')
		}
		expect(redactString('Failed: https://ann:hunter2@db.example/x?y=1')).toBe('Failed: https://[redacted]@db.example/x?y=1')
		const jwt = `eyJ${'a'.repeat(40)}.${'b'.repeat(40)}.${'c'.repeat(40)}`
		for (let at = 1880; at < 2000; at += 7) expect(String(redact(`${'x '.repeat(at / 2)}${jwt}`))).not.toContain('eyJ')
		const from = performance.now()
		for (const bit of ['"', 'a:/', 'a://', '"password"', 'eyJaaaaaa.', '?key=']) redactString(bit.repeat(20_000))
		expect(performance.now() - from).toBeLessThan(2000)
	})

	it('replaces page text with its length unless asked not to', () => {
		expect(redact({ text: 'hello', markdown: 'x', doc: { type: 'doc' }, words: 12 })).toEqual({ text: '[text, 5 characters]', markdown: '[text, 1 characters]', doc: '[document]', words: 12 })
		expect(redact({ text: 'hello' }, { text: false })).toEqual({ text: 'hello' })
	})

	it('makes any value plain and bounded', () => {
		const a: Record<string, unknown> = { m: new Map([['k', 1]]), s: new Set([1, 2]), e: new Error('boom'), f: () => 1, d: new Date(0), b: new Uint8Array(4) }
		a.self = a
		const out = redact(a) as Record<string, unknown>
		expect(out.m).toEqual({ k: 1 })
		expect(out.s).toEqual([1, 2])
		expect(out.e).toMatchObject({ name: 'Error', message: 'boom' })
		expect(out.f).toBe('[function]')
		expect(out.d).toBe('1970-01-01T00:00:00.000Z')
		expect(out.b).toBe('[4 bytes]')
		expect(out.self).toBe('[circular]')
		expect((redact(Array.from({ length: 150 }, (_, i) => i)) as unknown[]).length).toBe(101)
		expect(String(redact('x'.repeat(3000))).length).toBeLessThan(2100)
	})
})

describe('cleanLogSettings', () => {
	it('fills and clamps', () => {
		expect(cleanLogSettings({ size: 3, levels: { debug: false, nope: 1 }, off: ['a', 'a', 2] })).toEqual({ levels: { debug: false, info: true, warn: true, error: true }, off: ['a'], size: 50, console: false, redactText: true })
		expect(cleanLogSettings(null).size).toBe(500)
	})
})
