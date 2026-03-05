import { Request, Response } from "express";
import { ConversationService } from "../services/conversationService";
import { logger } from "../utils/logger";
import { TwilioConversationWebhookPayload, TwilioParticipantWebhookPayload } from "../models/twilioTypes";

export class WebhookController {
  constructor(private conversationService: ConversationService) {}

  async handleIncomingMessage(req: Request, res: Response): Promise<void> {
    try {
      // Handle Conversations API webhook for messages
      if (req.body.EventType === "onMessageAdded") {
        const { ConversationSid, Author, Body, MessageSid } = req.body;

        // Ignore messages sent by the system, bot, or non-user participants
        if (Author === "system" || Author === "bot") {
          logger.debug({
            msg: `[ConversationSid: ${ConversationSid}] [MessageSid: ${MessageSid}] Ignoring message from non-user participant`,
            conversationSid: ConversationSid,
            messageSid: MessageSid,
            author: Author,
          });
          res.status(200).send();
          return;
        }

        logger.debug({
          msg: `[ConversationSid: ${ConversationSid}] [MessageSid: ${MessageSid}] Received Conversations message webhook`,
          conversationSid: ConversationSid,
          messageSid: MessageSid,
          author: Author,
          body: Body,
        });

        logger.info({
          msg: `[ConversationSid: ${ConversationSid}] [MessageSid: ${MessageSid}] Received Conversations message webhook`,
        });

        // Process message through conversation service
        await this.conversationService.handleConversationMessage(ConversationSid, Body, MessageSid);

        res.status(200).send();
        return;
      }
      // Handle conversation creation
      else if (req.body.EventType === "onConversationAdded") {
        await this.handleConversationAdded(req, res);
        return;
      }
      // Handle participant added
      else if (req.body.EventType === "onParticipantAdded") {
        await this.handleParticipantAdded(req, res);
        return;
      }
      // Unknown webhook format
      else {
        const convSid = req.body.ConversationSid ? `[ConversationSid: ${req.body.ConversationSid}] ` : '';
        const eventType = req.body.EventType ? `[EventType: ${req.body.EventType}] ` : '';

        logger.warn({
          msg: `${convSid}${eventType}Unsupported webhook format`,
          eventType: req.body.EventType,
          conversationSid: req.body.ConversationSid,
          body: req.body,
        });
        res.status(400).send("Unsupported webhook format");
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      const convSid = req.body?.ConversationSid ? `[ConversationSid: ${req.body.ConversationSid}] ` : '';
      const eventType = req.body?.EventType ? `[EventType: ${req.body.EventType}] ` : '';

      logger.error({
        msg: `${convSid}${eventType}Error handling webhook`,
        eventType: req.body?.EventType,
        conversationSid: req.body?.ConversationSid,
        error: errorMessage,
      });
      res.status(500).send("Internal server error");
    }
  }

  async handleConversationAdded(req: Request, res: Response): Promise<void> {
    try {
      const payload = req.body as TwilioConversationWebhookPayload;
      const { ConversationSid } = payload;

      logger.info({
        msg: `[ConversationSid: ${ConversationSid}] Conversation created`,
        conversationSid: ConversationSid,
      });

      // Use the shared initialization logic
      await this.conversationService.initializeConversation(ConversationSid);

      res.status(200).send();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const payload = req.body as TwilioConversationWebhookPayload;

      logger.error({
        msg: `[ConversationSid: ${payload.ConversationSid}] Error handling conversation creation`,
        conversationSid: payload.ConversationSid,
        error: errorMessage,
      });
      res.status(500).send("Internal server error");
    }
  }

  async handleParticipantAdded(req: Request, res: Response): Promise<void> {
    try {
      const payload = req.body as TwilioParticipantWebhookPayload;
      const { ConversationSid, Identity } = payload;

      logger.debug({
        msg: `[ConversationSid: ${ConversationSid}] Participant added to conversation`,
        conversationSid: ConversationSid,
        identity: Identity,
      });

      res.status(200).send();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const payload = req.body as TwilioParticipantWebhookPayload;

      logger.error({
        msg: `[ConversationSid: ${payload.ConversationSid}] Error handling participant added`,
        conversationSid: payload.ConversationSid,
        identity: payload.Identity,
        error: errorMessage,
      });
      res.status(500).send("Internal server error");
    }
  }

  async setupConversation(req: Request, res: Response): Promise<void> {
    try {
      // Log the incoming request body
      logger.debug({
        msg: "Received /conversation/setup request",
        body: req.body
      });

      // Handle both camelCase and PascalCase (Studio sends PascalCase)
      const conversationSid = req.body.conversationSid || req.body.ConversationSid;
      const initialText = req.body.text || req.body.Text;

      // Extract custom parameters (everything except conversationSid and text)
      const { conversationSid: _, ConversationSid: __, text: ___, Text: ____, ...customParameters } = req.body;

      if (!conversationSid) {
        const errorResponseBody = {
          status: "error",
          error: "Missing conversationSid parameter (use 'conversationSid' or 'ConversationSid')",
        };

        logger.warn({
          msg: "Missing conversationSid parameter in conversation setup request",
          body: req.body,
        });

        logger.debug({
          msg: "Sending /conversation/setup validation error response",
          statusCode: 400,
          responseBody: errorResponseBody
        });

        res.status(400).json(errorResponseBody);
        return;
      }

      logger.info({
        msg: `[ConversationSid: ${conversationSid}] Setting up conversation via API`,
        conversationSid,
        hasCustomParameters: Object.keys(customParameters).length > 0,
        hasInitialText: !!initialText
      });

      // Initialize the conversation with custom parameters
      const result = await this.conversationService.initializeConversation(
        conversationSid,
        Object.keys(customParameters).length > 0 ? customParameters : undefined
      );

      // Trigger DialogFlow with optional initial text to start the conversation
      // Pass sessionId and customParameters to avoid additional API calls
      await this.conversationService.triggerWelcomeMessage(
        conversationSid,
        result.dialogflowSessionId,
        customParameters,
        initialText
      );

      const responseBody = {
        status: "success",
        message: `Conversation ${conversationSid} successfully initialized and DialogFlow triggered`,
        data: {
          conversationSid,
          ...result,
          customParametersStored: Object.keys(customParameters).length > 0,
          dialogflowTriggered: true,
          initialTextProvided: !!initialText
        },
      };

      logger.debug({
        msg: "Sending /conversation/setup response",
        statusCode: 200,
        responseBody
      });

      res.status(200).json(responseBody);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      const convSid = req.body?.conversationSid ? `[ConversationSid: ${req.body.conversationSid}] ` : '';

      const errorResponseBody = {
        status: "error",
        error: `Failed to initialize conversation: ${errorMessage}`,
      };

      logger.error({
        msg: `${convSid}Error setting up conversation`,
        conversationSid: req.body.conversationSid,
        error: errorMessage,
      });

      logger.debug({
        msg: "Sending /conversation/setup error response",
        statusCode: 500,
        responseBody: errorResponseBody
      });

      res.status(500).json(errorResponseBody);
    }
  }
}
