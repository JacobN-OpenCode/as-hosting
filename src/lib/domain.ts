// Pure helper for the opt-in host move (host.ashack.club -> club.ashack.club).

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
