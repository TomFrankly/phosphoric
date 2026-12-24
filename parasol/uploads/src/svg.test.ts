// jsdom (the default): sanitizeSvg uses its global window.
import { describe, expect, it, vi } from 'vitest';
import { cleanCss, sanitizeSvg, setSvgWindow, type SvgWindow } from './svg';

describe('sanitizeSvg', () => {
	it('keeps drawing markup', () => {
		const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/><use href="#g"/></svg>';
		expect(sanitizeSvg(svg)).toBe(svg);
	});

	it('drops scripts, handlers and foreign HTML with their contents', () => {
		const out = sanitizeSvg('<svg onload="alert(1)"><script>alert(2)</script><foreignObject><iframe src="x"></iframe></foreignObject><rect onclick="x()" width="1"/></svg>')!;
		expect(out).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1"/></svg>');
	});

	it('drops outside links and javascript: URLs', () => {
		const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a href="javascript:alert(1)"><rect/></a><image xlink:href="https://evil.example/x.png"/><image href="data:image/png;base64,AAAA"/><use href="https://x/y.svg#a"/><rect fill="url(https://evil.example/t)"/></svg>')!;
		expect(out).not.toMatch(/javascript|evil|https:\/\/x/);
		expect(out).toContain('<rect/>');
		expect(out).toContain('href="data:image/png;base64,AAAA"');
		expect(out).toContain('fill="none"');
	});

	it('drops data: SVGs and HTML in hrefs', () => {
		expect(sanitizeSvg('<svg><image href="data:image/svg+xml;base64,PHN2Zz4="/><image href="data:text/html,<b>"/></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><image/><image/></svg>');
	});

	it('drops doctype entities and editor namespaces', () => {
		const out = sanitizeSvg('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><svg xmlns:sodipodi="x" sodipodi:docname="a"><sodipodi:namedview/><text>&lol2; &amp; &#65;</text></svg>')!;
		// The undefined entity is left as plain text, never expanded.
		expect(out).toBe('<svg xmlns="http://www.w3.org/2000/svg"><text>&amp;lol2; &amp; A</text></svg>');
	});

	it('drops animations that could set a link', () => {
		expect(sanitizeSvg('<svg><a><animate attributeName="href" to="javascript:alert(1)"/><rect/></a></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><a><rect/></a></svg>');
		expect(sanitizeSvg('<svg><a href="#x"><animate attributeName="href" values="javascript:alert(1)"/><rect/></a></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><a href="#x"><rect/></a></svg>');
		expect(sanitizeSvg('<svg><a><set attributeName="href" to="javascript:alert(1)"/><rect/></a></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><a><rect/></a></svg>');
	});

	it('cleans styles', () => {
		const out = sanitizeSvg('<svg><style>@import url(https://x/y.css); .a{fill:url(#g);background:url(https://x/t.png)}</style><rect style="fill:red;behavior:url(x.htc)"/></svg>')!;
		expect(out).not.toMatch(/import|https|htc/);
		expect(out).toContain('fill:url(#g)');
	});

	it('closes what was left open and ignores markup after the root', () => {
		expect(sanitizeSvg('<svg><g><rect></svg><script>x</script>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g><rect/></g></svg>');
	});

	it('drops <use> pointing at data: or outside files', () => {
		expect(sanitizeSvg('<svg><use href="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+#x"/><use xlink:href="data:image/svg+xml,&lt;svg onload=alert(1)&gt;"/><use href="https://evil.example/s.svg#a"/></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><use/><use/><use/></svg>');
	});

	it('drops scripts in any letter case', () => {
		const out = sanitizeSvg('<svg><sCrIpT>alert(1)</ScRiPt><SCRIPT xlink:href="https://evil.example/x.js"/><rect/></svg>')!;
		expect(out).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
	});

	it('drops entity-encoded javascript: links', () => {
		const out = sanitizeSvg('<svg><a href="&#106;avascript:alert(1)"><rect/></a><a xlink:href="&#x6A;&#x61;vascript&#58;alert(1)"><circle/></a><a href="java&#x09;script:alert(1)"><g/></a></svg>')!;
		expect(out).toBe('<svg xmlns="http://www.w3.org/2000/svg"><a><rect/></a><a><circle/></a><a><g/></a></svg>');
	});

	it('returns null for anything that is not an SVG document', () => {
		expect(sanitizeSvg('<html><svg></svg></html>')).toBeNull();
		expect(sanitizeSvg('hello')).toBeNull();
	});

	it('escapes attribute values afresh', () => {
		expect(sanitizeSvg(`<svg><text x='1"><script>'>a</text></svg>`)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><text x="1&quot;&gt;&lt;script&gt;">a</text></svg>');
	});
});

describe('setSvgWindow', () => {
	it('throws, rather than passing SVG through, when there is no DOM, and uses the window it is given', () => {
		const win = window as unknown as SvgWindow;
		vi.stubGlobal('window', undefined);
		try {
			setSvgWindow(null);
			expect(() => sanitizeSvg('<svg/>')).toThrow(/needs a DOM/);
			expect(sanitizeSvg('hello')).toBeNull();
			setSvgWindow(win);
			expect(sanitizeSvg('<svg onload="x()"><rect/></svg>')).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
		} finally {
			vi.unstubAllGlobals();
			setSvgWindow(null);
		}
	});
});

describe('cleanCss', () => {
	it('keeps fragment urls only', () => {
		expect(cleanCss('fill: url("#a"); mask: url(http://x)')).toBe('fill: url("#a"); mask: none');
	});
});
