// Type definitions for conversation state and management

export interface ConversationAttributes {
  dialogflowSessionId?: string;
  customParameters?: Record<string, any>;
  metadata?: ConversationMetadata;
  handoverData?: HandoverData;
}

export interface ConversationMetadata {
  lastActivity?: string;
  userInfo?: UserInfo;
  conversationContext?: Record<string, any>;
  handoverData?: HandoverData;
  [key: string]: any;
}

export interface UserInfo {
  identifier: string;
  name?: string;
  preferences?: Record<string, any>;
  [key: string]: any;
}

export interface MessagePayload {
  text: string;
  sender: 'user' | 'system' | 'agent';
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface HandoverData {
  handoverRequested: boolean;
  handoverTimestamp: string;
  handoverReason?: string;
  dialogflowContext?: {
    sessionId: string;
    lastIntent?: string;
    parameters?: Record<string, any>;
  };
  lastQueryText?: string;
}