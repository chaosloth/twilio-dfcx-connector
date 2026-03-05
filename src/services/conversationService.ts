import { DialogflowService } from './dialogflowService';
import { TwilioService } from './twilioService';
import { logger } from '../utils/logger';
import { config } from '../config/environment';
import { DialogflowResponse } from '../models/dialogflowTypes';
import { HandoverData } from '../models/conversationTypes';

export class ConversationService {
  constructor(
    private dialogflowService: DialogflowService,
    private twilioService: TwilioService
  ) {}

  async handleConversationMessage(
    conversationSid: string,
    message: string,
    messageSid?: string
  ): Promise<void> {
    try {
      // Get the Dialogflow session ID from conversation attributes
      const dialogflowSessionId = await this.twilioService.getDialogflowSessionId(
        conversationSid
      );

      // Retrieve custom parameters for DialogFlow context
      const attributes = await this.twilioService.getConversationAttributes(conversationSid);
      const customParameters = attributes.customParameters || {};

      // Process message with Dialogflow (passing custom parameters)
      const response = await this.dialogflowService.detectIntent(
        dialogflowSessionId,
        message,
        customParameters,
        undefined,
        conversationSid,
        messageSid
      );

      // Check if handover is requested
      if (this.dialogflowService.isHandoverRequested(response)) {
        await this.handleAgentHandover(conversationSid, response);
        return;
      }

      // Extract text response
      const responseText = this.dialogflowService.extractTextResponse(response);

      // Send response back to the conversation
      await this.twilioService.sendMessage(conversationSid, responseText);

      // Update last activity timestamp in conversation metadata
      await this.twilioService.updateConversationMetadata(
        conversationSid,
        { lastActivity: new Date().toISOString() }
      );
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      const convSid = `[ConversationSid: ${conversationSid}] `;
      const msgSid = messageSid ? `[MessageSid: ${messageSid}] ` : '';

      logger.error({
        msg: `${convSid}${msgSid}Error handling conversation message`,
        conversationSid,
        messageSid,
        error: errorMessage
      });
      await this.twilioService.sendMessage(
        conversationSid,
        "I'm sorry, but I'm having trouble processing your request right now."
      );
    }
  }

  async handleAgentHandover(
    conversationSid: string,
    dialogflowResponse: DialogflowResponse
  ): Promise<void> {
    try {
      // Extract handover metadata
      const handoverMetadata = this.dialogflowService.getHandoverMetadata(dialogflowResponse);

      // Get the dialogflow session ID for context preservation
      const dialogflowSessionId = await this.twilioService.getDialogflowSessionId(conversationSid);

      // Get detected intent information
      const intentName = dialogflowResponse.queryResult?.intent?.displayName || 'unknown';
      const queryParams = dialogflowResponse.queryResult?.parameters || {};

      // Store minimal handover data (don't bloat conversation attributes)
      const handoverData: HandoverData = {
        handoverRequested: true,
        handoverTimestamp: new Date().toISOString(),
        handoverReason: handoverMetadata.reason || 'Agent assistance requested',
        dialogflowContext: {
          sessionId: dialogflowSessionId,
          lastIntent: intentName,
          parameters: queryParams
        },
        lastQueryText: dialogflowResponse.queryResult?.text || ''
      };

      // Store minimal metadata in Twilio Conversations attributes
      await this.twilioService.updateConversationAttributes(
        conversationSid,
        {
          handoverData: handoverData
        }
      );

      // Remove the Dialogflow webhook to stop virtual agent responses
      await this.removeDialogflowWebhook(conversationSid);

      // Add Studio webhook if Studio Flow SID is configured (BEFORE sending message)
      if (config.STUDIO_FLOW_SID) {
        await this.twilioService.addStudioWebhook(conversationSid);

        logger.info({
          msg: `[ConversationSid: ${conversationSid}] Studio webhook added for handover`,
          conversationSid,
          flowSid: config.STUDIO_FLOW_SID
        });
      } else {
        logger.warn({
          msg: `[ConversationSid: ${conversationSid}] STUDIO_FLOW_SID not configured, skipping Studio webhook`,
          conversationSid
        });
      }

      // Extract the actual response text from DialogFlow
      const responseText = this.dialogflowService.extractTextResponse(dialogflowResponse);

      // Notify the customer about the handover using DialogFlow's message
      // This happens AFTER Studio webhook is added so Studio receives the message event
      // Enable webhook for this message so Studio Flow receives the onMessageAdded event
      await this.twilioService.sendMessage(
        conversationSid,
        responseText || handoverMetadata.message || config.DIALOGFLOW_DEFAULT_HANDOVER_MESSAGE,
        true  // enableWebhook = true
      );

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Conversation handed over`,
        conversationSid,
        handoverReason: handoverData.handoverReason
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error handling agent handover`,
        conversationSid,
        error: errorMessage
      });

