import { expect,test } from '@playwright/test';
import { expectViewportFit } from '../browser/viewport.js';

test('D1 validates runs and keeps ranked personal bests across pages',async({request})=>{
  const post = (name,score,activeMs)=>request.post('/api/runs',{data:{name,score,activeMs}});
  for(const args of [['',6,6000],['Ada',999,6000],['Ada',6,-1],['Ada',5,60001],['Ada',4.5,5000]]) {
    expect((await post(...args)).status()).toBe(400);
  }
  for(const args of [['Ace',16,6000],[' ace ',6,6000],['Bee',16,6000],['Cat',6,6100],['Dog',6,6300],
    ['Egg',6,6300],['Fig',6,6050],['Cat',6,6400],[' ACE ',16,6000]]) {
    expect((await post(...args)).ok()).toBe(true);
  }
  const first=await (await request.get('/api/leaderboard')).json();
  expect(first.total).toBe(6);
  expect(first.entries.map(e=>[e.name,e.rank])).toEqual([['Ace',1],['Bee',1],['Cat',2],['Dog',3]]);
  const second=await (await request.get('/api/leaderboard?page=1')).json();
  expect(second.entries.map(e=>[e.name,e.rank])).toEqual([['Egg',3],['Fig',4]]);
  expect((await request.get('/api/leaderboard?page=-1')).status()).toBe(400);
});

test('failed score submission is retryable; D1 confirms before UI reports saved',async({page,request,browser})=>{
  for(const asset of ['face_landmarker.task','wasm/vision_wasm_internal.wasm']) {
    expect((await request.head(`/assets/vision/${asset}`)).ok()).toBe(true);
  }
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  let attempts=0;
  await page.route('**/api/runs',route=>++attempts===1 ? route.fulfill({status:503,body:''}) : route.continue());
  await page.goto('/');
  const icon=await page.locator('link[rel=icon]').evaluate(el=>el.href);
  expect(new URL(icon).origin).toBe(new URL(page.url()).origin);
  expect((await request.get(icon)).headers()['content-type']).toContain('image/svg+xml');
  await page.getByLabel('Enter your first name').fill('Worker Skier');
  await click('Play'); await click('Play with Keyboard');
  await page.evaluate(()=>{Math.random=()=>.5;});
  await page.clock.install();
  await click('Start Run');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase','countdown');
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
  await page.clock.runFor(3200);
  await page.keyboard.down('ArrowLeft'); await page.clock.runFor(384); await page.keyboard.up('ArrowLeft');
  for(let i=0;i<14 && !(await page.locator('#result-title').count());i++) await page.clock.runFor(500);
  await expect(page.locator('#result-save-status')).toHaveText('Couldn’t confirm your score.');
  expect(attempts).toBe(1);
  await click('Retry save');
  await expect(page.locator('#result-save-status')).toHaveText('Best score saved!');
  expect(attempts).toBe(2);
  await click('Continue to Leaderboard');
  await expect(page.locator('#board-source')).toContainText('Shared scores');
  await expectViewportFit(page);
  if (!(await page.locator('tbody').innerText()).includes('Worker Skier')) await click('Next');
  await expect(page.locator('tbody')).toContainText('Worker Skier');
  const spectator=await browser.newContext();
  try{
    const board=await spectator.newPage(); await board.goto(page.url());
    await board.getByRole('button',{name:'Leaderboard',exact:true}).click();
    if(!(await board.locator('tbody').innerText()).includes('Worker Skier'))
      await board.getByRole('button',{name:'Next'}).click();
    await expect(board.locator('tbody')).toContainText('Worker Skier');
  }finally{await spectator.close();}
  expect(attempts).toBe(2);
});
