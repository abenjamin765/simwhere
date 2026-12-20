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
		],
	},
	{
		label: 'Art direction',
		items: [
			{ label: 'Art direction', href: '/art-direction/' },
			{ label: 'Visual studies', href: '/art-direction/visual-studies/' },
			{ label: 'Art trials', href: '/art-direction/trials/' },
		],
	},
	{
		label: 'Development',
		items: [
			{ label: 'Architecture', href: '/architecture/' },
			{ label: 'Integration brief', href: '/architecture/integration/' },
			{ label: 'Roadmap', href: '/roadmap/' },
			{ label: 'Decisions', href: '/decisions/' },
			{ label: 'Ideas', href: '/ideas/' },
			{ label: 'Working with agents', href: '/working/' },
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
