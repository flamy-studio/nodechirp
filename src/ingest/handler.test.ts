// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import {loadConfig,reloadConfig,getConfig} from '../config/loader';
import {initDb,closeDb} from '../storage/db';
import {syncServers,getServerByName,getServerByToken} from '../storage/servers';
import {getLatestMetric} from '../storage/metrics';
import {registerIngestRoute} from './handler';
import {renderGraph} from '../graph/renderer';

test('SQLite ingest, token lifecycle, reload guard and native PNG', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nodechirp-'));
  const file=path.join(dir,'config.json');
  const a={name:'node-1',host:'192.0.2.10',port:22,enabled:true,token:'test-only-token-00000001'};
  const b={...a,name:'node-2',token:'test-only-token-00000002'};
  const input={telegram:{enabled:false,bot_token:'123456:dummy-token-for-tests',chat_id:-1000000000000,admin_user_ids:[100000001]},storage:{sqlite_path:path.join(dir,'test.db')},checker:{},metrics:{},http:{},nodes:[a,b]};
  fs.writeFileSync(file,JSON.stringify(input));
  const cfg=loadConfig(file); initDb(cfg); syncServers(cfg.nodes);
  const app=Fastify({logger:false}); registerIngestRoute(app);
  const post=(token:string,payload:object)=>app.inject({method:'POST',url:'/api/ingest',headers:{authorization:`Bearer ${token}`},payload});
  try {
    assert.equal((await app.inject('/health')).statusCode,200);
    assert.equal((await post('bad',{cpu:0})).statusCode,401);
    assert.equal((await post(a.token,{})).statusCode,400);
    assert.equal((await post(a.token,{cpu:-1})).statusCode,400);
    assert.equal((await post(a.token,{node:b.name,cpu:1})).statusCode,400);
    assert.equal((await post(a.token,{node:a.name,cpu:0,net_rx_total:0})).statusCode,200);
    assert.equal(getLatestMetric(getServerByName(a.name)!.id)?.cpu,0);
    assert.equal(getLatestMetric(getServerByName(a.name)!.id)?.net_rx_total,0);
    const png=await renderGraph('cpu',cfg); assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    syncServers([{...a,enabled:false},b]); assert.equal((await post(a.token,{cpu:1})).statusCode,401);
    syncServers([b]); assert.equal(getServerByToken(a.token),undefined);
    syncServers([{...a,token:b.token},{...b,token:a.token}]); assert.equal(getServerByToken(a.token)?.name,b.name);
    fs.writeFileSync(file,JSON.stringify({...input,http:{base_path:'/changed'}}));
    assert.throws(()=>reloadConfig(next=>syncServers(next.nodes)),/require restart/);
    assert.equal(getConfig().http.base_path,'/api');
  } finally {await app.close(); closeDb(); fs.rmSync(dir,{recursive:true,force:true});}
});
