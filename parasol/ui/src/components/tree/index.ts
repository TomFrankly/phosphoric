// An editable tree (a docs site's nav editor): sections and nested items, drag to
// reorder and nest, a keyboard and menu route for every drag, rename in place. Its changes are
// pure TreeOps (../../tree-ops.ts).
import Root from './tree.svelte'

export { Root, Root as Tree }
export {
	applyTreeOp,
	findNode,
	newTreeId,
	type TreeNode,
	type TreeOp,
	type TreeSection,
} from '../../tree-ops'
