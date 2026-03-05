import twilio from "twilio";
import { config } from "../config/environment";
import { logger } from "../utils/logger";
import { ConversationWebhook } from "../models/twilioTypes";
import { ConversationAttributes } from "../models/conversationTypes";

export class TwilioService {
  private client: twilio.Twilio;

  constructor() {
    // Initialize Twilio client using API Key authentication
    this.client = twilio(config.TWILIO_API_KEY, config.TWILIO_API_SECRET, {
      accountSid: config.TWILIO_ACCOUNT_SID,
    });

    // Override Twilio API base URL if specified (for testing with stubs)
    if (config.TWILIO_API_BASE_URL) {
      try {
        // The Twilio SDK structure for Conversations API:
        // client.conversations.v1._domain (Twilio.Api.V2010)
        // We need to override the baseUrl at the domain level
        // @ts-ignore - Accessing internal Twilio SDK properties for testing
        if (this.client.conversations && this.client.conversations.v1) {
          // @ts-ignore
          const domain = this.client.conversations.v1._domain;
          if (domain) {
            // Store original baseUrl
            // @ts-ignore
            const originalUrl = domain.baseUrl || domain._baseUrl;

            // Override the baseUrl getter/setter
            Object.defineProperty(domain, 'baseUrl', {
              get: () => config.TWILIO_API_BASE_URL,
              set: () => {},  // Prevent accidental override
              configurable: true
            });

            logger.info({
              msg: "Twilio API base URL overridden for testing",
              originalUrl,
              newUrl: config.TWILIO_API_BASE_URL
            });
          } else {
            logger.warn({ msg: "Could not find domain object in Twilio client" });
          }
        } else {
          logger.warn({ msg: "Could not find conversations.v1 in Twilio client" });
        }
      } catch (error) {
        logger.warn({
          msg: "Could not override Twilio API base URL",
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }

  async getDialogflowSessionId(conversationSid: string): Promise<string> {
    try {
      const conversation = await this.client.conversations.v1.conversations(conversationSid).fetch();

      const attributes = JSON.parse(conversation.attributes || "{}");

      // Return existing session ID if available
      if (attributes.dialogflowSessionId) {
        return attributes.dialogflowSessionId;
      }

      // If not, create and store a new session ID
      const dialogflowSessionId = this.generateDialogflowSessionId();
      await this.updateConversationAttributes(conversationSid, { ...attributes, dialogflowSessionId });

      return dialogflowSessionId;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error getting DialogFlow session ID`,
        conversationSid,
        error: errorMessage,
      });
      throw error;
    }
  }

  async updateConversationMetadata(conversationSid: string, metadata: Record<string, any>): Promise<void> {
    try {
      // Get current attributes
      const conversation = await this.client.conversations.v1.conversations(conversationSid).fetch();

      const attributes = JSON.parse(conversation.attributes || "{}");

      // Update metadata in attributes
      const updatedAttributes = {
        ...attributes,
        metadata: { ...attributes.metadata, ...metadata },
      };

      // Save updated attributes
      await this.updateConversationAttributes(conversationSid, updatedAttributes);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error updating conversation metadata`,
        conversationSid,
        error: errorMessage,
      });
      // Non-critical error, don't throw
    }
  }

  async getConversationMetadata(conversationSid: string, key?: string): Promise<Record<string, any> | any> {
    try {
      const conversation = await this.client.conversations.v1.conversations(conversationSid).fetch();

      const attributes = JSON.parse(conversation.attributes || "{}");
      const metadata = attributes.metadata || {};

      return key ? metadata[key] : metadata;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error getting conversation metadata`,
        conversationSid,
        error: errorMessage,
      });
      return key ? undefined : {};
    }
  }

  async updateConversationAttributes(conversationSid: string, attributes: Record<string, any>): Promise<void> {
    await this.client.conversations.v1
      .conversations(conversationSid)
      .update({ attributes: JSON.stringify(attributes) });
  }

  generateDialogflowSessionId(): string {
    // Generate a deterministic session ID for Dialogflow
    return `twilio-dfcx-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
  }

  async addConversationParticipant(
    conversationSid: string,
    identity: string,
    attributes: Record<string, any> = {},
  ): Promise<void> {
    try {
      await this.client.conversations.v1.conversations(conversationSid).participants.create({
        identity: identity,
        attributes: JSON.stringify(attributes),
      });

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Added participant [${identity}] to conversation`,
        conversationSid,
        identity,
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error adding participant [${identity}] to conversation`,
        conversationSid,
        identity,
        error: errorMessage,
      });
      throw new Error("Failed to add participant [${identity}] to conversation: " + errorMessage);
    }
  }

  async addConversationWebhook(
    conversationSid: string,
    webhookUrl: string,
    filters: string[] = ["onMessageAdded"],
  ): Promise<string> {
    try {
      const webhook = await this.client.conversations.v1.conversations(conversationSid).webhooks.create({
        target: "webhook",
        "configuration.method": "POST",
        "configuration.url": webhookUrl,
        "configuration.filters": filters,
      });

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Added webhook to conversation`,
        conversationSid,
        webhookSid: webhook.sid,
      });

      return webhook.sid;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error adding webhook to conversation`,
        conversationSid,
        webhookUrl,
        error: errorMessage,
      });
      throw new Error("Failed to add webhook to conversation: " + errorMessage);
    }
  }

  async removeConversationWebhook(conversationSid: string, webhookSid: string): Promise<void> {
    try {
      await this.client.conversations.v1.conversations(conversationSid).webhooks(webhookSid).remove();

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Removed webhook from conversation`,
        conversationSid,
        webhookSid,
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error removing webhook from conversation`,
        conversationSid,
        webhookSid,
        error: errorMessage,
      });
      throw new Error("Failed to remove webhook from conversation: " + errorMessage);
    }
  }

  async getConversationWebhooks(conversationSid: string): Promise<ConversationWebhook[]> {
    try {
      const webhooks = await this.client.conversations.v1.conversations(conversationSid).webhooks.list();

      return webhooks;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error getting conversation webhooks`,
        conversationSid,
        error: errorMessage,
      });
      return [];
    }
  }

  async sendMessage(
    conversationSid: string,
    message: string,
    enableWebhook: boolean = false
  ): Promise<void> {
    try {
      const messageParams: any = {
        body: message,
        author: "system"
      };

      // Set xTwilioWebhookEnabled to trigger webhook for this message
      if (enableWebhook) {
        messageParams.xTwilioWebhookEnabled = 'true';
      }

      await this.client.conversations.v1
        .conversations(conversationSid)
        .messages.create(messageParams);

      logger.debug({
        msg: `[ConversationSid: ${conversationSid}] Sent message to conversation`,
        conversationSid,
        messagePreview: message.substring(0, 50),
        webhookEnabled: enableWebhook
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error sending message`,
        conversationSid,
        error: errorMessage,
      });
      throw new Error("Failed to send message");
    }
  }

  async addStudioWebhook(conversationSid: string): Promise<string> {
    try {
      const webhook = await this.client.conversations.v1.conversations(conversationSid).webhooks.create({
        target: "studio",
        "configuration.flowSid": config.STUDIO_FLOW_SID,
        "configuration.filters": ["onMessageAdded"],
      });

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Added Studio webhook to conversation`,
        conversationSid,
        webhookSid: webhook.sid,
        flowSid: config.STUDIO_FLOW_SID,
      });

      return webhook.sid;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error adding Studio webhook`,
        conversationSid,
        error: errorMessage,
      });
      throw new Error("Failed to add Studio webhook: " + errorMessage);
    }
  }

  async getConversationAttributes(conversationSid: string): Promise<ConversationAttributes> {
    try {
      const conversation = await this.client.conversations.v1.conversations(conversationSid).fetch();
      return JSON.parse(conversation.attributes || "{}");
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error getting conversation attributes`,
        conversationSid,
        error: errorMessage,
      });
      throw error;
    }
  }
}
