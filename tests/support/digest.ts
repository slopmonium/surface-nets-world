// A stable FNV-1a digest of nested plain data: objects (keys sorted), arrays, typed arrays (by their bytes),
// numbers, strings, booleans and null. Used to pin generated output without storing it.
export function digest(value: unknown): string {
  let h = 0x811c9dc5;
  const byte = (b: number) => { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; };
  const str = (s: string) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); byte(c & 255); byte(c >>> 8); } };
  const walk = (v: unknown): void => {
    if (v === null || v === undefined) { str('null;'); return; }
    if (ArrayBuffer.isView(v)) {
      str(v.constructor.name + ':');
      const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      for (let i = 0; i < b.length; i++) byte(b[i]);
      str(';');
      return;
    }
    if (Array.isArray(v)) { str('['); v.forEach(walk); str(']'); return; }
    if (typeof v === 'object') {
      str('{');
      for (const k of Object.keys(v as object).sort()) { str(k + '='); walk((v as Record<string, unknown>)[k]); }
      str('}');
      return;
    }
    str(typeof v + ':' + String(v) + ';');
  };
  walk(value);
  return h.toString(16).padStart(8, '0');
}
