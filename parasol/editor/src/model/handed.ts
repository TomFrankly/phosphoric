/**
 * The JSON an editor hands back, known again when it comes back. An app often keeps a page's JSON
 * in Svelte state (MemorySource's `bodies`), so what comes back as the `doc` prop is a deep proxy
 * of it: reading that whole (to compare it, to open the page again) makes a signal per node, which
 * on a long page costs more than the read itself, and its own save coming back is read whole
 * after every pause in typing.
 *
 * `markHanded(json, doc)` puts the JSON itself on it under a symbol that isn't writable, so a
 * Svelte proxy passes it through untouched (no signal, no proxy), and keeps the document it was
 * made from. `handedRaw(input)` gives that plain JSON back from the proxy or the JSON alike, and
 * `handedDoc(raw)` the document. Not enumerable and keyed by a symbol, so JSON.stringify,
 * structuredClone and `$state.snapshot` never see it: the saved page is the same.
 */
import type { Node } from 'prosemirror-model';

const RAW = Symbol.for('editor.handed');
const docs = new WeakMap<object, Node>();

export function markHanded<T>(json: T, doc: Node): T {
	if (typeof json !== 'object' || json === null || Object.isFrozen(json)) return json;
	Object.defineProperty(json, RAW, { value: json, enumerable: false, writable: false, configurable: false });
	docs.set(json, doc);
	return json;
}

/** The plain JSON an editor handed back, if `input` is it (or a state proxy of it). */
export function handedRaw(input: unknown): object | undefined {
	if (typeof input !== 'object' || input === null) return undefined;
	const raw = (input as Record<symbol, unknown>)[RAW];
	return typeof raw === 'object' && raw !== null ? raw : undefined;
}

/** The document that handed JSON was made from. */
export const handedDoc = (raw: object | undefined): Node | undefined => (raw ? docs.get(raw) : undefined);
