import { defineConfig } from 'astro/config';
import garden from './integrations/garden';

export default defineConfig({
  output: 'static',
  integrations: [garden()],
  markdown: { shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false } },
});
