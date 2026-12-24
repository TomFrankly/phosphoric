/**
 * Writes the kit's emoji list, assets/emoji/emoji.json, from Unicode's own data: the characters,
 * their order and their groups from emoji-test.txt, the English names and search words from CLDR.
 * Skin tone variants are left out, as in the icon picker's grid.
 *
 *   node packages/ui/scripts/emoji.mjs
 *
 * Needs the network. To take a newer Unicode, raise both versions together (a CLDR release names the
 * emoji of one Unicode version), and only once phones and computers draw its emoji: one the device
 * can't draw shows as an empty box.
 *
 * Each emoji is one string, `emoji|name|other words`, read by src/icon-value/sources.ts.
 */
import { writeFileSync } from 'node:fs'

const EMOJI = '17.0'
const CLDR = '48.2.0'

const CLDR_FILES = `https://raw.githubusercontent.com/unicode-org/cldr-json/${CLDR}/cldr-json`
const get = async (url) => {
	const res = await fetch(url)
	if (!res.ok) throw new Error(`${url}: ${res.status}`)
	return res.text()
}
const [test, own, derived] = await Promise.all([
	get(`https://unicode.org/Public/${EMOJI}.0/emoji/emoji-test.txt`),
	get(`${CLDR_FILES}/cldr-annotations-full/annotations/en/annotations.json`),
	get(`${CLDR_FILES}/cldr-annotations-derived-full/annotationsDerived/en/annotations.json`),
])
if (!test.includes(`# Version: ${EMOJI}\n`)) throw new Error(`emoji-test.txt isn't version ${EMOJI}`)

const bare = (text) => text.replaceAll('\uFE0F', '')
const said = new Map()
for (const set of [JSON.parse(derived).annotationsDerived.annotations, JSON.parse(own).annotations.annotations]) for (const [emoji, a] of Object.entries(set)) said.set(bare(emoji), a)

const words = (text) => text.toLowerCase().split(/[\s\-_.,;:!?'"“”()[\]{}|]+/).filter(Boolean)

const groups = []
for (const line of test.split('\n')) {
	const group = /^# group: (.+)$/.exec(line)
	if (group) groups.push({ label: group[1], emoji: [] })
	const m = /^([0-9A-F ]+?) *; fully-qualified/.exec(line)
	if (!m || /\b1F3F[B-F]\b/.test(m[1])) continue
	const emoji = String.fromCodePoint(...m[1].split(' ').map((h) => parseInt(h, 16)))
	const a = said.get(bare(emoji))
	if (!a?.tts?.[0]) throw new Error(`CLDR ${CLDR} has no name for ${emoji} (${m[1]})`)
	const name = a.tts[0]
	const inName = new Set(words(name))
	const others = [...new Set((a.default ?? []).flatMap(words))].filter((w) => !inName.has(w))
	groups.at(-1).emoji.push([emoji, name, others.join(' ')].join('|'))
}
const shown = groups.filter((g) => g.emoji.length)

const notice = `Unicode Emoji ${EMOJI} and CLDR ${CLDR}, © 1991-2026 Unicode, Inc., under the Unicode License V3: https://www.unicode.org/license.txt`
const text = `{
	"notice": ${JSON.stringify(notice)},
	"groups": [
${shown.map((g) => `		{ "label": ${JSON.stringify(g.label)}, "emoji": [\n${g.emoji.map((e) => `			${JSON.stringify(e)}`).join(',\n')}\n		] }`).join(',\n')}
	]
}
`
writeFileSync(new URL('../assets/emoji/emoji.json', import.meta.url), text)
console.log(`emoji: wrote ${shown.reduce((n, g) => n + g.emoji.length, 0)} in ${shown.length} groups`)
