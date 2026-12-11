import { defineConfig } from 'astro/config';
import garden from './integrations/garden';

export default defineConfig({
  output: 'static',
  integrations: [garden()],
});
