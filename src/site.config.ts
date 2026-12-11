export type Place = Readonly<{ label: string; lat: number; lon: number; timeZone: string }>;

// The garden shows this place's weather and local time.
export const site: Readonly<{ place: Place }> = {
  place: { label: 'Ottawa, Ontario', lat: 45.42, lon: -75.7, timeZone: 'America/Toronto' },
};
