// Run against a root production preview. Supply a centered face Y4M for Chrome's fake camera.
import {chromium} from '@playwright/test';
import {readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
const [url,face]=process.argv.slice(2);
if(!url || !face) throw Error('Usage: node scripts/profile-game.mjs <preview-url> <face.y4m>');
const files=await readdir('dist',{recursive:true});
let bytes=0;
for(const f of files){const s=await stat(join('dist',f)); if(s.isFile()) bytes+=s.size;}
console.log({buildBytes:bytes});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=${face}`]});
try {
  for(const mode of ['keyboard','camera']){
    for(let trial=0;trial<3;trial++){
      const ctx=await browser.newContext({viewport:{width:1024,height:540}});
      const p=await ctx.newPage();
      await p.addInitScript(()=>{
        Math.random=()=>.5;
        window.draws=0;
        for(const key of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']){
          const original=WebGL2RenderingContext.prototype[key];
          WebGL2RenderingContext.prototype[key]=function(...args){
            if(this.canvas.parentElement?.id==='game-host') window.draws++;
            return original.apply(this,args);
          };
        }
      });
      await p.goto(url);
      await p.getByLabel('Enter your first name').fill('Profile');
      const load=await p.evaluate(()=>({loadMs:performance.getEntriesByType('navigation')[0].loadEventEnd,
        landingBytes:[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((n,e)=>n+e.encodedBodySize,0)}));
      await p.getByRole('button',{name:'Play',exact:true}).click();
      if(mode==='camera'){
        await p.getByRole('button',{name:'Enable Camera'}).click();
        await p.getByRole('button',{name:'Start Skiing'}).click({timeout:45000});
      }else{
        await p.getByRole('button',{name:'Play with Keyboard'}).click();
        await p.getByRole('button',{name:'Start Run'}).click();
      }
      // A slow software shader compile can require explicit tracking recovery.
      await p.waitForFunction(()=>['playing','paused'].includes(document.querySelector('.slope-stage')?.dataset.phase));
      if(await p.locator('.slope-stage').getAttribute('data-phase')==='paused')
        await p.getByRole('button',{name:'Resume',exact:true}).click();
      await p.waitForSelector('[data-phase=playing]');
      const sample=await p.evaluate(async()=>{
        const times=[],start=performance.now(),firstDraws=window.draws;
        let prev=start,frames=0;
        const obs=new MutationObserver(records=>{frames+=records.filter(r=>r.attributeName==='data-camera-z').length;});
        obs.observe(document.querySelector('#game-host'),{attributes:true,attributeFilter:['data-camera-z']});
        await new Promise(done=>requestAnimationFrame(function tick(now){
          times.push(now-prev); prev=now;
          if(now-start<5000) requestAnimationFrame(tick); else done();
        }));
        obs.disconnect();times.sort((a,b)=>a-b);
        return {renderFps:+(frames*1000/(prev-start)).toFixed(1),p95RafMs:times[Math.floor(times.length*.95)],
          drawsPerFrame:+((window.draws-firstDraws)/frames).toFixed(1),phase:document.querySelector('.slope-stage').dataset.phase};
      });
      console.log({mode,trial,...load,...sample});
      await ctx.close();
    }
  }
}finally{await browser.close();}
