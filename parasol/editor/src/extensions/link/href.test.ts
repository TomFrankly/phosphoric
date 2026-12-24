// The link field's addresses: typed without a start, they get one; unsafe schemes stay text.
import { describe, expect, it } from 'vitest';
import { safeHref } from './href';

describe('an address typed in the link field', () => {
	it.each([
		['example.com', 'https://example.com'],
		['  www.example.com/a?b=1 ', 'https://www.example.com/a?b=1'],
		['localhost:5173/x', 'https://localhost:5173/x'],
		['example.com:8080', 'https://example.com:8080'],
		['tom@example.com', 'mailto:tom@example.com'],
		['https://example.com', 'https://example.com'],
		['HTTP://example.com', 'HTTP://example.com'],
		['mailto:a@b.co', 'mailto:a@b.co'],
		['/docs/page', '/docs/page'],
		['#heading', '#heading'],
	])('%s → %s', (typed, href) => expect(safeHref(typed)).toBe(href));

	it.each(['javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', '', '   '])('keeps %j as no link', (typed) => expect(safeHref(typed)).toBeNull());
});
