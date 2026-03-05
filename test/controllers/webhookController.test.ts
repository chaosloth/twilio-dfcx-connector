import { Request, Response } from 'express';
import { WebhookController } from '../../src/controllers/webhookController';
import { ConversationService } from '../../src/services/conversationService';

// Add jest types for TypeScript
declare const jest: any;
declare const describe: (name: string, fn: () => void) => void;
declare const beforeEach: (fn: () => void) => void;
declare const it: (name: string, fn: () => Promise<void>) => void;
declare const expect: any;

// Mock ConversationService
const mockHandleConversationMessage = jest.fn();
const mockConversationService = {
  handleConversationMessage: mockHandleConversationMessage
} as unknown as ConversationService;

// Create controller with mocked service
const webhookController = new WebhookController(mockConversationService);

describe('WebhookController', () => {
  // Reset mocks before each test
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('handleIncomingMessage', () => {
    it('should handle Conversations API webhook correctly', async () => {
      // Mock request with Conversations API payload
      const req = {
        body: {
          EventType: 'onMessageAdded',
          MessageSid: {
            ConversationSid: 'CH123',
            Author: 'user',
            Body: 'Hello from Conversations'
          }
        }
      } as unknown as Request;

      // Mock response
      const res = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn()
      } as unknown as Response;

      // Execute controller method
      await webhookController.handleIncomingMessage(req, res);

      // Verify service was called with correct parameters
      expect(mockHandleConversationMessage).toHaveBeenCalledWith(
        'CH123',
        'Hello from Conversations'
      );

      // Verify response was sent
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.send).toHaveBeenCalled();
    });

    it('should ignore system messages in Conversations API webhook', async () => {
      // Mock request with Conversations API payload from system
      const req = {
        body: {
          EventType: 'onMessageAdded',
          MessageSid: {
            ConversationSid: 'CH123',
            Author: 'system',
            Body: 'System message'
          }
        }
      } as unknown as Request;

      // Mock response
      const res = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn()
      } as unknown as Response;

      // Execute controller method
      await webhookController.handleIncomingMessage(req, res);

      // Verify service was NOT called
      expect(mockHandleConversationMessage).not.toHaveBeenCalled();

      // Verify response was sent
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.send).toHaveBeenCalled();
    });

    it('should handle unknown webhook format', async () => {
      // Mock request with unknown format
      const req = {
        body: {
          someField: 'value'
        }
      } as unknown as Request;

      // Mock response
      const res = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn()
      } as unknown as Response;

      // Execute controller method
      await webhookController.handleIncomingMessage(req, res);

      // Verify response was sent with 400
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.send).toHaveBeenCalledWith('Unsupported webhook format');
    });

    it('should handle errors with Conversations API webhook', async () => {
      // Mock request with Conversations API payload
      const req = {
        body: {
          EventType: 'onMessageAdded',
          MessageSid: {
            ConversationSid: 'CH123',
            Author: 'user',
            Body: 'Hello'
          }
        }
      } as unknown as Request;

      // Mock response
      const res = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn()
      } as unknown as Response;

      // Force service to throw error
      const mockError = new Error('Service error');
      mockHandleConversationMessage.mockRejectedValue(mockError);

      // Execute controller method
      await webhookController.handleIncomingMessage(req, res);

      // Verify response was sent with 500
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.send).toHaveBeenCalledWith('Internal server error');
    });
  });
});