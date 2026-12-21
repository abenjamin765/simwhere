export type NavItem = { label: string; href: string };
export type NavGroup = { label: string; items: NavItem[] };

export const nav: NavGroup[] = [
	{
		label: 'Foundations',
		items: [
			{ label: 'Overview', href: '/' },
			{ label: 'Vision', href: '/vision/' },
			{ label: 'Principles', href: '/principles/' },
		],
	},
	{
		label: 'The world',
		items: [
			{ label: 'Object model', href: '/world/model/' },
			{ label: 'Vocabulary', href: '/world/vocabulary/' },
			{ label: 'Conceptual model', href: '/world/object-model/' },
			{ label: 'Complexity & scope', href: '/world/complexity/' },
			{ label: 'Citizens', href: '/world/citizens/' },
			{ label: 'Households', href: '/world/households/' },
			{ label: 'Organizations', href: '/world/organizations/' },
			{ label: 'Power Company', href: '/world/power-company/' },
			{ label: 'Services', href: '/world/services/' },
			{ label: 'Infrastructure', href: '/world/infrastructure/' },
			{ label: 'Property', href: '/world/property/' },
		],
	},
	{
		label: 'Systems',
		items: [
			{ label: 'Employment', href: '/systems/employment/' },
			{ label: 'Economy', href: '/systems/economy/' },
			{ label: 'Regional trade', href: '/systems/regional-trade/' },
			{ label: 'Policy', href: '/systems/policy/' },
			{ label: 'Friction', href: '/systems/friction/' },
			{ label: 'Shared mechanisms', href: '/systems/mechanisms/' },
		],
	},
	{
		label: 'Experience',
		items: [
			{ label: 'Game design', href: '/experience/game-design/' },
			{ label: 'Construction', href: '/experience/construction/' },
			{ label: 'Chronicle', href: '/experience/chronicle/' },
			{ label: 'Gazette', href: '/experience/gazette/' },
			{ label: 'Town Hall', href: '/experience/town-hall/' },
			{ label: 'Specimens', href: '/experience/specimens/' },
			{ label: 'Scenario coverage', href: '/experience/scenario-coverage/' },
		],
	},
	{
		label: 'Art direction',
		items: [
			{ label: 'Art direction', href: '/art-direction/' },
			{ label: 'Visual studies', href: '/art-direction/visual-studies/' },
			{ label: 'Art trials', href: '/art-direction/trials/' },
			{ label: 'Living Map', href: '/art-direction/living-map/' },
			{ label: 'Visual briefs', href: '/art-direction/visual-specimens/' },
		],
	},
	{
		label: 'Development',
		items: [
			{ label: 'Architecture', href: '/architecture/' },
			{ label: 'Integration brief', href: '/architecture/integration/' },
			{ label: 'Roadmap', href: '/roadmap/' },
			{ label: 'Decisions', href: '/decisions/' },
			{ label: 'Proposals', href: '/decisions/proposals/' },
			{ label: 'Ideas', href: '/ideas/' },
			{ label: 'Working with agents', href: '/working/' },
		],
	},
	{
		label: 'Workshop (proposed)',
		items: [
			{ label: 'Overview', href: '/workshop/' },
			{ label: 'Object model', href: '/workshop/object-model/' },
			{ label: 'Storage', href: '/workshop/storage/' },
			{ label: 'Workflow', href: '/workshop/workflow/' },
			{ label: 'Tools', href: '/workshop/tools/' },
			{ label: 'Information architecture', href: '/workshop/information-architecture/' },
			{ label: 'Verification', href: '/workshop/verification/' },
			{ label: 'Coordination', href: '/workshop/coordination/' },
			{ label: 'Onboarding', href: '/workshop/onboarding/' },
			{ label: 'Backlog', href: '/workshop/backlog/' },
			{ label: 'Implementation', href: '/workshop/implementation/' },
			{ label: 'Open decisions', href: '/workshop/open-decisions/' },
			{ label: 'Scenarios', href: '/workshop/scenarios/' },
			{ label: 'Projects', href: '/workshop/projects/' },
			{ label: 'Issues', href: '/workshop/issues/' },
		],
	},
	{
		label: 'Evidence',
		items: [
			{ label: 'M1 diorama', href: '/evidence/diorama/' },
			{ label: 'M1 performance', href: '/evidence/performance/' },
		],
	},
];
