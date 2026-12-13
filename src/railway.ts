import type { Point } from './simulation';

// Clearance includes the raised map edge and the inner ends of curved sleepers.
export const RAIL_OFFSET = 1.35;
export const RAIL_RADIUS = 1.4;
export const railLength = (size: number) => 2 * (size - RAIL_RADIUS) + Math.PI * RAIL_RADIUS / 2;

/** One continuous railway along the two lower edges, with a rounded bottom corner. */
export function railSample(size: number, distance: number): { point: Point; direction: Point } {
  const straight = size - RAIL_RADIUS;
  const bend = Math.PI * RAIL_RADIUS / 2;
  if (distance <= straight) return { point: { x: RAIL_OFFSET + distance, y: size + RAIL_OFFSET }, direction: { x: 1, y: 0 } };
  if (distance < straight + bend) {
    const angle = Math.PI / 2 - (distance - straight) / RAIL_RADIUS;
    const centre = size + RAIL_OFFSET - RAIL_RADIUS;
    return { point: { x: centre + Math.cos(angle) * RAIL_RADIUS, y: centre + Math.sin(angle) * RAIL_RADIUS }, direction: { x: Math.sin(angle), y: -Math.cos(angle) } };
  }
  return { point: { x: size + RAIL_OFFSET, y: size + RAIL_OFFSET - RAIL_RADIUS - (distance - straight - bend) }, direction: { x: 0, y: -1 } };
}
