import { env } from '$env/dynamic/private';
import { normalizeHost } from '$lib/domain';
import type { ClubOverview, ClubOverviewLinks } from '$lib/club';
import { getGithubOrgStats } from '../integrations/github';
import { getHcbOrganization, hcbBaseUrl, hcbOrgSlug } from '../integrations/hcb';
import { getClubApiClub } from '../integrations/clubapi';

export type { ClubOverview, ClubOverviewLinks };

export function autoCommitPublicUrl(): string {
	return (env.AUTO_COMMIT_PUBLIC_URL || 'https://commit.ashack.club').replace(/\/+$/, '');
}

/** Everything the member/leader dashboard shows about the wider club. */
export async function getClubOverview(
	options: { force?: boolean } = {}
): Promise<ClubOverview> {
	const fetchedAt = new Date().toISOString();
	const [github, hcb, clubApi] = await Promise.all([
		getGithubOrgStats(options),
		getHcbOrganization(options),
		getClubApiClub(options)
	]);

	const githubOrg = (env.GITHUB_ORG || 'ashackclub').trim() || 'ashackclub';
	const slug = hcbOrgSlug();
	const hcbBase = hcbBaseUrl();
	const clubsPlatformDefault =
		(env.CLUBS_PLATFORM_URL || 'https://clubs.hackclub.com').replace(/\/+$/, '');

	return {
		fetchedAt,
		links: {
			autoCommit: autoCommitPublicUrl(),
			autoCommitInternal: '/auto-commits',
			githubOrg: github.data?.htmlUrl || `https://github.com/${githubOrg}`,
			hcb: hcb.data?.slug ? `${hcbBase}/${hcb.data.slug}` : hcbBase,
			clubsPlatform: clubApi.data?.profileUrl || clubsPlatformDefault
		},
		github,
		hcb,
		clubApi
	};
}

/** Canonical host redirect configured through CANONICAL_HOST / LEGACY_HOSTS. */
export function domainRedirectConfig() {
	return {
		canonicalHost: normalizeHost(env.CANONICAL_HOST || ''),
		legacyHosts: env.LEGACY_HOSTS || ''
	};
}
