/** Creates the persistent secondary-model client backed by the MoveNet Web Worker (experimental). */
import { secondary } from "@kynex/motion-experimental";

export function createSecondaryClient(opts: secondary.ClientOptions = {}): secondary.SecondaryClient {
  return new secondary.SecondaryClient(() => {
    const w = new Worker(new URL("./movenet.worker.ts", import.meta.url), { type: "module" });
    return {
      post: (m, transfer) => w.postMessage(m, (transfer ?? []) as Transferable[]),
      onMessage: (cb) => { w.onmessage = (e: MessageEvent<secondary.FromSecondary>) => cb(e.data); },
      onFailure: (cb) => { w.onerror = (e) => { e.preventDefault(); cb(e.message || "secondary worker failed"); }; },
      terminate: () => w.terminate(),
    };
  }, { base: "", ...opts });
}
