/**
 * The versions of a page this editor knows: the one it opened with, those it handed to the app and
 * those that came in. An app's store often answers with an earlier one of them (a slow save, a live
 * query, a parent drawn again): that is not an edit made elsewhere, and taking it would take out
 * what was typed since. The newest ones are also what a page that comes in is compared with, to
 * tell what each side wrote (core/merge.ts).
 */
import type { Node } from 'prosemirror-model';
import { sameBlock } from '../core/reload';

/** How many versions are kept. */
const MOST = 10;
/** How long after a hand-over the versions before it still count, even once the app has answered with a newer one: answers can come out of order. */
const RECENT = 10_000;

export class KnownPages {
	/** Oldest first; `answered` once the app has given that version (or it came from the app). */
	#pages: { doc: Node; at: number; answered: boolean; own: boolean }[] = [];

	/** A version handed to the app, or one the app gave (`answered`). */
	add(doc: Node, answered = false): void {
		this.#pages = [...this.#pages, { doc, at: Date.now(), answered, own: !answered }].slice(-MOST);
	}
	/** A hand-over that didn't go through (`onchange` threw): the app doesn't have it. */
	drop(doc: Node): void {
		this.#pages = this.#pages.filter((p) => p.doc !== doc);
	}
	/** The newest version there is says what `doc` does. */
	isNewest(doc: Node): boolean {
		const newest = this.#pages.at(-1);
		return !!newest && sameBlock(newest.doc, doc);
	}
	/**
	 * The app gave its page: true when it's one of these, so there is nothing new in it. `doc` null is
	 * the newest itself (the app holds the very JSON it was handed). An older one is real once the app
	 * has moved past it, a page put back or cleared on purpose, unless it's a `fresh` copy, just read
	 * from somewhere: answers come in out of order.
	 */
	answer(doc: Node | null, fresh = true): boolean {
		const last = this.#pages.length - 1;
		let i = last;
		if (doc) while (i >= 0 && !(this.#counts(i, fresh) && sameBlock(this.#pages[i].doc, doc))) i--;
		if (i < 0) return false;
		this.#pages[i].answered = true;
		return true;
	}
	#counts(i: number, fresh: boolean): boolean {
		return !this.#pages.slice(i + 1).some((p) => p.answered) || (fresh && this.#replaced(i));
	}
	/** Something written here has only just replaced version `i`: a page that comes in may not have it yet. */
	#replaced(i: number): boolean {
		return this.#pages.slice(i + 1).some((p) => p.own && Date.now() - p.at < RECENT);
	}
	/** The versions the app gave: a block here as one of them has it wasn't changed here. */
	given(): Node[] {
		return this.#pages.filter((p) => !p.own).map((p) => p.doc);
	}
	/**
	 * The versions a page that comes in now can have been written on, oldest first: the newest, and
	 * those just replaced from here. One put in by the app itself (not `fresh`) is a change to the
	 * newest, when it has that.
	 */
	bases(fresh = true): Node[] {
		const newest = this.#pages.length - 1;
		return this.#pages.filter((p, i) => i === newest || ((fresh || !this.#pages[newest].answered) && this.#replaced(i))).map((p) => p.doc);
	}
}
