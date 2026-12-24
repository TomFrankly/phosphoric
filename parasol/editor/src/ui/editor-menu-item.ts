import type { IconName } from '@parasolui/ui/icon'

/** An app's own item in the page's right-click menu, for the selected text (PageEditor's `menuItems`). */
export type EditorMenuItem = { id: string; label: string; icon: IconName; run: () => void }
