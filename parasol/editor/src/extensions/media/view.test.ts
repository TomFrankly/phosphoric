/** A clip's player: a looping clip plays by itself, muted, with no controls. */
import type { Node } from 'prosemirror-model';
import { describe, expect, it, vi } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { schema } from '../../presets/page';
import { VideoView } from './view';

const paths = { url: (src: string) => `/media/${src}`, path: (url: string) => url };
const player = (attrs: Record<string, unknown>) => new VideoView(schema.nodes.video.create(attrs) as Node, paths).dom.querySelector('video')!;
const html = (attrs: Record<string, unknown>) => {
	const [, , [, video]] = schema.nodes.video.spec.toDOM!(schema.nodes.video.create(attrs)) as unknown as [string, unknown, [string, Record<string, string>]];
	return video;
};

describe('a clip', () => {
	it('has the browser’s controls', () => {
		const v = player({ src: 'a.mp4' });
		expect(v.controls).toBe(true);
		expect(v.loop).toBe(false);
		expect(v.autoplay).toBe(false);
		expect(v.getAttribute('src')).toBe('/media/a.mp4');
	});

	it('loops by itself, muted, with no controls', () => {
		const v = player({ src: 'a.mp4', loop: true, alt: 'a spoon spins' });
		expect(v.controls).toBe(false);
		expect(v.loop).toBe(true);
		expect(v.autoplay).toBe(true);
		expect(v.muted).toBe(true);
		expect(v.hasAttribute('muted')).toBe(true);
		expect(v.getAttribute('aria-label')).toBe('a spoon spins');
	});

	it('writes the same in its HTML', () => {
		expect(html({ src: 'a.mp4' })).toMatchObject({ controls: '' });
		const loop = html({ src: 'a.mp4', loop: true });
		expect(loop).toMatchObject({ loop: '', muted: '', autoplay: '' });
		expect(loop.controls).toBeUndefined();
	});
});

