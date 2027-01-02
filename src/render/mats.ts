/** Surface table shared by the light baker (colour, glow) and the renderer (texture, roughness). Colours are linear. */
export interface Mat { c: [number, number, number]; glow?: [number, number, number]; rough: number; metal: number; size: number; pat: string; bump: number; tint?: boolean; clear?: boolean; }
const m = (c: [number, number, number], pat: string, size: number, rough: number, metal = 0, bump = 1, x: Partial<Mat> = {}): Mat => ({ c, pat, size, rough, metal, bump, ...x });
export const MATS: Record<string, Mat> = {
  // foundry
  concrete: m([0.23, 0.22, 0.21], 'concrete', 4, 0.78, 0, 0.8), brick: m([0.24, 0.1, 0.07], 'brick', 2.4, 0.9, 0, 1.6),
  corrugated: m([0.16, 0.17, 0.18], 'corrugated', 2, 0.6, 0.4, 2), beam: m([0.3, 0.05, 0.035], 'paint', 2, 0.5, 0.2, 0.5, { tint: true }),
  hazard: m([0.5, 0.36, 0.05], 'hazard', 1, 0.6), crate: m([0.3, 0.13, 0.08], 'container', 1.2, 0.6, 0.25, 1.4, { tint: true }),
  drum: m([0.12, 0.2, 0.26], 'paint', 1.5, 0.45, 0.3, 0.5, { tint: true }), steel: m([0.3, 0.31, 0.32], 'brushed', 2, 0.42, 0.75, 0.6, { tint: true }),
  dark: m([0.03, 0.03, 0.032], 'plain', 1, 0.6, 0.5), panel: m([0.13, 0.17, 0.18], 'panel', 2, 0.55, 0.35, 1.2, { tint: true }),
  grate: m([0.13, 0.13, 0.135], 'grate', 0.6, 0.5, 0.7, 1.6), plate: m([0.2, 0.2, 0.21], 'tread', 1, 0.45, 0.7, 1.4),
  furnace: m([0.09, 0.075, 0.07], 'rust', 2.5, 0.75, 0.45, 1.4), coil: m([0.42, 0.42, 0.44], 'coil', 1, 0.32, 0.9, 0.8), slab: m([0.4, 0.38, 0.37], 'rust', 2, 0.6, 0.55, 1, { tint: true }),
  rail: m([0.5, 0.33, 0.04], 'paint', 1, 0.5, 0.2, 0.4), pipe: m([0.32, 0.33, 0.34], 'paint', 1.5, 0.42, 0.5, 0.4, { tint: true }),
  molten: m([0.9, 0.3, 0.05], 'molten', 1.6, 0.9, 0, 0, { glow: [3.6, 0.72, 0.07] }), lampglow: m([1, 0.9, 0.8], 'plain', 1, 1, 0, 0, { glow: [7, 5, 3] }),
  redglow: m([1, 0.1, 0.05], 'plain', 1, 1, 0, 0, { glow: [6, 0.5, 0.2] }), screen: m([0.4, 0.4, 0.4], 'screen', 0.6, 0.5, 0, 0, { glow: [1.6, 1.6, 1.6], tint: true }),
  skyglass: m([0.1, 0.14, 0.2], 'panes', 1.5, 0.2, 0, 0.5, { glow: [0.16, 0.26, 0.5] }),
  // town
  cobble: m([0.27, 0.22, 0.18], 'cobble', 2.2, 0.82, 0, 2.2), paving: m([0.42, 0.35, 0.28], 'paving', 3, 0.72, 0, 1.1), stone: m([0.42, 0.35, 0.27], 'blocks', 2.4, 0.86, 0, 1.5, { tint: true }),
  plaster: m([0.5, 0.46, 0.41], 'stucco', 3.5, 0.92, 0, 0.9, { tint: true }), trim: m([0.6, 0.54, 0.45], 'limestone', 2, 0.75, 0, 0.6), tiles: m([0.4, 0.15, 0.08], 'rooftile', 1.6, 0.85, 0, 2.4),
  shutter: m([0.2, 0.3, 0.25], 'slats', 0.72, 0.7, 0, 1.6, { tint: true }), windowglass: m([0.03, 0.045, 0.06], 'plain', 1, 0.12, 0.1, 0), litglass: m([0.6, 0.4, 0.2], 'plain', 1, 0.4, 0, 0, { glow: [1.5, 0.72, 0.22] }),
  wood: m([0.26, 0.15, 0.08], 'planks', 1.4, 0.8, 0, 1.3, { tint: true }), door: m([0.2, 0.2, 0.2], 'planks', 1.1, 0.65, 0, 1.4, { tint: true }), iron: m([0.03, 0.03, 0.033], 'plain', 1, 0.55, 0.6),
  awning: m([0.5, 0.2, 0.18], 'stripes', 1, 0.95, 0, 0.3, { tint: true }), basket: m([0.32, 0.2, 0.09], 'weave', 0.4, 0.9, 0, 1.6), bark: m([0.17, 0.12, 0.08], 'bark', 1, 0.95, 0, 2),
  soil: m([0.07, 0.045, 0.03], 'concrete', 1, 1, 0, 1), water: m([0.05, 0.16, 0.18], 'plain', 1, 0.06, 0, 0), brass: m([0.55, 0.34, 0.1], 'brushed', 1.5, 0.3, 0.95, 0.5),
  clock: m([0.75, 0.7, 0.6], 'plain', 1, 0.6, 0, 0), lanternglow: m([1, 0.7, 0.4], 'plain', 1, 1, 0, 0, { glow: [7, 3.8, 1.5] }), barrel: m([0.26, 0.14, 0.07], 'staves', 0.8, 0.7, 0, 1.2),
  terracotta: m([0.42, 0.17, 0.09], 'stucco', 1.5, 0.85, 0, 0.5), floortile: m([0.4, 0.3, 0.22], 'checker', 1.2, 0.5, 0, 0.7, { tint: true }), bottle: m([0.1, 0.2, 0.1], 'plain', 1, 0.15, 0, 0, { tint: true }),
  // dye yard
  flags: m([0.36, 0.29, 0.2], 'dyedflags', 5, 0.86, 0, 1), cloth: m([0.5, 0.5, 0.5], 'fabric', 1.1, 0.95, 0, 0.6, { tint: true }), bale: m([0.5, 0.5, 0.5], 'folded', 0.8, 0.95, 0, 1.2, { tint: true }),
  dye: m([0.1, 0.2, 0.4], 'plain', 1, 0.07, 0, 0, { tint: true }), pigment: m([0.5, 0.4, 0.1], 'powder', 0.8, 1, 0, 0.8, { tint: true }), tilework: m([0.2, 0.3, 0.5], 'zellige', 0.6, 0.28, 0, 0.8, { tint: true }),
  // the later arenas
  rock: m([0.17, 0.15, 0.14], 'stucco', 3.2, 0.95, 0, 3.2), gravel: m([0.13, 0.11, 0.095], 'cobble', 1.5, 0.96, 0, 2.2), crystal: m([0.1, 0.8, 0.75], 'plain', 1, 0.3, 0, 0, { glow: [0.25, 3.2, 2.8] }), belt: m([0.045, 0.047, 0.05], 'tread', 0.8, 0.8, 0.1, 1.6),
  boxcar: m([0.3, 0.13, 0.08], 'freight', 1.2, 0.58, 0.15, 1.8, { tint: true }), girder: m([0.3, 0.05, 0.035], 'enamel', 2, 0.5, 0.15, 0.4, { tint: true }), handrail: m([0.5, 0.33, 0.04], 'enamel', 1, 0.5, 0.15, 0.4),
  // test maps
  grid: m([0.3, 0.3, 0.32], 'grid', 2, 0.9, 0, 0), gridwall: m([0.32, 0.36, 0.42], 'grid', 2, 0.9, 0, 0), gridbox: m([0.5, 0.17, 0.13], 'grid', 1, 0.8, 0, 0),
  clip: m([0, 0, 0], 'plain', 1, 1),
};
export function hexLin(h: number): [number, number, number] {
  const f = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return [f(((h >> 16) & 255) / 255), f(((h >> 8) & 255) / 255), f((h & 255) / 255)];
}
/** Average reflected colour of a surface, for bounced light. */
export function albedo(mat: string, tint?: number): [number, number, number] {
  const q = MATS[mat]; if (!q) throw new Error('unknown material ' + mat);
  if (tint === undefined || !q.tint) return q.c;
  const t = hexLin(tint); return [t[0] * 0.85, t[1] * 0.85, t[2] * 0.85];
}
