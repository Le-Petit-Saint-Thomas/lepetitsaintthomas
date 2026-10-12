const signature = [0x25, 0x50, 0x44, 0x46, 0x2d];

/** Candidate check only; the bounded worker still parses every original page. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const last = Math.min(bytes.byteLength, 1024) - signature.length;
  for (let offset = 0; offset <= last; offset++) {
    if (!signature.every((value, index) => bytes[offset + index] === value)) continue;
    if (offset === 0) return true;
    try {
      const preamble = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset));
      // A textual producer notice may precede a PDF. Binary envelopes such as
      // ZIPs must never turn an embedded member into the complete original.
      return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(preamble);
    } catch {
      return false;
    }
  }
  return false;
}
