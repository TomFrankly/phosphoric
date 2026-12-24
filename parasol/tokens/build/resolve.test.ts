// @vitest-environment node
/** Loading, ref resolution and theme combination. */
import { describe, expect, it } from 'vitest'
import { fixture, sources } from './__fixtures__/load.test-helper'
import { combineThemes, parseTokens, resolveRefs, resolveTokens, resolverFiles } from './index'
import type { ResolverDoc, TokenDef } from './types'

const defs = (doc: unknown, source = 'test.json') => parseTokens(doc, { source, tier: 'semantic' })
const view = (doc: unknown) => new Map(defs(doc).map((d) => [d.path, d] as [string, TokenDef]))
const resolveDoc = (doc: unknown) => resolveRefs(view(doc))

describe('parseTokens', () => {
	it('flattens groups, inherits $type and builds CSS names', () => {
		const out = defs({
			$type: 'color',
			gray: { 700: { $value: '#4a4a4a' } },
			text: {
				$extensions: { 'com.parasolui': { css: '--' } },
				'muted-foreground': { $value: '{gray.700}', $description: 'Secondary text' },
			},
			motion: {
				duration: {
					$type: 'duration',
					$extensions: { 'com.parasolui': { css: '--parasol-duration' } },
					fast: { $value: { value: 120, unit: 'ms' } },
				},
			},
			ring: { $value: '#000', $extensions: { 'com.parasolui': { css: '--focus-ring', contrast: 3 } } },
		})
		expect(out.map((d) => [d.path, d.type ?? d.groupType, d.cssName])).toEqual([
			['gray.700', 'color', '--gray-700'],
			['text.muted-foreground', 'color', '--muted-foreground'],
			['motion.duration.fast', 'duration', '--parasol-duration-fast'],
			['ring', 'color', '--focus-ring'],
		])
		expect(out[1].description).toBe('Secondary text')
		expect(out[3].extras).toEqual({ css: '--focus-ring', contrast: 3 })
		expect(out.every((d) => d.source === 'test.json' && d.tier === 'semantic')).toBe(true)
	})

	it('refuses what it would otherwise drop silently', () => {
		expect(() => defs({ a: { $valu: 1 } })).toThrow('test.json: a: unknown key $valu')
		expect(() => defs({ a: { $extends: '{b}', x: { $value: 1 } } })).toThrow('$extends (not supported by this generator yet)')
		expect(() => defs({ 'a.b': { $value: 1, $type: 'number' } })).toThrow("a name can't contain . { or } (a.b)")
		expect(() => defs({ a: { $value: 1, $type: 'number', b: { $value: 2 } } })).toThrow("a token can't have children (b)")
		expect(() => defs({ a: 4 })).toThrow('a must be a token or a group')
		expect(() => defs({ a: { $value: 1, $extensions: { 'com.parasolui': { css: 'nope' } } } })).toThrow('bad CSS name nope')
		expect(() => defs([])).toThrow('a token file must be a JSON object')
	})
})

describe('resolveRefs', () => {
	it('resolves chains, refs inside composites, and takes the type of the target', () => {
		const out = resolveDoc(fixture('refs/chain.json'))
		const px4 = { value: 4, unit: 'px' }
		expect(out.get('a')).toEqual({ value: px4, type: 'dimension' })
		expect(out.get('b')).toEqual({ value: px4, type: 'dimension' })
		expect(out.get('pad')).toEqual({
			type: 'shadow',
			value: { color: '#000000', offsetX: px4, offsetY: px4, blur: px4, spread: { value: 0, unit: 'px' } },
		})
		// DTCG: a pure alias without its own $type takes its target's, before the group's $type.
		expect(out.get('typed-alias')).toEqual({ value: '#000000', type: 'color' })
		expect(() => resolveDoc({ ink: { $type: 'color', $value: '#000' }, x: { $type: 'dimension', $value: '{ink}' } })).toThrow('x: is dimension but refers to {ink}, a color')
		expect(resolveDoc({ ink: { $type: 'color', $value: '#000' }, x: { $value: '{ink}' } }).get('x')).toEqual({ value: '#000', type: 'color' })
	})

	it('errors on a cycle and names it', () => {
		expect(() => resolveDoc(fixture('refs/cycle.json'))).toThrow('ref cycle: a → b → c → a')
		expect(() => resolveDoc(fixture('refs/self.json'))).toThrow('ref cycle: a → a')
		expect(() => resolveDoc(fixture('refs/cycle-in-composite.json'))).toThrow('ref cycle: s → x → s')
	})

	it('errors on a missing target, with the chain that led there', () => {
		expect(() => resolveDoc(fixture('refs/missing.json'))).toThrow("b: refers to {nowhere.at-all}, which doesn't exist (via a → b)")
	})

	it('errors on refs inside a longer string and on tokens with no type', () => {
		expect(() => resolveDoc({ a: { $type: 'dimension', $value: '{b} + 2px' }, b: { $type: 'dimension', $value: '2px' } })).toThrow('refs must be the whole string')
		expect(() => resolveDoc({ a: { $value: 4 } })).toThrow('a: has no $type')
	})

	it('names the theme in errors', () => {
		expect(() => resolveRefs(view(fixture('refs/cycle.json')), 'dark')).toThrow('ref cycle (dark): a → b → c → a')
	})
})

