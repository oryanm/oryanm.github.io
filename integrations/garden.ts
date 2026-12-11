import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { scene } from '../src/garden';

// Fails the build when a registry href has no built page.
export default function garden(): AstroIntegration {
  return {
    name: 'garden',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const missing = scene.objects.filter((o) => !existsSync(`${root}${o.href.slice(1)}index.html`)).map((o) => `${o.id} → ${o.href}`);
        if (missing.length > 0) throw new Error(`Garden objects link to pages that were not built:\n- ${missing.join('\n- ')}`);
        logger.info(`all ${scene.objects.length} object pages built`);
      },
    },
  };
}
