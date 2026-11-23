import { PublicAppError } from '@errors/AppError';

export class WebhookReceiver {
  public async receive(): Promise<never> {
    throw new PublicAppError('WEARABLE_WEBHOOK_DISABLED', 'Wearable webhooks are unavailable.', 410);
  }
}

export const webhookReceiver = new WebhookReceiver();
