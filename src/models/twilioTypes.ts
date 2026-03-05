// Type definitions for Twilio webhook payloads

export interface TwilioConversationMessageWebhookPayload {
  EventType: string;
  ConversationSid: string;
  MessageSid: {
    ConversationSid: string;
    Author: string;
    Body: string;
    Index: number;
    Attributes: string;
    DateCreated: string;
    [key: string]: any;
  };
  [key: string]: any;
}

export interface TwilioConversationWebhookPayload {
  EventType: string;
  ConversationSid: string;
  [key: string]: any;
}

export interface TwilioParticipantWebhookPayload {
  EventType: string;
  ConversationSid: string;
  ParticipantSid: string;
  Identity: string;
  [key: string]: any;
}

export interface ConversationWebhook {
  sid: string;
  configuration: {
    url: string;
    method: string;
    filters: string[];
    [key: string]: any;
  };
  [key: string]: any;
}

export interface ConversationAttributes {
  userIdentifier: string;
  dialogflowSessionId?: string;
  metadata: Record<string, any>;
  handoverData?: Record<string, any>;
}