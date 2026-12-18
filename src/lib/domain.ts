// Pure helpers for hosting/portal hostnames and the opt-in legacy host move.

export function stripTrailingSlash(url: string): string {
	return url.trim().replace(/\/+$/, '');
}

export function normalizeHost(host: string): string {
	return host
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, '')
		.replace(/\/.*$/, '')
		.replace(/:\d+$/, '')
		.replace(/\.$/, '');
}

/**
 * Returns the absolute https URL to redirect a legacy host to, or null when
 * no redirect should happen (same host, unknown host, or feature disabled).
 */
export function canonicalRedirectTarget(input: {
	host: string | null | undefined;
	pathname: string;
	search?: string;
	canonicalHost?: string | null;
	legacyHosts?: string | null;
}): string | null {
	const canonical = normalizeHost(input.canonicalHost ?? '');
	const host = normalizeHost(input.host ?? '');
	if (!canonical || !host || host === canonical) return null;

	const legacy = (input.legacyHosts ?? '')
		.split(',')
		.map(normalizeHost)
		.filter(Boolean);
	if (!legacy.includes(host)) return null;

	const pathname = input.pathname.startsWith('/') ? input.pathname : `/${input.pathname}`;
	return `https://${canonical}${pathname}${input.search ?? ''}`;
}

export interface DomainContext {
	host: string;
	hostingHost: string;
	portalHost: string;
	hostingBaseUrl: string;
	portalBaseUrl: string;
	/** True when hosting and portal are configured as two different hostnames. */
	splitHosts: boolean;
	isHostingHost: boolean;
	isPortalHost: boolean;
	loginUrl: string;
	dashboardUrl: string;
}

export function requestHostname(
	headers: { get(name: string): string | null },
	fallback: string
): string {
	const forwarded = headers.get('x-forwarded-host');
	const raw = forwarded ? forwarded.split(',')[0] : headers.get('host');
	return normalizeHost(raw || fallback);
}

/**
 * Hosting host (`host.ashack.club`) serves the public home page and hosted
 * sites; portal host (`club.ashack.club`) serves login, dashboards and account
 * pages. When PORTAL_BASE_URL is blank the split is disabled and the app
 * behaves as a single-host deployment (useful for local development).
 */
export function buildDomainContext(input: {
	host: string | null | undefined;
	hostingBaseUrl?: string | null;
	portalBaseUrl?: string | null;
}): DomainContext {
	const host = normalizeHost(input.host ?? '');
	const hostingBaseUrl = stripTrailingSlash(input.hostingBaseUrl ?? '');
	const portalBaseUrl = stripTrailingSlash(input.portalBaseUrl ?? '');
	const hostingHost = normalizeHost(hostingBaseUrl);
	const portalHost = normalizeHost(portalBaseUrl);
	const splitHosts = Boolean(hostingHost && portalHost && hostingHost !== portalHost);
	const isHostingHost = splitHosts && host === hostingHost;
	const isPortalHost = splitHosts && host === portalHost;

	return {
		host,
		hostingHost,
		portalHost,
		hostingBaseUrl,
		portalBaseUrl,
		splitHosts,
		isHostingHost,
		isPortalHost,
		loginUrl: isHostingHost && portalBaseUrl ? `${portalBaseUrl}/login` : '/login',
		dashboardUrl: isHostingHost && portalBaseUrl ? `${portalBaseUrl}/dashboard` : '/dashboard'
	};
}

/** Portal-only routes that must live on the club host, not the hosting host. */
export function isPortalOnlyPath(pathname: string): boolean {
	const prefixes = [
		'/login',
		'/setup',
		'/dashboard',
		'/settings',
		'/websites',
		'/auto-commits',
		'/api/club',
		'/api/auth',
		'/api/settings'
	];
	return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
