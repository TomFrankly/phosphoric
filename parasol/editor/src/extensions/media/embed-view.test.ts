/**
 * A video page's card (embed-view.ts): no player until it's played, then the player in its place,
 * starting; back to the card after a while far away, where it was. Dressed by the page UI, it has
 * a caption under it (its title) and a bar.
 */
import type { Node } from 'prosemirror-model';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { schema } from '../../presets/page';
import type { Embeds } from '../../core/services';
import { EmbedView, providerOf, withParams, type EmbedBar, type EmbedControl, type EmbedLook } from './embed-view';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import type { EditorView } from 'prosemirror-view';
import { doc, editorWith, embed, p } from '../../testing';
import { undo as undoCommand } from '../history';

const undo = (view: EditorView) => undoCommand(view.state, view.dispatch, view);

const href = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
const node = (attrs: Record<string, unknown> = {}) => schema.nodes.embed.create({ href, ...attrs }) as Node;
const player = (h: string) => (h.includes('youtube') ? 'https://player.test/embed/aqz-KE-bpKQ' : null);
const withCard: Embeds = { player, card: () => ({ poster: 'https://img.test/still.jpg' }) };

afterEach(() => {
	document.body.innerHTML = '';
	vi.useRealTimers();
});

describe('a video page without cards', () => {
	it('is its player, loaded lazily, as before', () => {
		const v = new EmbedView(node(), { player });
		const f = v.dom.querySelector('iframe')!;
		expect(f.getAttribute('src')).toBe('https://player.test/embed/aqz-KE-bpKQ');
		expect(f.getAttribute('loading')).toBe('lazy');
		expect(v.dom.querySelector('button')).toBeNull();
	});
});

describe('a video page’s card', () => {
	it('shows the poster, the title and who serves it, and no player', () => {
		const v = new EmbedView(node({ title: 'Big Buck Bunny' }), withCard);
		expect(v.dom.querySelector('iframe')).toBeNull();
		const card = v.dom.querySelector('button.ref-embed-card')!;
		expect(card.getAttribute('aria-label')).toBe('Play Big Buck Bunny, YouTube');
		expect(card.querySelector('img')!.getAttribute('src')).toBe('https://img.test/still.jpg');
		expect(card.querySelector('img')!.getAttribute('loading')).toBe('lazy');
		expect(card.querySelector('.ref-embed-title')!.textContent).toBe('Big Buck Bunny');
		expect(card.querySelector('.ref-embed-provider')!.textContent).toBe('YouTube');
	});

	it('takes its title from the app when the block has none', () => {
		const v = new EmbedView(node(), { player, card: () => ({ title: 'From the app', provider: 'Tube' }) });
		expect(v.dom.querySelector('button')!.getAttribute('aria-label')).toBe('Play From the app, Tube');
	});

	it('reads the video’s own title from its picture text first, then the app’s', () => {
		const app: Embeds = { player, card: () => ({ title: 'From the app', provider: 'Tube' }) };
		const named = (alt: string) => new EmbedView(node({ alt }), app).dom.querySelector('.ref-embed-title')!.textContent;
		expect(named('Kept on the block')).toBe('Kept on the block');
		expect(named('video')).toBe('From the app');
		expect(named('')).toBe('From the app');
	});

	it('makes the player on a click, playing, and focuses it', () => {
		const v = new EmbedView(node(), withCard);
		document.body.append(v.dom);
		(v.dom.querySelector('button') as HTMLButtonElement).click();
		const f = v.dom.querySelector('iframe')!;
		expect(new URL(f.src).searchParams.get('autoplay')).toBe('1');
		expect(f.getAttribute('allow')).toContain('autoplay');
		expect(f.hasAttribute('loading')).toBe(false);
		expect(document.activeElement).toBe(f);
		expect(v.dom.querySelector('button')).toBeNull();
	});

	it('keeps its events from the editor, apart from dragging', () => {
		const v = new EmbedView(node(), withCard);
		const button = v.dom.querySelector('button')!;
		expect(v.stopEvent({ type: 'mousedown', target: button } as unknown as Event)).toBe(true);
		expect(v.stopEvent({ type: 'dragstart', target: button } as unknown as Event)).toBe(false);
		expect(v.stopEvent({ type: 'mousedown', target: v.dom } as unknown as Event)).toBe(false);
	});

	it('goes back to its card, and starts where it was when played again', () => {
		const v = new EmbedView(node(), withCard, { unloadEmbedsAfter: 1000 });
		document.body.append(v.dom);
		v.load(true);
		const f = v.dom.querySelector('iframe')!;
		expect(new URL(f.src).searchParams.get('enablejsapi')).toBe('1');
		// The player says where it is (YouTube's infoDelivery).
		window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 42.7 } }), source: f.contentWindow }));
		v.unload();
		expect(v.dom.querySelector('iframe')).toBeNull();
		expect(v.dom.querySelector('button.ref-embed-card')).not.toBeNull();
		v.load(true);
		expect(new URL(v.dom.querySelector('iframe')!.src).searchParams.get('start')).toBe('42');
	});

	it('with pauseOffscreen, tells a playing player to pause once it is far off screen', async () => {
		const far: ((e: { target: Element; isIntersecting: boolean }[]) => void)[] = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(cb: (e: { target: Element; isIntersecting: boolean }[]) => void, o: IntersectionObserverInit) {
					if (o.rootMargin === '200% 0px') far.push(cb);
				}
				observe() {}
				unobserve() {}
			},
		);
		try {
			// A fresh copy, so its observers are made with this stand-in.
			vi.resetModules();
			const { EmbedView } = await import('./embed-view');
			const v = new EmbedView(node(), withCard, { pauseOffscreen: true });
			document.body.append(v.dom);
			v.load(true);
			const f = v.dom.querySelector('iframe')!;
			expect(new URL(f.src).searchParams.get('enablejsapi')).toBe('1');
			const post = vi.spyOn(f.contentWindow!, 'postMessage');
			expect(far).toHaveLength(1);
			far.forEach((cb) => cb([{ target: v.dom, isIntersecting: false }]));
			expect(post).toHaveBeenCalledWith(JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' }), '*');
			// Paused, not unloaded: no unloadEmbedsAfter.
			expect(v.dom.querySelector('iframe')).toBe(f);
			v.destroy();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('ignores other windows’ messages', () => {
		const v = new EmbedView(node(), withCard, { unloadEmbedsAfter: 1000 });
		document.body.append(v.dom);
		v.load(false);
		window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ info: { currentTime: 99 } }), source: window }));
		v.unload();
		v.load(false);
		expect(new URL(v.dom.querySelector('iframe')!.src).searchParams.get('start')).toBeNull();
	});
});

