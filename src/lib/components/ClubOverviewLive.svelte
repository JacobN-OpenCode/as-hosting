<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { timeAgo } from '$lib/utils';
	import type { ClubOverview, IntegrationResult, GithubUserStats } from '$lib/club';

	let {
		initialOverview,
		initialMyGithub = null,
		githubUsername = null,
		showInternal = true
	} = $props<{
		initialOverview: ClubOverview;
		initialMyGithub?: IntegrationResult<GithubUserStats> | null;
		githubUsername?: string | null;
		showInternal?: boolean;
	}>();

	let overview = $state(untrack(() => initialOverview));
	let myGithub = $state(untrack(() => initialMyGithub));
	let refreshing = $state(false);
	let refreshError = $state('');
	let lastUpdated = $state(untrack(() => initialOverview.fetchedAt));

	const count = (value: number) => Number(value || 0).toLocaleString('en-GB');

	async function refresh(force = false) {
		if (refreshing) return;
		refreshing = true;
		refreshError = '';
		try {
			const res = await fetch(`/api/club/overview${force ? '?refresh=1' : ''}`, {
				headers: { accept: 'application/json' }
			});
			if (!res.ok) throw new Error(`Request failed (${res.status})`);
			const body = await res.json();
			if (body.overview) {
				overview = body.overview;
				lastUpdated = body.overview.fetchedAt;
			}
			myGithub = body.myGithub ?? null;
		} catch (err) {
			refreshError = err instanceof Error ? err.message : 'Could not refresh';
		} finally {
			refreshing = false;
		}
	}

	onMount(() => {
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible') void refresh(false);
		}, 60_000);
		return () => clearInterval(timer);
	});
</script>

