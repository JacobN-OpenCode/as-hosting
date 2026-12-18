import type { Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { validateSession } from '$lib/server/auth/session';
import { getUserById } from '$lib/server/services/user.service';
import { SESSION_COOKIE_NAME } from '$lib/constants';
import { runStartupRecovery } from '$lib/server/startup';
import {
	buildDomainContext,
	canonicalRedirectTarget,
	isPortalOnlyPath,
	normalizeHost,
	requestHostname
} from '$lib/domain';

runStartupRecovery().catch(console.error);

export const handle: Handle = async ({ event, resolve }) => {
	const host = requestHostname(event.request.headers, event.url.host);

	// Hosting host serves the public home page and sites; portal routes such as
	// login and dashboard belong on the club host.
	const domain = buildDomainContext({
		host,
		hostingBaseUrl: env.PUBLIC_BASE_URL,
		portalBaseUrl: env.PORTAL_BASE_URL
	});
	if (domain.isHostingHost && domain.portalBaseUrl && isPortalOnlyPath(event.url.pathname)) {
		return new Response(null, {
			status: 308,
			headers: {
				Location: `${domain.portalBaseUrl}${event.url.pathname}${event.url.search}`,
				'Cache-Control': 'no-store'
			}
		});
	}

	// Opt-in legacy host redirect: set CANONICAL_HOST and LEGACY_HOSTS (comma
	// separated) to 308 old hostnames to a new one, preserving path and query.
	const canonicalHost = normalizeHost(env.CANONICAL_HOST || '');
	const legacyHosts = env.LEGACY_HOSTS || '';
	if (
		canonicalHost &&
		legacyHosts &&
		(event.request.method === 'GET' || event.request.method === 'HEAD')
	) {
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
