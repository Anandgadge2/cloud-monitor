import { createConnection } from 'node:net';
import { Rule } from './workflow';

// Local clamd INSTREAM only. Never forward government documents to an external scanning service.
export async function scanDocument(content: Buffer) {
  const port = Number(process.env.PORTAL_CLAMD_PORT);
  const unavailable = () =>
    new Rule('Document scanner unavailable. Try again later.', 503);
  if (
    !process.env.PORTAL_CLAMD_PORT &&
    process.env.PORTAL_REQUIRE_SCAN !== 'true'
  )
    return 'disabled';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw unavailable();
  await new Promise<void>((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const deadline = setTimeout(() => finish(unavailable()), 10000);
    function finish(error?: Rule) {
      clearTimeout(deadline);
      socket.destroy();
      if (error) reject(error);
      else resolve();
    }
    let response = '';
    socket.on('error', () => finish(unavailable()));
    socket.on('close', () => {
      clearTimeout(deadline);
      reject(unavailable());
    });
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      for (let offset = 0; offset < content.length; offset += 65536) {
        const chunk = content.subarray(offset, offset + 65536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
    socket.on('data', (chunk) => {
      response += chunk.toString();
      if (response.length > 2048) return finish(unavailable());
      if (!response.includes('\0')) return;
      if (response === 'stream: OK\0') return finish();
      if (response.endsWith(' FOUND\0'))
        return finish(new Rule('Document blocked by malware scan.', 422));
      finish(unavailable());
    });
  });
  return 'clean';
}
