import { TwilioService } from '../../src/services/twilioService';

// Add jest types for TypeScript
declare const jest: any;
declare const describe: (name: string, fn: () => void) => void;
declare const beforeEach: (fn: () => void) => void;
declare const it: (name: string, fn: () => Promise<void>) => void;
declare const expect: any;
declare const require: any;

// Create a complete mock structure that matches the expected API
const mockConversationsFetch = jest.fn().mockResolvedValue({
  attributes: '{"dialogflowSessionId":"mock-session-id","metadata":{}}'
});

const mockConversationsUpdate = jest.fn().mockResolvedValue({});

const mockMessagesCreate = jest.fn().mockResolvedValue({});

const mockConversationsInstance = jest.fn().mockReturnValue({
  fetch: mockConversationsFetch,
  update: mockConversationsUpdate,
  messages: {
    create: mockMessagesCreate
  }
});

// Mock the twilio library
jest.mock('twilio', () => {
  return jest.fn(() => ({
    conversations: {
      v1: {
        conversations: mockConversationsInstance
      }
    }
  }));
});

describe('TwilioService', () => {
  let twilioService: TwilioService;
  const mockConversationSid = 'mockConversationSid';

  beforeEach(() => {
    jest.clearAllMocks();
    twilioService = new TwilioService();
  });

  describe('getDialogflowSessionId', () => {
    it('should return existing session ID from conversation attributes', async () => {
      mockConversationsFetch.mockResolvedValueOnce({
        attributes: '{"dialogflowSessionId":"mock-session-id","metadata":{}}'
      });

      // Call the service method
      const result = await twilioService.getDialogflowSessionId(mockConversationSid);

      // Verify result is the session ID from attributes
      expect(result).toBe('mock-session-id');
      expect(mockConversationsInstance).toHaveBeenCalledWith(mockConversationSid);
      expect(mockConversationsFetch).toHaveBeenCalled();
    });
  });

  describe('sendMessage', () => {
    it('should send a message to the conversation', async () => {
      const mockMessage = 'Test message';

      // Call the service method
      await twilioService.sendMessage(mockConversationSid, mockMessage);

      // Verify message creation was called with correct parameters
      expect(mockConversationsInstance).toHaveBeenCalledWith(mockConversationSid);
      expect(mockMessagesCreate).toHaveBeenCalledWith({
        body: mockMessage,
        author: 'system'
      });
    });
  });

  describe('updateConversationMetadata', () => {
    it('should update metadata in conversation attributes', async () => {
      const metadata = { lastActivity: '2026-03-02T12:00:00Z' };

      mockConversationsFetch.mockResolvedValueOnce({
        attributes: '{"metadata":{}}'
      });

      // Call the service method
      await twilioService.updateConversationMetadata(mockConversationSid, metadata);

      // Verify update was called
      expect(mockConversationsInstance).toHaveBeenCalledWith(mockConversationSid);
      expect(mockConversationsFetch).toHaveBeenCalled();
      expect(mockConversationsUpdate).toHaveBeenCalled();
    });
  });

  describe('getConversationMetadata', () => {
    it('should return metadata from conversation attributes', async () => {
      // Setup mock with metadata
      mockConversationsFetch.mockResolvedValueOnce({
        attributes: '{"metadata":{"lastActivity":"2026-03-02T12:00:00Z"}}'
      });

      // Call the service method
      const result = await twilioService.getConversationMetadata(mockConversationSid);

      // Verify result contains metadata
      expect(result).toEqual({ lastActivity: '2026-03-02T12:00:00Z' });
      expect(mockConversationsInstance).toHaveBeenCalledWith(mockConversationSid);
      expect(mockConversationsFetch).toHaveBeenCalled();
    });
  });
});