describe('theme combination', () => {
	it('lists the files a resolver needs', () => {
		expect(resolverFiles(sources('basic').resolver)).toEqual([
			'primitive/color.json',
			'primitive/motion.json',
			'semantic/motion.json',
			'component/button.json',
			'semantic/color.light.json',
			'semantic/color.dark.json',
		])
	})

	it('gives each theme the sets plus its own context, in resolution order', () => {
		const { resolver, files } = sources('basic')
		const { themes, defaultTheme, views } = combineThemes(resolver, files)
		expect(themes).toEqual(['light', 'dark'])
		expect(defaultTheme).toBe('light')
		const order = [...views.light.keys()]
		expect(order.indexOf('gray.700')).toBeLessThan(order.indexOf('text.muted-foreground'))
		expect(order.indexOf('text.muted-foreground')).toBeLessThan(order.indexOf('button.text'))
		expect(views.light.get('text.muted-foreground').value).toBe('{gray.700}')
		expect(views.dark.get('text.muted-foreground').value).toBe('{gray.300}')
		expect(views.dark.get('text.muted-foreground').source).toBe('semantic/color.dark.json')
		expect(views.light.get('button.text').tier).toBe('component')
		expect(views.light.get('gray.700').tier).toBe('primitive')
	})

	it('resolves per theme and marks what is themed, including through refs', () => {
		const { resolver, files } = sources('basic')
		const set = resolveTokens(resolver, files)
		const t = (p: string) => set.byPath.get(p)
		expect(t('text.muted-foreground').values).toEqual({ light: '#4a4a4a', dark: '#c4c4c4' })
		expect(t('text.muted-foreground').themed).toBe(true)
		// In both theme files with the same value: not themed.
		expect(t('fill.primary-solid').themed).toBe(false)
		// Same definition in both themes, but it points at a themed token.
		expect(t('button.text').themed).toBe(true)
		expect(t('button.shadow').themed).toBe(true)
		expect(t('button.bg').themed).toBe(false)
		expect(t('gray.700').themed).toBe(false)
		expect(t('button.text').aliasOf).toEqual({ light: 'text.muted-foreground', dark: 'text.muted-foreground' })
		expect(t('edge.hair').aliasOf).toEqual({ light: 'shade.hair', dark: undefined })
	})

	it('lets later sources override earlier ones', () => {
		const resolver: ResolverDoc = {
			sets: {
				primitive: { sources: [{ gray: { $type: 'color', 1: { $value: '#111111' }, 2: { $value: '#222222' } } }] },
				semantic: { sources: [{ $ref: 'a.json' }, { $ref: 'b.json' }] },
			},
		}
		const files = {
			'a.json': { $type: 'color', fg: { $value: '{gray.1}' }, bg: { $value: '{gray.1}' } },
			'b.json': { $type: 'color', fg: { $value: '{gray.2}' } },
		}
		const set = resolveTokens(resolver, files)
		expect(set.byPath.get('fg').values.light).toBe('#222222')
		expect(set.byPath.get('bg').values.light).toBe('#111111')
		// No theme modifier: the default themes, all alike.
		expect(set.themes).toEqual(['light', 'dark'])
		expect(set.tokens.some((x) => x.themed)).toBe(false)
	})

	it('refuses themes that define different tokens, types or names', () => {
		const base = () => sources('basic')
		let s = base()
		delete (s.files['semantic/color.dark.json'] as any).edge
		expect(() => resolveTokens(s.resolver, s.files)).toThrow('theme dark is missing edge.hair')
		s = base()
		;(s.files['semantic/color.dark.json'] as any).edge.hair = { $type: 'dimension', $value: '1px' }
		expect(() => resolveTokens(s.resolver, s.files)).toThrow('edge.hair: its $type differs between themes (light: color, dark: dimension)')
		s = base()
		;(s.files['semantic/color.dark.json'] as any).edge.$extensions['com.parasolui'].css = '--other-edge'
		expect(() => resolveTokens(s.resolver, s.files)).toThrow('edge.hair: its CSS name differs between themes')
	})

	it('checks the resolver itself', () => {
		const { resolver, files } = sources('basic')
		expect(() => resolveTokens({ ...resolver, modifiers: { ...resolver.modifiers, density: { contexts: { a: [], b: [] } } } }, files)).toThrow('density b needs selectors')
		expect(() => resolveTokens({ ...resolver, modifiers: { ...resolver.modifiers, density: { contexts: { a: [] }, default: 'z' } } }, files)).toThrow("the density modifier's default z isn't one of a")
		expect(() => resolveTokens({ ...resolver, resolutionOrder: [{ $ref: '#/sets/nope' }] }, files)).toThrow("#/sets/nope doesn't exist")
		const { 'primitive/color.json': _, ...missing } = files
		expect(() => resolveTokens(resolver, missing)).toThrow("sets.primitive needs primitive/color.json, which wasn't loaded")
		expect(() => resolveTokens({ sets: { extras: { sources: [] } } }, {})).toThrow('say which tier set extras is')
		expect(() => resolveTokens({ ...resolver, modifiers: { theme: { ...resolver.modifiers.theme, default: 'sepia' } } }, files)).toThrow("default theme sepia isn't one of light, dark")
	})

	it('keeps tiers pointing down: primitive → semantic is an error', () => {
		const resolver: ResolverDoc = {
			sets: {
				primitive: { sources: [{ $ref: 'p.json' }] },
				semantic: { sources: [{ $ref: 's.json' }] },
			},
		}
		const files = { 'p.json': { $type: 'color', gray: { $value: '{fg}' } }, 's.json': { $type: 'color', fg: { $value: '#000' } } }
		expect(() => resolveTokens(resolver, files)).toThrow('gray (primitive) refers to fg (semantic)')
		expect(() => resolveTokens(resolver, files, { strictTiers: false })).not.toThrow()
	})

	it('refuses two tokens with one CSS name', () => {
		const resolver: ResolverDoc = { sets: { semantic: { sources: [{ $type: 'color', a: { b: { $value: '#000' } }, 'a-b': { $value: '#111' } }] } } }
		expect(() => resolveTokens(resolver, {})).toThrow('a-b and a.b both want --a-b')
	})
})
