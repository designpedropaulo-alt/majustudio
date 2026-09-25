type IsoBox = { type: string; dataStart: number; end: number };

function readType(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(bytes[offset] ?? 0, bytes[offset + 1] ?? 0, bytes[offset + 2] ?? 0, bytes[offset + 3] ?? 0);
}

function readUint64(view: DataView, offset: number): number | null {
  if (offset + 8 > view.byteLength) return null;
  const value = view.getBigUint64(offset, false);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(value);
}

function findBox(bytes: Uint8Array, wanted: string, start = 0, end = bytes.byteLength): IsoBox | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset, false);
    const type = readType(bytes, offset + 4);
    let headerSize = 8;
    if (size === 1) {
      const extended = readUint64(view, offset + 8);
      if (extended == null) return null;
      size = extended;
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) return null;
    const box: IsoBox = { type, dataStart: offset + headerSize, end: offset + size };
    if (type === wanted) return box;
    if (["moov", "trak", "mdia"].includes(type)) {
      const nested = findBox(bytes, wanted, box.dataStart, box.end);
      if (nested) return nested;
    }
    offset += size;
  }
  return null;
}

export function looksLikeIsoBaseMedia(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 32));
  return bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}

export function extractIsoDurationSeconds(buffer: ArrayBuffer): number | null {
  const bytes = new Uint8Array(buffer);
  const mvhd = findBox(bytes, "mvhd");
  if (!mvhd) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = bytes[mvhd.dataStart];
  let timescale: number;
  let duration: number | null;
  if (version === 0) {
    if (mvhd.dataStart + 20 > mvhd.end) return null;
    timescale = view.getUint32(mvhd.dataStart + 12, false);
    duration = view.getUint32(mvhd.dataStart + 16, false);
  } else if (version === 1) {
    if (mvhd.dataStart + 32 > mvhd.end) return null;
    timescale = view.getUint32(mvhd.dataStart + 20, false);
    duration = readUint64(view, mvhd.dataStart + 24);
  } else {
    return null;
  }
  if (!timescale || duration == null || duration <= 0) return null;
  const seconds = duration / timescale;
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) / 1000 : null;
}
