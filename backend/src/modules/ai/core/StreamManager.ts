import { Response } from 'express';
import { toPublicError } from '@errors/publicError';
import { logger } from '@logger/index';

export class StreamManager {
  public initSSE(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
  }

  public sendToken(res: Response, token: string): void {
    this.sendEvent(res, 'token', { token });
  }

  public sendToolCall(res: Response, tool: string): void {
    this.sendEvent(res, 'tool_call', { tool });
  }

  public sendToolResult(res: Response, tool: string, success: boolean): void {
    this.sendEvent(res, 'tool_result', { tool, success });
  }

  public sendDone(res: Response, data: { message: string; conversationId: string; usage?: any }): void {
    if (res.writableEnded || res.closed) return;
    this.sendEvent(res, 'done', data);
    try {
      res.end();
    } catch {
      // Ignore if already ended
    }
  }

  public sendError(res: Response, error: unknown, category?: string): void {
    if (res.writableEnded || res.closed) return;
    const { message, code, status, retryable } = toPublicError(error);
    if (status >= 500) {
      logger.error({ status, code, category, correlationId: res.getHeader('x-correlation-id') }, 'AI response failed');
    }
    this.sendEvent(res, 'error', { message, category: category ?? code, code, status, retryable });
    try {
      res.end();
    } catch {
      // Ignore if already ended
    }
  }

  private sendEvent(res: Response, eventName: string, data: any): void {
    if (res.writableEnded || res.closed) return;
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Ignore stream write errors if client disconnected
    }
  }
}

export const streamManager = new StreamManager();