describe('the parts', () => {
	it('names who serves a player as they name themselves', () => {
		expect(providerOf('https://youtu.be/x')).toBe('YouTube');
		expect(providerOf('https://www.youtube-nocookie.com/embed/x')).toBe('YouTube');
		expect(providerOf('https://vimeo.com/1')).toBe('Vimeo');
		expect(providerOf('https://www.loom.com/share/x')).toBe('Loom');
		expect(providerOf('https://video.example.com/x')).toBe('video.example.com');
		expect(providerOf('not a link')).toBe('');
	});

	it('adds settings to a player’s address, keeping its own', () => {
		expect(withParams('https://p.test/e/1?start=5', { autoplay: 1, start: null })).toBe('https://p.test/e/1?start=5&autoplay=1');
		expect(withParams('https://p.test/e/1?start=5', { start: 30 })).toBe('https://p.test/e/1?start=30');
	});
});

describe('in Markdown', () => {
	it('keeps a video page’s title', () => {
		const md = '![video](https://www.youtube.com/watch?v=aqz-KE-bpKQ "Big Buck Bunny")\n';
		const d = fromMarkdown(md, schema);
		expect(d.firstChild!.type.name).toBe('embed');
		expect(d.firstChild!.attrs.title).toBe('Big Buck Bunny');
		expect(writeMarkdown(d)).toBe(md);
	});

	it('keeps a video’s own title as its picture text, apart from its caption', () => {
		const md = '![Big Buck Bunny](https://www.youtube.com/embed/aqz-KE-bpKQ "From the second minute")\n';
		const d = fromMarkdown(md, schema);
		expect(d.firstChild!.type.name).toBe('embed');
		expect(d.firstChild!.attrs).toMatchObject({ alt: 'Big Buck Bunny', title: 'From the second minute' });
		expect(writeMarkdown(d)).toBe(md);
		const bare = '![Big Buck Bunny](https://www.youtube.com/embed/aqz-KE-bpKQ)\n';
		expect(fromMarkdown(bare, schema).firstChild!.attrs.title).toBe(null);
		expect(writeMarkdown(fromMarkdown(bare, schema))).toBe(bare);
	});

	it('writes a video page without a title as before', () => {
		const md = '![video](https://www.youtube.com/watch?v=aqz-KE-bpKQ)\n';
		expect(writeMarkdown(fromMarkdown(md, schema))).toBe(md);
	});
});

