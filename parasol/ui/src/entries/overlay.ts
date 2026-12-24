/**
 * `@parasolui/ui/overlay`: what menus, popovers and dialogs share, for an app that draws its own: where
 * they portal to, Esc for the top layer only, the room a modal leaves reachable, and the menu's classes.
 */
export { parasolPortalTo, setShadcnPortalTarget } from '../portal'
export { kitRoom } from '../kitRoom'
export type { RoomAnchor } from '../kitRoom'
export { modalRoom } from '../modalRoom'
export { openMenu } from '../openMenu'
export { ESC_LAYER, escClosedLayer, escLayerOpen, noteEscLayer, watchEscLayers } from '../esc-layer'
export { fixedFrameOf, toFixedFrame } from '../fixedFrame'
export type { FixedFrame } from '../fixedFrame'
export { markPaperMenu, PAPER_MENU_SCOPE, paperMenu, paperScopeOf } from '../paper-menus'
export { menuActionTextClass, menuItemClass, menuLabelClass, menuPartClass, menuScrollClass, menuShortcutClass, menuSplitSurfaceClass, menuSurfaceClass } from '../components/menu/menu.variants'
export { touchLater, whenTouched } from '../touch-later'
