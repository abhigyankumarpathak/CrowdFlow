const DIAGONAL = Math.SQRT2;
const STEPS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, DIAGONAL],
  [1, -1, DIAGONAL],
  [-1, 1, DIAGONAL],
  [-1, -1, DIAGONAL],
];

/**
 * Shortest route on a grid using A*. Cells are numbered row * cols + col.
 * `costs`, at least 1 per cell, makes some cells less attractive to walk on.
 * Returns the list of cells from start to goal, or null when there is no route.
 */
export function findPath({ cols, rows, blocked }, start, goal, costs = null) {
  if (blocked[start] || blocked[goal]) return null;
  const goalCol = goal % cols;
  const goalRow = Math.floor(goal / cols);
  const estimate = (col, row) => {
    const dx = Math.abs(col - goalCol);
    const dy = Math.abs(row - goalRow);
    return Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy);
  };
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows).fill(-1);
  const done = new Uint8Array(cols * rows);
  const heap = [];
  cost[start] = 0;
  push(heap, estimate(start % cols, Math.floor(start / cols)), start);

  while (heap.length) {
    const cell = pop(heap);
    if (cell === goal) return trace(from, goal);
    if (done[cell]) continue;
    done[cell] = 1;
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    for (const [dx, dy, length] of STEPS) {
      const c = col + dx;
      const r = row + dy;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const next = r * cols + c;
      if (blocked[next] || done[next]) continue;
      // Never squeeze diagonally past the corner of an obstacle.
      if (dx && dy && (blocked[row * cols + c] || blocked[r * cols + col])) continue;
      const total = cost[cell] + length * (costs ? costs[next] : 1);
      if (total < cost[next] - 1e-9) {
        cost[next] = total;
        from[next] = cell;
        push(heap, total + estimate(c, r), next);
      }
    }
  }
  return null;
}

function trace(from, goal) {
  const path = [];
  for (let cell = goal; cell !== -1; cell = from[cell]) path.push(cell);
  return path.reverse();
}

function push(heap, priority, cell) {
  let i = heap.length;
  heap.push([priority, cell]);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent][0] <= heap[i][0]) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}

function pop(heap) {
  const top = heap[0][1];
  const last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      let small = i;
      if (left < heap.length && heap[left][0] < heap[small][0]) small = left;
      if (left + 1 < heap.length && heap[left + 1][0] < heap[small][0]) small = left + 1;
      if (small === i) break;
      [heap[small], heap[i]] = [heap[i], heap[small]];
      i = small;
    }
  }
  return top;
}
