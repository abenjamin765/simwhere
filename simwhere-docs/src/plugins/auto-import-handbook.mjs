const COMPONENTS = {
	DesignStatus: '@components/DesignStatus.astro',
	ObjectRelationships: '@components/ObjectRelationships.astro',
	Lifecycle: '@components/Lifecycle.astro',
	SimulationSpecimen: '@components/SimulationSpecimen.astro',
	DesignPrinciple: '@components/DesignPrinciple.astro',
	RelatedDecisions: '@components/RelatedDecisions.astro',
};

export function autoImportHandbookComponents() {
	return {
		name: 'auto-import-handbook-components',
		enforce: 'pre',
		transform(code, id) {
			if (!id.endsWith('.mdx')) return null;
			const used = Object.keys(COMPONENTS).filter((name) =>
				code.includes(`<${name}`),
			);
			if (used.length === 0) return null;
			const missing = used.filter(
				(name) => !code.includes(`import ${name} from`),
			);
			if (missing.length === 0) return null;
			const imports = missing
				.map((name) => `import ${name} from '${COMPONENTS[name]}';`)
				.join('\n');
			if (code.startsWith('---')) {
				const end = code.indexOf('\n---', 3);
				if (end !== -1) {
					return `${code.slice(0, end + 4)}\n${imports}\n${code.slice(end + 4)}`;
				}
			}
			return `${imports}\n${code}`;
		},
	};
}
