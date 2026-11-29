// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {bucketize} from './buckets';
const row = (ts:number, cpu:number|null, rx:number|null) => ({ts,server_id:1,cpu,ram:null,disk:null,net_rx_total:rx,net_tx_total:null});
test('aligns empty and populated buckets to same epoch grid, preserves zero', () => {
  assert.deepEqual(bucketize([row(75,0,null),row(85,20,null)],'cpu',60,65,185),[{ts:60,value:10},{ts:120,value:null},{ts:180,value:null}]);
});
test('network rate is bytes/sec and reset is skipped', () => {
  assert.deepEqual(bucketize([row(60,null,0),row(120,null,120),row(180,null,10)],'net_rx',60,60,180),[{ts:60,value:null},{ts:120,value:2},{ts:180,value:null}]);
});
test('rejects nonpositive bucket size',()=>assert.throws(()=>bucketize([],'cpu',0,0,60)));
