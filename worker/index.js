import { validatePlayerName } from '../src/playerName.js';
import { GAME } from '../src/game/config.js';

const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const pageSize = 4;
async function readSubmission(request) {
  // Content-Length can be absent. Bound the streamed bytes before decoding.
  const reader = request.body?.getReader();
  if (!reader) return '';
  const buffer = new Uint8Array(1024);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new TextDecoder().decode(buffer.subarray(0,length));
      if (length + value.byteLength > buffer.length) { await reader.cancel(); return null; }
      buffer.set(value,length);
      length += value.byteLength;
    }
  } finally { reader.releaseLock(); }
}
function validScore(score,ms) {
  if (!Number.isSafeInteger(ms) || ms<0 || ms>GAME.roundMs || !Number.isSafeInteger(score)) return false;
  // A rounded finishing millisecond can straddle a survival-second boundary.
  const seconds=Math.floor(ms/1000);
  const rows=Math.max(0,1+Math.floor((GAME.maxSpeed*(ms+1)/1000-GAME.firstRowDistance)/GAME.rowSpacing));
  return [seconds,...(ms>0 && ms%1000===0 ? [seconds-1]:[])].some(base=>
    score>=base && (score-base)%5===0 && score<=base+rows*(GAME.gatePoints+GAME.jumpBonus));
}
export default { async fetch(request,env) {
  const url=new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  try {
    if (url.pathname==='/api/runs' && request.method==='POST') {
      if (request.headers.get('Origin') && request.headers.get('Origin')!==url.origin) return json({error:'Wrong origin'},403);
      if (request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return json({error:'Use JSON'},415);
      if (Number(request.headers.get('Content-Length'))>1024) return json({error:'Too large'},413);
      const text=await readSubmission(request);
      if (text===null) return json({error:'Too large'},413);
      let run;
      try { run=JSON.parse(text); } catch { return json({error:'Invalid JSON'},400); }
      if (!run || typeof run.name!=='string' || Object.keys(run).some(k=>!['name','score','activeMs'].includes(k))
        || !validScore(run.score,run.activeMs)) return json({error:'Invalid run'},400);
      const {name,error}=validatePlayerName(run.name);
      if (error || !name.match(/[^\p{C}\p{Z}]/u)) return json({error:'Invalid nickname'},400);
      // SQLite BINARY order on these keys matches JS UTF-16 string ordering.
      const key=name.toLowerCase().split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
      const write=await env.DB.prepare(`INSERT INTO personal_bests VALUES (?,?,?,?,?)
        ON CONFLICT(player_key) DO UPDATE SET name=excluded.name, score=excluded.score,
        active_ms=excluded.active_ms, saved_at=excluded.saved_at WHERE excluded.score>score
        OR (excluded.score=score AND excluded.active_ms>active_ms)`)
        .bind(key,name,run.score,run.activeMs,Date.now()).run();
      return json({ok:true, improved:write.meta.changes>0});
    }
    if (url.pathname==='/api/leaderboard' && request.method==='GET') {
      const page=Number(url.searchParams.get('page') ?? 0);
      if (!Number.isSafeInteger(page) || page<0 || page>1e7) return json({error:'Invalid page'},400);
      const [count,rows]=await env.DB.batch([
        env.DB.prepare('SELECT count(*) AS total FROM personal_bests'),
        env.DB.prepare(`SELECT name,score,active_ms AS activeMs,
          dense_rank() OVER (ORDER BY score DESC,active_ms DESC) AS rank FROM personal_bests
          ORDER BY score DESC,active_ms DESC,saved_at,player_key LIMIT ? OFFSET ?`).bind(pageSize,page*pageSize),
      ]);
      return json({entries:rows.results,total:count.results[0].total});
    }
    return json({error:'Unknown endpoint or method'},404);
  } catch { return json({error:'Shared scores unavailable'},503); }
} };
