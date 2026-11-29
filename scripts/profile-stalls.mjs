// Real wall-clock production runs. No fake clock, detector or simulated physics.
import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
const [url,face,prefix,limit='16000']=process.argv.slice(2);
if(!prefix) throw Error('Usage: node scripts/profile-stalls.mjs URL FACE.y4m OUTPUT_PREFIX [activeMs]');
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${face}`, ...(process.env.SKI_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]});
try{
for(const mode of ['keyboard','camera']){
  const ctx=await browser.newContext({viewport:{width:1024,height:540},deviceScaleFactor:1});
  const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
  await page.addInitScript(()=>{
    Math.random=()=>.5;
    window.probe={frames:[],inference:[],updates:[],draws:[],start:0};
    const raf=requestAnimationFrame.bind(window);
    let rendered=false;
    const draw=WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements=function(...args){
      if(this.canvas.parentNode?.id==='game-host') rendered=true;
      return draw.apply(this,args);
    };
    window.requestAnimationFrame=cb=>raf(now=>{
      const start=performance.now(); rendered=false;
      try{return cb(now);}finally{if(rendered){
        const s=document.querySelector('.slope-stage')?.dataset;
        probe.frames.push([now,s?.phase,Number(s?.activeMs),Number(s?.x),Number(s?.jumps)]);
        probe.updates.push([now,performance.now()-start]);
      }}
    });
    document.addEventListener('click',e=>{
      if(e.target.closest('button')?.textContent.match(/^Start (Run|Skiing)$/)) probe.start=performance.now();
    },true);
  });
  await page.goto(url);
  await page.getByLabel('Enter your first name').fill('Profiling'); await page.getByRole('button',{name:'Play',exact:true}).click();
  const setupStart=Date.now();
  if(mode==='camera'){
    await page.getByRole('button',{name:'Enable Camera'}).click();
    await page.waitForFunction(()=>document.querySelector('#start-camera-run')?.disabled===false);
    await page.evaluate(async()=>{
      const path=performance.getEntriesByType('resource').find(e=>e.name.includes('/vision_bundle-'))?.name;
      if(!path) return; // worker-based detector is not on the main thread
      const proto=(await import(path)).FaceLandmarker.prototype, detect=proto.detectForVideo;
      proto.detectForVideo=function(...args){const t=performance.now();try{return detect.apply(this,args);}
        finally{probe.inference.push([t,performance.now()-t]);}};
    });
  }else await page.getByRole('button',{name:'Play with Keyboard'}).click();
  const setupMs=Date.now()-setupStart;
  await page.getByRole('button',{name:mode==='camera'?'Start Skiing':'Start Run',exact:true}).click();
  await page.waitForSelector('#game-host canvas');
  const surface=await page.locator('canvas').first().evaluate(c=>{
    const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {size:[c.width,c.height],zoom:visualViewport.scale,aa:gl.getContextAttributes().antialias,
      gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
  });
  await page.waitForFunction(()=>['paused','playing'].includes(document.querySelector('.slope-stage')?.dataset.phase));
  if(await page.locator('.slope-stage').getAttribute('data-phase')==='paused')
    await page.getByRole('button',{name:'Resume',exact:true}).click();
  await page.waitForSelector('[data-phase=playing]');
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
  // Brief out-and-back turn before the first tree row.
  if(mode==='keyboard'){
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(120); await page.keyboard.up('ArrowLeft');
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(120); await page.keyboard.up('ArrowRight');
  }
  await page.waitForFunction(ms=>Number(document.querySelector('.slope-stage')?.dataset.activeMs)>=ms,Number(limit),{timeout:240000});
  const {profile}=await cdp.send('Profiler.stop');
  const result=await page.evaluate(()=>{
    const f=probe.frames,active=f.filter(v=>v[1]==='playing'),begin=active[0][0],end=active.at(-1)[0];
    function stats(v){const a=v.slice().sort((a,b)=>a-b);return {count:a.length,p95:+(a[Math.ceil(a.length*.95)-1]??0).toFixed(1),max:+(a.at(-1)??0).toFixed(1)};}
    function segment(rows){
      const gaps=rows.slice(1).map((r,i)=>r[0]-rows[i][0]);
      return {...stats(gaps),fps:+(1000*gaps.length/(rows.at(-1)?.[0]-rows[0]?.[0])).toFixed(1),
        over80:gaps.filter(x=>x>80).length};
    }
    const during=a=>a.filter(([t])=>t>=begin&&t<=end).map(v=>v[1]);
    return {startToPlayingMs:Math.round(begin-probe.start),active:segment(active),
      countdown:segment(f.filter(v=>v[1]==='countdown')),turnWindow:segment(active.filter(v=>v[2]<600)),
      jumpWindow:segment(active.filter(v=>v[2]>10400&&v[2]<12200)),
      finishWindow:segment(f.filter(v=>v[2]>=58000)),jumps:active.at(-1)[4],
      mainGameCallbackMs:stats(during(probe.updates)),mainInferenceMs:stats(during(probe.inference)),
      activeRequests:performance.getEntriesByType('resource').filter(e=>e.startTime>=begin&&e.startTime<=end).map(e=>e.name)};
  });
  const gcIds=new Set(profile.nodes.filter(n=>n.callFrame.functionName.includes('garbage collector')).map(n=>n.id));
  const gcMs=Math.round(profile.samples.reduce((sum,id,i)=>sum+(gcIds.has(id)?profile.timeDeltas[i]:0),0)/1000);
  console.log(JSON.stringify({mode,setupMs,surface,...result,sampledGcMs:gcMs}));
  await writeFile(`${prefix}-${mode}.cpuprofile`,JSON.stringify(profile));
  await ctx.close();
}
}finally{await browser.close();}
