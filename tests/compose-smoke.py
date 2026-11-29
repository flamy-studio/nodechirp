"""Offline Telegram-disabled integration check; fixture contains no real credentials."""
import argparse, json, os, pathlib, tempfile, urllib.request, urllib.error, subprocess, time
TOKEN = 'test-only-token-00000001'
AGENT_TOKEN = 'test-only-agent-00000002'
AGENT_NODE = 'agent-e2e'
CONFIG = pathlib.Path('config.yml')
PORT = int(os.environ.get('HTTP_PORT', '18080'))
BASE = f'http://127.0.0.1:{PORT}'
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--fixture', action='store_true')
    mode.add_argument('--agent', type=pathlib.Path)
    args = parser.parse_args()
    if args.fixture:
        config = {'telegram': {'enabled': False, 'bot_token':'123456:dummy-token-for-tests','chat_id':-1000000000000,'admin_user_ids':[100000001]}, 'storage':{'sqlite_path':'/app/data/monitor.db'}, 'checker':{'interval_sec':1,'timeout_sec':1,'up_after':1}, 'metrics':{}, 'http':{}, 'nodes':[{'name':'node-1','host':'127.0.0.1','port':3000,'enabled':True,'token':TOKEN}]}
        config['nodes'].append({'name': AGENT_NODE, 'host': '127.0.0.1', 'port': 3000, 'enabled': True, 'token': AGENT_TOKEN})
        with CONFIG.open('x') as f: json.dump(config,f)
        CONFIG.chmod(0o644)
        raise SystemExit(0)
    if args.agent:
        def db_check(script):
            subprocess.run(['docker', 'compose', 'exec', '-T', 'core', 'node', '-e', script], check=True)
        # Dedicated node: synthetic HTTP tests cannot satisfy this assertion.
        db_check("""const d=new (require('better-sqlite3'))('/app/data/monitor.db',{readonly:true});const s=d.prepare('SELECT id,last_seen FROM servers WHERE name=?').get('agent-e2e');if(!s||s.last_seen!==null||d.prepare('SELECT count(*) AS n FROM metrics WHERE server_id=?').get(s.id).n!==0)throw Error('agent fixture not empty');d.close();""")
        with tempfile.TemporaryDirectory() as tmp:
            conf = pathlib.Path(tmp) / 'agent.json'
            conf.write_text(json.dumps({'node_name': AGENT_NODE, 'server_url': BASE + '/api/ingest', 'token': AGENT_TOKEN, 'interval_sec': 60, 'timeout_sec': 10, 'retry_max_attempts': 1, 'collect_cpu': True, 'collect_memory': True, 'collect_disk': True, 'collect_network': True, 'disk_mount_points': ['/'], 'network_interfaces': ['lo']}))
            conf.chmod(0o600)
            subprocess.run([str(args.agent.resolve()), '-config', str(conf), '-once'], check=True, timeout=30)
        db_check("""const d=new (require('better-sqlite3'))('/app/data/monitor.db',{readonly:true});const s=d.prepare('SELECT id,last_seen FROM servers WHERE name=?').get('agent-e2e');const rows=d.prepare('SELECT * FROM metrics WHERE server_id=?').all(s.id);if(rows.length!==1)throw Error('expected exactly one agent sample');const r=rows[0];if(!Number.isInteger(s.last_seen)||s.last_seen!==r.ts||Math.abs(Date.now()/1000-r.ts)>60)throw Error('agent timestamp mismatch');for(const k of ['cpu','ram','disk'])if(!Number.isFinite(r[k])||r[k]<0||r[k]>100)throw Error('invalid '+k);for(const k of ['net_rx_total','net_tx_total'])if(!Number.isSafeInteger(r[k])||r[k]<0)throw Error('invalid '+k);d.close();""")
        print('Agent to Core E2E PASS: Linux binary, CPU/RAM/disk/network, authenticated HTTP, SQLite, last_seen')
        raise SystemExit(0)
    def req(route, payload=None, token=None):
        headers={'Content-Type':'application/json'}
        if token: headers['Authorization']='Bearer '+token
        r=urllib.request.Request(BASE+route, data=json.dumps(payload).encode() if payload is not None else None,headers=headers)
        try:
            with urllib.request.urlopen(r,timeout=10) as res: return res.status,json.load(res)
        except urllib.error.HTTPError as e: return e.code,None
    assert req('/health')[0] == 200
    assert req('/api/health')[1]['telegram']=='disabled'
    assert req('/api/ingest',{'cpu':0},'wrong')[0]==401
    assert req('/api/ingest',{'cpu':101},TOKEN)[0]==400
    assert req('/api/ingest',{'node':'node-1','cpu':0,'net_rx_total':0},TOKEN)[0]==200
    script="""const db=new (require('better-sqlite3'))('/app/data/monitor.db',{readonly:true});const row=db.prepare('SELECT cpu, net_rx_total FROM metrics ORDER BY ts DESC LIMIT 1').get();if(!row||row.cpu!==0||row.net_rx_total!==0)process.exit(1);db.close();"""
    subprocess.run(['docker','compose','exec','-T','core','node','-e',script],check=True)
    # Execute renderer in final container against persistent DB (separate process).
    graph="""const {loadConfig}=require('./dist/config/loader');const {initDb,closeDb}=require('./dist/storage/db');const {renderGraph}=require('./dist/graph/renderer');const c=loadConfig('/app/config.yml');initDb(c);renderGraph('cpu',c).then(b=>{if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('not PNG');closeDb();}).catch(e=>{console.error(e);process.exit(1);});"""
    subprocess.run(['docker','compose','exec','-T','core','node','-e',graph],check=True)
    # Core observes a real TCP listener in its namespace.
    time.sleep(2)
    subprocess.run(['docker','compose','exec','-T','core','node','-e',"const d=new (require('better-sqlite3'))('/app/data/monitor.db',{readonly:true});if(d.prepare('SELECT fsm_state FROM servers WHERE name=?').get('node-1').fsm_state!=='UP')process.exit(1);d.close()"],check=True)
    print('Compose smoke PASS: HTTP, ingest, zero metrics, SQLite, PNG, TCP')
