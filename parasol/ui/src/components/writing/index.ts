// The writing modes: their settings (one set per app, remembered), which are on
// now (Focus for the window, Paper and Hemingway per page), the ⋯ menu's Writing submenu and the
// settings page. PageShell draws Paper and Focus; @parasolui/editor's hemingway draws Hemingway; the
// Teleprompter is @parasolui/ui/teleprompter.
export { default as WritingMenu } from './writing-menu.svelte'
export { default as WritingSettings, WRITING_SETTINGS_PAGE, WRITING_SECTION_PAGES, WRITING_SECTIONS, type WritingSection } from './writing-settings.svelte'
export { default as PaperPicker } from './paper-picker.svelte'
export { default as FocusExitButton } from './focus-exit-button.svelte'
export { default as WritingStatus } from './writing-status.svelte'
export { default as EditorFontPicker } from './editor-font-picker.svelte'
// A page's ⋯ menu: Font Size and Font Style submenus, and Paper's color and background.
export { default as TextMenu } from './text-menu.svelte'
export { default as PaperMenu } from './paper-menu.svelte'
// The writing timer: the store, its dial, the status-line part,
// the Focus-mode float and the resume question.
export { default as TimerDial } from './timer-dial.svelte'
export { default as StatusTimer } from './status-timer.svelte'
export { default as FloatingTimer } from './floating-timer.svelte'
export { default as TimerPrompt } from './timer-prompt.svelte'
export {
	WritingTimer,
	createWritingTimer,
	timerSeconds,
	sessionDuration,
	sessionText,
	sessionsSummary,
	TIMER_MIN_MINUTES,
	TIMER_MAX_MINUTES,
	TIMER_DEFAULT_MINUTES,
	TIMER_END_LEAD,
	type TimerState,
	type TimerSession,
	type TimerSounds,
	type TimerOptions,
	type TimerPlayer,
} from './timer.svelte'
export {
	TEXT_DEFAULTS,
	TEXT_WIDTHS,
	TEXT_WIDTH_RANGE,
	TEXT_SIZES,
	TEXT_SIZE_BASE,
	TEXT_SIZE_RANGE,
	FONT_SIZES,
	TEXT_WEIGHTS,
	LINE_HEIGHT_BASE,
	LINE_HEIGHT_RANGE,
	PAPER_MARGIN,
	PAPER_DEFAULT_WIDTH,
	editorFonts,
	editorFont,
	platform,
	textOptions,
	sheetWidth,
	textWidthForSheet,
	textWidthLabel,
	snapLineHeight,
	columnVars,
	editorTextVars,
	styleText,
	type TextOptions,
	type TextWidth,
	type EditorFont,
	type Platform,
} from './text'
// Writing glue for any app of pages: the timer's sessions per page, length targets per
// page, Paper mode waiting for its desk, and Focus mode folding the window's sidebar.
export { createPageTimer, localSessionLog, type SessionLog, type LocalSessionLog, type PageTimerOptions } from './page-timer.svelte'
export { lengthTargets, TARGET_MAX, type LengthTargets } from './length-target.svelte'
export { setPaper, togglePaper, preloadDesk } from './paper-mode'
export { focusWindow, sidebarAfterFocus, FULLSCREEN_DELAY, type FocusWindowOptions } from './focus-window.svelte'
export { READING_SPEEDS, READING_SPEED, readingSpeed, readingSeconds, formatDuration, targetStatus, wordsText, readingText, type LengthTarget, type TargetStatus, type TargetTone } from './status'
export {
	writingSetting,
	writingModes,
	pageText,
	pageDesk,
	WRITING_PAGE_DESK_KEY,
	pageTextValue,
	pageTextOver,
	withPageText,
	WRITING_PAGE_TEXT_KEY,
	WRITING_DEFAULTS,
	WRITING_SETTING_KEY,
	WRITING_PAGES_KEY,
	PAPER_WIDTH,
	TELEPROMPTER_SPEED,
	TELEPROMPTER_SIZE,
	type WritingOptions,
	type ViewOptions,
	type FocusOptions,
	type HemingwayOptions,
	type PaperOptions,
	type PaperTone,
	type TeleprompterOptions,
	type PageMode,
	type PageText,
	type PageDesk,
	type PageTextStore,
} from './setting.svelte'
