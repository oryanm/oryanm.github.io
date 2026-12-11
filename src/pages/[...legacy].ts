import type { APIRoute, GetStaticPaths } from 'astro';
import { moved } from '../legacy';

// GitHub Pages cannot redirect, so each moved URL gets a file at its old path that sends the browser on.
export const getStaticPaths: GetStaticPaths = () =>
  Object.entries(moved).map(([from, to]) => ({
    params: { legacy: (from.endsWith('/') ? `${from}index.html` : from).slice(1) },
    props: { to },
  }));

export const GET: APIRoute<{ to: string }> = ({ props: { to } }) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${to}"><meta http-equiv="refresh" content="0; url=${to}"><a href="${to}">Moved to ${to}</a>\n`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
