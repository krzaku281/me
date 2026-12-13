<script lang="ts">
	import Certificates from '@me/lib/components/Certificates.svelte';
	import Page from '@me/lib/components/Page.svelte';
	import TextWithLink from '@me/lib/components/TextWithLink.svelte';
	import { scans } from '@me/lib/images/index.ts';
	import { m } from '@me/lib/paraglide/messages.js';
</script>

<Page id="prana">
	<div class="prose">
		<p>{m['page.prana.body.p1']()}</p>
		<p>{m['page.prana.body.p2']()}</p>
		<p>{m['page.prana.body.p3']()}</p>
		<p>
			<TextWithLink
				text={(inputs) => m['page.prana.body.p4'](inputs)}
				label={m['page.prana.body.p4Link']()}
				href="https://www.mocprany.pl/"
			/>
		</p>
		<p>{m['page.prana.body.p5']()}</p>
	</div>

	<Certificates
		items={[
			{ scan: scans.pranaBasic, name: m['certificate.prana.basic']() },
			{ scan: scans.pranaPsychotherapy, name: m['certificate.prana.psychotherapy']() }
		]}
	/>
</Page>
