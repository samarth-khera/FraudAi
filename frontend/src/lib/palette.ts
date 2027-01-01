/**
 * The design tokens from index.css, as literal colours for libraries that cannot read CSS variables (Recharts,
 * Cytoscape, SVG gradient stops). Keep these in step with the @theme block in index.css.
 */
export const palette = {
  canvas: '#FFFFFF',
  panel: '#FFFFFF',
  well: '#F7F7FA',
  line: '#E9E8EF',
  lineStrong: '#D5D4E0',
  ink: '#050038',
  inkSoft: '#302D52',
  mute: '#5F5C80',
  faint: '#6C6989',
  iris: '#4262FF',
  irisDeep: '#2949DC',
  irisSoft: '#EDF0FF',
  irisLine: '#CED6FF',
  ice: '#007DA8',
  iceDeep: '#005E80',
  iceSoft: '#E7F4F8',
  ok: '#157A42',
  okFill: '#1F9D57',
  warn: '#8F5806',
  warnFill: '#D98B0B',
  danger: '#B3163F',
  dangerFill: '#DC2F55',
  /** A connector or mark that is present but not the focus. */
  quiet: '#CAC9D5',
} as const;

/** Money movement: what came in is cyan-blue, what went out is electric blue. Neutral by design: neither direction is "good". */
export const flowColors = {
  incoming: palette.ice,
  incomingStrong: palette.iceDeep,
  outgoing: palette.iris,
  outgoingStrong: palette.irisDeep,
} as const;

/** Shared Recharts axis and grid styling. */
export const chartAxis = {
  tick: { fontSize: 11, fill: palette.mute },
  axisLine: { stroke: palette.line },
  grid: palette.well,
} as const;
