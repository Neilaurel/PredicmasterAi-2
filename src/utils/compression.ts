/**
 * Native Compression/Decompression helpers using modern web standard CompressionStream.
 * No external dependencies needed. Saves massive amount of database and localStorage space.
 */

export async function compressString(str: string): Promise<string> {
  try {
    if (typeof CompressionStream === 'undefined') {
      return str; // Fallback if not supported
    }
    const stream = new Blob([str]).stream();
    const compressedStream = stream.pipeThrough(new CompressionStream('gzip'));
    const response = new Response(compressedStream);
    const buffer = await response.arrayBuffer();
    
    // Efficiently convert ArrayBuffer to Base64
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch (error) {
    console.error('[Compression Error]', error);
    return str; // Graceful fallback
  }
}

export async function decompressString(base64: string): Promise<string> {
  try {
    // Check if the input is compressed (non-json lookalike)
    if (!base64.startsWith('H4sI')) {
      return base64; // Not compressed (gzip base64 header typically starts with H4sI)
    }
    if (typeof DecompressionStream === 'undefined') {
      return base64; // Fallback if not supported
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes]).stream();
    const decompressedStream = stream.pipeThrough(new DecompressionStream('gzip'));
    const response = new Response(decompressedStream);
    return await response.text();
  } catch (error) {
    console.error('[Decompression Error]', error);
    return base64; // Graceful fallback
  }
}
