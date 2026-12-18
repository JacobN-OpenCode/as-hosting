import { describe, it, expect } from 'vitest';
import {
	normalizeGithubUsername,
	summarizeGithubRepos,
	extractGithubCommits,
	parseRepoCommits,
	parseGithubOrg,
	parseGithubUser,
	formatMoneyCents,
	parseHcbOrganization,
	parseClubApiClub
} from '$lib/club';
import {
	canonicalRedirectTarget,
	normalizeHost,
	buildDomainContext,
	isPortalOnlyPath
} from '$lib/domain';

describe('normalizeGithubUsername', () => {
	it('accepts bare handles, @handles and profile URLs', () => {
		expect(normalizeGithubUsername('octocat')).toBe('octocat');
		expect(normalizeGithubUsername('  @Octo-Cat  ')).toBe('Octo-Cat');
		expect(normalizeGithubUsername('https://github.com/octocat')).toBe('octocat');
		expect(normalizeGithubUsername('https://github.com/octocat/')).toBe('octocat');
		expect(normalizeGithubUsername('github.com/octocat/repositories')).toBe('octocat');
	});

	it('treats empty input as unset and rejects junk', () => {
		expect(normalizeGithubUsername('')).toBeNull();
		expect(normalizeGithubUsername('   ')).toBeNull();
		expect(normalizeGithubUsername(null)).toBeNull();
		expect(normalizeGithubUsername('bad user')).toBe(false);
		expect(normalizeGithubUsername('-leading')).toBe(false);
		expect(normalizeGithubUsername('trailing-')).toBe(false);
		expect(normalizeGithubUsername('a'.repeat(40))).toBe(false);
	});
});

describe('GitHub stats helpers', () => {
	it('summarises repositories, languages and top repos', () => {
		const summary = summarizeGithubRepos([
			{
				name: 'site',
				full_name: 'ashackclub/site',
				html_url: 'https://github.com/ashackclub/site',
				description: 'Club site',
				stargazers_count: 5,
				forks_count: 2,
				open_issues_count: 1,
				language: 'JavaScript',
				pushed_at: '2026-01-02T00:00:00Z'
			},
			{
				name: 'bot',
				full_name: 'ashackclub/bot',
				html_url: 'https://github.com/ashackclub/bot',
				stargazers_count: 9,
				forks_count: 1,
				open_issues_count: 0,
				language: 'JavaScript',
				pushed_at: '2026-01-01T00:00:00Z'
			},
			{
				name: 'docs',
				full_name: 'ashackclub/docs',
				html_url: 'https://github.com/ashackclub/docs',
				stargazers_count: 0,
				forks_count: 0,
				open_issues_count: 3,
				language: null,
				pushed_at: '2025-12-01T00:00:00Z'
			}
		]);

		expect(summary.repoCount).toBe(3);
		expect(summary.stars).toBe(14);
		expect(summary.forks).toBe(3);
		expect(summary.openIssues).toBe(4);
		expect(summary.languages).toEqual([{ language: 'JavaScript', repos: 2 }]);
		expect(summary.topRepos[0].name).toBe('bot');
		expect(summary.topRepos[1].name).toBe('site');
	});

	it('extracts commit details from push events only', () => {
		const commits = extractGithubCommits([
			{
				type: 'WatchEvent',
				created_at: '2026-01-03T10:00:00Z',
				repo: { name: 'ashackclub/ignored' }
			},
			{
				type: 'PushEvent',
				created_at: '2026-01-02T10:00:00Z',
				repo: { name: 'ashackclub/site' },
				actor: { login: 'octocat' },
				payload: {
					commits: [
						{
							sha: 'abc123',
							message: 'Fix the hero\nMore detail',
							author: { name: 'Octo Cat' }
						}
					]
				}
			}
		]);

		expect(commits).toHaveLength(1);
		expect(commits[0]).toMatchObject({
			repo: 'ashackclub/site',
			sha: 'abc123',
			message: 'Fix the hero',
			author: 'Octo Cat',
			url: 'https://github.com/ashackclub/site/commit/abc123',
			at: '2026-01-02T10:00:00Z'
		});
	});

	it('parses commits from the repo commits endpoint', () => {
		const commits = parseRepoCommits('ashackclub/archie-boba', [
			{
				sha: 'def456',
				html_url: 'https://github.com/ashackclub/archie-boba/commit/def456',
				commit: {
					message: 'Add menu section\nDetails',
					author: { name: 'AS Hack Club Auto-Commit', date: '2026-12-10T16:17:08Z' },
					committer: { name: 'AS Hack Club Auto-Commit', date: '2026-12-10T16:17:08Z' }
				}
			}
		]);
		expect(commits).toHaveLength(1);
		expect(commits[0]).toMatchObject({
			repo: 'ashackclub/archie-boba',
			sha: 'def456',
			message: 'Add menu section',
			author: 'AS Hack Club Auto-Commit',
			at: '2026-12-10T16:17:08Z'
		});
		expect(parseRepoCommits('ashackclub/x', [])).toEqual([]);
	});

	it('parses an organisation response', () => {
		const stats = parseGithubOrg(
			{
				login: 'ashackclub',
				name: 'AS Hack Club',
				avatar_url: 'https://avatars.example/org.png',
				html_url: 'https://github.com/ashackclub',
				public_repos: 4,
				followers: 2
			},
			[{ name: 'site', stargazers_count: 1, language: 'HTML' }],
			[],
			[{ login: 'a' }, { login: 'b' }]
		);
		expect(stats).not.toBeNull();
		expect(stats?.name).toBe('AS Hack Club');
		expect(stats?.members).toBe(2);
		expect(stats?.repoCount).toBe(1);
		expect(stats?.stars).toBe(1);
		expect(parseGithubOrg({}, [], [], [])).toBeNull();
	});

	it('parses a GitHub user response', () => {
		const user = parseGithubUser({
			login: 'octocat',
			name: 'The Octocat',
			avatar_url: 'https://avatars.example/u.png',
			html_url: 'https://github.com/octocat',
			bio: 'GitHub mascot',
			public_repos: 8,
			followers: 100,
			following: 3
		});
		expect(user?.login).toBe('octocat');
		expect(user?.publicRepos).toBe(8);
		expect(parseGithubUser({})).toBeNull();
	});
});

