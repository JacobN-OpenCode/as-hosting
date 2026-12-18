<script lang="ts">
	import { enhance } from '$app/forms';
	import { PRODUCT_NAME } from '$lib/constants';

	let { data, form } = $props();

	let tab = $state<'folders' | 'commits' | 'activity' | 'sites'>('folders');
	let submitting = $state(false);

	const newFolders = $derived(data.folders.filter((f: any) => f.status === 'new'));
	const trackedFolders = $derived(
		data.folders.filter((f: any) => ['tracked', 'paused', 'conflict'].includes(f.status))
	);

	function fmtWhen(ms: number | string | Date | null) {
		if (!ms) return '—';
		const d = ms instanceof Date ? ms : new Date(typeof ms === 'string' ? Date.parse(ms) : ms);
		const p = (n: number) => String(n).padStart(2, '0');
		return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
	}

	function fmtAge(ms: number) {
		if (!ms) return 'never';
		const s = Math.floor(ms / 1000);
		if (s < 60) return `${s}s ago`;
		const m = Math.floor(s / 60);
		if (m < 60) return `${m}m ago`;
		return `${Math.floor(m / 60)}h ago`;
	}

	const enhanceHandler = () => {
		submitting = true;
		return async ({ update }: any) => {
			await update();
			submitting = false;
		};
	};
</script>

<svelte:head>
	<title>Auto-Commits — {PRODUCT_NAME}</title>
</svelte:head>

