/** One plain gloss for each sailing word the dock prompt uses. */
export const GLOSS = {
  luff: 'Luff: turn the bow into the wind so the sail goes soft.',
  scope: 'Scope: how many times longer the rode is than the depth.',
  rode: 'Rode: the rope between the boat and the anchor.',
  cleat: 'Cleat: the horn on the pontoon you tie a line to.',
} as const;

/** Gloss every sailing term that actually appears in the line. */
export function glossFor(text: string): string {
  const parts: string[] = [];
  if (/\bluff/i.test(text)) parts.push(GLOSS.luff);
  if (/\bscope\b/i.test(text)) parts.push(GLOSS.scope);
  if (/\brode\b/i.test(text)) parts.push(GLOSS.rode);
  if (/\bcleat/i.test(text)) parts.push(GLOSS.cleat);
  return parts.join(' ');
}
