/**
 * `@parasolui/ui/dev-tools`: an app's Dev tools (dev builds only, by the app's choice). DevToolsShell is
 * the list of tools and the open tool's page; DevToolsDialog puts it over the app; DevToolbar is a
 * page's toolbar in the shell's title row. The app supplies the tools (DevToolsEntry) and draws each
 * page. See COMPONENTS.md.
 */
export { default as DevToolsShell } from './DevToolsShell.svelte'
export { default as DevToolsDialog } from './DevToolsDialog.svelte'
export { default as DevToolbar } from './DevToolbar.svelte'
export { groupTools, toolMatches, devToolsMemory, DEV_TOOLS_LIST, DEV_TOOLS_SPLIT_AT, type DevToolsEntry, type DevToolsGroup } from './dev-tools'
/** How the page keeps up (frames, long tasks, layout shift, the heap) and the readout that shows it. */
export { append, blockingOf, buckets, devMark, frameLevel, GOOD_FRAME_MS, LONG_TASK_MS, MARK_PREFIX, PerfMeter, report, SLOW_FRAME_MS, slowFrames, summarize, trimBefore, worst } from '../perf-meter'
export type { PerfBatch, PerfEvent, PerfHeap, PerfMark, PerfRecording, PerfSample, PerfSamples, PerfShift, PerfSummary } from '../perf-meter'
export { readoutLines, startPerfReadout } from '../perf-readout'
export type { PerfReadout } from '../perf-readout'
