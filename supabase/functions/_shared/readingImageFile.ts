// What the server does with an uploaded lesson image before anything may name it: it walks the JPEG segments, drops everything that
// can carry capture metadata (EXIF, XMP, comments, extra thumbnails, anything after the end marker), and reads the pixel size from the
// frame header. The browser already re-encodes on the phone; this does not trust that it did. Import-free, so Node tests can run it.
export type CleanJpeg = { bytes: Uint8Array; width: number; height: number };

const startsWith = (bytes: Uint8Array, at: number, text: string) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));

// Application segments that describe the colours, never the capture: a 16-byte JFIF header without thumbnail, the ICC profile, Adobe's
// colour transform.
function keptApp(bytes: Uint8Array, marker: number, data: number, length: number): boolean {
  if (marker === 0xe0) return length === 16 && startsWith(bytes, data, "JFIF\0");
  if (marker === 0xe2) return length > 14 && startsWith(bytes, data, "ICC_PROFILE\0");
  if (marker === 0xee) return length === 14 && startsWith(bytes, data, "Adobe");
  return false;
}

/** The cleaned file and its pixel size, or null when the bytes are not a complete JPEG with one frame. */
export function cleanJpeg(source: Uint8Array): CleanJpeg | null {
  if (source.length < 4 || source[0] !== 0xff || source[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [source.subarray(0, 2)];
  let at = 2, width = 0, height = 0, frames = 0, scans = 0;
  while (at < source.length) {
    if (source[at] !== 0xff) return null;
    while (source[at + 1] === 0xff) at++; // fill bytes before a marker
    const marker = source[at + 1];
    if (marker === undefined || marker === 0x00 || marker === 0xd8) return null;
    if (marker === 0xd9) {
      if (frames !== 1 || !scans) return null;
      parts.push(new Uint8Array([0xff, 0xd9]));
      const bytes = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
      let offset = 0;
      for (const p of parts) { bytes.set(p, offset); offset += p.length; }
      return { bytes, width, height };
    }
    const length = (source[at + 2] << 8) | source[at + 3];
    let next = at + 2 + length;
    if (!(length >= 2) || next > source.length) return null;
    const data = at + 4;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 8) return null;
      frames++;
      height = (source[data + 1] << 8) | source[data + 2];
      width = (source[data + 3] << 8) | source[data + 4];
      if (!width || !height) return null;
    }
    if (marker === 0xda) {
      // The compressed data after a scan header runs to the next marker that is not a stuffed byte or a restart marker.
      scans++;
      while (next + 1 < source.length && !(source[next] === 0xff && source[next + 1] !== 0x00 && !(source[next + 1] >= 0xd0 && source[next + 1] <= 0xd7) && source[next + 1] !== 0xff)) next++;
      if (next + 1 >= source.length) return null;
    }
    const app = marker >= 0xe0 && marker <= 0xef;
    if (marker !== 0xfe && (!app || keptApp(source, marker, data, length))) parts.push(source.subarray(at, next));
    at = next;
  }
  return null;
}
