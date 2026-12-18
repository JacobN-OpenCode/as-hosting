import { env } from '$env/dynamic/private';
import { buildDomainContext, requestHostname, type DomainContext } from '$lib/domain';

/** Domain context for an incoming request (hosting vs portal host). */
export function domainFromRequest(request: Request, url: URL): DomainContext {
	return buildDomainContext({
		host: requestHostname(request.headers, url.host),
		hostingBaseUrl: env.PUBLIC_BASE_URL,
		portalBaseUrl: env.PORTAL_BASE_URL
	});
}
