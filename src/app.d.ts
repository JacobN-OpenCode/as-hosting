declare global {
	namespace App {
		interface Locals {
			user?: {
				id: string;
				name: string;
				role: 'MAIN_LEADER' | 'CO_LEADER' | 'AMBASSADOR' | 'MEMBER';
				ambassadorPermission: 'VIEWER' | 'LEADER' | null;
				slackNotificationsEnabled: boolean;
				githubUsername?: string | null;
			};
		}
		interface PageData {}
		interface Error {}
		interface Platform {}
	}
}

export {};
