import Close from "./dialog-close.svelte";
import Content from "./dialog-content.svelte";
import Description from "./dialog-description.svelte";
import Footer from "./dialog-footer.svelte";
import Header from "./dialog-header.svelte";
import Overlay from "./dialog-overlay.svelte";
import Portal from "./dialog-portal.svelte";
import Title from "./dialog-title.svelte";
import Trigger from "./dialog-trigger.svelte";
import Root from "./dialog.svelte";
// Parasol UI: the card placement on its own, and the look shared with the parts.
import CardContent from "./dialog-card-content.svelte";
// Parasol UI: the footer buttons the dialog's keys drive (design rule 18, dialog-keys.ts).
import Action from "./dialog-action.svelte";
import Cancel from "./dialog-cancel.svelte";
// Parasol UI: the surface look's scrolling body and the danger confirm.
import Body from "./dialog-body.svelte";
import Scrim from "./dialog-scrim.svelte";
import Panel from "./dialog-panel.svelte";
import Danger from "./dialog-danger.svelte";
import DangerHeader from "./dialog-danger-header.svelte";
export { type DialogLook, type DialogSize, type ParasolDialogVariant, type SheetSide } from "./dialog-look";
export { type DangerLevel, confirmTextMatches, containedDismisses, surfaceDismisses } from "./dialog-rules";

export {
	Root,
	Title,
	Portal,
	Footer,
	Header,
	Trigger,
	Overlay,
	Content,
	Description,
	Close,
	CardContent,
	Action,
	Cancel,
	Body,
	Scrim,
	Panel,
	Danger,
	DangerHeader,
	//
	Root as Dialog,
	Title as DialogTitle,
	Portal as DialogPortal,
	Footer as DialogFooter,
	Header as DialogHeader,
	Trigger as DialogTrigger,
	Overlay as DialogOverlay,
	Content as DialogContent,
	Description as DialogDescription,
	Close as DialogClose,
	CardContent as DialogCardContent,
	Action as DialogAction,
	Cancel as DialogCancel,
	Body as DialogBody,
	Scrim as DialogScrim,
	Panel as DialogPanel,
	Danger as DangerDialog,
};
