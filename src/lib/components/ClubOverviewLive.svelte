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
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 class="text-lg font-semibold text-white">Live club overview</h2>
			<p class="mt-0.5 text-xs text-zinc-500">
				GitHub, HCB and the Clubs platform, refreshed from their APIs while this page is open.
				{#if lastUpdated}
					Last fetched {timeAgo(lastUpdated)}.
				{/if}
			</p>
		</div>
		<button
			type="button"
			onclick={() => refresh(true)}
			disabled={refreshing}
			class="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white disabled:opacity-50"
		>
			<svg
				class="h-3.5 w-3.5 {refreshing ? 'animate-spin' : ''}"
				fill="none"
				viewBox="0 0 24 24"
				stroke="currentColor"
				stroke-width="2"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M4 4v5h5M20 20v-5h-5M20 9A8 8 0 006.3 5.3L4 9m0 6a8 8 0 0013.7 3.7L20 15"
				/>
			</svg>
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
			<svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
			</svg>
		</a>
		{#if showInternal}
			<a
				href={overview.links.autoCommitInternal}
				class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
			>
				Auto-Commit control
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
			HCB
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

	<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
		<!-- GitHub -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 lg:col-span-2">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-3">
					{#if overview.github.data?.avatarUrl}
						<img
							src={overview.github.data.avatarUrl}
							alt=""
							class="h-10 w-10 rounded-lg border border-zinc-700"
						/>
					{/if}
					<div>
						<h3 class="text-sm font-semibold text-white">
							{overview.github.data?.name || 'GitHub'}
						</h3>
						<p class="text-xs text-zinc-500">
							{#if overview.github.data}
								<a
									href={overview.github.data.htmlUrl}
									target="_blank"
									rel="noopener noreferrer"
									class="font-mono hover:text-emerald-400"
								>
									@{overview.github.data.org}
								</a>
								{#if overview.github.data.description}
									· {overview.github.data.description}
								{/if}
							{:else}
								Live stats from the GitHub API
							{/if}
						</p>
					</div>
				</div>
				{#if overview.github.data}
					<div class="flex flex-wrap gap-4 text-xs text-zinc-400">
						<span><strong class="text-white">{count(overview.github.data.repoCount)}</strong> repos</span>
						<span><strong class="text-white">{count(overview.github.data.stars)}</strong> stars</span>
						<span><strong class="text-white">{count(overview.github.data.members)}</strong> public members</span>
						<span><strong class="text-white">{count(overview.github.data.openIssues)}</strong> open issues</span>
					</div>
				{/if}
			</div>

			{#if overview.github.data}
				{@const gh = overview.github.data}
				{#if gh.languages.length}
					<div class="mt-4 flex flex-wrap gap-1.5">
						{#each gh.languages.slice(0, 8) as lang (lang.language)}
							<span class="rounded-full border border-zinc-700 bg-zinc-800/70 px-2 py-0.5 text-[11px] text-zinc-300">
								{lang.language} <span class="text-zinc-500">{lang.repos}</span>
							</span>
						{/each}
					</div>
				{/if}

				<div class="mt-5 grid gap-5 md:grid-cols-2">
					<div>
						<h4 class="text-xs font-semibold tracking-wide text-zinc-400 uppercase">Recent commits</h4>
						{#if gh.recentCommits.length}
							<ul class="mt-2 divide-y divide-zinc-800/70">
								{#each gh.recentCommits.slice(0, 7) as commit (commit.url)}
									<li class="py-2">
										<a
											href={commit.url}
											target="_blank"
											rel="noopener noreferrer"
											class="block truncate text-xs font-medium text-zinc-200 hover:text-emerald-400"
										>
											{commit.message}
										</a>
										<p class="mt-0.5 truncate text-[11px] text-zinc-500">
											<span class="font-mono">{commit.repo}</span>
											· {commit.author}
											{#if commit.at}
												· {timeAgo(commit.at)}
											{/if}
										</p>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="mt-2 text-xs text-zinc-500">No recent public push events.</p>
						{/if}
					</div>

					<div>
						<h4 class="text-xs font-semibold tracking-wide text-zinc-400 uppercase">Top repositories</h4>
						{#if gh.topRepos.length}
							<ul class="mt-2 space-y-2">
								{#each gh.topRepos as repo (repo.fullName || repo.name)}
									<li class="flex items-start justify-between gap-3 text-xs">
										<div class="min-w-0">
											<a
												href={repo.htmlUrl}
												target="_blank"
												rel="noopener noreferrer"
												class="font-mono text-zinc-200 hover:text-emerald-400"
											>
												{repo.name}
											</a>
											{#if repo.description}
												<p class="truncate text-[11px] text-zinc-500">{repo.description}</p>
											{/if}
										</div>
										<span class="shrink-0 text-[11px] text-zinc-500">
											★ {count(repo.stars)}
											{#if repo.language}
												· {repo.language}
											{/if}
										</span>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="mt-2 text-xs text-zinc-500">No public repositories found.</p>
						{/if}
					</div>
				</div>
			{:else if overview.github.error}
				<p class="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
					{overview.github.error}
				</p>
			{/if}
		</div>

		<!-- HCB -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
			<div class="flex items-center justify-between gap-3">
				<div>
					<h3 class="text-sm font-semibold text-white">HCB balance</h3>
					<p class="text-xs text-zinc-500">{overview.hcb.data?.name || 'Hack Club Bank'}</p>
				</div>
				{#if overview.hcb.data?.financiallyFrozen}
					<span class="rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400">
						Frozen
					</span>
				{/if}
			</div>

			{#if overview.hcb.data}
				{@const hcb = overview.hcb.data}
				<p class="mt-4 text-3xl font-semibold tracking-tight text-white">{hcb.balanceFormatted}</p>
				<dl class="mt-4 grid grid-cols-3 gap-3 text-xs">
					<div>
						<dt class="text-zinc-500">Total raised</dt>
						<dd class="mt-1 font-medium text-zinc-200">{hcb.totalRaisedFormatted}</dd>
					</div>
					<div>
						<dt class="text-zinc-500">Incoming</dt>
						<dd class="mt-1 font-medium text-zinc-200">{hcb.incomingBalanceFormatted}</dd>
					</div>
					<div>
						<dt class="text-zinc-500">Fees</dt>
						<dd class="mt-1 font-medium text-zinc-200">{hcb.feeBalanceFormatted}</dd>
					</div>
				</dl>
				<p class="mt-4 text-[11px] text-zinc-500">
					Public HCB API v3, requires Transparency Mode.
				</p>
			{:else if overview.hcb.error}
				<p class="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
					{overview.hcb.error}
				</p>
			{/if}
		</div>

		<!-- Clubs platform / Club API -->
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
			<div class="flex items-center justify-between gap-3">
				<div>
					<h3 class="text-sm font-semibold text-white">Clubs platform</h3>
					<p class="text-xs text-zinc-500">
						{overview.clubApi.data?.clubName || 'Hack Club Clubs API'}
					</p>
				</div>
				{#if overview.clubApi.data?.status}
					<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
						{overview.clubApi.data.status}
					</span>
				{/if}
			</div>

			{#if overview.clubApi.data}
				{@const club = overview.clubApi.data}
				<dl class="mt-4 grid grid-cols-2 gap-3 text-xs">
					{#if club.memberCount !== null}
						<div>
							<dt class="text-zinc-500">Members</dt>
							<dd class="mt-1 text-lg font-semibold text-white">{count(club.memberCount)}</dd>
						</div>
					{/if}
					{#if club.shipCount !== null}
						<div>
							<dt class="text-zinc-500">Ships</dt>
							<dd class="mt-1 text-lg font-semibold text-white">{count(club.shipCount)}</dd>
						</div>
					{/if}
					{#if club.place}
						<div>
							<dt class="text-zinc-500">Place</dt>
							<dd class="mt-1 text-zinc-200">{club.place}</dd>
						</div>
					{/if}
					{#if club.meetingDays}
						<div>
							<dt class="text-zinc-500">Meets</dt>
							<dd class="mt-1 text-zinc-200">
								{club.meetingDays}{#if club.meetingLength} ({club.meetingLength} min){/if}
							</dd>
						</div>
					{/if}
				</dl>
				<div class="mt-4 flex flex-wrap gap-3 text-xs">
					{#if club.profileUrl}
						<a
							href={club.profileUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="text-emerald-400 hover:underline"
						>
							Open club profile
						</a>
					{/if}
					{#if club.website}
						<a
							href={club.website}
							target="_blank"
							rel="noopener noreferrer"
							class="text-zinc-400 hover:text-white"
						>
							Club website
						</a>
					{/if}
				</div>
			{:else if overview.clubApi.error}
				<p class="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
					{overview.clubApi.error}
				</p>
			{/if}
		</div>
	</div>

	<!-- Member's own GitHub -->
	<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
		{#if myGithub?.ok && myGithub.data}
			{@const user = myGithub.data}
			<div class="flex flex-wrap items-center gap-4">
				{#if user.avatarUrl}
					<img
						src={user.avatarUrl}
						alt=""
						class="h-12 w-12 rounded-full border border-zinc-700"
					/>
				{/if}
				<div class="min-w-0 flex-1">
					<h3 class="text-sm font-semibold text-white">
						<a href={user.htmlUrl} target="_blank" rel="noopener noreferrer" class="hover:text-emerald-400">
							{user.name}
						</a>
						<span class="ml-1 font-mono text-xs font-normal text-zinc-500">@{user.login}</span>
					</h3>
					{#if user.bio}
						<p class="mt-1 text-xs text-zinc-400">{user.bio}</p>
					{/if}
				</div>
				<div class="flex gap-5 text-xs text-zinc-400">
					<span><strong class="text-white">{count(user.publicRepos)}</strong> repos</span>
					<span><strong class="text-white">{count(user.followers)}</strong> followers</span>
					<span><strong class="text-white">{count(user.following)}</strong> following</span>
				</div>
			</div>
		{:else if githubUsername}
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h3 class="text-sm font-semibold text-white">Your GitHub: @{githubUsername}</h3>
					<p class="mt-1 text-xs text-zinc-500">
						{myGithub?.error || 'Stats are not available right now.'}
					</p>
				</div>
				<a href="/settings" class="text-xs text-emerald-400 hover:underline">Change in settings</a>
			</div>
		{:else}
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h3 class="text-sm font-semibold text-white">Your GitHub stats</h3>
					<p class="mt-1 text-xs text-zinc-500">
						Link your GitHub username to show your repos and followers here.
					</p>
				</div>
				<a
					href="/settings"
					class="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
				>
					Link GitHub
				</a>
			</div>
		{/if}
	</div>
</section>
