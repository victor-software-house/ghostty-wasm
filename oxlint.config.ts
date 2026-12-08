import cloudflare from '@cloudflare/oxlint-config';
import type { OxlintConfig } from 'oxlint';
import { defineConfig } from 'oxlint';

const config: OxlintConfig = defineConfig({
	extends: [cloudflare],
	env: cloudflare.env,
	ignorePatterns: ['dist/**', '.cache/**'],
	jsPlugins: [
		{
			name: '@limegrass/import-alias',
			specifier: '@limegrass/eslint-plugin-import-alias',
		},
	],
	rules: {
		'no-console': 'error',
		'@limegrass/import-alias/import-alias': 'error',
		'import/no-cycle': 'error',
		'import/no-default-export': 'error',
		'no-restricted-imports': [
			'error',
			{
				patterns: [
					{ group: ['./*', '../*'], message: 'Import through the @/* tsconfig alias.' },
					{ group: ['**/index'], message: 'Import the module, not its index.' },
				],
			},
		],
		'typescript/no-explicit-any': 'error',
		'typescript/no-non-null-assertion': 'error',
		'typescript/consistent-type-imports': 'error',
		'typescript/no-floating-promises': 'error',
		'typescript/no-misused-promises': 'error',
		'typescript/await-thenable': 'error',
		'typescript/strict-boolean-expressions': 'error',
		'typescript/no-unnecessary-type-assertion': 'error',
		'typescript/no-unsafe-type-assertion': 'error',
		'typescript/no-unsafe-assignment': 'error',
		'typescript/no-unsafe-call': 'error',
		'typescript/no-unsafe-member-access': 'error',
		'typescript/no-unsafe-return': 'error',
		'typescript/no-unsafe-argument': 'error',
		'typescript/no-deprecated': 'error',
		'typescript/consistent-type-assertions': 'error',
	},
	overrides: [
		{
			files: ['**/*.config.ts'],
			rules: { 'import/no-default-export': 'off' },
		},
	],
});

export default config;
