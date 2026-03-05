// Type definitions for Dialogflow CX interactions

export interface DialogflowResponse {
  responseId?: string | null;
  queryResult?: QueryResult | null;
  [key: string]: any;
}

export interface QueryResult {
  text?: string | null;
  languageCode?: string | null;
  responseMessages?: ResponseMessage[] | null;
  intent?: Intent | null;
  intentDetectionConfidence?: number | null;
  match?: Match | null;
  parameters?: Record<string, any> | null;
  [key: string]: any;
}

export interface ResponseMessage {
  text?: {
    text?: string[] | null;
  } | null;
  payload?: Record<string, any> | null;
  liveAgentHandoff?: LiveAgentHandoffInfo | null;
  [key: string]: any;
}

export interface Intent {
  name: string;
  displayName: string;
  [key: string]: any;
}

export interface Match {
  intent?: Intent;
  parameters?: Record<string, any>;
  resolvedInput?: string;
  [key: string]: any;
}

export interface LiveAgentHandoffInfo {
  metadata?: Record<string, any>;
  [key: string]: any;
}

export interface HandoverMetadata {
  reason?: string;
  message?: string;
  createFlexTask?: boolean;
  timestamp?: string;
  [key: string]: any;
}