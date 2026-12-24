<script lang="ts">
	import SettingRow from './SettingRow.svelte'
	import { settingRows } from './setting-keys'
</script>

<div {@attach settingRows()}>
	<SettingRow label="Theme"><button type="button" data-testid="control">Dark</button></SettingRow>
	<SettingRow label="Look"><button type="button" data-testid="other">Today</button></SettingRow>
</div>
