import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { CLUB_NAME, PRODUCT_NAME, TAGLINE } from '$lib/constants';
import { getPublicStats } from '$lib/server/services/public-stats.service';
import { domainFromRequest } from '$lib/server/domain';

export const load: PageServerLoad = async ({ locals, request, url }) => {
	const domain = domainFromRequest(request, url);

	// On the club portal, a signed-in user goes straight to the dashboard. On
	// the hosting home page everyone sees the public landing page instead.
	if (locals.user && !domain.isHostingHost) {
		throw redirect(302, '/dashboard');
	}

	// The landing page shows the same public numbers as /stats, so a dead
	// database degrades to a page without numbers instead of an error page.
	const stats = await getPublicStats().catch(() => null);

	return {
		clubName: CLUB_NAME,
		productName: PRODUCT_NAME,
		tagline: TAGLINE,
		stats,
		isHostingHost: domain.isHostingHost,
		loginUrl: domain.loginUrl,
		dashboardUrl: domain.dashboardUrl,
		portalBaseUrl: domain.portalBaseUrl
	};
};