describe('HCB and Club API helpers', () => {
	it('formats cents as USD and parses HCB organisation fields', () => {
		expect(formatMoneyCents(470)).toBe('$4.70');
		expect(formatMoneyCents(5950)).toBe('$59.50');
		expect(formatMoneyCents(0)).toBe('$0.00');

		const org = parseHcbOrganization({
			id: 'org_xOu8oy',
			href: 'https://hcb.hackclub.com/api/v3/organizations/org_xOu8oy.json',
			name: 'Ashford School Hack Club',
			slug: 'ashford-school-hack-club',
			website: 'https://ashack.club/',
			transparent: true,
			financially_frozen: false,
			donation_link: 'https://hcb.hackclub.com/donations/start/ashford-school-hack-club',
			balances: {
				balance_cents: 470,
				fee_balance_cents: 0,
				incoming_balance_cents: 123,
				total_raised: 5950
			}
		});
		expect(org?.slug).toBe('ashford-school-hack-club');
		expect(org?.balanceFormatted).toBe('$4.70');
		expect(org?.totalRaisedFormatted).toBe('$59.50');
		expect(org?.incomingBalanceFormatted).toBe('$1.23');
		expect(org?.balances.balanceCents).toBe(470);
		expect(parseHcbOrganization(null)).toBeNull();
	});

	it('parses public and field-wrapped Club API responses', () => {
		const flat = parseClubApiClub({
			id: 'recYx',
			club_name: 'Ashford School Hack Club',
			club_status: 'Active',
			member_count: 9,
			place: 'Ashford, Kent, United Kingdom',
			ship_count: 13,
			profile_url: 'https://clubs.hackclub.com/clubs/ashford-school-hack-club',
			club_website: 'https://ashack.club',
			call_meeting_days: 'Wednesday',
			call_meeting_length: 60
		});
		expect(flat).toMatchObject({
			clubName: 'Ashford School Hack Club',
			status: 'Active',
			memberCount: 9,
			shipCount: 13,
			place: 'Ashford, Kent, United Kingdom',
			profileUrl: 'https://clubs.hackclub.com/clubs/ashford-school-hack-club',
			meetingDays: 'Wednesday',
			meetingLength: 60
		});

		const wrapped = parseClubApiClub({
			id: 'recYx',
			fields: { club_name: 'Ashford School Hack Club', status: 'Active', member_count: '9' }
		});
		expect(wrapped?.clubName).toBe('Ashford School Hack Club');
		expect(wrapped?.status).toBe('Active');
		expect(wrapped?.memberCount).toBe(9);
		expect(parseClubApiClub({ club_name: null })).toBeNull();
	});
});

