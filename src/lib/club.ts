// Pure helpers for the club dashboard integrations (GitHub, HCB, Club API).
// No database, env or network access here so everything is easy to unit test.

export interface IntegrationResult<T> {
	ok: boolean;
	data: T | null;
	error?: string;
	fetchedAt: string;
}

export interface ClubOverviewLinks {
	autoCommit: string;
	autoCommitInternal: string;
	githubOrg: string;
	hcb: string;
	clubsPlatform: string;
}

export interface ClubOverview {
	fetchedAt: string;
	links: ClubOverviewLinks;
	github: IntegrationResult<GithubOrgStats>;
	hcb: IntegrationResult<HcbOrganization>;
	clubApi: IntegrationResult<ClubApiClub>;
}

export interface GithubRepoSummary {
	name: string;
	fullName: string;
	htmlUrl: string;
	description: string;
	stars: number;
	forks: number;
	openIssues: number;
	language: string | null;
	pushedAt: string | null;
	archived: boolean;
}

export interface GithubCommitSummary {
	repo: string;
	sha: string;
	message: string;
	author: string;
	url: string;
	at: string | null;
}

export interface GithubLanguageCount {
	language: string;
	repos: number;
}

export interface GithubOrgStats {
	org: string;
	name: string;
	description: string;
	avatarUrl: string;
	htmlUrl: string;
	blog: string;
	location: string;
	publicRepos: number;
	followers: number;
	following: number;
	createdAt: string | null;
	members: number;
	repoCount: number;
	stars: number;
	forks: number;
	openIssues: number;
	languages: GithubLanguageCount[];
	topRepos: GithubRepoSummary[];
	recentCommits: GithubCommitSummary[];
}

export interface GithubUserStats {
	login: string;
	name: string;
	avatarUrl: string;
	htmlUrl: string;
	bio: string;
	publicRepos: number;
	followers: number;
	following: number;
	createdAt: string | null;
}

export interface HcbBalances {
	balanceCents: number;
	feeBalanceCents: number;
	incomingBalanceCents: number;
	totalRaisedCents: number;
}

export interface HcbOrganization {
	id: string;
	name: string;
	slug: string;
	website: string;
	transparent: boolean;
	financiallyFrozen: boolean;
	donationLink: string;
	logo: string;
	href: string;
	balances: HcbBalances;
	balanceFormatted: string;
	totalRaisedFormatted: string;
	incomingBalanceFormatted: string;
	feeBalanceFormatted: string;
}

