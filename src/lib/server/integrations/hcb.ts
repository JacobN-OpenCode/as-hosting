import { env } from '$env/dynamic/private';
import { parseHcbOrganization, type HcbOrganization, type IntegrationResult } from '$lib/club';

export const DEFAULT_HCB_ORG_SLUG = 'ashford-school-hack-club';

export function hcbOrgSlug(): string {
	const configured = env.HCB_ORG_SLUG;
	if (configured === '') return '';
	return (configured ?? DEFAULT_HCB_ORG_SLUG).trim();
}

export function hcbBaseUrl(): string {
	return (env.HCB_API_BASE || 'https://hcb.hackclub.com').replace(/\/+$/, '');
}

export function hcbCurrency(): string {
	return (env.HCB_CURRENCY || 'USD').trim().toUpperCase() || 'USD';
}

interface Cache {
	at: number;
	value: IntegrationResult<HcbOrganization>;
}

let cache: Cache | null = null;
let inflight: Promise<IntegrationResult<HcbOrganization>> | null = null;

async function loadHcb(): Promise<IntegrationResult<HcbOrganization>> {
	const fetchedAt = new Date().toISOString();
	const slug = hcbOrgSlug();
	if (!slug) {
		return { ok: false, data: null, error: 'Set HCB_ORG_SLUG to show the HCB balance', fetchedAt };
	}

	try {
		const res = await fetch(`${hcbBaseUrl()}/api/v3/organizations/${encodeURIComponent(slug)}`, {
			headers: { Accept: 'application/json', 'User-Agent': 'as-hosting-club-dashboard' },
			signal: AbortSignal.timeout(8000)
		});

		if (!res.ok) {
			const error =
				res.status === 404
					? 'HCB organisation not found. Check HCB_ORG_SLUG and that Transparency Mode is on.'
					: `HCB API returned ${res.status}`;
			return { ok: false, data: null, error, fetchedAt };
		}

		const data = parseHcbOrganization(await res.json(), hcbCurrency());
		if (!data) {
			return { ok: false, data: null, error: 'HCB returned an unexpected response', fetchedAt };
		}
		return { ok: true, data, fetchedAt };
	} catch (err) {
		return {
			ok: false,
			data: null,
			error: err instanceof Error ? err.message : 'HCB request failed',
			fetchedAt
		};
	}
}

/**
 * Current HCB balance from the public, unauthenticated v3 API
 * (requires Transparency Mode on the organisation).
 */
export async function getHcbOrganization(
	options: { force?: boolean } = {}
): Promise<IntegrationResult<HcbOrganization>> {
	const now = Date.now();
	const ttl = cache?.value.ok ? 120_000 : 30_000;
	const tooSoonToForce = options.force && cache && now - cache.at < 10_000;

	if (cache && (now - cache.at < ttl || tooSoonToForce)) {
		return { ...cache.value, fetchedAt: new Date(cache.at).toISOString() };
	}
	if (inflight) return inflight;

	inflight = loadHcb()
		.then((result) => {
			cache = { at: Date.now(), value: result };
			return result;
		})
		.finally(() => {
			inflight = null;
		});
	return inflight;
}