describe('canonical host redirect', () => {
	it('normalises hosts', () => {
		expect(normalizeHost('Host.Ashack.Club:443')).toBe('host.ashack.club');
		expect(normalizeHost('https://club.ashack.club/foo')).toBe('club.ashack.club');
	});

	it('redirects legacy hosts to the canonical host preserving path and query', () => {
		expect(
			canonicalRedirectTarget({
				host: 'host.ashack.club',
				pathname: '/dashboard',
				search: '?tab=1',
				canonicalHost: 'club.ashack.club',
				legacyHosts: 'host.ashack.club, as-hosting.dino.icu'
			})
		).toBe('https://club.ashack.club/dashboard?tab=1');
	});

	it('builds split hosting/portal domain contexts', () => {
		const env = {
			hostingBaseUrl: 'https://host.ashack.club/',
			portalBaseUrl: 'https://club.ashack.club/'
		};
		const hosting = buildDomainContext({ host: 'host.ashack.club', ...env });
		expect(hosting.splitHosts).toBe(true);
		expect(hosting.isHostingHost).toBe(true);
		expect(hosting.isPortalHost).toBe(false);
		expect(hosting.hostingBaseUrl).toBe('https://host.ashack.club');
		expect(hosting.portalBaseUrl).toBe('https://club.ashack.club');
		expect(hosting.loginUrl).toBe('https://club.ashack.club/login');
		expect(hosting.dashboardUrl).toBe('https://club.ashack.club/dashboard');

		const portal = buildDomainContext({ host: 'club.ashack.club', ...env });
		expect(portal.isPortalHost).toBe(true);
		expect(portal.isHostingHost).toBe(false);
		expect(portal.loginUrl).toBe('/login');

		const dev = buildDomainContext({
			host: 'localhost:5173',
			hostingBaseUrl: 'http://localhost:5173',
			portalBaseUrl: ''
		});
		expect(dev.splitHosts).toBe(false);
		expect(dev.isHostingHost).toBe(false);
		expect(dev.isPortalHost).toBe(false);
		expect(dev.loginUrl).toBe('/login');
	});

	it('classifies portal-only routes', () => {
		expect(isPortalOnlyPath('/login')).toBe(true);
		expect(isPortalOnlyPath('/dashboard')).toBe(true);
		expect(isPortalOnlyPath('/settings/people')).toBe(true);
		expect(isPortalOnlyPath('/websites/new')).toBe(true);
		expect(isPortalOnlyPath('/auto-commits')).toBe(true);
		expect(isPortalOnlyPath('/api/club/overview')).toBe(true);
		expect(isPortalOnlyPath('/api/analytics')).toBe(false);
		expect(isPortalOnlyPath('/api/auto-commit')).toBe(false);
		expect(isPortalOnlyPath('/')).toBe(false);
		expect(isPortalOnlyPath('/archie-boba/')).toBe(false);
	});

	it('does nothing when disabled, already canonical or unknown host', () => {
		expect(
			canonicalRedirectTarget({
				host: 'host.ashack.club',
				pathname: '/',
				canonicalHost: '',
				legacyHosts: 'host.ashack.club'
			})
		).toBeNull();
		expect(
			canonicalRedirectTarget({
				host: 'club.ashack.club',
				pathname: '/',
				canonicalHost: 'club.ashack.club',
				legacyHosts: 'host.ashack.club'
			})
		).toBeNull();
		expect(
			canonicalRedirectTarget({
				host: 'evil.example',
				pathname: '/',
				canonicalHost: 'club.ashack.club',
				legacyHosts: 'host.ashack.club'
			})
		).toBeNull();
	});
});
