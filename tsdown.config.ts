import type { UserConfig } from 'tsdown';
import { defineConfig } from 'tsdown';

const config: UserConfig = defineConfig({
	entry: {
		index: 'src/index.ts',
	},
	format: ['esm'],
	dts: { oxc: {} },
	sourcemap: true,
	clean: true,
	target: 'node26',
	platform: 'node',
	unbundle: true,
});

export default config;