<div class="space-y-6">
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-white">Auto-Commits</h1>
			<p class="mt-1 text-sm text-zinc-400">
				Approve folders to mirror into GitHub repos, then commit on demand or let changes go live.
				<a
					href={data.publicUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="ml-1 text-emerald-400 hover:underline"
				>
					Open Auto-Commit site
				</a>
			</p>
		</div>
		<div class="flex items-center gap-3 text-sm">
			<span
				class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1
					{data.serviceOk ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-red-500/30 bg-red-500/10 text-red-400'}"
			>
				<span class="h-1.5 w-1.5 rounded-full {data.serviceOk ? 'bg-emerald-400' : 'bg-red-400'}"></span>
				{data.serviceOk ? 'Service online' : 'Service offline'}
			</span>
			<span class="text-zinc-500">agent {fmtAge(data.agentAge)}</span>
			<span class="text-zinc-500">
				GitHub {data.githubOk ? `as ${data.githubLogin}` : 'not connected'}
			</span>
		</div>
	</div>

	{#if !data.serviceOk}
		<div class="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
			Can't reach the auto-commit service at <span class="font-mono">{data.serviceUrl}</span>
			({data.serviceError}). Everything else on this page still works.
		</div>
	{/if}

	{#if form?.error}
		<div class="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
			{form.error}
		</div>
	{/if}
	{#if form?.ok}
		<div class="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
			{form.ok}
		</div>
	{/if}

	<div class="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900/50 p-1 w-fit">
		{#each [
			['folders', `Folders (${newFolders.length + trackedFolders.length})`],
			['commits', `Commits (${data.commits.length})`],
			['sites', `Auto-deploy (${data.autoDeploySites.length})`],
			['activity', 'Activity log']
		] as [id, label]}
			<button
				type="button"
				class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors
					{tab === id ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}"
				onclick={() => (tab = id as any)}
			>
				{label}
			</button>
		{/each}
	</div>

	{#if tab === 'folders'}
		{#if newFolders.length}
			<h2 class="text-lg font-semibold text-white">Awaiting approval</h2>
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each newFolders as f (f.id)}
					<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
						<div class="flex items-center justify-between">
							<span class="font-medium text-white">{f.folder}</span>
							<span class="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-400">NEW</span>
						</div>
						<p class="mt-1 text-sm text-zinc-500">{f.person}</p>
						<form method="POST" action="?/track" use:enhance={enhanceHandler} class="mt-3 space-y-2">
							<input type="hidden" name="folderId" value={f.id} />
							<input
								name="repo"
								value={f.proposedRepo}
								required
								pattern="[a-z0-9][a-z0-9-]*"
								class="block w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
							/>
							<button
								type="submit"
								disabled={submitting}
								class="w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-all hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50"
							>
								Make repo & track
							</button>
						</form>
					</div>
				{/each}
			</div>
		{:else}
			<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-sm text-zinc-500">
				No new folders waiting for approval.
			</div>
		{/if}

		<h2 class="mt-6 text-lg font-semibold text-white">Connected folders</h2>
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50">
			{#if !trackedFolders.length}
				<p class="p-8 text-center text-sm text-zinc-500">Nothing tracked yet.</p>
			{:else}
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b border-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-500">
							<th class="px-4 py-3">Folder</th>
							<th class="px-4 py-3">Repo</th>
							<th class="px-4 py-3">Status</th>
							<th class="px-4 py-3">Pending</th>
							<th class="px-4 py-3 text-right">Actions</th>
						</tr>
					</thead>
					<tbody>
						{#each trackedFolders as f (f.id)}
							<tr class="border-b border-zinc-800/50 last:border-0">
								<td class="px-4 py-3">
									<span class="text-white">{f.folder}</span>
									<span class="ml-2 text-zinc-500">{f.person}</span>
								</td>
								<td class="px-4 py-3">
									<a
										href="https://github.com/ashackclub/{f.repo}"
										target="_blank"
										rel="noopener"
										class="font-mono text-emerald-400 hover:underline"
									>
										{f.repo}
									</a>
								</td>
								<td class="px-4 py-3">
									<span
										class="rounded-full px-2 py-0.5 text-xs font-semibold
											{f.status === 'tracked' ? 'bg-emerald-500/10 text-emerald-400' : f.status === 'paused' ? 'bg-zinc-700 text-zinc-300' : 'bg-red-500/10 text-red-400'}"
									>
										{f.status}
									</span>
								</td>
								<td class="px-4 py-3 text-zinc-400">
									{data.pending[f.id] === 0 || data.pending[f.id] ? data.pending[f.id] : 0}
									{(data.pending[f.id] ?? 0) === 1 ? ' save' : ' saves'}
								</td>
								<td class="px-4 py-3">
									<div class="flex justify-end gap-2">
										<form method="POST" action="?/commit" use:enhance={enhanceHandler}>
											<input type="hidden" name="folderId" value={f.id} />
											<button class="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500" disabled={submitting}>Commit now</button>
										</form>
										{#if f.status === 'tracked'}
											<form method="POST" action="?/pause" use:enhance={enhanceHandler}>
												<input type="hidden" name="folderId" value={f.id} />
												<button class="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800" disabled={submitting}>Pause</button>
											</form>
										{:else if f.status === 'paused'}
											<form method="POST" action="?/resume" use:enhance={enhanceHandler}>
												<input type="hidden" name="folderId" value={f.id} />
												<button class="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800" disabled={submitting}>Resume</button>
											</form>
										{/if}
										<form
											method="POST"
											action="?/untrack"
											use:enhance={enhanceHandler}
											onsubmit={(e) => {
												if (!confirm(`Stop tracking ${f.folder}? The GitHub repo stays.`)) e.preventDefault();
											}}
										>
											<input type="hidden" name="folderId" value={f.id} />
											<button class="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-800" disabled={submitting}>Untrack</button>
										</form>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>

		<div class="mt-4 flex gap-3">
			<form method="POST" action="?/commit" use:enhance={enhanceHandler}>
				<button class="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500" disabled={submitting}>
					Commit everything pending
				</button>
			</form>
			<form method="POST" action="?/rescan" use:enhance={enhanceHandler}>
				<button class="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800" disabled={submitting}>
					Rescan mirror
				</button>
			</form>
		</div>
	{:else if tab === 'commits'}
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50">
			{#if !data.commits.length}
				<p class="p-8 text-center text-sm text-zinc-500">No commits recorded yet.</p>
			{:else}
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b border-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-500">
							<th class="px-4 py-3">When</th>
							<th class="px-4 py-3">Repo</th>
							<th class="px-4 py-3">Title</th>
							<th class="px-4 py-3">SHA</th>
						</tr>
					</thead>
					<tbody>
						{#each data.commits as c (c.id)}
							<tr class="border-b border-zinc-800/50 last:border-0">
								<td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-400">
									{fmtWhen(c.committedAt ?? c.receivedAt)}
								</td>
								<td class="px-4 py-3">
									<a href="https://github.com/ashackclub/{c.repo}" target="_blank" rel="noopener" class="font-mono text-emerald-400 hover:underline">
										{c.repo}
									</a>
									{#if c.kind === 'tracked'}
										<span class="ml-2 rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">linked</span>
									{/if}
								</td>
								<td class="px-4 py-3 text-zinc-200">
									{c.title || '—'}
									{#if c.person}
										<span class="ml-2 text-xs text-zinc-500">{c.person}/{c.folder}</span>
									{/if}
								</td>
								<td class="px-4 py-3 font-mono text-xs text-zinc-500">
									{c.sha ? c.sha.slice(0, 7) : '—'}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	{:else if tab === 'sites'}
		<p class="text-sm text-zinc-400">
			Websites that redeploy automatically whenever Auto-Commit pushes to their linked repo.
			Toggle this when adding a site on <a href="/websites/new" class="text-emerald-400 underline">Add website</a>.
		</p>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.autoDeploySites as s (s.id)}
				<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
					<div class="flex items-center justify-between">
						<a href="/websites/{s.id}" class="font-medium text-white hover:text-emerald-400">{s.name}</a>
						<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">AUTO</span>
					</div>
					<p class="mt-1 font-mono text-xs text-zinc-500">/{s.slug}/</p>
					<p class="mt-1 truncate font-mono text-xs text-zinc-600">{s.gitUrl}</p>
					<form method="POST" action="?/toggleAutoDeploy" use:enhance={enhanceHandler} class="mt-3">
						<input type="hidden" name="id" value={s.id} />
						<input type="hidden" name="on" value="0" />
						<button class="w-full rounded-md border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800" disabled={submitting}>
							Turn off auto-deploy
						</button>
					</form>
				</div>
			{:else}
				<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-sm text-zinc-500">
					No sites with auto-deploy on yet.
				</div>
			{/each}
		</div>
	{:else}
		<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
			{#if !data.activity.length}
				<p class="p-6 text-center text-sm text-zinc-500">No activity yet.</p>
			{:else}
				<ul class="divide-y divide-zinc-800/50">
					{#each data.activity as a, i (i)}
						<li class="flex items-start gap-3 py-2.5 text-sm">
							<span
								class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full
									{a.level === 'error' ? 'bg-red-400' : a.level === 'warn' ? 'bg-amber-400' : 'bg-emerald-400'}"
							></span>
							<span class="text-zinc-300">{a.message}</span>
							<span class="ml-auto whitespace-nowrap font-mono text-xs text-zinc-600">{fmtWhen(a.ts)}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>
