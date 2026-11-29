import { unstable_dev } from 'wrangler';

export default async function startLocal() {
  const server = await unstable_dev('worker/index.js',{
    config:'wrangler.jsonc',local:true,ip:'127.0.0.1',port:8789,
    persistTo:process.env.SKI_D1_STATE,experimental:{watch:false},
  });
  return () => server.stop();
}
