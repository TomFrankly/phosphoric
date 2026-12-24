/** The pages a first visit finds. */
const welcome = `# Phosphoric

A Markdown editor behind **curved glass**. Every word is live: click anywhere, select a line, or press \`/\` on an empty line for blocks.

## Try these

- [x] Switch the monitor on
- [ ] Type \`##\` and a space to start a heading
- [ ] Select some words for the *formatting bar*
- [ ] Turn a knob below the screen
- [ ] Press **F1** for every command

> The beam lights the phosphor, and the phosphor remembers it for a moment. Turn **Trail** up and it remembers for longer.

## It's a real document

| Key | Does            |
| --- | --------------- |
| F1  | Commands        |
| F2  | Pages           |
| F4  | Markdown source |
| F8  | Next phosphor   |
| F9  | Key sounds      |
| F10 | Settings        |

\`\`\`js
const glow = (beam) => beam.map((light) => light * 0.62)
\`\`\`

1. Pages are kept as Markdown, in this browser.
2. Undo, find, tables, footnotes and pasted Markdown all work.
3. Drag a block by the grip on its left to move it.
`

const tubes = `# How a tube draws

A CRT has no pixels of its own. An electron beam sweeps the back of the glass, line by line, and the coating glows where it lands.

## Three things to look for

1. **Scan lines.** The beam is wider when it's brighter, so bold strokes close the gaps.
2. **Persistence.** The coating goes on glowing after the beam has moved on. Green P1 phosphor was slow; white P4 was quick. That's the Trail knob.
3. **Halation.** Light bounces inside the thick glass and spreads into a halo.

---

*Turn Glow all the way down, then up again, to see the third one.*
`

export const SAMPLES = [
	{ name: 'welcome.md', text: welcome },
	{ name: 'how-a-tube-draws.md', text: tubes },
]
