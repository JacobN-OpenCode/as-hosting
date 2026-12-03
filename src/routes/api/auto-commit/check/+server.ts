import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkRepoConnected } from '$lib/server/services/autocommit.service';

/**
 * Session-authenticated: does the URL being entered on /websites/new belong
 * to a repo Auto-Commit owns? Powers the "connected to Auto-Commit" prompt.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ connected: false }, { status: 401 });
	const gitUrl = url.searchParams.get('gitUrl') || '';
	return json(await checkRepoConnected(gitUrl));
};
