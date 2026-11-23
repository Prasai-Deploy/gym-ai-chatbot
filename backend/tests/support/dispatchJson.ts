import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { Express } from 'express';
import { vi } from 'vitest';

/** Exercise the Express middleware and routes without opening a network socket. */
export function dispatchJson(app: Express, method: string, url: string, authorization?: string, payload?: object) {
  return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    const socket = new Socket();
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = authorization ? { authorization } : {};
    if (payload) {
      const body = JSON.stringify(payload);
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(Buffer.byteLength(body));
      req.push(body);
      req.push(null);
    }
    const res = new ServerResponse(req);
    vi.spyOn(res, 'end').mockImplementation((chunk?: string | Buffer) => {
      socket.destroy();
      try {
        resolve({ status: res.statusCode, body: chunk ? JSON.parse(chunk.toString()) : undefined });
      } catch (error) {
        reject(error);
      }
      return res;
    });
    app(req, res, reject);
  });
}
