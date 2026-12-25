import { readFileSync } from 'node:fs';
import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import garden from './integrations/garden';
import { codeFrame } from './src/forest/code-frame';

// The posts' code wears darcula-forest, the VS Code theme its generator writes.
const darculaForest = JSON.parse(readFileSync(new URL('./src/forest/darcula-forest-color-theme.json', import.meta.url), 'utf8'));

export default defineConfig({
  output: 'static',
  integrations: [garden(), mdx()],
  markdown: { shikiConfig: { theme: darculaForest, transformers: [codeFrame] } },
});
