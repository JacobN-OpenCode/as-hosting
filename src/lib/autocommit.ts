// Pure helpers shared by the Auto-Commits feature (unit-testable, no DB).

/** Extract the repo name from a GitHub URL: https://github.com/o/name(.git) -> name */
export function repoNameFromUrl(gitUrl: string): string | null {
	try {
		const u = new URL(gitUrl.trim());
		if (!/(^|\.)github\.com$/.test(u.hostname)) return null;
		const seg = u.pathname.split('/').filter(Boolean);
		if (seg.length < 2) return null;
		return seg[seg.length - 1].replace(/\.git$/i, '').toLowerCase() || null;
	} catch {
		return null;
	}
}

/** Normalise a git URL for comparison: strip trailing slash, .git, lowercase. */
export function normalizeGitUrl(url: string): string {
	return url
		.trim()
		.replace(/\/+$/, '')
		.replace(/\.git$/i, '')
		.replace(/\/+$/, '')
		.toLowerCase();
}

/**
 * Parse a hosting.txt file. Only two keys are honoured:
 *   websiteName=<name>   (required)
 *   projectSlug=<slug>   (optional)
 * Returns null when websiteName is missing/empty.
 */
export function parseHostingTxt(text: string): {
	websiteName: string;
	projectSlug?: string;
} | null {
	let websiteName = '';
	let projectSlug = '';
	for (const line of text.split(/\r?\n/)) {
		const m = line.match(/^\s*(websiteName|projectSlug)\s*=\s*(.*?)\s*$/);
		if (!m) continue;
		if (m[1] === 'websiteName') websiteName = m[2].trim();
		else projectSlug = m[2].trim();
	}
	if (!websiteName) return null;
	return projectSlug ? { websiteName, projectSlug } : { websiteName };
}
