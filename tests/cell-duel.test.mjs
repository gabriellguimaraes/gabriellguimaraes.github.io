import assert from 'node:assert/strict';
import test from 'node:test';
import { BUDGET, Duel, LIMIT, SIZE, emptyBoard, evolve, fallbackOpponent, generateOpponent, outcome, population, viableOpponent } from '../src/lib/cell-duel/game.ts';

const at = (x, y) => y * SIZE + x;
const boardWith = (entries) => { const board = emptyBoard(); for (const [x,y,color] of entries) board[at(x,y)] = color; return board; };
const seeded = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

test('birth uses all eight neighbors and inherits their majority; survivors retain color', () => {
  const board = boardWith([[4,4,1],[5,4,2],[6,4,1]]);
  const next = evolve(board);
  assert.equal(next[at(5,3)], 1);
  assert.equal(next[at(5,4)], 2);
  assert.equal(next[at(5,5)], 1);
  assert.equal(next[at(4,4)], 0);
  assert.deepEqual(population(next), {blue:2,red:1});
  assert.equal(board[at(4,4)], 1, 'input is not mutated');
  assert.deepEqual(evolve(next), board, 'oscillator proves synchronous updates');
  assert.equal(evolve(boardWith([[4,4,2],[5,4,1],[6,4,2]]))[at(5,3)], 2);
});

test('isolation, overcrowding, underpopulation, and solid boundaries', () => {
  assert.deepEqual(evolve(boardWith([[1,1,1]])), emptyBoard());
  assert.equal(evolve(boardWith([[4,4,1],[3,4,1],[5,4,2],[4,3,1],[4,5,2]]))[at(4,4)], 0);
  const edges = boardWith([[11,11,1],[0,11,1],[11,0,1]]);
  assert.equal(evolve(edges)[0],0,'corners must not wrap');
  const corner = boardWith([[0,0,1],[1,0,1],[0,1,2]]);
  assert.equal(evolve(corner)[at(1,1)],1);
  assert.deepEqual(population(evolve(corner)),{blue:3,red:1});
});

test('round completion scores the final generation, not early single-color extinction', () => {
  const blue = boardWith([[1,1,1]]), red = boardWith([[1,1,2]]);
  assert.equal(outcome(blue,39),null);
  assert.equal(outcome(blue,40),'win');
  assert.equal(outcome(red,40),'loss');
  assert.equal(outcome(boardWith([[1,1,1],[2,2,2]]),40),'draw');
  assert.equal(outcome(emptyBoard(),1),'draw');
});

test('opponents are reproducible, central, distinct, viable, and bounded', () => {
  assert.deepEqual(generateOpponent(seeded(7)),generateOpponent(seeded(7)));
  for(let seed=1;seed<=30;seed++) {
    const board=generateOpponent(seeded(seed));
    assert.deepEqual(population(board),{blue:0,red:BUDGET});
    assert.ok(viableOpponent(board));
    board.forEach((c,i)=> {if(c) assert.ok(i%SIZE>=2 && i%SIZE<10 && Math.floor(i/SIZE)>=2 && Math.floor(i/SIZE)<10);});
  }
  let calls=0;
  const fallback=generateOpponent(()=>{calls++;return 0.1;});
  assert.equal(calls,200*BUDGET);
  assert.deepEqual(fallback,fallbackOpponent());
  assert.ok(viableOpponent(fallbackOpponent()));
  assert.equal(viableOpponent(boardWith([[4,4,2],[5,4,2],[4,5,2],[5,5,2]])),false);
});

test('placement budget, lifecycle, snapshots, clear, retry, and generation cap', () => {
  const red=fallbackOpponent();const game=new Duel(red);
  assert.equal(game.start(),false);
  assert.equal(game.toggle(red.indexOf(2)),false);
  assert.equal(game.toggle(-1),false);
  for(let i=0;i<12;i++)assert.equal(game.toggle(i),true);
  assert.equal(game.toggle(12),false);
  assert.equal(game.toggle(0),true);
  assert.equal(game.toggle(12),true);
  const initial=game.board.slice();
  assert.ok(game.start());assert.equal(game.toggle(0),false);
  game.phase='paused';game.tick();assert.equal(game.generation,1);
  game.retry();assert.deepEqual(game.board,initial);assert.deepEqual(red,fallbackOpponent());
  assert.equal(game.generation,0);assert.equal(game.phase,'setup');
  game.clear();assert.deepEqual(game.board,red);
  for(let i=0;i<12;i++)game.toggle(i);
  game.start();for(let i=0;i<80;i++)game.tick();
  assert.equal(game.phase,'finished');assert.ok(game.generation<=LIMIT);
  const final=game.board.slice();game.tick();assert.deepEqual(game.board,final);
});

test('valid placements can produce wins, losses, and draws', () => {
  const random=seeded(19);const found=new Set();
  for(let attempt=0;attempt<1000 && found.size<3;attempt++) {
    const game=new Duel(fallbackOpponent());
    const positions=game.board.flatMap((c,i)=>c?[]:[i]);
    for(let i=0;i<BUDGET;i++) {
      const j=i+Math.floor(random()*(positions.length-i));
      [positions[i],positions[j]]=[positions[j],positions[i]];
      game.toggle(positions[i]);
    }
    assert.ok(game.start());
    while(game.phase!=='finished')game.tick();
    found.add(game.result);
  }
  assert.deepEqual([...found].sort(),['draw','loss','win']);
});
