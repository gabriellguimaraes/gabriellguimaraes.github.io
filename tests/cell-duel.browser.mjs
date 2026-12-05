import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { evolve, outcome, population } from '../src/lib/cell-duel/game.ts';
import config from '../astro.config.mjs';
import test from 'node:test';

const base = `${(config.base ?? '/').replace(/\/+$/, '')}/`;
const dist = path.resolve(process.env.CELL_DUEL_DIST || 'dist');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml' };
const snapshot = page => page.locator('.duel-cell').evaluateAll(cells => cells.map(c => ['empty','blue','red'].indexOf(c.dataset.owner)));

test('Cell Duel browser behavior, accessibility, and responsive layouts', async t => {
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const relative=url.pathname.startsWith(base)?url.pathname.slice(base.length):'__missing__';
    let file=path.resolve(dist,relative);
    if(url.pathname.endsWith('/'))file=path.join(file,'index.html');
    try {
      if(!file.startsWith(dist+path.sep))throw new Error('outside build');
      const content=await readFile(file);res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(content);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch();
  t.after(async()=>{await browser.close();await new Promise(resolve=>server.close(resolve));});
  const context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{let seed=19;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);});
  const origin=`http://127.0.0.1:${server.address().port}`;
  await page.goto(origin+base);
  await page.getByRole('link',{name:'Cell Duel',exact:false}).click();
  assert.equal(new URL(page.url()).pathname,base+'projects/cell-duel/');
  await page.waitForSelector('[data-duel]:not([hidden])');
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  const initialRed=await snapshot(page);

  await t.test('pointer and keyboard placement, budget, and clear',async()=>{
    assert.equal(await page.locator('[data-start]').isDisabled(),true);
    assert.equal(await page.locator('.duel-cell[tabindex="0"]').count(),1);
    await page.locator('.duel-cell').first().focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    assert.equal(await page.locator('[data-remaining]').textContent(),'10');
    await page.keyboard.press('Space');
    assert.equal(await page.locator('[data-remaining]').textContent(),'11');
    await page.locator('[data-clear]').click();
    assert.deepEqual(await snapshot(page),initialRed);
    await page.locator('.duel-cell[data-owner="red"]').first().click({force:true});
    assert.deepEqual(await snapshot(page),initialRed);
    for(let i=0;i<12;i++)await page.locator('.duel-cell').nth(i).click();
    await page.locator('.duel-cell').nth(12).click({force:true});
    assert.equal(await page.locator('[data-remaining]').textContent(),'0');
    assert.equal(await page.locator('[data-start]').isDisabled(),false);
  });

  await t.test('start, locking, pause, single step, speed, retry, and hidden-tab pause',async()=>{
    const initial=await snapshot(page);
    await page.locator('[data-start]').click();
    await page.locator('.duel-cell').first().click({force:true});
    assert.deepEqual(await snapshot(page),initial);
    await page.clock.runFor(500);
    assert.equal(await page.locator('[data-generation]').textContent(),'1 / 40');
    assert.deepEqual(await snapshot(page),evolve(initial));
    await page.locator('[data-pause]').click();
    await page.clock.runFor(2000);
    assert.equal(await page.locator('[data-generation]').textContent(),'1 / 40');
    await page.locator('[data-step]').click();
    assert.equal(await page.locator('[data-generation]').textContent(),'2 / 40');
    await page.locator('[data-speed]').selectOption('4');
    await page.locator('[data-pause]').click();
    await page.clock.runFor(125);
    assert.equal(await page.locator('[data-generation]').textContent(),'3 / 40');
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
    await page.clock.runFor(1000);
    assert.equal(await page.locator('[data-duel]').getAttribute('data-phase'),'paused');
    assert.equal(await page.locator('[data-generation]').textContent(),'3 / 40');
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal(await page.locator('[data-duel]').getAttribute('data-phase'),'paused');
    await page.locator('[data-retry]').click();
    assert.deepEqual(await snapshot(page),initial);
    assert.equal(await page.locator('[data-generation]').textContent(),'0 / 40');
    let expected=initial, generation=0;
    do {expected=evolve(expected);generation++;}while(!outcome(expected,generation));
    await page.locator('[data-start]').click();
    await page.clock.runFor(6000);
    assert.equal(await page.locator('[data-duel]').getAttribute('data-phase'),'finished');
    assert.deepEqual(await snapshot(page),expected);
    assert.equal(await page.locator('[data-generation]').textContent(),`${generation} / 40`);
    assert.match(await page.locator('[data-result]').textContent(),new RegExp(`Blue: ${population(expected).blue}. Red: ${population(expected).red}.`));
    await page.locator('[data-new]').click();
    assert.equal(await page.locator('[data-remaining]').textContent(),'12');
    assert.notDeepEqual(await snapshot(page),initialRed);
  });

  await t.test('desktop/mobile layout, accessibility, and no-JavaScript fallback',async()=>{
    await page.clock.resume();
    await mkdir('.cache/cell-duel-browser',{recursive:true});
    for(const width of [1440,390,320]) {
      await page.setViewportSize({width,height:950});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const violations=(await new AxeBuilder({page}).analyze()).violations;
      assert.deepEqual(violations.map(v=>`${v.id}: ${v.description}`),[]);
      await page.screenshot({path:`.cache/cell-duel-browser/${width}.png`,fullPage:true});
    }
    const noJS=await browser.newContext({javaScriptEnabled:false});
    const fallback=await noJS.newPage();await fallback.goto(origin+base+'projects/cell-duel/');
    assert.equal(await fallback.locator('noscript .empty-state').isVisible(),true);
    await noJS.close();
    assert.deepEqual(errors,[]);
  });
});
