import { Request, Response, NextFunction } from 'express';
import { AgentRunner } from '../agents/AgentRunner';
import { ConversationManager } from '../core/ConversationManager';
import { StreamManager } from '../core/StreamManager';
import { getRole } from '@middleware/rbac.middleware';
import { ValidationError, ForbiddenError, AuthError } from '@errors/AppError';

export class AIController {
  private streamManager = new StreamManager();

  constructor(
    private readonly agentRunner: AgentRunner,
    private readonly convManager: ConversationManager
  ) {}

  public chat = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { message, prompt, conversationId, stream } = req.body;
      const userPrompt = message || prompt;
      const userId = (req as any).user.id;
      const userRole = getRole(req);
      const orgId = req.organizationContext?.organizationId || '';
      const acceptsEventStream = req.headers.accept?.includes('text/event-stream') || stream === true;

      if (!userPrompt || typeof userPrompt !== 'string' || userPrompt.trim() === '') {
        throw new ValidationError('Message or prompt string is required', {});
      }

      // Ensure conversation exists or create one
      let activeConvId = conversationId;
      if (!activeConvId) {
        const createRes = await this.convManager.createConversation(userId, userPrompt.substring(0, 30));
        if (createRes.isFailure()) throw createRes.error;
        activeConvId = createRes.value.id;
      }

      // Fetch message history for context
      const historyRes = await this.convManager.getHistory(activeConvId, { userId, organizationId: orgId }, { recentContext: true });
      if (historyRes.isFailure()) throw historyRes.error;

      // Append user message
      const userWrite = await this.convManager.appendMessage(activeConvId, 'user', userPrompt);
      if (userWrite.isFailure()) throw userWrite.error;

      if (acceptsEventStream) this.streamManager.initSSE(res);
      const response = await this.agentRunner.run(
        userPrompt,
        { userId, organizationId: orgId, conversationId: activeConvId, userRole },
        historyRes.value,
        acceptsEventStream ? res : undefined,
        acceptsEventStream,
        acceptsEventStream,
      );

      const assistantWrite = await this.convManager.appendMessage(activeConvId, 'assistant', response.message.content);
      if (assistantWrite.isFailure()) throw assistantWrite.error;

      if (acceptsEventStream) {
        this.streamManager.sendToken(res, response.message.content);
        this.streamManager.sendDone(res, {
          message: response.message.content, conversationId: activeConvId,
          usage: { promptTokens: response.promptTokens, completionTokens: response.completionTokens, totalTokens: response.totalTokens },
        });
        return;
      }

      return res.status(200).json({
        success: true,
        data: {
          conversationId: activeConvId,
          agentId: response.agentId,
          message: response.message.content,
          toolsCalled: response.toolsCalled,
          promptTokens: response.promptTokens,
          completionTokens: response.completionTokens,
          totalTokens: response.totalTokens,
          durationMs: response.durationMs,
          model: response.model,
          provider: response.provider,
        },
      });
    } catch (err) {
      if (res.headersSent) {
        this.streamManager.sendError(res, err);
        return;
      }
      next(err);
    }
  };

  public listConversations = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.convManager.listConversations(userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public getHistory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user?.id;
      const orgId = req.organizationContext?.organizationId;
      const result = await this.convManager.getHistory(req.params.id, { userId, organizationId: orgId });
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public renameConversation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const { title } = req.body;
      if (!title) throw new ValidationError('Title is required', {});

      const result = await this.convManager.renameConversation(req.params.id, title, userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, data: result.value });
    } catch (err) {
      next(err);
    }
  };

  public deleteConversation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.convManager.deleteConversation(req.params.id, userId);
      if (result.isFailure()) throw result.error;
      return res.status(200).json({ success: true, message: 'Conversation deleted successfully' });
    } catch (err) {
      next(err);
    }
  };

  /**
   * Retrieves consumer AI usage analytics for the authenticated user.
   * Exclusively queries records where user_id matches verified context and organization_id IS NULL.
   * Parameter overrides via query or body are strictly ignored.
   */
  public getUserAnalytics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        throw new AuthError('Authentication required');
      }

      let limit = 50;
      if (req.query.limit) {
        const parsedLimit = parseInt(req.query.limit as string, 10);
        if (!isNaN(parsedLimit) && parsedLimit > 0) {
          limit = Math.min(parsedLimit, 100);
        }
      }

      const result = await this.agentRunner.getUserAnalyticsSummary(userId, limit);
      if (result.isFailure()) {
        throw result.error;
      }

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };
}
