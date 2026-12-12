import type { APIRoute } from 'astro';
import { treelineSvg } from '../forest/draw';

// The treeline along the footer of the forest pages, written once at build so every page shares one cached file.
export const GET: APIRoute = () => new Response(treelineSvg(), { headers: { 'content-type': 'image/svg+xml' } });
