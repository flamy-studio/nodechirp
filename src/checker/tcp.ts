// SPDX-License-Identifier: Apache-2.0
import net from 'net';

export interface TcpCheckResult {
  ok: boolean;
  latencyMs: number | null;
  reason: 'connect' | 'timeout' | 'error';
  errorCode: string | null;
}

export function tcpCheck(host: string, port: number, timeoutMs: number): Promise<TcpCheckResult> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const startedAt = performance.now();
    let resolved = false;

    const done = (result: TcpCheckResult) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(deadline);
        socket.destroy();
        resolve(result);
      }
    };

    const deadline = setTimeout(() => done({ok:false,latencyMs:null,reason:'timeout',errorCode:null}), timeoutMs);
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      done({
        ok: true,
        latencyMs: Math.round(performance.now() - startedAt),
        reason: 'connect',
        errorCode: null,
      });
    });
    socket.on('timeout', () => {
      done({
        ok: false,
        latencyMs: null,
        reason: 'timeout',
        errorCode: null,
      });
    });
    socket.on('error', (err: { code?: string }) => {
      done({
        ok: false,
        latencyMs: null,
        reason: 'error',
        errorCode: err.code ?? null,
      });
    });

    try { socket.connect(port, host); } catch { done({ok:false,latencyMs:null,reason:'error',errorCode:null}); }
  });
}
