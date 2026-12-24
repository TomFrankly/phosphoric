import Content from "./tabs-content.svelte";
import Trigger from "./tabs-trigger.svelte";
import Root from "./tabs.svelte";
import List from "./tabs-list.svelte";
import {
	tabsListVariants,
	type TabsListVariant,
	parasolTabsListVariants,
	parasolTabsTriggerVariants,
	parasolTabsIconVariants,
	parasolTabsLabelVariants,
} from "./tabs-list.variants.js";

export {
	Root,
	Content,
	List,
	Trigger,
	tabsListVariants,
	type TabsListVariant,
	parasolTabsListVariants,
	parasolTabsTriggerVariants,
	parasolTabsIconVariants,
	parasolTabsLabelVariants,
	//
	Root as Tabs,
	Content as TabsContent,
	List as TabsList,
	Trigger as TabsTrigger,
};
