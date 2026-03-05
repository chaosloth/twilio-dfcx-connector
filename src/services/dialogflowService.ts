import { SessionsClient } from "@google-cloud/dialogflow-cx";
import { config } from "../config/environment";
import { logger } from "../utils/logger";
import { DialogflowResponse, HandoverMetadata } from "../models/dialogflowTypes";

export class DialogflowService {
  private client: SessionsClient;
  private projectId: string;
  private location: string;
  private agentId: string;

  constructor() {
    this.client = new SessionsClient();
    this.projectId = config.DIALOGFLOW_PROJECT_ID;
    this.location = config.DIALOGFLOW_LOCATION;
    this.agentId = config.DIALOGFLOW_AGENT_ID;
  }

  async detectIntent(
    sessionId: string,
    message: string,
    sessionParameters?: Record<string, any>,
    language = config.DIALOGFLOW_LANGUAGE_CODE,
    conversationSid?: string,
    messageSid?: string,
  ): Promise<DialogflowResponse> {
    // Build log prefixes for consistent formatting
    const convSid = conversationSid ? `[ConversationSid: ${conversationSid}] ` : "";
    const msgSid = messageSid ? `[MessageSid: ${messageSid}] ` : "";
    const sessSid = `[SessionID: ${sessionId}] `;

    try {
      const sessionPath = this.client.projectLocationAgentSessionPath(
        this.projectId,
        this.location,
        this.agentId,
        sessionId,
      );

      const request: any = {
        session: sessionPath,
        queryInput: {
          text: {
            text: message,
          },
          languageCode: language,
        },
      };

      // Add session parameters if provided
      if (sessionParameters && Object.keys(sessionParameters).length > 0) {
        request.queryParams = {
          parameters: sessionParameters
        };

        logger.debug({
          msg: `${convSid}${msgSid}${sessSid}Adding session parameters to DialogFlow request`,
          conversationSid,
          messageSid,
          sessionId,
          parameterKeys: Object.keys(sessionParameters)
        });
      }

      logger.debug({
        msg: `${convSid}${msgSid}${sessSid}Sending message to DialogFlow`,
        conversationSid,
        messageSid,
        sessionId,
        message,
      });

      const [response] = await this.client.detectIntent(request);

      // Cast to our DialogflowResponse type for easier handling
      const dfResponse = response as unknown as DialogflowResponse;
      const requestId = dfResponse.responseId || "unknown";

      // Extract response text for logging
      const responseText = this.extractTextResponse(dfResponse);
      const reqId = `[RequestID: ${requestId}] `;

      logger.debug({
        msg: `${convSid}${msgSid}${reqId}${sessSid}Received response from DialogFlow`,
        conversationSid,
        messageSid,
        requestId,
        sessionId,
        responseText,
        intent: dfResponse.queryResult?.intent?.displayName,
        hasHandover: this.isHandoverRequested(dfResponse),
      });

      logger.info({
        msg: `${convSid}${msgSid}${reqId}${sessSid}Received response from DialogFlow [Intent: ${dfResponse.queryResult?.intent?.displayName}] [isHandover: ${this.isHandoverRequested(dfResponse)}]`,
      });

      return dfResponse;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.error({
        msg: `${convSid}${msgSid}${sessSid}Error detecting intent`,
        conversationSid,
        messageSid,
        sessionId,
        error: errorMessage,
        message,
      });
      throw new Error("Failed to communicate with DialogFlow: " + errorMessage);
    }
  }

  extractTextResponse(response: DialogflowResponse): string {
    return (
      response.queryResult?.responseMessages
        ?.filter((msg) => msg.text)
        .map((msg) => msg.text?.text?.[0])
        .filter(Boolean)
        .join(" ") || "No response from agent"
    );
  }

  isHandoverRequested(response: DialogflowResponse): boolean {
    // Check for live agent handoff response type
    const hasHandoverResponse = response.queryResult?.responseMessages?.some((msg) => msg.liveAgentHandoff) ?? false;

    // Check custom payloads
    const hasHandoverPayload =
      response.queryResult?.responseMessages?.some(
        (msg) =>
          msg.payload &&
          (msg.payload.handover === true ||
            msg.payload.handoverToAgent === true ||
            msg.payload.requiresHumanAgent === true),
      ) ?? false;

    // Check if intent matches any configured handoff intents
    const intentDisplayName = response.queryResult?.intent?.displayName;
    const isHandoverIntent = intentDisplayName
      ? config.DIALOGFLOW_HANDOFF_INTENTS.some(handoffIntent =>
          intentDisplayName.includes(handoffIntent)
        )
      : false;

    return hasHandoverResponse || hasHandoverPayload || isHandoverIntent;
  }

  getHandoverMetadata(response: DialogflowResponse): HandoverMetadata {
    // Find handover payload
    const handoverMessage = response.queryResult?.responseMessages?.find(
      (msg) =>
        msg.payload &&
        (msg.payload.handover === true ||
          msg.payload.handoverToAgent === true ||
          msg.payload.requiresHumanAgent === true),
    );

    // Extract from live agent handoff if present
    const liveAgentMessage = response.queryResult?.responseMessages?.find((msg) => msg.liveAgentHandoff);

    // Combine metadata from both sources with payload taking precedence
    const handoverMetadata: HandoverMetadata = {
      ...(liveAgentMessage?.liveAgentHandoff?.metadata || {}),
      ...(handoverMessage?.payload || {}),
    };

    return handoverMetadata;
  }
}
