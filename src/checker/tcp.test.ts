// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {tcpCheck} from './tcp';
test('connects to loopback listener then reports refusal after closure', async () => {
  const server=net.createServer(socket=>socket.end());
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=(server.address() as net.AddressInfo).port;
  try {assert.equal((await tcpCheck('127.0.0.1',port,1000)).ok,true);}
  finally {await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
  assert.equal((await tcpCheck('127.0.0.1',port,1000)).ok,false);
});
