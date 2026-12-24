/**
 * Parasol UI: the kit Drawer, a slide-up card for phones that you drag down to close and up to
 * expand: `<Drawer.Root bind:open><Drawer.Content>…`. Built on the bottom Sheet, so its focus,
 * Esc, scrim and close rules are the Dialog's. See drawer-content.svelte.
 */
import Root from './drawer.svelte'
import Content from './drawer-content.svelte'
import Header from './drawer-header.svelte'
import { Body, Close, Description, Footer, Title, Trigger } from '../dialog/index.js'
export { type DrawerSnap } from './drawer-drag'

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
	//
	Root as Drawer,
	Trigger as DrawerTrigger,
	Close as DrawerClose,
	Content as DrawerContent,
	Header as DrawerHeader,
	Title as DrawerTitle,
	Description as DrawerDescription,
	Body as DrawerBody,
	Footer as DrawerFooter,
}
