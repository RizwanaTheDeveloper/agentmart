// The colours of the record tiles, shared by the Buyer's Legal page and Seller Studio's Legal search.
export type Tone = 'violet' | 'pink' | 'sky' | 'orange' | 'green';

// A tile: the icon's colour and the soft square behind it.
export const recordTones = (dark: boolean): Record<Tone, { ink: string; tint: string }> => ({
  violet: { ink: dark ? '#CDB5FA' : '#6534DC', tint: dark ? '#37264B' : '#F1EBFE' },
  pink: { ink: dark ? '#F0A6E2' : '#C923C3', tint: dark ? '#45263F' : '#FDEAF6' },
  sky: { ink: dark ? '#9CC8F5' : '#3B8FE8', tint: dark ? '#22324A' : '#E6F1FD' },
  orange: { ink: dark ? '#F3BE85' : '#D8731F', tint: dark ? '#43301F' : '#FFF1E0' },
  green: { ink: dark ? '#7CCDB2' : '#187D68', tint: dark ? '#1F3A32' : '#E3F6EE' },
});

// The colour band at the top of each record page, in the colour of its tile. Dark enough for white text.
export const bands: Record<Tone, [string, string]> = {
  violet: ['#7B4BEA', '#5326C4'], pink: ['#C93BB4', '#8E238C'], sky: ['#2F7FD8', '#1F55A8'], orange: ['#C96A12', '#9C4608'], green: ['#1A8A70', '#0F5A49'],
};
export const band = (tone: Tone) => ({ backgroundColor: bands[tone][0], backgroundImage: `linear-gradient(135deg, ${bands[tone][0]}, ${bands[tone][1]})` });
