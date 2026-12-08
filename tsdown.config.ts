import type { UserConfig } from 'tsdown';
import { defineConfig } from 'tsdown';

const config: UserConfig = defineConfig({
	entry: ['src/index.ts', 'src/bindings.ts', 'src/small.ts', 'src/full.ts'],
	format: ['esm'],
	dts: { oxc: {} },
	sourcemap: true,
	clean: true,
	target: 'node26',
	platform: 'node',
	unbundle: true,
});

export default config;
