import { env } from '$env/dynamic/private';
import {
	parseGithubOrg,
	parseGithubUser,
	parseRepoCommits,
	normalizeGithubUsername,
	type GithubOrgStats,
	type GithubUserStats,
	type IntegrationResult
} from '$lib/club';

const GITHUB_API = 'https://api.github.com';

interface GithubResponse {
	ok: boolean;
	status: number;
	data: unknown;
	error?: string;
}

function githubOrg(): string {
	return (env.GITHUB_ORG || 'ashackclub').trim() || 'ashackclub';
}

function githubToken(): string {
	// GITHUB_STATS_TOKEN is preferred so the stats token can be read-only and
	// separate from the repo:status token used for commit statuses.
	return (env.GITHUB_STATS_TOKEN || env.GITHUB_STATUS_TOKEN || '').trim();
}

async function githubGet(path: string): Promise<GithubResponse> {
	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json',
		'User-Agent': 'as-hosting-club-dashboard',
		'X-GitHub-Api-Version': '2022-11-28'
	};
	const token = githubToken();
	if (token) headers.Authorization = `Bearer ${token}`;

	try {
		const res = await fetch(`${GITHUB_API}${path}`, {
			headers,
			signal: AbortSignal.timeout(8000)
		});

		if (!res.ok) {
			let error = `GitHub API returned ${res.status}`;
			if (res.status === 404) error = 'Not found on GitHub';
			if (
				(res.status === 403 || res.status === 429) &&
				res.headers.get('x-ratelimit-remaining') === '0'
			) {
				error = 'GitHub API rate limit reached. Set GITHUB_STATS_TOKEN for a higher limit.';
			}
			return { ok: false, status: res.status, data: null, error };
		}

		return { ok: true, status: res.status, data: await res.json() };
	} catch (err) {
		return {
			ok: false,
			status: 0,
			data: null,
			error: err instanceof Error ? err.message : 'GitHub request failed'
		};
	}
}

interface OrgCache {
	at: number;
	value: IntegrationResult<GithubOrgStats>;
}

let orgCache: OrgCache | null = null;
let orgInflight: Promise<IntegrationResult<GithubOrgStats>> | null = null;

function cachedOrgResult(
	value: Omit<IntegrationResult<GithubOrgStats>, 'fetchedAt'>
): IntegrationResult<GithubOrgStats> {
	return { ...value, fetchedAt: new Date().toISOString() };
}

async function loadGithubOrg(): Promise<IntegrationResult<GithubOrgStats>> {
	const org = githubOrg();
	const [orgRes, reposRes, eventsRes, membersRes] = await Promise.all([
		githubGet(`/orgs/${encodeURIComponent(org)}`),
		githubGet(`/orgs/${encodeURIComponent(org)}/repos?per_page=100&type=public&sort=updated`),
		githubGet(`/orgs/${encodeURIComponent(org)}/events?per_page=100`),
		githubGet(`/orgs/${encodeURIComponent(org)}/public_members?per_page=100`)
	]);

	if (!orgRes.ok) {
		return cachedOrgResult({ ok: false, data: null, error: orgRes.error });
	}

	let stats = parseGithubOrg(
		orgRes.data,
		reposRes.ok ? reposRes.data : [],
		eventsRes.ok ? eventsRes.data : [],
		membersRes.ok ? membersRes.data : []
	);
	if (!stats) {
		return cachedOrgResult({ ok: false, data: null, error: 'GitHub returned an unexpected response' });
	}

	// Some repos are pushed by the Auto-Commit bot, which can leave the org
	// events feed with no PushEvents. Fall back to the latest commits on the
	// most recently pushed repos so the panel still shows live activity.
	if (stats.recentCommits.length === 0 && reposRes.ok && Array.isArray(reposRes.data)) {
		const recentRepos = reposRes.data
			.filter(
				(repo): repo is { full_name: string; pushed_at?: string } =>
					typeof repo === 'object' &&
					repo !== null &&
					typeof (repo as { full_name?: unknown }).full_name === 'string'
			)
			.sort((a, b) => (b.pushed_at ?? '').localeCompare(a.pushed_at ?? ''))
			.slice(0, 4);

		const results = await Promise.all(
			recentRepos.map((repo) => {
				const safePath = repo.full_name
					.split('/')
					.map((part) => encodeURIComponent(part))
					.join('/');
				return githubGet(`/repos/${safePath}/commits?per_page=3`);
			})
		);

		const fallback = results.flatMap((res, index) =>
			res.ok ? parseRepoCommits(recentRepos[index].full_name, res.data, 3) : []
		);
		stats = {
			...stats,
			recentCommits: fallback
				.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
				.slice(0, 12)
		};
	}

	return cachedOrgResult({ ok: true, data: stats });
}

/** Live GitHub organisation stats, cached for two minutes (30s on failure). */
export async function getGithubOrgStats(
	options: { force?: boolean } = {}
): Promise<IntegrationResult<GithubOrgStats>> {
	const now = Date.now();
	const ttl = orgCache?.value.ok ? 120_000 : 30_000;
	const tooSoonToForce = options.force && orgCache && now - orgCache.at < 10_000;

	if (orgCache && (now - orgCache.at < ttl || tooSoonToForce)) {
		return { ...orgCache.value, fetchedAt: new Date(orgCache.at).toISOString() };
	}
	if (orgInflight) return orgInflight;

	orgInflight = loadGithubOrg()
		.then((result) => {
			orgCache = { at: Date.now(), value: result };
			return result;
		})
		.finally(() => {
			orgInflight = null;
		});
	return orgInflight;
}

const userCache = new Map<string, { at: number; value: IntegrationResult<GithubUserStats> }>();

export async function getGithubUserStats(
	rawUsername: string,
	options: { force?: boolean } = {}
): Promise<IntegrationResult<GithubUserStats>> {
	const username = normalizeGithubUsername(rawUsername);
	if (!username) {
		return {
			ok: false,
			data: null,
			error: username === false ? 'Invalid GitHub username' : 'No GitHub username set',
			fetchedAt: new Date().toISOString()
		};
	}

	const key = username.toLowerCase();
	const cached = userCache.get(key);
	const now = Date.now();
	const ttl = cached?.value.ok ? 300_000 : 30_000;
	if (cached && (now - cached.at < ttl || (options.force && now - cached.at < 10_000))) {
		return { ...cached.value, fetchedAt: new Date(cached.at).toISOString() };
	}

	const res = await githubGet(`/users/${encodeURIComponent(username)}`);
	let value: IntegrationResult<GithubUserStats>;
	if (!res.ok) {
		value = { ok: false, data: null, error: res.error, fetchedAt: new Date().toISOString() };
	} else {
		const user = parseGithubUser(res.data);
		value = user
			? { ok: true, data: user, fetchedAt: new Date().toISOString() }
			: { ok: false, data: null, error: 'GitHub returned an unexpected response', fetchedAt: new Date().toISOString() };
	}

	userCache.set(key, { at: Date.now(), value });
	if (userCache.size > 200) {
		const oldest = userCache.keys().next().value;
		if (oldest) userCache.delete(oldest);
	}
	return value;
}