describe('a clip with a poster', () => {
	const clip = { src: 'a.mp4', poster: 'a.jpg', width: 640, height: 480, title: 'Clip 1' };
	const view = (attrs: Record<string, unknown>, playback = {}) => new VideoView(schema.nodes.video.create(attrs) as Node, paths, playback);

	it('shows its poster, in its own shape, and no player', () => {
		const v = view(clip);
		expect(v.dom.querySelector('video')).toBeNull();
		const button = v.dom.querySelector('button.ref-video-poster')!;
		expect(button.getAttribute('aria-label')).toBe('Play Clip 1');
		const img = button.querySelector('img')!;
		expect(img.getAttribute('src')).toBe('/media/a.jpg');
		expect(img.getAttribute('loading')).toBe('lazy');
		expect(v.dom.style.getPropertyValue('--clip-ratio')).toBe('640 / 480');
	});

	it('becomes the player on a click, which fetches nothing before it plays', () => {
		const v = view(clip);
		document.body.append(v.dom);
		const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
		(v.dom.querySelector('button') as HTMLButtonElement).click();
		const video = v.dom.querySelector('video')!;
		expect(video.preload).toBe('none');
		expect(video.getAttribute('poster')).toBe('/media/a.jpg');
		expect(video.controls).toBe(true);
		expect(video.getAttribute('aria-label')).toBe('Clip 1');
		expect(video.width).toBe(640);
		expect(play).toHaveBeenCalled();
		expect(v.dom.querySelector('button')).toBeNull();
		play.mockRestore();
		v.dom.remove();
	});

	it('makes its player near the screen only when asked to (loadClipsNearby), once the page is idle', () => {
		const watched: { cb: (e: { target: Element; isIntersecting: boolean }[]) => void; margin?: string }[] = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(cb: (e: { target: Element; isIntersecting: boolean }[]) => void, o: IntersectionObserverInit) {
					watched.push({ cb, margin: o.rootMargin });
				}
				observe() {}
				unobserve() {}
			},
		);
		const idle: (() => void)[] = [];
		vi.stubGlobal('requestIdleCallback', (fn: () => void) => idle.push(fn));
		vi.stubGlobal('cancelIdleCallback', () => {});
		try {
			const plain = view(clip);
			const nearby = view(clip, { loadClipsNearby: true });
			const near = watched.find((w) => w.margin === '100% 0px');
			expect(near).toBeDefined();
			// Coming near asks for an idle moment; the player is made then, if it's still near.
			near!.cb([{ target: plain.dom, isIntersecting: true }, { target: nearby.dom, isIntersecting: true }]);
			expect(nearby.dom.querySelector('video')).toBeNull();
			idle.splice(0).forEach((fn) => fn());
			expect(nearby.dom.querySelector('video')?.preload).toBe('none');
			expect(plain.dom.querySelector('video')).toBeNull();
			plain.destroy();
			nearby.destroy();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('keeps the poster’s clicks from the editor, but not a drag', () => {
		const v = view(clip);
		const button = v.dom.querySelector('button')!;
		expect(v.stopEvent({ type: 'mousedown', target: button } as unknown as Event)).toBe(true);
		expect(v.stopEvent({ type: 'dragstart', target: button } as unknown as Event)).toBe(false);
	});

	it('writes the poster and size in its HTML, loading nothing', () => {
		expect(html(clip)).toMatchObject({ preload: 'none', poster: expect.stringContaining('a.jpg'), width: '640', height: '480' });
		expect(html({ src: 'a.mp4' })).toMatchObject({ preload: 'metadata' });
	});

	it('lets go of its file when the block goes', () => {
		const v = view(clip);
		v.load(false);
		const video = v.dom.querySelector('video')!;
		v.destroy();
		expect(video.hasAttribute('src')).toBe(false);
	});

	it('round-trips through Markdown', () => {
		const md = '![video](media/a.mp4 "Clip 1"){poster=media/a.jpg width=640 height=480}\n';
		const d = fromMarkdown(md, schema);
		expect(d.firstChild!.attrs).toMatchObject({ src: 'media/a.mp4', poster: 'media/a.jpg', width: 640, height: 480, title: 'Clip 1' });
		expect(writeMarkdown(d)).toBe(md);
		// A clip without them is written as before.
		expect(writeMarkdown(fromMarkdown('![video](media/a.mp4)\n', schema))).toBe('![video](media/a.mp4)\n');
	});

	it('leaves a line with other attributes as text', () => {
		expect(fromMarkdown('![video](media/a.mp4){align=right}\n', schema).firstChild!.type.name).toBe('paragraph');
	});
});

describe('a clip the app keeps as a file', () => {
	it('plays from the file (paths.blob), as a picture does, and lets the URL go when it leaves', async () => {
		const made: string[] = [];
		const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
		vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
			made.push(`blob:clip/${made.length + 1}`);
			return made.at(-1)!;
		});
		// Not setImmediate: jsdom's FileReader, which reads the file's bytes, runs on it.
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const kept = { ...paths, blob: (src: string) => (src.startsWith('attachments/') ? Promise.resolve(new Blob(['x'])) : null) };
		const view = new VideoView(schema.nodes.video.create({ src: 'attachments/clip.mp4', poster: 'attachments/clip.jpg' }) as Node, kept);
		const img = view.dom.querySelector('img')!;
		view.load(false);
		// The file is read (and checked) before it has a URL.
		await vi.waitFor(() => expect(img.getAttribute('src')).toMatch(/^blob:clip\//));
		await vi.waitFor(() => expect(view.video!.getAttribute('src')).toMatch(/^blob:clip\//));
		expect(view.video!.getAttribute('src')).toMatch(/^blob:clip\//);
		expect(view.video!.getAttribute('poster')).toBe(img.getAttribute('src'));
		view.destroy();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(revoke).toHaveBeenCalledTimes(2);
		vi.useRealTimers();
		vi.restoreAllMocks();
	});
});
