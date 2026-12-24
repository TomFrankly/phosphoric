// Which links are video pages the editor plays in place, and the player address each becomes.
import { describe, expect, it } from 'vitest';
import { fromMarkdown, schema, toMarkdown } from '../../index';
import { embedUrl, knownEmbedUrl, setEmbeds } from './paths';
import { defaults } from '../../core/services';

describe('embedUrl', () => {
	it('plays YouTube and Vimeo pages', () => {
		expect(embedUrl('https://www.youtube.com/watch?v=4pC5_F_hJSA')).toBe('https://www.youtube-nocookie.com/embed/4pC5_F_hJSA');
		expect(embedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
	});
	it('plays a Loom recording from its share page or its player address', () => {
		const id = '2a3be969e798427283bd0bfc1782e0b7';
		expect(embedUrl(`https://www.loom.com/share/${id}`)).toBe(`https://www.loom.com/embed/${id}`);
		expect(embedUrl(`https://loom.com/share/${id}?sid=abc`)).toBe(`https://www.loom.com/embed/${id}`);
		expect(embedUrl(`https://www.loom.com/embed/${id}`)).toBe(`https://www.loom.com/embed/${id}`);
		expect(embedUrl(`https://www.loom.com/share/${id}?t=42`)).toBe(`https://www.loom.com/embed/${id}?t=42`);
	});
	it('turns away Loom pages that are not a recording', () => {
		expect(embedUrl('https://www.loom.com/pricing')).toBeNull();
		expect(embedUrl('https://www.loom.com/share/not-an-id')).toBeNull();
		expect(embedUrl('https://www.loom.com/share/folder/2a3be969e798427283bd0bfc1782e0b7')).toBeNull();
	});
	it('reads a Loom link from Markdown as a player and writes it back', () => {
		const md = '![video](https://www.loom.com/share/2a3be969e798427283bd0bfc1782e0b7)';
		const doc = fromMarkdown(md, schema);
		expect(doc.firstChild?.type.name).toBe('embed');
		expect(toMarkdown(doc).trim()).toBe(md);
	});
	it("plays an app's own players first, falling back to the known ones", () => {
		const was = defaults.embeds;
		try {
			setEmbeds({ player: (h) => (h.startsWith('https://videos.example.com/') ? `https://videos.example.com/player?u=${encodeURIComponent(h)}` : knownEmbedUrl(h)) });
			expect(embedUrl('https://videos.example.com/v/1')).toBe('https://videos.example.com/player?u=https%3A%2F%2Fvideos.example.com%2Fv%2F1');
			expect(embedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
			const doc = fromMarkdown('![video](https://videos.example.com/v/1)', schema);
			expect(doc.firstChild?.type.name).toBe('embed');
		} finally {
			setEmbeds(was);
		}
		expect(embedUrl('https://videos.example.com/v/1')).toBeNull();
	});
});
