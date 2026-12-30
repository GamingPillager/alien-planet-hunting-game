import { SaveGameData } from './types';

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Compresses full SaveGameData into a portable offline code (`XS1Z-...` deflated, or `XS1R-...` raw fallback).
 * Works completely offline on PC, phones, GitHub Pages, and standalone desktop builds.
 */
export async function encodeSaveCode(rawJson: string): Promise<string> {
  const enc = new TextEncoder().encode(rawJson);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(enc);
      await writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return `XS1Z-${bytesToBase64Url(new Uint8Array(buf))}`;
    } catch {
      // fall through to raw encoding
    }
  }
  return `XS1R-${bytesToBase64Url(enc)}`;
}

/**
 * Decodes either a compressed `XS1Z-...` / `XS1R-...` save code or raw JSON save string.
 */
export async function decodeSaveCodeOrJson(input: string): Promise<SaveGameData | null> {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('XS1Z-') || trimmed.startsWith('XS1R-')) {
    const payload = trimmed.slice(5);
    try {
      const bytes = base64UrlToBytes(payload);
      let jsonStr: string;
      if (trimmed.startsWith('XS1Z-') && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        await writer.write(bytes as unknown as BufferSource);
        await writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        jsonStr = new TextDecoder().decode(buf);
      } else if (trimmed.startsWith('XS1R-')) {
        jsonStr = new TextDecoder().decode(bytes);
      } else {
        return null;
      }
      const parsed = JSON.parse(jsonStr) as SaveGameData;
      return parsed && parsed.version === 1 ? parsed : null;
    } catch {
      return null;
    }
  }

  try {
    const parsed = JSON.parse(trimmed) as SaveGameData;
    return parsed && parsed.version === 1 ? parsed : null;
  } catch {
    return null;
  }
}