      // Notify the user of the error
      await this.twilioService.sendMessage(
        conversationSid,
        "I'm sorry, but I'm having trouble connecting you with a human agent. Please try again later."
      );
    }
  }

  async removeDialogflowWebhook(conversationSid: string): Promise<void> {
    try {
      const webhooks = await this.twilioService.getConversationWebhooks(conversationSid);

      // Find the Dialogflow webhook by URL pattern or target
      const dialogflowWebhook = webhooks.find(webhook =>
        webhook.configuration?.url?.includes('/webhook/message')
      );

      if (dialogflowWebhook) {
        await this.twilioService.removeConversationWebhook(
          conversationSid,
          dialogflowWebhook.sid
        );
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error removing Dialogflow webhook`,
        conversationSid,
        error: errorMessage
      });
      // Non-critical error, don't throw
    }
  }

  async addBotParticipant(conversationSid: string): Promise<void> {
    try {
      // Add a bot participant to the conversation
      await this.twilioService.addConversationParticipant(
        conversationSid,
        'bot',
        { role: 'bot' }
      );

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Added bot participant to conversation`,
        conversationSid
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      // If bot already exists, just log a warning and continue
      if (errorMessage.toLowerCase().includes('already exists') ||
          errorMessage.toLowerCase().includes('participant already exists')) {
        logger.warn({
          msg: `[ConversationSid: ${conversationSid}] Bot participant already exists in conversation`,
          conversationSid
        });
        return; // Don't throw, just return
      }

      // For other errors, log and throw
      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error adding bot participant`,
        conversationSid,
        error: errorMessage
      });
      throw error;
    }
  }

  async setupConversationWebhook(conversationSid: string): Promise<string> {
    try {
      // Get server URL from config (or use a default)
      const webhookUrl = `${config.SERVER_URL || 'http://localhost:3000'}/webhook/message`;

      // Check existing webhooks
      const existingWebhooks = await this.twilioService.getConversationWebhooks(conversationSid);

      // Find existing DialogFlow webhook
      const existingDialogflowWebhook = existingWebhooks.find(webhook =>
        webhook.configuration?.url?.includes('/webhook/message') &&
        webhook.target === 'webhook'
      );

      // Find any Studio webhooks
      const studioWebhooks = existingWebhooks.filter(webhook =>
        webhook.target === 'studio'
      );

      // Remove any Studio webhooks (conversation is being re-initialized with DialogFlow)
      if (studioWebhooks.length > 0) {
        await Promise.all(
          studioWebhooks.map(webhook =>
            this.twilioService.removeConversationWebhook(conversationSid, webhook.sid)
              .then(() => {
                logger.info({
                  msg: `[ConversationSid: ${conversationSid}] Removed existing Studio webhook`,
                  conversationSid,
                  webhookSid: webhook.sid
                });
              })
              .catch(error => {
                logger.warn({
                  msg: `[ConversationSid: ${conversationSid}] Failed to remove Studio webhook`,
                  conversationSid,
                  webhookSid: webhook.sid,
                  error: error.message
                });
              })
          )
        );
      }

      // If DialogFlow webhook already exists, reuse it
      if (existingDialogflowWebhook) {
        logger.info({
          msg: `[ConversationSid: ${conversationSid}] DialogFlow webhook already exists, reusing`,
          conversationSid,
          webhookSid: existingDialogflowWebhook.sid
        });
        return existingDialogflowWebhook.sid;
      }

      // Add DialogFlow webhook to conversation
      const webhookSid = await this.twilioService.addConversationWebhook(
        conversationSid,
        webhookUrl,
        ['onMessageAdded']
      );

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Created new DialogFlow webhook`,
        conversationSid,
        webhookSid
      });

      return webhookSid;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error setting up conversation webhook`,
        conversationSid,
        error: errorMessage
      });
      throw error;
    }
  }

  async initializeConversation(
    conversationSid: string,
    customParameters?: Record<string, any>
  ): Promise<{
    botAdded: boolean;
    webhookConfigured: boolean;
    webhookSid: string;
    dialogflowSessionId: string;
  }> {
    try {
      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Initializing conversation with bot`,
        conversationSid,
        hasCustomParameters: !!customParameters
      });

      // Generate DialogFlow session ID upfront
      const dialogflowSessionId = this.twilioService.generateDialogflowSessionId();

      // Prepare attributes to store in one update
      const attributesToStore: any = {
        dialogflowSessionId
      };

      if (customParameters && Object.keys(customParameters).length > 0) {
        attributesToStore.customParameters = customParameters;
      }

      // Run bot add, webhook setup, and attribute storage in parallel
      const [_, webhookSid] = await Promise.all([
        this.addBotParticipant(conversationSid),
        this.setupConversationWebhook(conversationSid),
        this.twilioService.updateConversationAttributes(conversationSid, attributesToStore)
          .then(() => {
            logger.info({
              msg: `[ConversationSid: ${conversationSid}] Stored DialogFlow session ID and custom parameters`,
              conversationSid,
              dialogflowSessionId,
              hasCustomParameters: !!customParameters,
              parameterKeys: customParameters ? Object.keys(customParameters) : []
            });
          })
      ]);

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Conversation initialized successfully`,
        conversationSid,
        webhookSid,
        dialogflowSessionId
      });

      return {
        botAdded: true,
        webhookConfigured: true,
        webhookSid,
        dialogflowSessionId
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error initializing conversation`,
        conversationSid,
        error: errorMessage
      });
      throw error;
    }
  }

  async triggerWelcomeMessage(
    conversationSid: string,
    dialogflowSessionId: string,
    customParameters: Record<string, any> = {},
    initialText?: string
  ): Promise<void> {
    try {
      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Triggering DialogFlow with initial message`,
        conversationSid,
        dialogflowSessionId,
        hasInitialText: !!initialText,
        hasCustomParameters: Object.keys(customParameters).length > 0
      });

      // Use provided text or default welcome message
      const messageText = initialText || "Hello";

      const response = await this.dialogflowService.detectIntent(
        dialogflowSessionId,
        messageText,
        customParameters,
        undefined,
        conversationSid
      );

      // Extract and send the response
      const responseText = this.dialogflowService.extractTextResponse(response);
      await this.twilioService.sendMessage(conversationSid, responseText);

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] DialogFlow initial message sent`,
        conversationSid,
        messageText: messageText
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `[ConversationSid: ${conversationSid}] Error triggering initial message`,
        conversationSid,
        error: errorMessage
      });
      // Non-fatal - don't throw, just log the error
    }
  }
}