import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getClubOverview } from '$lib/server/services/club-overview.service';
import { getGithubUserStats } from '$lib/server/integrations/github';
import { getUserById } from '$lib/server/services/user.service';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	const force = url.searchParams.get('refresh') === '1';
	const user = await getUserById(locals.user.id);

	const [overview, myGithub] = await Promise.all([
		getClubOverview({ force }),
		user?.githubUsername
			? getGithubUserStats(user.githubUsername, { force })
			: Promise.resolve(null)
	]);

	return json(
		{ overview, myGithub },
		{ headers: { 'Cache-Control': 'no-store' } }
	);
};
