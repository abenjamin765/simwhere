export type DesignStatusValue =
	| 'accepted'
	| 'decided'
	| 'proposed'
	| 'hypothesis'
	| 'open'
	| 'draft'
	| 'established';

export type HandbookObject = {
	id: string;
	title: string;
	href: string;
	summary: string;
	relationships: { label: string; target: string; href: string }[];
	lifecycle: { stage: string; detail: string }[];
};

export type Principle = {
	id: string;
	title: string;
	statement: string;
};

export type Decision = {
	id: string;
	title: string;
	status: DesignStatusValue;
	rationale: string;
	href: string;
};

export const objects: Record<string, HandbookObject> = {
	citizen: {
		id: 'citizen',
		title: 'Citizen',
		href: '/world/citizens/',
		summary: 'A persistent person and member of a household.',
		relationships: [
			{ label: 'belongs to', target: 'Household', href: '/world/households/' },
			{ label: 'may hold', target: 'Employment', href: '/systems/employment/' },
			{ label: 'makes', target: 'Trips', href: '/world/model/' },
		],
		lifecycle: [
			{ stage: 'Born or arrived', detail: 'A person enters a household with a stable ID.' },
			{ stage: 'Daily life', detail: 'Schedule, school or work, and trips follow sim rules.' },
			{ stage: 'Leaves or dies', detail: 'History remains; IDs are never reused.' },
		],
	},
	household: {
		id: 'household',
		title: 'Household',
		href: '/world/households/',
		summary: 'The primary agent: a named home-making group.',
		relationships: [
			{ label: 'contains', target: 'Citizens', href: '/world/citizens/' },
			{ label: 'occupies', target: 'Property', href: '/world/property/' },
			{ label: 'uses', target: 'Services', href: '/world/services/' },
		],
		lifecycle: [
			{ stage: 'Arrives', detail: 'Chooses a home and records the reasons.' },
			{ stage: 'Lives', detail: 'Works, spends, wishes, and stays while the place supports them.' },
			{ stage: 'Leaves', detail: 'A cart departs; inspection shows the real factors.' },
		],
	},
	organization: {
		id: 'organization',
		title: 'Organization',
		href: '/world/organizations/',
		summary: 'An actor that employs people, holds resources, and performs work.',
		relationships: [
			{ label: 'employs', target: 'Citizens', href: '/world/citizens/' },
			{ label: 'operates', target: 'Property', href: '/world/property/' },
			{ label: 'provides', target: 'Services', href: '/world/services/' },
		],
		lifecycle: [
			{ stage: 'Forms', detail: 'A workshop, mill, shop, or later provider begins operating.' },
			{ stage: 'Works', detail: 'Capacity depends on labour, funding, and materials.' },
			{ stage: 'Closes or persists', detail: 'Identity and history remain even if the premises change.' },
		],
	},
	'power-company': {
		id: 'power-company',
		title: 'Power Company',
		href: '/world/power-company/',
		summary: 'An organization responsible for distributing electricity to connected properties.',
		relationships: [
			{ label: 'employs', target: 'Citizens', href: '/world/citizens/' },
			{ label: 'extends', target: 'Infrastructure', href: '/world/infrastructure/' },
			{ label: 'serves', target: 'Households', href: '/world/households/' },
			{ label: 'is a kind of', target: 'Organization', href: '/world/organizations/' },
		],
		lifecycle: [
			{ stage: 'Forms', detail: 'A provider may emerge, be commissioned, or arrive under a regional contract; it still decides how to work.' },
			{ stage: 'Connects', detail: 'Properties are served because they are on the network, not because they are nearby.' },
			{ stage: 'Expands', detail: 'Labour, funding, and materials bound how fast the network can grow.' },
			{ stage: 'Maintains', detail: 'Existing connections stay viable even when the town is not growing.' },
		],
	},
	service: {
		id: 'service',
		title: 'Service',
		href: '/world/services/',
		summary: 'Work performed by people and organizations to meet a need.',
		relationships: [
			{ label: 'provided by', target: 'Organization', href: '/world/organizations/' },
			{ label: 'received by', target: 'Household', href: '/world/households/' },
			{ label: 'may use', target: 'Infrastructure', href: '/world/infrastructure/' },
		],
		lifecycle: [
			{ stage: 'Need', detail: 'A request appears from a real situation.' },
			{ stage: 'Assigned', detail: 'A provider accepts work within capacity.' },
			{ stage: 'Completed', detail: 'The world updates and the event is recorded.' },
		],
	},
	infrastructure: {
		id: 'infrastructure',
		title: 'Infrastructure',
		href: '/world/infrastructure/',
		summary: 'Roads and later utility networks with real connections and capacity.',
		relationships: [
			{ label: 'connects', target: 'Property', href: '/world/property/' },
			{ label: 'built by', target: 'Organization', href: '/world/organizations/' },
			{ label: 'shaped by', target: 'Policy', href: '/systems/policy/' },
		],
		lifecycle: [
			{ stage: 'Proposed', detail: 'A road or later network extension is previewed and costed.' },
			{ stage: 'Built', detail: 'Work completes through the same rules as other construction.' },
			{ stage: 'Maintained', detail: 'Condition and capacity remain visible on the miniature.' },
		],
	},
	property: {
		id: 'property',
		title: 'Property',
		href: '/world/property/',
		summary: 'A persistent lot and building that keep identity as they change.',
		relationships: [
			{ label: 'hosts', target: 'Household', href: '/world/households/' },
			{ label: 'may house', target: 'Organization', href: '/world/organizations/' },
			{ label: 'needs', target: 'Infrastructure', href: '/world/infrastructure/' },
		],
		lifecycle: [
			{ stage: 'Designated', detail: 'Painted land is an opportunity, not a finished building.' },
			{ stage: 'Built and accreted', detail: 'The same house gains a porch, storey, or shopfront.' },
			{ stage: 'Vacant or reused', detail: 'History stays with the place even if occupants change.' },
		],
	},
};

