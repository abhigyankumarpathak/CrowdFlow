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
// Work space reused between searches on the same grid, so a search allocates nothing.
const spaces = new WeakMap();
function spaceFor(grid, size) {
  let space = spaces.get(grid);
  if (!space || space.cost.length !== size) {
    space = { cost: new Float64Array(size), from: new Int32Array(size), done: new Uint8Array(size), heap: createHeap(size) };
    spaces.set(grid, space);
  }
  return space;
}

/**
 * `greed` above 1 searches toward the goal more eagerly: much faster, with routes
 * at most that many times longer than the shortest. 1 gives the shortest route.
 */
export function findPath(grid, start, goal, costs = null, greed = 1) {
  const { cols, rows, blocked, oneWay } = grid;
  if (blocked[start] || blocked[goal]) return null;
  const goalCol = goal % cols;
  const goalRow = Math.floor(goal / cols);
  const estimate = (col, row) => {
    const dx = Math.abs(col - goalCol);
    const dy = Math.abs(row - goalRow);
    return greed * (Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy));
  };
  const { cost, from, done, heap } = spaceFor(grid, cols * rows);
  cost.fill(Infinity);
  from.fill(-1);
  done.fill(0);
  heap.length = 0;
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
      let step = length * (costs ? costs[next] : 1);
      // Walking against the arrow of a one-way walkway is a last resort.
      if (oneWay && oneWay.cells[next]) {
        const [ax, ay] = oneWay.directions[oneWay.cells[next] - 1];
        if (ax * dx + ay * dy < 0) step *= oneWay.against;
      }
      const total = cost[cell] + step;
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

/** A binary heap of cells by priority, in typed arrays. It orders ties exactly as the earlier array heap did. */
function createHeap(size) {
  const capacity = size * 8 + 16; // each cell can be pushed once per neighbor
  return { priority: new Float64Array(capacity), cell: new Int32Array(capacity), length: 0 };
}

function grow(heap) {
  const priority = new Float64Array(heap.priority.length * 2);
  const cell = new Int32Array(heap.cell.length * 2);
  priority.set(heap.priority);
  cell.set(heap.cell);
  heap.priority = priority;
  heap.cell = cell;
}

function push(heap, value, item) {
  if (heap.length === heap.priority.length) grow(heap);
  const { priority, cell } = heap;
  let i = heap.length++;
  priority[i] = value;
  cell[i] = item;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (priority[parent] <= priority[i]) break;
    swap(priority, cell, parent, i);
    i = parent;
  }
}

function swap(priority, cell, a, b) {
  const p = priority[a];
  priority[a] = priority[b];
  priority[b] = p;
  const c = cell[a];
  cell[a] = cell[b];
  cell[b] = c;
}

function pop(heap) {
  const { priority, cell } = heap;
  const top = cell[0];
  heap.length--;
  if (heap.length) {
    priority[0] = priority[heap.length];
    cell[0] = cell[heap.length];
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      let small = i;
      if (left < heap.length && priority[left] < priority[small]) small = left;
      if (left + 1 < heap.length && priority[left + 1] < priority[small]) small = left + 1;
      if (small === i) break;
      swap(priority, cell, small, i);
      i = small;
    }
  }
  return top;
}
