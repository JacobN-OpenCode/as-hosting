import type { LayoutServerLoad } from './$types';
import { getPermissions } from '$lib/permissions';
import { domainFromRequest } from '$lib/server/domain';

export const load: LayoutServerLoad = async ({ locals, request, url }) => {
	const user = locals.user ?? null;
	const domain = domainFromRequest(request, url);
	let permissions: string[] = [];

	if (user) {
		permissions = getPermissions(user.role, user.ambassadorPermission);
	}

	return {
		user,
		permissions,
		isHostingHost: domain.isHostingHost,
		loginUrl: domain.loginUrl,
		dashboardUrl: domain.dashboardUrl,
		portalBaseUrl: domain.portalBaseUrl
	};
};
