import type { WasmPlanner } from './Planner';

// The standalone build gives both the page and each module worker a
// set of embedded data URLs. A normal hosted build uses HTTP.
declare const ZSPIN_FILES: Readonly<Record<string, string>> | undefined;

export function resource(name: string): string {
  if (typeof ZSPIN_FILES !== 'undefined') {
    if (!Object.hasOwn(ZSPIN_FILES, name)) throw Error('Missing packaged file ' + name);
    return ZSPIN_FILES[name];
  }
  return new URL(name, typeof document === 'undefined' ? self.location.href : document.baseURI)
    .href;
}

export async function loadEngine(): Promise<WasmPlanner> {
  // Fetch both files on first use. The binding can still stream the response.
  const [wasm, binary] = await Promise.all([
    import(resource('wasm/z_spin_engine.js')),
    fetch(resource('wasm/z_spin_engine_bg.wasm')),
  ]);
  await wasm.default({ module_or_path: binary });
  return wasm;
}