export const principles: Record<string, Principle> = {
	'simple-surface': {
		id: 'simple-surface',
		title: 'Simple on the surface, sophisticated underneath',
		statement: 'The first tools should make sense without explanation. The simulation under them should reward hundreds of hours.',
	},
	'city-is-interface': {
		id: 'city-is-interface',
		title: 'The city is the interface',
		statement: 'You click a house, not a menu. Information is painted onto the miniature before it goes into a panel.',
	},
	'people-are-purpose': {
		id: 'people-are-purpose',
		title: 'People are the purpose',
		statement: 'Households have names, homes, jobs, histories, and reasons. The score is whether people can live good lives.',
	},
	'influence-not-control': {
		id: 'influence-not-control',
		title: 'Influence, not control',
		statement: 'The player governs the public realm. Inhabitants govern their own lives.',
	},
	'delegate-operations': {
		id: 'delegate-operations',
		title: 'Delegate what you don’t enjoy',
		statement: 'Over time, players can hand whole domains to deputies whose behaviour they can read and adjust.',
	},
	'respect-attention': {
		id: 'respect-attention',
		title: 'Respect the player’s attention',
		statement: 'No nagging, no notification spam, no artificial timers. Alerts are rare and always matter.',
	},
};

export const decisions: Record<string, Decision> = {
	'D-001': {
		id: 'D-001',
		title: 'The player is an enduring, unseen steward of the public realm.',
		status: 'accepted',
		rationale: 'Private actors retain autonomy; the steward shapes conditions.',
		href: '/decisions/',
	},
	'D-002': {
		id: 'D-002',
		title: 'Inhabitants make their own choices. Core tools change conditions, not lives.',
		status: 'accepted',
		rationale: 'The city belongs to its inhabitants.',
		href: '/decisions/',
	},
	'D-003': {
		id: 'D-003',
		title: 'Progression is driven by situation, not unlocks.',
		status: 'accepted',
		rationale: 'A tool appears because the world needs it.',
		href: '/decisions/',
	},
	'D-004': {
		id: 'D-004',
		title: 'The first playable is The Valley, a living hamlet sandbox.',
		status: 'accepted',
		rationale: 'Every system in the Valley is load-bearing for the final game.',
		href: '/decisions/',
	},
	'D-005': {
		id: 'D-005',
		title: 'Sandbox tools are optional, labelled, and never quietly overwrite inhabitant choices.',
		status: 'accepted',
		rationale: 'God-like freedom stays honest about what it is.',
		href: '/decisions/',
	},
	'D-006': {
		id: 'D-006',
		title: 'Persistent identity, honest presentation, and stored decision reasons.',
		status: 'accepted',
		rationale: 'Inspection reads the same records the simulation used.',
		href: '/decisions/',
	},
	'D-007': {
		id: 'D-007',
		title: 'State ownership: steward, world, inhabitants, derived, record.',
		status: 'accepted',
		rationale: 'Only the owner may write a category of state.',
		href: '/decisions/',
	},
	'D-008': {
		id: 'D-008',
		title: 'Invariants I1–I15 must hold and be tested.',
		status: 'accepted',
		rationale: 'Determinism, integrity, honesty, and agency are enforceable.',
		href: '/decisions/',
	},
	'D-009': {
		id: 'D-009',
		title: 'Rust sim, WASM worker, TypeScript presentation, Tauri desktop.',
		status: 'accepted',
		rationale: 'One deterministic simulation, four platforms.',
		href: '/decisions/',
	},
	'D-010': {
		id: 'D-010',
		title: 'Orthographic miniature camera; buildings accrete from parametric grammars.',
		status: 'accepted',
		rationale: 'The same house grows; it is never swapped.',
		href: '/decisions/',
	},
	'D-011': {
		id: 'D-011',
		title: 'Museum Architectural Miniature is the M1 visual-study selection.',
		status: 'accepted',
		rationale: 'The walnut plinth and night drama outperformed the other studies.',
		href: '/decisions/',
	},
	'D-012': {
		id: 'D-012',
		title: 'The Chronicle records real events from the place’s history.',
		status: 'accepted',
		rationale: 'The game writes the story from simulation records.',
		href: '/decisions/',
	},
	'D-013': {
		id: 'D-013',
		title: 'The core game is offline, with no LLM making simulation decisions.',
		status: 'accepted',
		rationale: 'Everything ships in the bundle.',
		href: '/decisions/',
	},
	'P-001': {
		id: 'P-001',
		title: 'Organizations as the common actor for businesses, utilities, and civic services.',
		status: 'proposed',
		rationale: 'Later-horizon handbook proposal; not first-playable scope.',
		href: '/decisions/',
	},
	'P-002': {
		id: 'P-002',
		title: 'Regional outsourcing as a permanent alternative to local fixed investment.',
		status: 'proposed',
		rationale: 'A small town need not own every specialized provider.',
		href: '/decisions/',
	},
	'P-003': {
		id: 'P-003',
		title: 'Standing policy and deputies for routine public-realm work.',
		status: 'proposed',
		rationale: 'Delegation is decided in principle; detailed mechanisms remain proposed.',
		href: '/decisions/',
	},
	'P-004': {
		id: 'P-004',
		title: 'Gazette as a newspaper-style narrative layer.',
		status: 'proposed',
		rationale: 'Chronicle remains the decided first-playable history.',
		href: '/decisions/',
	},
	'P-005': {
		id: 'P-005',
		title: 'Town Hall as a place for consequential steward decisions.',
		status: 'proposed',
		rationale: 'Do not commit to a separate screen before testing the flow.',
		href: '/decisions/',
	},
	'P-006': {
		id: 'P-006',
		title: 'Flat buildable terrain as a prototype constraint.',
		status: 'proposed',
		rationale: 'Prototype constraint from handbook discussion.',
		href: '/decisions/',
	},
	'P-007': {
		id: 'P-007',
		title: 'Art-direction trials winner / hybrid.',
		status: 'proposed',
		rationale: 'Evidence collected; awaiting director approval.',
		href: '/art-direction/trials/',
	},
	'P-008': {
		id: 'P-008',
		title: 'Procedurally generated founding households.',
		status: 'proposed',
		rationale: 'Would change the decided Valley opening if adopted.',
		href: '/decisions/proposals/2026-12-20-founding-population/',
	},
	'P-009': {
		id: 'P-009',
		title: 'Founding Register as the first Chronicle artifact.',
		status: 'proposed',
		rationale: 'Depends on founding households; naming currently opens the Chronicle.',
		href: '/decisions/proposals/2026-12-20-founding-register/',
	},
	'P-010': {
		id: 'P-010',
		title: 'Organization formation: emergent, commissioned, and contracted.',
		status: 'proposed',
		rationale: 'Three origins sharing one organization and service model.',
		href: '/decisions/proposals/2026-12-20-organization-formation/',
	},
	'P-011': {
		id: 'P-011',
		title: 'Emergent economic identity from institutions and policy.',
		status: 'proposed',
		rationale: 'No ideological selection, meter, or score.',
		href: '/decisions/proposals/2026-12-20-emergent-economic-identity/',
	},
	'P-012': {
		id: 'P-012',
		title: 'Experiential stages and first-hours narrative.',
		status: 'proposed',
		rationale: 'Time ranges are hypotheses, not unlock levels.',
		href: '/decisions/proposals/2026-12-20-first-hours-progression/',
	},
	'P-013': {
		id: 'P-013',
		title: 'Regional connectivity through capable transportation links.',
		status: 'proposed',
		rationale: 'Connection types are not unlocks; villages may thrive with one road.',
		href: '/decisions/proposals/2026-12-20-regional-connectivity/',
	},
	'P-014': {
		id: 'P-014',
		title: 'Friction and resilience as inspectable settlement challenges.',
		status: 'proposed',
		rationale: 'No disaster checklist, fail state, or universal resilience score.',
		href: '/decisions/proposals/2026-12-20-friction-and-resilience/',
	},
	'P-015': {
		id: 'P-015',
		title: 'Attention and intervention as the city grows.',
		status: 'proposed',
		rationale: 'Decision scale should grow; routine interaction should not.',
		href: '/decisions/proposals/2026-12-20-attention-and-intervention/',
	},
	'P-016': {
		id: 'P-016',
		title: 'The Living Map: perceptual clarity before atmospheric simplification.',
		status: 'proposed',
		rationale: 'Does not supersede D-010, D-011, or the M1 miniature findings.',
		href: '/decisions/proposals/2026-12-20-living-map/',
	},
	'P-017': {
		id: 'P-017',
		title: 'Residential diversity and unresolved dwelling concepts.',
		status: 'proposed',
		rationale: 'Density is independent of wealth; no parallel property model.',
		href: '/decisions/proposals/2026-12-20-residential-diversity/',
	},
	'P-018': {
		id: 'P-018',
		title: 'Minimum viable simulation ontology and shared vocabulary.',
		status: 'proposed',
		rationale: 'Extend the canonical model; do not add a parallel Actor or Need framework.',
		href: '/decisions/proposals/2026-12-20-minimum-viable-ontology/',
	},
	'D-014': {
		id: 'D-014',
		title: 'Workshop is the repository-native work system.',
		status: 'accepted',
		rationale: 'Adopted from P-019. Does not change gameplay or The Valley.',
		href: '/workshop/',
	},
	'P-019': {
		id: 'P-019',
		title: 'Workshop as the repository-native work system.',
		status: 'accepted',
		rationale: 'Adopted as D-014. Does not change gameplay or The Valley.',
		href: '/decisions/proposals/2026-12-20-workshop/',
	},
};

export function getObject(id: string): HandbookObject {
	const object = objects[id];
	if (!object) throw new Error(`Unknown handbook object: ${id}`);
	return object;
}

export function getPrinciple(id: string): Principle {
	const principle = principles[id];
	if (!principle) throw new Error(`Unknown design principle: ${id}`);
	return principle;
}

export function getDecision(id: string): Decision {
	const decision = decisions[id];
	if (!decision) throw new Error(`Unknown decision: ${id}`);
	return decision;
}
