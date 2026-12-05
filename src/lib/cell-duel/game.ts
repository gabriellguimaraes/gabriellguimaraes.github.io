export const SIZE = 12;
export const BUDGET = 12;
export const LIMIT = 40;
export type Cell = 0 | 1 | 2;
export type Board = Cell[];
export type Outcome = 'win' | 'loss' | 'draw';
export type Phase = 'setup' | 'running' | 'paused' | 'finished';
export const emptyBoard = (): Board => Array<Cell>(SIZE * SIZE).fill(0);

export function population(board: Board) {
  return board.reduce((n, cell) => {
    if (cell === 1) n.blue++;
    if (cell === 2) n.red++;
    return n;
  }, { blue: 0, red: 0 });
}

export function evolve(board: Board): Board {
  return board.map((cell, index) => {
    const x = index % SIZE, y = Math.floor(index / SIZE);
    let blue = 0, red = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= SIZE || y + dy < 0 || y + dy >= SIZE) continue;
      const neighbor = board[(y + dy) * SIZE + x + dx];
      if (neighbor === 1) blue++;
      if (neighbor === 2) red++;
    }
    const total = blue + red;
    if (cell) return total === 2 || total === 3 ? cell : 0;
    return total === 3 ? (blue > red ? 1 : 2) : 0;
  });
}

export function outcome(board: Board, generation: number): Outcome | null {
  const { blue, red } = population(board);
  if (blue + red && generation < LIMIT) return null;
  return blue === red ? 'draw' : blue > red ? 'win' : 'loss';
}

export function viableOpponent(board: Board): boolean {
  let next = evolve(board);
  if (next.every((cell, i) => cell === board[i])) return false;
  for (let i = 1; i < 8; i++) next = evolve(next);
  const { red } = population(next);
  return red >= 6 && red <= 24;
}

export function fallbackOpponent(): Board {
  const board = emptyBoard();
  for (const [x, y] of [[3, 2], [4, 2], [7, 2], [5, 3], [7, 3], [8, 3], [5, 5], [2, 6], [5, 6], [7, 6], [8, 6], [5, 9]]) board[y * SIZE + x] = 2;
  return board;
}

export function generateOpponent(random: () => number = Math.random): Board {
  for (let attempt = 0; attempt < 200; attempt++) {
    const positions = Array.from({ length: 64 }, (_, i) => (Math.floor(i / 8) + 2) * SIZE + i % 8 + 2);
    const board = emptyBoard();
    for (let i = 0; i < BUDGET; i++) {
      const j = i + Math.floor(random() * (positions.length - i));
      [positions[i], positions[j]] = [positions[j], positions[i]];
      board[positions[i]] = 2;
    }
    if (viableOpponent(board)) return board;
  }
  return fallbackOpponent();
}

/** State owns snapshots; timing and DOM remain in the editor. */
export class Duel {
  board: Board;
  initial: Board;
  phase: Phase = 'setup';
  generation = 0;
  result: Outcome | null = null;
  constructor(red: Board = generateOpponent()) {
    this.board = red.slice();
    this.initial = red.slice();
  }
  toggle(index: number): boolean {
    if (this.phase !== 'setup' || !Number.isInteger(index) || index < 0 || index >= SIZE * SIZE || this.board[index] === 2) return false;
    if (!this.board[index] && population(this.board).blue >= BUDGET) return false;
    this.board[index] = this.board[index] ? 0 : 1;
    return true;
  }
  clear() {
    if (this.phase === 'setup') this.board = this.board.map(cell => cell === 1 ? 0 : cell);
  }
  start(): boolean {
    if (this.phase !== 'setup' || population(this.board).blue !== BUDGET) return false;
    this.initial = this.board.slice();
    this.phase = 'running';
    return true;
  }
  tick() {
    if (this.phase !== 'running' && this.phase !== 'paused') return;
    this.board = evolve(this.board);
    this.generation++;
    this.result = outcome(this.board, this.generation);
    if (this.result) this.phase = 'finished';
  }
  retry() {
    this.board = this.initial.slice();
    this.generation = 0;
    this.result = null;
    this.phase = 'setup';
  }
}
