// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { autoImportHandbookComponents } from './src/plugins/auto-import-handbook.mjs';

export default defineConfig({
	publicDir: './assets',
	integrations: [mdx()],
	redirects: {
		'/foundations/vision': '/vision/',
		'/design/game-design': '/experience/game-design/',
		'/development/architecture': '/architecture/',
		'/creative/art-direction': '/art-direction/',
		'/development/roadmap': '/roadmap/',
		'/development/integration': '/architecture/integration/',
		'/development/decisions': '/decisions/',
		'/development/working': '/working/',
		'/later/organizations-services': '/world/organizations/',
		'/later/regional-economy': '/systems/regional-trade/',
		'/later/policy-delegation': '/systems/policy/',
		'/later/chronicle-gazette-town-hall': '/experience/chronicle/',
		'/later/ideas': '/ideas/',
		'/evidence/visual-studies': '/art-direction/visual-studies/',
		'/evidence/art-trials': '/art-direction/trials/',
		'/evidence/m1-diorama-perf': '/evidence/performance/',
	},
	vite: {
		server: {
			fs: {
				allow: ['..'],
			},
		},
		plugins: [autoImportHandbookComponents()],
		resolve: {
			alias: {
				'@components': new URL('./components', import.meta.url).pathname,
				'@specimens': new URL('./specimens', import.meta.url).pathname,
			},
		},
	},
});
