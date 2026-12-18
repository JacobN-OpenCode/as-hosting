import { env } from '$env/dynamic/private';
import { CLUB_NAME } from '$lib/constants';
import { parseClubApiClub, type ClubApiClub, type IntegrationResult } from '$lib/club';

export function clubApiBaseUrl(): string {
	return (env.CLUB_API_URL || 'https://clubapi.hackclub.com').replace(/\/+$/, '');
}

export function clubApiClubName(): string {
	return (env.CLUB_API_NAME ?? CLUB_NAME).trim() || CLUB_NAME;
}

interface Cache {
	at: number;
	value: IntegrationResult<ClubApiClub>;
}

let cache: Cache | null = null;
let inflight: Promise<IntegrationResult<ClubApiClub>> | null = null;

async function loadClubApi(): Promise<IntegrationResult<ClubApiClub>> {
	const fetchedAt = new Date().toISOString();
	const name = clubApiClubName();
	const headers: Record<string, string> = {
		Accept: 'application/json',
		'User-Agent': 'as-hosting-club-dashboard'
	};
	// clubapi.hackclub.com expects the raw API key in the Authorization header
	// (not a Bearer prefix). Reads work without a key for public fields.
	const key = (env.CLUB_API_KEY || '').trim();
	if (key) headers.Authorization = key;

	try {
		const res = await fetch(`${clubApiBaseUrl()}/club?name=${encodeURIComponent(name)}`, {
			headers,
			signal: AbortSignal.timeout(8000)
		});

		if (!res.ok) {
			const error =
				res.status === 401
					? 'Club API key was rejected. Check CLUB_API_KEY.'
					: `Club API returned ${res.status}`;
			return { ok: false, data: null, error, fetchedAt };
		}

		const data = parseClubApiClub(await res.json());
		if (!data) {
			return {
				ok: false,
				data: null,
				error: `"${name}" was not found on the Clubs platform. Check CLUB_API_NAME.`,
				fetchedAt
			};
		}
		return { ok: true, data, fetchedAt };
	} catch (err) {
		return {
			ok: false,
			data: null,
			error: err instanceof Error ? err.message : 'Club API request failed',
			fetchedAt
		};
	}
}

/** Club data from the Hack Club Clubs API (clubapi.hackclub.com). */
export async function getClubApiClub(
	options: { force?: boolean } = {}
): Promise<IntegrationResult<ClubApiClub>> {
	const now = Date.now();
	const ttl = cache?.value.ok ? 300_000 : 30_000;
	const tooSoonToForce = options.force && cache && now - cache.at < 10_000;

	if (cache && (now - cache.at < ttl || tooSoonToForce)) {
		return { ...cache.value, fetchedAt: new Date(cache.at).toISOString() };
	}
	if (inflight) return inflight;

	inflight = loadClubApi()
		.then((result) => {
			cache = { at: Date.now(), value: result };
			return result;
		})
		.finally(() => {
			inflight = null;
		});
	return inflight;
}
