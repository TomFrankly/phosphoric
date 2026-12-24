/**
 * HTML from outside the editor (a paste, a drop) is read here before the schema's rules see it:
 * in a document of its own with no window, so its pictures don't load and its scripts don't run,
 * with script-like elements taken out and the text its own markup hides from a reader dropped
 * (a page can put words on the clipboard for an AI or a notes app to find, out of sight), and the
 * newlines its own style shows as line breaks made `<br>`s.
 *
 * There is no separate parser for the editor's own nodes (this schema has none a page couldn't
 * write anyway) and no removal log.
 */
import { Plugin } from 'prosemirror-state';
import type { PasteHandler } from '../../core/extension';

const REVEALABLE = '[hidden="until-found"], [role="tabpanel"], [class*="accordion"], [class*="collapse"], [class*="tab-pane"], [class*="tabpanel"], details';
const SR_ONLY = /(^|\s)(sr-only|visually-?hidden|screen-reader-text|screenreader-only|a11y-hidden|hide-?visually|offscreen)(\s|$)/i;
/** Elements that never become content. (An iframe stays: a YouTube player becomes a player block.) */
const DROP = 'script, style, template, noscript, object, embed, link, meta, base, frame, frameset';

/** Why a CSS declaration block hides what it styles, or null. */
export function hidingDeclarations(css: string): string | null {
	const decls = css.toLowerCase();
	const prop = (name: string) => {
		const m = decls.match(new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;]+)`));
		return m ? m[1].replace(/!important/, '').trim() : null;
	};
	if (prop('display') === 'none') return 'display';
	const vis = prop('visibility');
	if (vis === 'hidden' || vis === 'collapse') return 'visibility';
	const opacity = prop('opacity');
	if (opacity !== null && /^(0+(\.0*)?|\.0+)%?$/.test(opacity)) return 'opacity';
	const sized = prop('font-size')?.match(/^(\d*\.?\d+)(px|pt|em|rem|%)?$/);
	const least: Record<string, number> = { em: 0.15, rem: 0.15, '%': 15 };
	if (sized && Number(sized[1]) < (least[sized[2] ?? ''] ?? 2)) return 'tiny text';
	const color = prop('color');
	if (color !== null && (color === 'transparent' || /^rgba\([^)]*[,\s/]\s*0+(\.0*)?\s*\)$/.test(color) || /^#[0-9a-f]{6}00$/.test(color))) return 'transparent text';
	const clip = prop('clip');
	const clipPath = prop('clip-path');
	if ((clip && /rect\(\s*0(px)?[\s,]+0(px)?[\s,]+0(px)?[\s,]+0(px)?\s*\)/.test(clip)) || (clipPath && /inset\(\s*50%|circle\(\s*0/.test(clipPath))) return 'clipped';
	const tiny = (v: string | null) => v !== null && /^(0|1)(px)?$/.test(v);
	if (tiny(prop('width')) && tiny(prop('height')) && /hidden|clip/.test(prop('overflow') ?? '')) return 'clipped';
	const position = prop('position');
	if (position === 'absolute' || position === 'fixed') {
		const far = (v: string | null) => v !== null && /^-\d/.test(v) && parseFloat(v) <= -999;
		if (far(prop('left')) || far(prop('top')) || /translate[xy]?\(\s*-\d{4,}/.test(prop('transform') ?? '')) return 'off page';
	}
	const indent = prop('text-indent');
	if (indent && parseFloat(indent) <= -999) return 'off page';
	return null;
}

/** Removes the elements under `root` that its markup hides (and that hold text). Run it before <style> blocks go. */
export function dropStaticHidden(root: Element): number {
	const controlled = new Set<string>();
	for (const el of root.querySelectorAll('[aria-controls]')) for (const id of (el.getAttribute('aria-controls') ?? '').split(/\s+/)) if (id) controlled.add(id);
	// Closed details, tabs and accordions are for the reader to open: they stay.
	const revealable = (el: Element) => el.matches(REVEALABLE) || (!!el.id && controlled.has(el.id)) || !!el.closest('details');
	const hits = new Set<Element>();
	const consider = (el: Element) => {
		if (el !== root && !revealable(el)) hits.add(el);
	};
	// Rules from the HTML's own style blocks.
	for (const style of root.querySelectorAll('style')) {
		const css = (style.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
		for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
			if (!hidingDeclarations(m[2])) continue;
			for (const selector of m[1].split(',')) {
				const s = selector.trim();
				if (!s || /::?(before|after|placeholder|marker|selection)/.test(s)) continue;
				try {
					for (const el of root.querySelectorAll(s)) consider(el);
				} catch {
					/* a selector this document can't run */
				}
			}
		}
	}
	for (const el of root.querySelectorAll('*')) {
		if (el.hasAttribute('hidden') && el.getAttribute('hidden') !== 'until-found') consider(el);
		const style = el.getAttribute('style');
		if (style && hidingDeclarations(style)) consider(el);
		const cls = el.getAttribute('class');
		if (cls && SR_ONLY.test(cls)) consider(el);
	}
	let count = 0;
	for (const el of hits) {
		if (!root.contains(el) || !(el.textContent ?? '').trim()) continue;
		el.remove();
		count++;
	}
	return count;
}

const WHITE_SPACE = /(?:^|[;\s])white-space\s*:\s*([a-z-]+)/i;
/** `white-space` values that show a text's newlines (an app's text, a YouTube description, copied with its style). */
const KEEPS_NEWLINES = new Set(['pre', 'pre-wrap', 'pre-line', 'break-spaces']);

/** Whether the nearest `white-space` in the inline styles from `el` up to `root` keeps newlines. */
function keepsNewlines(el: Element | null, root: Element): boolean {
	for (; el && el !== root.parentElement; el = el.parentElement) {
		const m = WHITE_SPACE.exec(el.getAttribute('style') ?? '');
		if (m) return KEEPS_NEWLINES.has(m[1].toLowerCase());
	}
	return false;
}

const BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
const isBlock = (n: Node | null) => !!n && n.nodeType === 1 && BLOCK.test((n as Element).tagName);

/** Only spaces and newlines, at the edge of a block or next to one: the markup's own indenting, not a line of text. */
const betweenBlocks = (text: Text) => !text.data.trim() && (isBlock(text.previousSibling) || isBlock(text.nextSibling) || ((!text.previousSibling || !text.nextSibling) && isBlock(text.parentElement)));

/**
 * The newlines in text that its own style shows as line breaks, as `<br>`s: the schema reads HTML
 * text with newlines folded into spaces, as a browser does where no style keeps them. `<pre>`
 * and code are left for the code block, which keeps its newlines as text.
 */
export function keepStyledNewlines(root: Element): void {
	const doc = root.ownerDocument;
	const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const texts: Text[] = [];
	for (let n = walker.nextNode(); n; n = walker.nextNode()) if (/[\r\n]/.test((n as Text).data)) texts.push(n as Text);
	for (const text of texts) {
		if (betweenBlocks(text) || !keepsNewlines(text.parentElement, root) || text.parentElement?.closest('pre, code, textarea')) continue;
		const parts = text.data.split(/\r\n?|\n/);
		const out = doc.createDocumentFragment();
		parts.forEach((part, i) => {
			if (i) out.append(doc.createElement('br'));
			if (part) out.append(part);
		});
		text.replaceWith(out);
	}
}

/**
 * What a table can't hold here, put where it can be read: a caption becomes a line above its table,
 * and a table inside a cell becomes lines in that cell, one for each of its own.
 */
function plainTables(root: Element) {
	const doc = root.ownerDocument;
	const line = (from: Element) => {
		const p = doc.createElement('p');
		p.append(...from.childNodes);
		return p;
	};
	for (const caption of root.querySelectorAll('table > caption')) {
		const table = caption.parentElement!;
		if (caption.textContent?.trim()) table.before(line(caption));
		caption.remove();
	}
	// The innermost first, so a table three deep comes out as lines too.
	for (const inner of [...root.querySelectorAll('td table, th table')].reverse()) {
		const cells = [...inner.querySelectorAll('td, th')];
		inner.replaceWith(...cells.flatMap((cell) => (cell.querySelector('p, div, ul, ol, h1, h2, h3, h4, h5, h6, pre, blockquote') ? [...cell.childNodes] : [line(cell)])));
	}
}

/** The HTML in the body of a windowless document, cleaned: nothing in it loads or runs, nothing hidden stays. */
export function externalHtmlBody(html: string): HTMLElement {
	const doc = document.implementation.createHTMLDocument('');
	// Word's downlevel-revealed conditionals (`<![if !supportLists]>`), which some parsers keep as text.
	doc.body.innerHTML = html.replace(/<!\[(?:end)?if[^\]]*\]>/gi, '');
	dropStaticHidden(doc.body);
	for (const el of doc.body.querySelectorAll(DROP)) el.remove();
	plainTables(doc.body);
	keepStyledNewlines(doc.body);
	return doc.body;
}

/** The same HTML, cleaned (for `transformPastedHTML`). */
export function cleanExternalHtml(html: string): string {
	return externalHtmlBody(html).innerHTML;
}

/** First of the paste plugins: every pasted or dropped piece of HTML is cleaned before anything reads it. */
export function buildExternalHtmlPlugin(): Plugin {
	return new Plugin({ props: { transformPastedHTML: cleanExternalHtml } });
}

/** The cleanup as a paste handler: first of all, so every other handler reads clean HTML. */
export const externalHtml: PasteHandler = { name: 'external-html', priority: 960, transformPastedHTML: cleanExternalHtml };