export interface ClubApiClub {
	id: string;
	clubName: string;
	status: string | null;
	memberCount: number | null;
	place: string | null;
	country: string | null;
	shipCount: number | null;
	profileUrl: string | null;
	website: string | null;
	meetingDays: string | null;
	meetingLength: number | null;
	level: string | null;
	leaderSlackId: string | null;
	attendees: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function maybeText(value: unknown): string | null {
	const value2 = text(value);
	return value2 ? value2 : null;
}

function num(value: unknown): number {
	if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
	if (typeof value === 'string') {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : 0;
	}
	return 0;
}

function maybeNum(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const parsed = typeof value === 'number' ? value : Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Accepts a bare GitHub login, an @handle or a github.com profile URL.
 * Returns null for empty input and false for something that is not a valid login.
 */
export function normalizeGithubUsername(input: unknown): string | null | false {
	if (input === null || input === undefined) return null;
	let value = String(input).trim();
	if (!value) return null;

	value = value
		.replace(/^https?:\/\/(www\.)?github\.com\//i, '')
		.replace(/^github\.com\//i, '')
		.replace(/^@/, '')
		.replace(/\/+$/, '');
	// Drop extra path segments such as /repositories.
	value = value.split('/')[0] ?? '';

	if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(value)) {
		return false;
	}
	return value;
}

export function summarizeGithubRepos(rawRepos: unknown): {
	repoCount: number;
	stars: number;
	forks: number;
	openIssues: number;
	languages: GithubLanguageCount[];
	topRepos: GithubRepoSummary[];
} {
	const list = Array.isArray(rawRepos) ? rawRepos.filter(isRecord) : [];
	const repos: GithubRepoSummary[] = list.map((repo) => ({
		name: text(repo.name),
		fullName: text(repo.full_name),
		htmlUrl: text(repo.html_url),
		description: text(repo.description),
		stars: num(repo.stargazers_count),
		forks: num(repo.forks_count),
		openIssues: num(repo.open_issues_count),
		language: maybeText(repo.language),
		pushedAt: maybeText(repo.pushed_at),
		archived: repo.archived === true
	}));

	const languageCounts = new Map<string, number>();
	for (const repo of repos) {
		if (!repo.language) continue;
		languageCounts.set(repo.language, (languageCounts.get(repo.language) ?? 0) + 1);
	}
	const languages = [...languageCounts.entries()]
		.map(([language, count]) => ({ language, repos: count }))
		.sort((a, b) => b.repos - a.repos || a.language.localeCompare(b.language));

	const topRepos = [...repos]
		.sort((a, b) => {
			if (b.stars !== a.stars) return b.stars - a.stars;
			return (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '');
		})
		.slice(0, 6);

	return {
		repoCount: repos.length,
		stars: repos.reduce((sum, repo) => sum + repo.stars, 0),
		forks: repos.reduce((sum, repo) => sum + repo.forks, 0),
		openIssues: repos.reduce((sum, repo) => sum + repo.openIssues, 0),
		languages,
		topRepos
	};
}

/** Turn GitHub org events into a flat list of the latest commit pushes. */
export function extractGithubCommits(rawEvents: unknown, limit = 12): GithubCommitSummary[] {
	const events = Array.isArray(rawEvents) ? rawEvents.filter(isRecord) : [];
	const commits: GithubCommitSummary[] = [];

	for (const event of events) {
		if (event.type !== 'PushEvent') continue;
		const payload = isRecord(event.payload) ? event.payload : {};
		const repo = isRecord(event.repo) ? text(event.repo.name) : '';
		if (!repo) continue;
		const actor = isRecord(event.actor) ? text(event.actor.login) : '';
		const eventAt = maybeText(event.created_at);
		const rawCommits = Array.isArray(payload.commits) ? payload.commits : [];
		for (const rawCommit of rawCommits) {
			if (!isRecord(rawCommit)) continue;
			const sha = text(rawCommit.sha);
			if (!sha) continue;
			const commitMessage = text(rawCommit.message).split(/\r?\n/)[0] ?? '';
			const authorObj = isRecord(rawCommit.author) ? rawCommit.author : {};
			commits.push({
				repo,
				sha,
				message: commitMessage || '(no message)',
				author: text(authorObj.name) || actor || 'unknown',
				url: `https://github.com/${repo}/commit/${sha}`,
				at: eventAt
			});
			if (commits.length >= limit * 2) break;
		}
		if (commits.length >= limit * 2) break;
	}

	return commits
		.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
		.slice(0, limit);
}

/** Turn a GitHub repo commits response into the shared commit summary shape. */
export function parseRepoCommits(
	repoFullName: string,
	commitsJson: unknown,
	limit = 3
): GithubCommitSummary[] {
	const list = Array.isArray(commitsJson) ? commitsJson.filter(isRecord) : [];
	const commits: GithubCommitSummary[] = [];

	for (const rawCommit of list.slice(0, limit)) {
		const sha = text(rawCommit.sha);
		if (!sha) continue;
		const commit = isRecord(rawCommit.commit) ? rawCommit.commit : {};
		const author = isRecord(commit.author) ? commit.author : {};
		const committer = isRecord(commit.committer) ? commit.committer : {};
		const message = text(commit.message).split(/\r?\n/)[0] || '(no message)';
		commits.push({
			repo: repoFullName,
			sha,
			message,
			author: text(author.name) || text(committer.name) || 'unknown',
			url: text(rawCommit.html_url) || `https://github.com/${repoFullName}/commit/${sha}`,
			at: maybeText(author.date) || maybeText(committer.date)
		});
	}
	return commits;
}

export function parseGithubOrg(
	orgJson: unknown,
	reposJson: unknown,
	eventsJson: unknown,
	membersJson: unknown
): GithubOrgStats | null {
	if (!isRecord(orgJson) || !text(orgJson.login)) return null;
	const summary = summarizeGithubRepos(reposJson);
	const members = Array.isArray(membersJson) ? membersJson.filter(isRecord).length : 0;

	return {
		org: text(orgJson.login),
		name: text(orgJson.name) || text(orgJson.login),
		description: text(orgJson.description),
		avatarUrl: text(orgJson.avatar_url),
		htmlUrl: text(orgJson.html_url) || `https://github.com/${text(orgJson.login)}`,
		blog: text(orgJson.blog),
		location: text(orgJson.location),
		publicRepos: num(orgJson.public_repos) || summary.repoCount,
		followers: num(orgJson.followers),
		following: num(orgJson.following),
		createdAt: maybeText(orgJson.created_at),
		members,
		...summary,
		recentCommits: extractGithubCommits(eventsJson)
	};
}

export function parseGithubUser(userJson: unknown): GithubUserStats | null {
	if (!isRecord(userJson) || !text(userJson.login)) return null;
	return {
		login: text(userJson.login),
		name: text(userJson.name) || text(userJson.login),
		avatarUrl: text(userJson.avatar_url),
		htmlUrl: text(userJson.html_url) || `https://github.com/${text(userJson.login)}`,
		bio: text(userJson.bio),
		publicRepos: num(userJson.public_repos),
		followers: num(userJson.followers),
		following: num(userJson.following),
		createdAt: maybeText(userJson.created_at)
	};
}

export function formatMoneyCents(cents: number, currency = 'USD'): string {
	const safe = Number.isFinite(cents) ? cents : 0;
	try {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency,
			minimumFractionDigits: 2,
			maximumFractionDigits: 2
		}).format(safe / 100);
	} catch {
		return `$${(safe / 100).toFixed(2)}`;
	}
}

export function parseHcbOrganization(hcbJson: unknown, currency = 'USD'): HcbOrganization | null {
	if (!isRecord(hcbJson)) return null;
	const rawBalances = isRecord(hcbJson.balances) ? hcbJson.balances : {};
	const balances: HcbBalances = {
		balanceCents: num(rawBalances.balance_cents),
		feeBalanceCents: num(rawBalances.fee_balance_cents),
		incomingBalanceCents: num(rawBalances.incoming_balance_cents),
		totalRaisedCents: num(rawBalances.total_raised)
	};
	const slug = text(hcbJson.slug);
	const id = text(hcbJson.id);

	return {
		id,
		name: text(hcbJson.name) || slug || id,
		slug,
		website: text(hcbJson.website),
		transparent: hcbJson.transparent === true,
		financiallyFrozen: hcbJson.financially_frozen === true,
		donationLink: text(hcbJson.donation_link),
		logo: text(hcbJson.logo),
		href: text(hcbJson.href),
		balances,
		balanceFormatted: formatMoneyCents(balances.balanceCents, currency),
		totalRaisedFormatted: formatMoneyCents(balances.totalRaisedCents, currency),
		incomingBalanceFormatted: formatMoneyCents(balances.incomingBalanceCents, currency),
		feeBalanceFormatted: formatMoneyCents(balances.feeBalanceCents, currency)
	};
}

export function parseClubApiClub(clubJson: unknown): ClubApiClub | null {
	if (!isRecord(clubJson)) return null;
	// The public endpoint wraps fields in `fields`; authenticated responses can
	// return either that shape or a flat object. Accept both.
	const fields =
		isRecord(clubJson.fields) && !text(clubJson.club_name)
			? clubJson.fields
			: clubJson;

	const clubName = text(fields.club_name) || text(fields.name);
	if (!clubName) return null;

	return {
		id: text(clubJson.id),
		clubName,
		status: maybeText(fields.status ?? fields.club_status),
		memberCount: maybeNum(fields.member_count),
		place: maybeText(fields.place),
		country: maybeText(fields.venue_addr_country),
		shipCount: maybeNum(fields.ship_count),
		profileUrl: maybeText(fields.profile_url),
		website: maybeText(fields.club_website ?? fields.website),
		meetingDays: maybeText(fields.call_meeting_days),
		meetingLength: maybeNum(fields.call_meeting_length),
		level: maybeText(fields.level),
		leaderSlackId: maybeText(fields.leader_slack_id),
		attendees: maybeNum(fields['Est. # of Attendees'] ?? fields.estimated_attendees)
	};
}
