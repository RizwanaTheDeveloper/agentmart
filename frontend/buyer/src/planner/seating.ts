// Rows of theatre seats in a hall: how many fit, and where, from its clear size. The room list's seat count, the furniture,
// 2D and 3D all use this, so the number shown is the number drawn. Pure functions. Lengths in centimetres.
// These are common planning sizes for a concept plan, not a cinema or fire-safety calculation.
export const SEAT = { w: 55, d: 65, pitch: 105, aisle: 120, front: 280, back: 170, run: 14, bay: 160 };
// u runs along the screen from the hall's left edge, v away from the screen wall.
export type SeatRow = { u: number; v: number; seats: number };
export type SeatPlan = { rows: SeatRow[]; seats: number; bays: { u: number; v: number }[] };

// across: the clear width along the screen; deep: the clear depth from the screen wall to the back wall.
// Aisles run down both sides and between blocks of at most `run` seats; a cross aisle stays open at the back, by the doors.
export function seatPlan(across: number, deep: number): SeatPlan {
  const none: SeatPlan = { rows: [], seats: 0, bays: [] }, inner = across - 2 * SEAT.aisle;
  let blocks = 1;
  while (blocks < 6 && (inner - (blocks - 1) * SEAT.aisle) / blocks / SEAT.w > SEAT.run) blocks++;
  const perBlock = Math.min(SEAT.run, Math.floor((inner - (blocks - 1) * SEAT.aisle) / blocks / SEAT.w));
  const front = Math.min(SEAT.front, Math.max(180, deep * 0.25)), n = Math.floor((deep - front - SEAT.back - SEAT.d) / SEAT.pitch) + 1;
  if (perBlock < 3 || n < 2) return none;
  const wide = perBlock * SEAT.w, total = blocks * wide + (blocks - 1) * SEAT.aisle, u0 = (across - total) / 2, rows: SeatRow[] = [], bays: SeatPlan['bays'] = [];
  for (let r = 0; r < n; r++) for (let b = 0; b < blocks; b++) {
    const u = u0 + b * (wide + SEAT.aisle) + wide / 2, v = front + r * SEAT.pitch + SEAT.d / 2;
    // In the last row the outer end of each outer block is kept as a wheelchair bay, on the level by the back aisle.
    const bay = r === n - 1 && (b === 0 || b === blocks - 1) && perBlock > 4, seats = bay ? perBlock - 2 : perBlock;
    const side = b === 0 ? -1 : 1;
    rows.push({ u: bay ? u - side * SEAT.w : u, v, seats });
    if (bay) bays.push({ u: u + side * (wide / 2 - SEAT.w), v });
  }
  return { rows, seats: rows.reduce((a, x) => a + x.seats, 0), bays };
}
