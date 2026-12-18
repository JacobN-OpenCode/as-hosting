import { redirect, fail } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { hasPermission, Permission } from '$lib/permissions';
import {
	callAutoCommit,
	listAutoCommits,
	autoCommitUrl
} from '$lib/server/services/autocommit.service';
import { db } from '$lib/server/db';
import { websites } from '$lib/server/db/schema';
import { desc, eq } from 'drizzle-orm';
import { logAudit, AuditAction } from '$lib/server/services/audit.service';
import { autoCommitPublicUrl } from '$lib/server/services/club-overview.service';

function requireLeader(locals: App.Locals) {
	if (!locals.user) throw redirect(302, '/login');
	if (!hasPermission(locals.user.role, Permission.AUTO_COMMITS, locals.user.ambassadorPermission)) {
		throw redirect(302, '/dashboard');
	}
	return locals.user;
}

/** Talk to the auto-commit service; degrade gracefully if it's down. */
async function safeState(): Promise<{ ok: boolean; state?: any; error?: string }> {
	try {
		const state = await callAutoCommit('/api/state');
		return { ok: true, state };
	} catch (e) {
		return { ok: false, error: e instanceof Error ? e.message : 'unreachable' };
	}
}

export const load: PageServerLoad = async ({ locals }) => {
	requireLeader(locals);

	const [{ ok, state, error }, commits, sites] = await Promise.all([
		safeState(),
		listAutoCommits(150).catch(() => []),
		db.select().from(websites).orderBy(desc(websites.createdAt)).catch(() => [])
	]);

	return {
		serviceUrl: autoCommitUrl(),
		publicUrl: autoCommitPublicUrl(),
		serviceOk: ok,
		serviceError: error ?? null,
		folders: state?.folders ?? [],
		pending: state?.pending ?? {},
		activity: state?.activity ?? [],
		agentAge: state?.agentAge ?? 0,
		githubOk: state?.githubOk ?? false,
		githubLogin: state?.githubLogin ?? '',
		commits,
		autoDeploySites: sites.filter((s) => s.autoDeploy)
	};
};

export const actions: Actions = {
	/** Approve a folder: create the GitHub repo (name editable) and track it. */
	track: async ({ request, locals }) => {
		const user = requireLeader(locals);
		const data = await request.formData();
		const folderId = Number(data.get('folderId'));
		const repo = String(data.get('repo') || '')
			.trim()
			.toLowerCase();
		if (!folderId) return fail(400, { error: 'Missing folder' });
		if (!/^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$|^[a-z0-9]$/.test(repo)) {
			return fail(400, { error: 'Repo name: lowercase letters, numbers and dashes only' });
		}
		try {
			const res = await callAutoCommit('/api/action', { action: 'track', folderId, repo });
			await logAudit(user.id, AuditAction.WEBSITE_CREATED, `Auto-Commit: approved ${repo}`);
			return { ok: `Created ashackclub/${repo}` };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	/** Commit now for one folder, or all folders with no id. */
	commit: async ({ request, locals }) => {
		requireLeader(locals);
		const data = await request.formData();
		const folderId = data.get('folderId') ? Number(data.get('folderId')) : null;
		try {
			await callAutoCommit('/api/action', { action: 'commit', folderId });
			return { ok: 'Commit released' };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	pause: async ({ request, locals }) => {
		requireLeader(locals);
		const folderId = Number((await request.formData()).get('folderId'));
		try {
			await callAutoCommit('/api/action', { action: 'pause', folderId });
			return { ok: 'Paused' };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	resume: async ({ request, locals }) => {
		requireLeader(locals);
		const folderId = Number((await request.formData()).get('folderId'));
		try {
			await callAutoCommit('/api/action', { action: 'resume', folderId });
			return { ok: 'Resumed' };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	untrack: async ({ request, locals }) => {
		const user = requireLeader(locals);
		const folderId = Number((await request.formData()).get('folderId'));
		try {
			await callAutoCommit('/api/action', { action: 'untrack', folderId });
			await logAudit(user.id, AuditAction.WEBSITE_ARCHIVED, `Auto-Commit: untracked folder #${folderId}`);
			return { ok: 'Untracked (repo stays on GitHub)' };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	rescan: async ({ locals }) => {
		requireLeader(locals);
		try {
			await callAutoCommit('/api/action', { action: 'rescan' });
			return { ok: 'Mirror rescanned' };
		} catch (e) {
			return fail(502, { error: e instanceof Error ? e.message : 'auto-commit unreachable' });
		}
	},

	/** Flip auto_deploy on a website linked to Auto-Commit. */
	toggleAutoDeploy: async ({ request, locals }) => {
		requireLeader(locals);
		const data = await request.formData();
		const id = String(data.get('id'));
		const on = data.get('on') === '1';
		const [site] = await db.select().from(websites).where(eq(websites.id, id)).limit(1);
		if (!site) return fail(404, { error: 'Website not found' });
		await db
			.update(websites)
			.set({ autoDeploy: on, updatedAt: new Date() })
			.where(eq(websites.id, id));
		return { ok: on ? `Auto-deploy ON for ${site.name}` : `Auto-deploy OFF for ${site.name}` };
	}
};
