import { buildDomainContext, requestHostname, type DomainContext } from '$lib/domain';

/**
 * Domain context for an incoming request (hosting vs portal host).
 * PUBLIC_BASE_URL starts with PUBLIC_, so SvelteKit's $env/dynamic/private
 * filters it out. Read both from process.env at runtime instead.
 */
export function domainFromRequest(request: Request, url: URL): DomainContext {
	return buildDomainContext({
		host: requestHostname(request.headers, url.host),
		hostingBaseUrl: process.env.PUBLIC_BASE_URL,
		portalBaseUrl: process.env.PORTAL_BASE_URL
	});
}
