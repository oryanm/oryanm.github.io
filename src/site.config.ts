export type Place = Readonly<{ label: string; lat: number; lon: number; timeZone: string }>;

export const site: Readonly<{ place: Place; guestbook: string }> = {
  // The garden shows this place's weather and local time.
  place: { label: 'Ottawa, Ontario', lat: 45.42, lon: -75.7, timeZone: 'America/Toronto' },
  // The guest book's worker, guestbook/worker.ts. A guess at the workers.dev address until it is deployed.
  guestbook: 'https://guestbook.oryanm.workers.dev',
};
