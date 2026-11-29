// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {ConfigSchema} from './schema';
const base = () => ({telegram:{bot_token:'123456:dummy-token-for-tests',chat_id:-1000000000000,admin_user_ids:[100000001]},storage:{sqlite_path:':memory:'},checker:{},metrics:{},http:{},nodes:[{name:'node-1',host:'192.0.2.10',port:22,enabled:true,token:'test-only-token-00000001'}]});
test('accepts defaults and rejects zero interval, invalid port and duplicate tokens', () => {
  assert.equal(ConfigSchema.parse(base()).checker.interval_sec,30);
  assert.equal(ConfigSchema.safeParse({...base(),metrics:{graph_bucket_sec:0}}).success,false);
  assert.equal(ConfigSchema.safeParse({...base(),checker:{interval_sec:0}}).success,false);
  assert.equal(ConfigSchema.safeParse({...base(),nodes:[{...base().nodes[0],port:65536}]}).success,false);
  assert.equal(ConfigSchema.safeParse({...base(),nodes:[base().nodes[0],{...base().nodes[0],name:'node-2'}]}).success,false);
});

test('preserves nested defaults and rejects unsafe integer identifiers', () => {
  const cfg = ConfigSchema.parse(base());
  assert.equal(cfg.telegram.rate_limit.global_per_sec, 10);
  assert.equal(cfg.telegram.rate_limit.retry_base_ms, 500);
  assert.equal(cfg.checker.degraded.enabled, true);
  assert.equal(cfg.checker.degraded.agent_stale_sec, 180);
  assert.equal(cfg.startup.precheck.enabled, true);
  assert.equal(cfg.startup.precheck.fail_on_telegram_unreachable, false);
  const partial = ConfigSchema.parse({...base(), checker: {degraded: {enabled: false}}});
  assert.equal(partial.checker.degraded.enabled, false);
  assert.equal(partial.checker.degraded.agent_stale_sec, 180);
  assert.equal(ConfigSchema.safeParse({...base(), telegram: {...base().telegram, chat_id: Number.MAX_SAFE_INTEGER + 1}}).success, false);
});
