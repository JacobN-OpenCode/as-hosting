import { describe, it, expect } from 'vitest';
import { normalizeGitUrl, parseHostingTxt, repoNameFromUrl } from '$lib/autocommit';

describe('repoNameFromUrl', () => {
	it('extracts the repo name from a GitHub URL', () => {
		expect(repoNameFromUrl('https://github.com/ashackclub/jacob-example')).toBe('jacob-example');
		expect(repoNameFromUrl('https://github.com/ashackclub/jacob-example.git')).toBe('jacob-example');
		expect(repoNameFromUrl('https://github.com/ashackclub/jacob-example/')).toBe('jacob-example');
	});

	it('rejects non-GitHub hosts and junk', () => {
		expect(repoNameFromUrl('https://gitlab.com/ashackclub/jacob-example')).toBeNull();
		expect(repoNameFromUrl('not a url')).toBeNull();
		expect(repoNameFromUrl('https://github.com/ashackclub')).toBeNull();
		expect(repoNameFromUrl('')).toBeNull();
	});
});

describe('normalizeGitUrl', () => {
	it('normalises for comparison', () => {
		expect(normalizeGitUrl('https://github.com/AshClub/Repo.git/')).toBe(
			'https://github.com/ashclub/repo'
		);
	});
});

describe('parseHostingTxt', () => {
	it('requires websiteName', () => {
		expect(parseHostingTxt('projectSlug=hello')).toBeNull();
		expect(parseHostingTxt('')).toBeNull();
		expect(parseHostingTxt('random notes\nwith lines')).toBeNull();
	});

	it('reads websiteName and optional projectSlug', () => {
		expect(parseHostingTxt('websiteName=My Cool Site')).toEqual({ websiteName: 'My Cool Site' });
		expect(parseHostingTxt('websiteName=My Cool Site\nprojectSlug=my-cool')).toEqual({
			websiteName: 'My Cool Site',
			projectSlug: 'my-cool'
		});
		expect(
			parseHostingTxt('# a comment\nwebsiteName = Padded Name  \nprojectSlug =  spaced-slug \n')
		).toEqual({ websiteName: 'Padded Name', projectSlug: 'spaced-slug' });
	});
});
