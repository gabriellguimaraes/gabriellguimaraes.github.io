import { BUDGET, Duel, LIMIT, SIZE, population } from './game';

export function initDuel(root: HTMLElement) {
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const grid = get<HTMLElement>('[data-grid]');
  const status = get<HTMLElement>('[data-status]');
  const result = get<HTMLElement>('[data-result]');
  const start = get<HTMLButtonElement>('[data-start]');
  const pause = get<HTMLButtonElement>('[data-pause]');
  const step = get<HTMLButtonElement>('[data-step]');
  const clear = get<HTMLButtonElement>('[data-clear]');
  const retry = get<HTMLButtonElement>('[data-retry]');
  const speed = get<HTMLSelectElement>('[data-speed]');
  const events = new AbortController();
  let duel = new Duel();
  let selected = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cells: HTMLButtonElement[] = [];
  for (let y = 0; y < SIZE; y++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    for (let x = 0; x < SIZE; x++) {
      const index = y * SIZE + x;
      const wrapper = document.createElement('div');
      wrapper.setAttribute('role', 'gridcell');
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'duel-cell';
      cell.dataset.index = String(index);
      cell.tabIndex = index === 0 ? 0 : -1;
      wrapper.append(cell);
      row.append(wrapper);
      cells.push(cell);
    }
    grid.append(row);
  }
  const announce = (message: string) => { status.textContent = message; };
  const stop = () => { clearTimeout(timer); timer = undefined; };
  const render = () => {
    const counts = population(duel.board);
    root.dataset.phase = duel.phase;
    cells.forEach((cell, i) => {
      const value = duel.board[i];
      cell.dataset.owner = ['empty', 'blue', 'red'][value];
      cell.setAttribute('aria-label', `Row ${Math.floor(i / SIZE) + 1}, column ${i % SIZE + 1}: ${['empty', 'blue cell', 'red cell'][value]}`);
      cell.setAttribute('aria-disabled', String(duel.phase !== 'setup' || value === 2 || (value === 0 && counts.blue === BUDGET)));
    });
    get('[data-remaining]').textContent = String(BUDGET - (duel.phase === 'setup' ? counts.blue : BUDGET));
    get('[data-blue]').textContent = String(counts.blue);
    get('[data-red]').textContent = String(counts.red);
    get('[data-generation]').textContent = `${duel.generation} / ${LIMIT}`;
    get('[data-phase]').textContent = { setup: 'Place your cells', running: 'Evolving', paused: 'Paused', finished: 'Round complete' }[duel.phase];
    start.disabled = duel.phase !== 'setup' || counts.blue !== BUDGET;
    clear.disabled = duel.phase !== 'setup' || !counts.blue;
    pause.disabled = duel.phase !== 'running' && duel.phase !== 'paused';
    pause.textContent = duel.phase === 'paused' ? 'Resume' : 'Pause';
    step.disabled = duel.phase !== 'paused';
    retry.disabled = duel.phase === 'setup';
    result.hidden = duel.result === null;
    if (duel.result) {
      result.textContent = `${{ win: 'You win!', loss: 'Red wins.', draw: 'A draw.' }[duel.result]} Blue: ${counts.blue}. Red: ${counts.red}. ${duel.generation < LIMIT ? 'Both populations became extinct.' : `After ${LIMIT} generations.`} Retry to adjust your placement, or try a new formation.`;
    }
  };
  const advance = () => {
    duel.tick();
    render();
    if (duel.result) { stop(); announce(result.textContent!); }
  };
  const schedule = () => {
    stop();
    if (duel.phase !== 'running') return;
    timer = setTimeout(() => { advance(); schedule(); }, 500 / Number(speed.value));
  };
  const select = (index: number) => {
    cells[selected].tabIndex = -1;
    selected = index;
    cells[selected].tabIndex = 0;
    cells[selected].focus();
  };
  grid.addEventListener('click', event => {
    const cell = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-index]');
    if (!cell) return;
    const index = Number(cell.dataset.index);
    select(index);
    if (duel.toggle(index)) {
      render();
      announce(`${duel.board[index] ? 'Placed' : 'Removed'} blue cell at row ${Math.floor(index / SIZE) + 1}, column ${index % SIZE + 1}. ${BUDGET - population(duel.board).blue} cells left to place.`);
    } else if (duel.phase === 'setup') announce(duel.board[index] === 2 ? 'Red cells cannot be moved.' : 'All 12 cells are placed. Remove a blue cell to move it.');
  }, { signal: events.signal });
  grid.addEventListener('keydown', event => {
    const x = selected % SIZE, y = Math.floor(selected / SIZE);
    const moves: Record<string, number> = {
      ArrowLeft: y * SIZE + Math.max(0, x - 1), ArrowRight: y * SIZE + Math.min(SIZE - 1, x + 1),
      ArrowUp: Math.max(0, y - 1) * SIZE + x, ArrowDown: Math.min(SIZE - 1, y + 1) * SIZE + x,
      Home: y * SIZE, End: y * SIZE + SIZE - 1,
    };
    if (event.key in moves) { event.preventDefault(); select(moves[event.key]); }
    // Native buttons provide Enter/Space activation.
  }, { signal: events.signal });
  start.addEventListener('click', () => {
    if (duel.start()) { render(); pause.focus(); announce('Simulation started. Placement is locked.'); schedule(); }
  }, { signal: events.signal });
  clear.addEventListener('click', () => { duel.clear(); render(); announce('Placement cleared. Place 12 blue cells.'); }, { signal: events.signal });
  pause.addEventListener('click', () => {
    if (duel.phase === 'running') { duel.phase = 'paused'; stop(); }
    else if (duel.phase === 'paused') { duel.phase = 'running'; schedule(); }
    render(); announce(duel.phase === 'paused' ? `Paused at generation ${duel.generation}.` : 'Simulation resumed.');
  }, { signal: events.signal });
  step.addEventListener('click', () => {
    if (duel.phase !== 'paused') return;
    advance();
    if (!duel.result) announce(`Generation ${duel.generation}. Blue: ${population(duel.board).blue}. Red: ${population(duel.board).red}.`);
  }, { signal: events.signal });
  speed.addEventListener('change', schedule, { signal: events.signal });
  retry.addEventListener('click', () => { stop(); duel.retry(); render(); announce('Starting placement restored. Adjust your blue cells and try again.'); }, { signal: events.signal });
  get('[data-new]').addEventListener('click', () => { stop(); duel = new Duel(); render(); announce('New red formation. Place 12 blue cells.'); }, { signal: events.signal });
  const hide = () => {
    if (duel.phase === 'running') { duel.phase = 'paused'; stop(); render(); announce('Paused because the page was hidden. Choose Resume to continue.'); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); }, { signal: events.signal });
  window.addEventListener('pagehide', event => {
    hide(); stop();
    // Retain handlers for the back/forward cache; a normal departure releases them.
    if (!event.persisted) events.abort();
  }, { signal: events.signal });
  root.hidden = false;
  render();
  announce('Place 12 blue cells on empty squares, then choose Start.');
}