<section class="space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-lg font-semibold text-white">Club live</h2>
			<p class="mt-0.5 text-xs text-zinc-500">
				GitHub, HCB and the Clubs platform, updated automatically while this page is open.
				{#if lastUpdated}
					Last fetched {timeAgo(lastUpdated)}.
				{/if}
			</p>
		</div>
		<button
			type="button"
			onclick={() => refresh(true)}
			disabled={refreshing}
			class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white disabled:opacity-50"
		>
			{refreshing ? 'Refreshing...' : 'Refresh'}
		</button>
	</div>

	{#if refreshError}
		<div class="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
			{refreshError}
		</div>
	{/if}

	<div class="flex flex-wrap gap-2">
		<a
			href={overview.links.autoCommit}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
		>
			Auto-Commit
		</a>
		{#if showInternal}
			<a
				href={overview.links.autoCommitInternal}
				class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
			>
				Auto-Commit controls
			</a>
		{/if}
		<a
			href={overview.links.githubOrg}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
		>
			GitHub org
		</a>
		<a
			href={overview.links.hcb}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
		>
			HCB page
		</a>
		<a
			href={overview.links.clubsPlatform}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
		>
			Clubs platform
		</a>
	</div>

	<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
		<!-- GitHub summary -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
			<div class="flex items-center gap-3">
				{#if overview.github.data?.avatarUrl}
					<img src={overview.github.data.avatarUrl} alt="" class="h-8 w-8 rounded-lg border border-zinc-700" />
				{/if}
				<div class="min-w-0">
					<h3 class="truncate text-sm font-semibold text-white">GitHub</h3>
					<p class="truncate text-xs text-zinc-500">
						{#if overview.github.data}@{overview.github.data.org}{:else}Org activity{/if}
					</p>
				</div>
			</div>

			{#if overview.github.data}
				{@const gh = overview.github.data}
				<div class="mt-4 flex items-baseline gap-4">
					<div>
						<p class="text-2xl font-semibold tracking-tight text-white">{count(gh.repoCount)}</p>
						<p class="text-[11px] text-zinc-500">repos</p>
					</div>
					<div>
						<p class="text-2xl font-semibold tracking-tight text-white">{count(gh.stars)}</p>
						<p class="text-[11px] text-zinc-500">stars</p>
					</div>
					<div>
						<p class="text-2xl font-semibold tracking-tight text-white">{count(gh.members)}</p>
						<p class="text-[11px] text-zinc-500">public members</p>
					</div>
				</div>

				{#if gh.recentCommits[0]}
					{@const commit = gh.recentCommits[0]}
					<div class="mt-4 rounded-lg border border-zinc-800 bg-zinc-950/50 px-3 py-2">
						<p class="truncate text-xs text-zinc-300">{commit.message}</p>
						<p class="mt-0.5 truncate text-[11px] text-zinc-500">
							{commit.repo} · {commit.author}
							{#if commit.at}· {timeAgo(commit.at)}{/if}
						</p>
					</div>
				{/if}

				<details class="mt-3 text-xs">
					<summary class="cursor-pointer text-zinc-500 hover:text-zinc-300">GitHub details</summary>
					<div class="mt-3 space-y-3">
						{#if gh.languages.length}
							<div class="flex flex-wrap gap-1.5">
								{#each gh.languages.slice(0, 8) as lang (lang.language)}
									<span class="rounded-full border border-zinc-700 bg-zinc-800/70 px-2 py-0.5 text-[11px] text-zinc-300">
										{lang.language}
									</span>
								{/each}
							</div>
						{/if}
						{#if gh.topRepos.length}
							<ul class="space-y-1.5">
								{#each gh.topRepos.slice(0, 4) as repo (repo.fullName || repo.name)}
									<li class="flex items-center justify-between gap-2">
										<a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer" class="truncate font-mono text-zinc-300 hover:text-emerald-400">{repo.name}</a>
										<span class="shrink-0 text-zinc-500">★ {count(repo.stars)}</span>
									</li>
								{/each}
							</ul>
						{/if}
						{#if gh.recentCommits.length}
							<ul class="space-y-1.5 border-t border-zinc-800 pt-3">
								{#each gh.recentCommits.slice(0, 6) as commit (commit.url)}
									<li>
										<a href={commit.url} target="_blank" rel="noopener noreferrer" class="block truncate text-zinc-300 hover:text-emerald-400">{commit.message}</a>
										<p class="truncate text-[11px] text-zinc-500">{commit.repo} · {commit.author}{#if commit.at} · {timeAgo(commit.at)}{/if}</p>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				</details>
			{:else if overview.github.error}
				<p class="mt-4 text-xs text-amber-300">{overview.github.error}</p>
			{/if}
		</div>

		<!-- HCB summary -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-semibold text-white">HCB balance</h3>
				{#if overview.hcb.data?.financiallyFrozen}
					<span class="rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400">Frozen</span>
				{/if}
			</div>
			<p class="mt-1 text-xs text-zinc-500">{overview.hcb.data?.name || 'Hack Club Bank'}</p>

			{#if overview.hcb.data}
				{@const hcb = overview.hcb.data}
				<p class="mt-4 text-3xl font-semibold tracking-tight text-white">{hcb.balanceFormatted}</p>
				<p class="mt-1 text-xs text-zinc-500">{hcb.totalRaisedFormatted} raised in total</p>
				<details class="mt-3 text-xs">
					<summary class="cursor-pointer text-zinc-500 hover:text-zinc-300">Balance details</summary>
					<dl class="mt-3 space-y-1.5">
						<div class="flex justify-between"><dt class="text-zinc-500">Incoming</dt><dd class="text-zinc-300">{hcb.incomingBalanceFormatted}</dd></div>
						<div class="flex justify-between"><dt class="text-zinc-500">Fees</dt><dd class="text-zinc-300">{hcb.feeBalanceFormatted}</dd></div>
					</dl>
					<p class="mt-2 text-[11px] text-zinc-500">Public HCB API v3 via Transparency Mode.</p>
				</details>
			{:else if overview.hcb.error}
				<p class="mt-4 text-xs text-amber-300">{overview.hcb.error}</p>
			{/if}
		</div>

		<!-- Clubs platform summary -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-semibold text-white">Clubs platform</h3>
				{#if overview.clubApi.data?.status}
					<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">{overview.clubApi.data.status}</span>
				{/if}
			</div>
			<p class="mt-1 truncate text-xs text-zinc-500">{overview.clubApi.data?.clubName || 'Hack Club Clubs API'}</p>

			{#if overview.clubApi.data}
				{@const club = overview.clubApi.data}
				<div class="mt-4 flex items-baseline gap-4">
					{#if club.memberCount !== null}
						<div>
							<p class="text-2xl font-semibold tracking-tight text-white">{count(club.memberCount)}</p>
							<p class="text-[11px] text-zinc-500">members</p>
						</div>
					{/if}
					{#if club.shipCount !== null}
						<div>
							<p class="text-2xl font-semibold tracking-tight text-white">{count(club.shipCount)}</p>
							<p class="text-[11px] text-zinc-500">ships</p>
						</div>
					{/if}
				</div>
				<details class="mt-3 text-xs">
					<summary class="cursor-pointer text-zinc-500 hover:text-zinc-300">Club details</summary>
					<dl class="mt-3 space-y-1.5">
						{#if club.place}
							<div class="flex justify-between gap-3"><dt class="text-zinc-500">Place</dt><dd class="text-right text-zinc-300">{club.place}</dd></div>
						{/if}
						{#if club.meetingDays}
							<div class="flex justify-between gap-3"><dt class="text-zinc-500">Meets</dt><dd class="text-zinc-300">{club.meetingDays}{#if club.meetingLength} ({club.meetingLength} min){/if}</dd></div>
						{/if}
					</dl>
				</details>
			{:else if overview.clubApi.error}
				<p class="mt-4 text-xs text-amber-300">{overview.clubApi.error}</p>
			{/if}
		</div>
	</div>

	<!-- Member's own GitHub -->
	<div class="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
		{#if myGithub?.ok && myGithub.data}
			{@const user = myGithub.data}
			{#if user.avatarUrl}
				<img src={user.avatarUrl} alt="" class="h-10 w-10 rounded-full border border-zinc-700" />
			{/if}
			<div class="min-w-0 flex-1">
				<h3 class="text-sm font-semibold text-white">
					<a href={user.htmlUrl} target="_blank" rel="noopener noreferrer" class="hover:text-emerald-400">{user.name}</a>
					<span class="ml-1 font-mono text-xs font-normal text-zinc-500">@{user.login}</span>
				</h3>
				<p class="mt-0.5 truncate text-xs text-zinc-500">{user.bio || 'Your GitHub profile'}</p>
			</div>
			<div class="flex gap-4 text-xs text-zinc-400">
				<span><strong class="text-white">{count(user.publicRepos)}</strong> repos</span>
				<span><strong class="text-white">{count(user.followers)}</strong> followers</span>
			</div>
		{:else if githubUsername}
			<div class="min-w-0 flex-1">
				<h3 class="text-sm font-semibold text-white">Your GitHub: @{githubUsername}</h3>
				<p class="mt-0.5 text-xs text-zinc-500">{myGithub?.error || 'Stats are not available right now.'}</p>
			</div>
			<a href="/settings" class="text-xs text-emerald-400 hover:underline">Change in settings</a>
		{:else}
			<div class="min-w-0 flex-1">
				<h3 class="text-sm font-semibold text-white">Your GitHub stats</h3>
				<p class="mt-0.5 text-xs text-zinc-500">Link your GitHub username to show your repos and followers here.</p>
			</div>
			<a href="/settings" class="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white">Link GitHub</a>
		{/if}
	</div>
</section>
