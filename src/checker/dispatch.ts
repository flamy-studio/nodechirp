// SPDX-License-Identifier: Apache-2.0
import { AlertEventV1 } from '../alerts/contracts';

export type AlertDispatch = (event: AlertEventV1) => Promise<void> | void;

export async function dispatchAlertWithTimeout(
  dispatch: AlertDispatch,
  event: AlertEventV1,
  timeoutMs: number
): Promise<void> {
  const sendPromise = Promise.resolve(dispatch(event));

  if (timeoutMs <= 0) {
    await sendPromise;
    return;
  }

  const timeoutPromise = new Promise<never>((_, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Alert dispatch timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    void sendPromise.then(() => clearTimeout(timer), () => clearTimeout(timer));
  });

  await Promise.race([sendPromise, timeoutPromise]);
}
