/**
 * One entry, two documents. The page itself is the monitor (tube/): glass, case and knobs. The editor
 * runs in a blank frame of the same page (screen/), which loads this same script. A blank frame needs
 * no address of its own, so it works where a page's policy allows no frames, as in a Notion block.
 */
import { SCREEN_ID } from './surface'

if (window.frameElement?.id === SCREEN_ID) void import('./screen/screen').then(({ open }) => open())
else void import('./tube/tube').then(({ start }) => start(import.meta.url))
