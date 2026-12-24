/**
 * Parasol UI: the kit Sheet. The Dialog's parts with a Content that comes from an edge of the
 * popup card: `<Sheet.Root><Sheet.Content side="bottom">…`. See sheet-content.svelte.
 */
import Content from './sheet-content.svelte'
import {
	Action,
	Body,
	Cancel,
	Close,
	Description,
	Footer,
	Header,
	Root,
	Title,
	Trigger,
} from '../dialog/index.js'
export { type SheetSide } from '../dialog/dialog-look'

export {
	Root,
	Trigger,
	Close,
	Content,
	Header,
	Title,
	Description,
	Body,
	Footer,
	Action,
	Cancel,
	//
	Root as Sheet,
	Trigger as SheetTrigger,
	Close as SheetClose,
	Content as SheetContent,
	Header as SheetHeader,
	Title as SheetTitle,
	Description as SheetDescription,
	Body as SheetBody,
	Footer as SheetFooter,
	Action as SheetAction,
	Cancel as SheetCancel,
}
