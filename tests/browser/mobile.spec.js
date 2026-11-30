import {test,expect} from '@playwright/test';
import {mockSharedBoard} from './shared-board.js';

test.use({isMobile:true,hasTouch:true,deviceScaleFactor:2});
for(const [width,height] of [[360,640],[390,844],[844,390]]){
  test(`phone ${width}x${height}: hold, release, cancel, rotate and results`,async({page},info)=>{
    test.setTimeout(180000);
    await page.setViewportSize({width,height}); await mockSharedBoard(page);
    await page.addInitScript(()=>{
      navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError');};
      Math.random=()=>.5;
    });
    await page.goto('./'); await page.getByLabel('Enter your first name').fill('Mobile');
    const tap=name=>page.getByRole('button',{name,exact:true}).tap();
    await tap('Play'); await tap('Enable Camera');
    await expect(page.locator('#camera-status')).toContainText('touch controls');
    await tap('Play with Touch'); await page.clock.install(); await tap('Start Run');
    await expect(page.locator('canvas')).toBeVisible();
    await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
    await page.clock.runFor(3300);
    const stage=page.locator('.slope-stage'),x=async()=>Number(await stage.getAttribute('data-x'));
    const left=page.getByRole('button',{name:'Steer left'}),right=page.getByRole('button',{name:'Steer right'});
    const client=await page.context().newCDPSession(page);
    const press=async b=>{
      const box=await b.boundingBox();
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    };
    const lift=type=>client.send('Input.dispatchTouchEvent',{type,touchPoints:[]});
    async function fit(){
      const box=await page.locator('canvas').boundingBox();
      expect(box).toEqual({x:0,y:0,...page.viewportSize()});
      expect(await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight])).toEqual([box.width,box.height]);
      for(const b of [left,right,page.locator('#pause-run')])await expect(b).toBeInViewport({ratio:1});
    }
    await fit(); await press(left); await page.clock.runFor(180); await lift('touchEnd');
    const west=await x(); expect(west).toBeLessThan(-45);
    await page.clock.runFor(100); expect(await x()).toBe(west);
    await press(right); await page.clock.runFor(180); await lift('touchCancel');
    const center=await x(); expect(center).toBeGreaterThan(west+45);
    await page.clock.runFor(100); expect(await x()).toBe(center);
    await press(left); await page.setViewportSize({width:height,height:width});
    await page.clock.runFor(100); await fit(); const rotated=await x();
    await page.clock.runFor(150); expect(await x()).toBe(rotated); await lift('touchEnd');
    await tap('Pause'); await page.clock.runFor(50); await expect(stage).toHaveAttribute('data-phase','paused');
    await tap('Resume'); await page.clock.runFor(3200);
    await page.setViewportSize({width,height}); await page.clock.runFor(1000);
    await page.screenshot({path:info.outputPath('slope.png')});
    const finish=width===844;
    if(!finish){
      await press(right); await page.clock.runFor(Math.round((166-await x())/420*1000)); await lift('touchEnd');
    }
    for(let i=0;i<(finish?14:3) && !await page.locator('#result-title').count();i++) await page.clock.runFor(finish?5000:1800);
    await page.clock.runFor(900);
    await expect(page.locator('#result-title')).toHaveText(finish?'FINISHED!':'CRASHED');
    for(const item of [page.locator('.results-panel'),page.locator('#play-again')])await expect(item).toBeInViewport({ratio:1});
  });
}