describe('a dressed video page (the page UI’s bar and caption)', () => {
	const setup = (attrs: Record<string, unknown> = {}, readOnly = false) => {
		const view = editorWith(doc(p('a'), embed(href), p('b')));
		if (readOnly) view.setProps({ editable: () => false });
		if (Object.keys(attrs).length) view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...view.state.doc.child(1).attrs, ...attrs }));
		let control!: EmbedControl;
		const looks: EmbedLook[] = [];
		const bar = vi.fn((_el: HTMLElement, c: EmbedControl): EmbedBar => {
			control = c;
			return { update: (l) => void looks.push(l), destroy: vi.fn() };
		});
		const v = new EmbedView(view.state.doc.child(1), withCard, {}, undefined, { view, getPos: () => 3, bar });
		document.body.append(v.dom);
		return { view, v, control: () => control, looks, bar };
	};

	it('shows its title as the caption under the player, and hands the bar what it is', () => {
		const { v, control } = setup({ title: 'The talk' });
		const caption = v.dom.querySelector('.ref-caption') as HTMLElement;
		expect(caption.hidden).toBe(false);
		expect(caption.textContent).toBe('The talk');
		expect(v.dom.lastElementChild).toBe(caption);
		expect(control().look()).toEqual({ href, provider: 'YouTube', caption: true, editable: true });
	});

	it('has no caption when it only has its own title, and none that repeats the card’s', () => {
		const app: Embeds = { player, card: () => ({ title: 'The talk', provider: 'YouTube' }) };
		const dressed = (attrs: Record<string, unknown>) => {
			const view = editorWith(doc(p('a'), embed(href), p('b')));
			view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...view.state.doc.child(1).attrs, ...attrs }));
			const v = new EmbedView(view.state.doc.child(1), app, {}, undefined, { view, getPos: () => 3 });
			return { card: v.dom.querySelector('.ref-embed-title')!.textContent, caption: v.dom.querySelector('.ref-caption') as HTMLElement };
		};
		const pasted = dressed({});
		expect(pasted).toMatchObject({ card: 'The talk' });
		expect(pasted.caption.hidden).toBe(true);
		// A page written before captions, its title the video's own: shown once, on the card.
		expect(dressed({ title: ' the  Talk ' }).caption.hidden).toBe(true);
		const own = dressed({ title: 'Watch from 2:00' });
		expect(own.card).toBe('The talk');
		expect(own.caption.textContent).toBe('Watch from 2:00');
	});

	it('a caption typed is its title, one undo step, and the player stays as it is', () => {
		const { view, v, control } = setup();
		control().caption();
		const caption = v.dom.querySelector('.ref-caption') as HTMLElement;
		expect(caption.hidden).toBe(false);
		caption.textContent = 'Watch this';
		caption.dispatchEvent(new Event('input'));
		expect(view.state.doc.child(1).attrs.title).toBe('Watch this');
		const card = v.dom.querySelector('.ref-embed-card');
		expect(v.update(view.state.doc.child(1))).toBe(true);
		expect(v.dom.querySelector('.ref-embed-card')).toBe(card);
		expect(writeMarkdown(view.state.doc)).toContain('![video](https://www.youtube.com/watch?v=aqz-KE-bpKQ "Watch this")');
		undo(view);
		expect(view.state.doc.child(1).attrs.title).toBe(null);
	});

	it('another address draws it anew', () => {
		const { v } = setup();
		expect(v.update(schema.nodes.embed.create({ href: 'https://www.youtube.com/watch?v=other' }))).toBe(false);
	});

	it('keeps its caption’s and bar’s events its own', () => {
		const { v } = setup({ title: 'x' });
		const barEl = document.createElement('div');
		barEl.setAttribute('data-embed-bar', '');
		const button = barEl.appendChild(document.createElement('button'));
		v.dom.append(barEl);
		expect(v.stopEvent({ type: 'keydown', target: v.dom.querySelector('.ref-caption') } as unknown as Event)).toBe(true);
		expect(v.stopEvent({ type: 'mousedown', target: button } as unknown as Event)).toBe(true);
		expect(v.stopEvent({ type: 'dragstart', target: button } as unknown as Event)).toBe(false);
	});

	it('Duplicate and Delete are each one undo step; on a read-only page they do nothing', () => {
		const { view, control } = setup();
		control().duplicate();
		expect(view.state.doc.childCount).toBe(4);
		undo(view);
		control().remove();
		expect(view.state.doc.childCount).toBe(2);
		undo(view);
		expect(view.state.doc.child(1).type.name).toBe('embed');
		const ro = setup({}, true);
		ro.control().remove();
		ro.control().duplicate();
		expect(ro.view.state.doc.childCount).toBe(3);
		expect(ro.control().look().editable).toBe(false);
	});

	it('without a dress, has no caption and no bar, as before', () => {
		const v = new EmbedView(node({ title: 'x' }), withCard);
		expect(v.dom.querySelector('.ref-caption')).toBeNull();
	});
});
