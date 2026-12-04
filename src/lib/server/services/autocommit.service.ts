import { env } from '$env/dynamic/private';
import { and, desc, eq, ne } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';
import { db } from '../db';
import { autoCommits, websites, deployments, users } from '../db/schema';
import { Deployer } from '../hosting/deployer';
import { HostingStorage } from '../hosting/storage';
import { normalizeGitUrl, repoNameFromUrl, parseHostingTxt } from '$lib/autocommit';
import { normalizeSlug, isValidSlug } from '$lib/utils';
import { RESERVED_SLUGS } from '$lib/constants';

/** Shared-secret check for the Auto-Commit / as-updates API. */
export function isValidApiKey(key: string | null | undefined): boolean {
	const expected = env.AUTO_COMMIT_API_KEY;
	if (!expected || !key) return false;
	const a = Buffer.from(key);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Base URL of the auto-commit service on this box (set in .env). */
export function autoCommitUrl(): string {
	return (env.AUTO_COMMIT_URL || 'http://127.0.0.1:4600').replace(/\/+$/, '');
}

/** Call the auto-commit control API. Returns parsed JSON or throws. */
export async function callAutoCommit(pathname: string, body?: unknown): Promise<any> {
	const res = await fetch(`${autoCommitUrl()}${pathname}`, {
		method: body === undefined ? 'GET' : 'POST',
		headers: {
			'x-api-key': env.AUTO_COMMIT_API_KEY || '',
			'content-type': 'application/json'
		},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(15000)
	});
	if (!res.ok) throw new Error(`auto-commit API ${res.status}`);
	return res.json();
}

export interface IngestPayload {
	repo: string;
	kind?: 'commit' | 'tracked';
	sha?: string;
	title?: string;
	body?: string;
	person?: string;
	folder?: string;
	files?: string[];
	committedAt?: number;
	/** Raw contents of the folder's hosting.txt, if the folder has one. */
	hostingTxt?: string;
}

/**
 * Record an event pushed by the auto-commit service.
 * - always stored in auto_commits (this is what as-updates reads via GET)
 * - a hosting.txt payload creates the website if it doesn't exist yet
 * - any website linked to this repo with auto_deploy on gets redeployed,
 *   as does a website created from hosting.txt
 */
export async function ingestAutoCommit(payload: IngestPayload): Promise<{
	stored: boolean;
	websiteId?: string;
	deployed?: boolean;
	createdFromHosting?: boolean;
}> {
	const repo = String(payload.repo || '').trim();
	if (!repo || repo.length > 255) return { stored: false };
	const kind = payload.kind === 'tracked' ? 'tracked' : 'commit';

	// de-dupe: same sha+repo is a retry, not a new event
	if (payload.sha) {
		const existing = await db
			.select({ id: autoCommits.id })
			.from(autoCommits)
			.where(and(eq(autoCommits.repo, repo), eq(autoCommits.sha, payload.sha)))
			.limit(1);
		if (existing.length) return { stored: false };
	}

	const gitUrl = `https://github.com/ashackclub/${repo}`;

	// hosting.txt: websiteName is mandatory, projectSlug optional
	let hosting: { websiteName: string; projectSlug?: string } | null = null;
	if (payload.hostingTxt) hosting = parseHostingTxt(payload.hostingTxt);

	let websiteId: string | undefined;
	let createdFromHosting = false;

	// 1. auto-create the website from hosting.txt when the slug is free
	if (hosting) {
		const slug = hosting.projectSlug && isValidSlug(normalizeSlug(hosting.projectSlug))
			? normalizeSlug(hosting.projectSlug)
			: normalizeSlug(hosting.websiteName);
		if (slug && !RESERVED_SLUGS.includes(slug)) {
			const match = await db
				.select()
				.from(websites)
				.where(eq(websites.slug, slug))
				.limit(1);
			if (match.length) {
				websiteId = match[0].id;
			} else {
				// created_by is NOT NULL: attribute system-created sites to the first main leader
				const leader = await db
					.select({ id: users.id })
					.from(users)
					.where(and(eq(users.role, 'MAIN_LEADER'), eq(users.active, true)))
					.limit(1);
				if (leader.length) {
					const [site] = await db
						.insert(websites)
						.values({
							name: hosting.websiteName,
							slug,
							gitUrl,
							status: 'BUILDING',
							// a hosting.txt site keeps redeploying on every push
							autoDeploy: true,
							createdBy: leader[0].id
						})
						.returning();
					websiteId = site.id;
					createdFromHosting = true;
				}
			}
		}
	}

	// 2. otherwise find a site already linked to this repo
	if (!websiteId) {
		const normalized = normalizeGitUrl(gitUrl);
		const all = await db.select().from(websites).where(ne(websites.status, 'ARCHIVED'));
		const linked = all.find((w) => normalizeGitUrl(w.gitUrl) === normalized);
		websiteId = linked?.id;
	}

	// 3. store the event
	await db.insert(autoCommits).values({
		repo,
		kind,
		sha: payload.sha,
		title: payload.title,
		body: payload.body,
		person: payload.person,
		folder: payload.folder,
		files: payload.files?.length ? payload.files.join('\n') : null,
		committedAt: payload.committedAt ? new Date(payload.committedAt) : null,
		websiteId: websiteId ?? null
	});

	// 4. deploy: always for a fresh hosting.txt site, otherwise only when
	//    the owner opted in with auto_deploy
	let deployed = false;
	if (websiteId) {
		const site = (await db.select().from(websites).where(eq(websites.id, websiteId)))[0];
		const shouldDeploy = site && (createdFromHosting || site.autoDeploy) && kind === 'commit';
		if (shouldDeploy) {
			// createdFromHosting: freshly inserted row is BUILDING by default but
			// no deploy is running, so bypass the in-progress guard.
			deployed = await runAutoDeploy(site.id, createdFromHosting);
		}
	}

	return { stored: true, websiteId, deployed, createdFromHosting };
}

/**
 * Deploy a website outside a user request (system/auto-commit triggered).
 * Mirrors the ?/deploy action: BUILDING -> Deployer -> ACTIVE/FAILED,
 * with a deployments row (deployed_by null = system).
 */
export async function runAutoDeploy(websiteId: string, force = false): Promise<boolean> {
	const site = (await db.select().from(websites).where(eq(websites.id, websiteId)))[0];
	if (!site || (site.status === 'BUILDING' && !force)) return false;

	await db
		.update(websites)
		.set({ status: 'BUILDING', updatedAt: new Date() })
		.where(eq(websites.id, websiteId));

	try {
		const result = await new Deployer().deploy(websiteId, site.gitUrl);
		if (result.success) {
			const storage = new HostingStorage();
			const bytes = await storage.getDirectorySize(storage.getCurrentPath(websiteId));
			await db
				.update(websites)
				.set({ status: 'ACTIVE', storageBytes: bytes, updatedAt: new Date() })
				.where(eq(websites.id, websiteId));
			await db.insert(deployments).values({
				websiteId,
				deployedBy: null,
				success: true,
				log: `[auto-commit] ${result.log}`
			});
			return true;
		}
		await db
			.update(websites)
			.set({ status: 'FAILED', updatedAt: new Date() })
			.where(eq(websites.id, websiteId));
		await db.insert(deployments).values({
			websiteId,
			deployedBy: null,
			success: false,
			log: `[auto-commit] ${result.log}`,
			errorMessage: result.error
		});
		return false;
	} catch (err) {
		await db
			.update(websites)
			.set({ status: 'FAILED', updatedAt: new Date() })
			.where(eq(websites.id, websiteId));
		await db.insert(deployments).values({
			websiteId,
			deployedBy: null,
			success: false,
			log: '[auto-commit] deploy threw',
			errorMessage: err instanceof Error ? err.message : String(err)
		});
		return false;
	}
}

/** Recent auto-commit events for the dashboard. */
export async function listAutoCommits(limit = 100, repo?: string) {
	const rows = await db
		.select()
		.from(autoCommits)
		.where(repo ? eq(autoCommits.repo, repo) : undefined)
		.orderBy(desc(autoCommits.id))
		.limit(limit);
	return rows;
}

/** Is this git URL connected to Auto-Commit? Powers the new-site prompt. */
export async function checkRepoConnected(gitUrl: string): Promise<{
	connected: boolean;
	repo?: string;
	person?: string;
	folder?: string;
}> {
	const repo = repoNameFromUrl(gitUrl);
	if (!repo) return { connected: false };
	const rows = await db
		.select()
		.from(autoCommits)
		.where(eq(autoCommits.repo, repo))
		.orderBy(desc(autoCommits.id))
		.limit(1);
	if (!rows.length) return { connected: false };
	return {
		connected: true,
		repo,
		person: rows[0].person ?? undefined,
		folder: rows[0].folder ?? undefined
	};
}
