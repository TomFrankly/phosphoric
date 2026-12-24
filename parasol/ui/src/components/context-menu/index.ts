// The kit ContextMenu: one menu for an area, opened by right-click, a long press, ⇧F10 /
// the ContextMenu key (Trigger) or a ⠿ / ⋯ button (Grip), or from code (Open). Its rows are the kit DropdownMenu's,
// so submenus, checkbox and radio rows, shortcuts and the menu look are shared; Actions draws
// rows from the app's ActionRegistry.
import Root from './context-menu.svelte'
import Trigger from './context-menu-trigger.svelte'
import Grip from './context-menu-grip.svelte'
import Content from './context-menu-content.svelte'
import Open from './context-menu-open.svelte'
import Actions from './context-menu-actions.svelte'
import Item from '../dropdown-menu/dropdown-menu-item.svelte'
import ItemText from '../dropdown-menu/dropdown-menu-item-text.svelte'
import CheckboxItem from '../dropdown-menu/dropdown-menu-checkbox-item.svelte'
import RadioGroup from '../dropdown-menu/dropdown-menu-radio-group.svelte'
import RadioItem from '../dropdown-menu/dropdown-menu-radio-item.svelte'
import Group from '../dropdown-menu/dropdown-menu-group.svelte'
import GroupHeading from '../dropdown-menu/dropdown-menu-group-heading.svelte'
import Label from '../dropdown-menu/dropdown-menu-label.svelte'
import Separator from '../dropdown-menu/dropdown-menu-separator.svelte'
import Shortcut from '../dropdown-menu/dropdown-menu-shortcut.svelte'
import Sub from '../dropdown-menu/dropdown-menu-sub.svelte'
import SubTrigger from '../dropdown-menu/dropdown-menu-sub-trigger.svelte'
import SubContent from '../dropdown-menu/dropdown-menu-sub-content.svelte'

/** The rows Actions draws, for an app's own menu or a test: what each says now and whether it can run. */
export { actionRows, runRow, type ActionRow, type Within } from './action-rows.js'

export {
	isContextMenuKey,
	type ContextMenuAnchor,
	type ContextMenuOpen,
} from './context-menu-state.svelte.js'

export {
	Root,
	Trigger,
	Grip,
	Content,
	Open,
	Actions,
	Item,
	ItemText,
	CheckboxItem,
	RadioGroup,
	RadioItem,
	Group,
	GroupHeading,
	Label,
	Separator,
	Shortcut,
	Sub,
	SubTrigger,
	SubContent,
	//
	Root as ContextMenu,
	Trigger as ContextMenuTrigger,
	Grip as ContextMenuGrip,
	Content as ContextMenuContent,
	Open as ContextMenuOpener,
	Actions as ContextMenuActions,
}
