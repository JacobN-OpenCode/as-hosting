import type { Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { validateSession } from '$lib/server/auth/session';
import { getUserById } from '$lib/server/services/user.service';
import { SESSION_COOKIE_NAME } from '$lib/constants';
import { runStartupRecovery } from '$lib/server/startup';
import { canonicalRedirectTarget, normalizeHost } from '$lib/domain';

runStartupRecovery().catch(console.error);

export const handle: Handle = async ({ event, resolve }) => {
	// Opt-in host move support: set CANONICAL_HOST and LEGACY_HOSTS (comma
	// separated) to 308 old hostnames (e.g. host.ashack.club) to the new one,
	// preserving the path and query. Disabled when either env var is empty.
	const canonicalHost = normalizeHost(env.CANONICAL_HOST || '');
	const legacyHosts = env.LEGACY_HOSTS || '';
	if (
		canonicalHost &&
		legacyHosts &&
		(event.request.method === 'GET' || event.request.method === 'HEAD')
	) {
		const host =
			event.request.headers.get('x-forwarded-host') ||
			event.request.headers.get('host') ||
			event.url.host;
		const target = canonicalRedirectTarget({
			host,
			pathname: event.url.pathname,
			search: event.url.search,
			canonicalHost,
			legacyHosts
		});
		if (target) {
			return new Response(null, {
				status: 308,
				headers: { Location: target, 'Cache-Control': 'no-store' }
			});
		}
	}

	const sessionId = event.cookies.get(SESSION_COOKIE_NAME);

	if (sessionId) {
		const session = await validateSession(sessionId);
		if (session) {
			const user = await getUserById(session.userId);
			if (user && user.active) {
				event.locals.user = {
					id: user.id,
					name: user.name,
					role: user.role,
					ambassadorPermission: user.ambassadorPermission,
					slackNotificationsEnabled: user.slackNotificationsEnabled,
					githubUsername: user.githubUsername
				};
			} else {
				event.cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
			}
		} else {
			event.cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
		}
	}

	return resolve(event);
};
