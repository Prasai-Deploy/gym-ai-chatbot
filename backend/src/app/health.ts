import { Request, Response, Router } from 'express';
import { supabaseAdmin } from '@database/supabase';

const healthRouter = Router();

healthRouter.get('/', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

healthRouter.get('/ready', async (_req: Request, res: Response) => {
  try {
    const { error } = await supabaseAdmin.from('organizations')
      .select('id', { head: true }).limit(1).abortSignal(AbortSignal.timeout(2000));
    if (!error) {
      res.status(200).json({ status: 'READY', timestamp: new Date().toISOString() });
      return;
    }
  } catch {
    // Keep upstream errors and connection details out of this public response.
  }
  res.status(503).json({ status: 'UNAVAILABLE', timestamp: new Date().toISOString() });
});

export { healthRouter };
