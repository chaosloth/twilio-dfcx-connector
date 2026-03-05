import { MessagePayload } from '../models/conversationTypes';

/**
 * Utility class for transforming messages between formats
 */
export class MessageTransformer {
  /**
   * Formats a plain text message for sending to Twilio
   */
  static formatForTwilio(text: string): string {
    // Simple implementation - just return the text
    // In a more complex scenario, this might format rich content for Conversations
    return text;
  }

  /**
   * Formats a message for sending to Dialogflow CX
   */
  static formatForDialogflow(text: string): string {
    // Simple implementation - just return the text
    // In a more complex scenario, this might handle special commands or formatting
    return text;
  }

  /**
   * Creates a structured message payload from text
   */
  static createMessagePayload(
    text: string,
    sender: 'user' | 'system' | 'agent' = 'user',
    metadata?: Record<string, any>
  ): MessagePayload {
    return {
      text,
      sender,
      timestamp: new Date().toISOString(),
      metadata
    };
  }

  /**
   * Extracts plain text from a complex message payload
   * (For future use with rich message types)
   */
  static extractTextFromPayload(payload: any): string {
    // If it's a simple string, just return it
    if (typeof payload === 'string') {
      return payload;
    }

    // If it's a structured payload, try to find the text
    if (payload && typeof payload === 'object') {
      // If it's our MessagePayload type
      if ('text' in payload && typeof payload.text === 'string') {
        return payload.text;
      }

      // Try common fields that might contain the message text
      const possibleFields = ['message', 'content', 'body', 'text'];
      for (const field of possibleFields) {
        if (field in payload && typeof payload[field] === 'string') {
          return payload[field];
        }
      }
    }

    // Fallback - stringify the payload
    try {
      return typeof payload === 'object'
        ? JSON.stringify(payload)
        : String(payload);
    } catch (e) {
      return 'Message payload could not be processed';
    }
  }
}