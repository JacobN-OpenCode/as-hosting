import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidApiKey, ingestAutoCommit, listAutoCommits } from '$lib/server/services/autocommit.service';

/**
 * API for the Auto-Commit service and the future as-updates software.
 * Auth: x-api-key (or ?key=) must equal AUTO_COMMIT_API_KEY from .env.
 *
 *   GET  /api/auto-commit          -> { commits: [...] }  (all auto-commits)
 *   GET  /api/auto-commit?repo=x   -> filtered by repo
 *   POST /api/auto-commit          -> ingest an event pushed by auto-commit
 *                                     body: { repo, kind?, sha?, title?, body?,
 *                                             person?, folder?, files?,
 *                                             committedAt?, hostingTxt? }
 */
export const GET: RequestHandler = async ({ url, request }) => {
	const key = request.headers.get('x-api-key') ?? url.searchParams.get('key');
	if (!isValidApiKey(key)) throw error(401, 'Invalid API key');

	const repo = url.searchParams.get('repo') ?? undefined;
	const limit = Math.min(500, Number(url.searchParams.get('limit')) || 100);
	const commits = await listAutoCommits(limit, repo);
	return json({ commits, count: commits.length });
};

export const POST: RequestHandler = async ({ request }) => {
	if (!isValidApiKey(request.headers.get('x-api-key'))) throw error(401, 'Invalid API key');

	let payload;
	try {
		payload = await request.json();
	} catch {
		throw error(400, 'Invalid JSON body');
	}
	if (!payload || typeof payload.repo !== 'string') throw error(400, 'repo is required');

	const result = await ingestAutoCommit(payload);
	return json({ ok: true, ...result });
};
