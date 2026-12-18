<script lang="ts">
	import ClubOverviewLive from '$lib/components/ClubOverviewLive.svelte';
	import { CLUB_NAME, PRODUCT_NAME } from '$lib/constants';
	import { timeAgo } from '$lib/utils';

	let { data } = $props<{ data: any }>();

	const publicSites = $derived(
		(data.websites ?? []).filter(
			(site: any) => site.status === 'ACTIVE' && (site.visibility ?? 'PUBLIC') === 'PUBLIC'
		)
	);
</script>

<svelte:head>
	<title>Member dashboard - {PRODUCT_NAME}</title>
</svelte:head>

<div class="space-y-8">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-white">
				Hi {data.user?.name.split(' ')[0]}, welcome to {CLUB_NAME}
			</h1>
			<p class="mt-1 text-sm text-zinc-400">
				Your member dashboard: live club stats, money, links and everything the club is shipping.
			</p>
		</div>
		<span class="rounded-full bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/20">
			Member
		</span>
	</div>

	<ClubOverviewLive
		initialOverview={data.overview}
		initialMyGithub={data.myGithub}
		githubUsername={data.githubUsername}
		showInternal={false}
	/>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
		<a
			href="/websites"
			class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 transition-colors hover:border-zinc-700"
		>
			<p class="text-sm font-medium text-white">Club websites</p>
			<p class="mt-1 text-xs text-zinc-500">Browse every site the club hosts.</p>
		</a>
		<a
			href="/stats"
			class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 transition-colors hover:border-zinc-700"
		>
			<p class="text-sm font-medium text-white">Club stats</p>
			<p class="mt-1 text-xs text-zinc-500">Public pageviews and visitor numbers.</p>
		</a>
		<a
			href="/settings"
			class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 transition-colors hover:border-zinc-700"
		>
			<p class="text-sm font-medium text-white">Your account</p>
			<p class="mt-1 text-xs text-zinc-500">Link your GitHub and change your password.</p>
		</a>
	</div>

	<div>
		<div class="mb-4 flex items-center justify-between">
			<div>
				<h2 class="text-lg font-semibold text-white">Live club sites</h2>
				<p class="text-sm text-zinc-500">{publicSites.length} public sites</p>
			</div>
			<a href="/websites" class="text-xs font-medium text-zinc-500 hover:text-zinc-300">
				View all
			</a>
		</div>

		{#if publicSites.length === 0}
			<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-500">
				No public sites are live yet.
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each publicSites.slice(0, 6) as site (site.id)}
					<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
						<div class="flex items-start justify-between gap-3">
							<div class="min-w-0">
								<h3 class="truncate text-sm font-semibold text-white">{site.name}</h3>
								<p class="mt-0.5 truncate text-xs text-zinc-500">/{site.slug}</p>
							</div>
							<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
								Live
							</span>
						</div>
						<p class="mt-3 text-xs text-zinc-500">Created {timeAgo(site.createdAt)}</p>
						<div class="mt-4 flex gap-2">
							<a
								href="{data.baseUrl}/{site.slug}/"
								target="_blank"
								rel="noopener noreferrer"
								class="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-center text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white"
							>
								Open
							</a>
							<a
								href="/websites/{site.id}"
								class="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-center text-xs font-semibold text-white transition-all hover:bg-emerald-500 active:scale-[0.98]"
							>
								View
							</a>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>
