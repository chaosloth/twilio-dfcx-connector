/**
 * Twilio Conversations API Stub Server
 *
 * This script creates a simple stub server that simulates Twilio Conversations API responses.
 * It's used alongside the test harness for testing the connector with real DialogFlow CX.
 */

const express = require('express');
const bodyParser = require('body-parser');

// Create express app
const app = express();
app.use(bodyParser.json());

// Mock conversation data store
const conversations = {};
const participants = {};
const messages = {};

// Utility function to generate IDs
function generateId(prefix) {
  return `${prefix}${Date.now()}${Math.random().toString(36).substring(2, 10)}`;
}

// Routes for Twilio Conversations API

// Create conversation
app.post('/v1/Conversations', (req, res) => {
  console.log('Creating conversation:', req.body);

  const sid = req.body.uniqueName || generateId('CH');

  conversations[sid] = {
    sid: sid,
    accountSid: 'AC123456789',
    chatServiceSid: 'IS123456789',
    messagingServiceSid: req.body.messagingServiceSid,
    friendlyName: req.body.friendlyName || 'Test Conversation',
    attributes: req.body.attributes || '{}',
    dateCreated: new Date().toISOString(),
    dateUpdated: new Date().toISOString(),
    state: 'active'
  };

  console.log(`Created conversation: ${sid}`);
  res.status(201).json(conversations[sid]);
});

// Get conversation
app.get('/v1/Conversations/:sid', (req, res) => {
  const { sid } = req.params;
  console.log(`Fetching conversation: ${sid}`);

  if (!conversations[sid]) {
    return res.status(404).json({
      status: 404,
      message: 'Conversation not found',
      code: 20404
    });
  }

  res.json(conversations[sid]);
});

// Update conversation
app.post('/v1/Conversations/:sid', (req, res) => {
  const { sid } = req.params;
  console.log(`Updating conversation ${sid}:`, req.body);

  if (!conversations[sid]) {
    return res.status(404).json({
      status: 404,
      message: 'Conversation not found',
      code: 20404
    });
  }

  // Update attributes if provided
  if (req.body.attributes) {
    conversations[sid].attributes = req.body.attributes;
  }

  conversations[sid].dateUpdated = new Date().toISOString();

  res.json(conversations[sid]);
});

// Add participant to conversation
app.post('/v1/Conversations/:sid/Participants', (req, res) => {
  const { sid } = req.params;
  console.log(`Adding participant to conversation ${sid}:`, req.body);

  if (!conversations[sid]) {
    return res.status(404).json({
      status: 404,
      message: 'Conversation not found',
      code: 20404
    });
  }

  const participantSid = generateId('MB');

  const participant = {
    sid: participantSid,
    conversationSid: sid,
    accountSid: 'AC123456789',
    identity: req.body.identity,
    attributes: req.body.attributes || '{}',
    dateCreated: new Date().toISOString(),
    dateUpdated: new Date().toISOString()
  };

  if (!participants[sid]) {
    participants[sid] = {};
  }

  participants[sid][participantSid] = participant;
  console.log(`Added participant ${participantSid} to conversation ${sid}`);

  res.status(201).json(participant);
});

// Create message in conversation
app.post('/v1/Conversations/:sid/Messages', (req, res) => {
  const { sid } = req.params;
  console.log(`Adding message to conversation ${sid}:`, req.body);

  if (!conversations[sid]) {
    return res.status(404).json({
      status: 404,
      message: 'Conversation not found',
      code: 20404
    });
  }

  if (!messages[sid]) {
    messages[sid] = [];
  }

  const messageSid = generateId('IM');
  const message = {
    sid: messageSid,
    conversationSid: sid,
    accountSid: 'AC123456789',
    author: req.body.author,
    body: req.body.body,
    attributes: req.body.attributes || '{}',
    dateCreated: new Date().toISOString(),
    index: messages[sid].length
  };

  messages[sid].push(message);
  console.log(`Added message ${messageSid} to conversation ${sid}`);

  res.status(201).json(message);
});

// Get messages from conversation
app.get('/v1/Conversations/:sid/Messages', (req, res) => {
  const { sid } = req.params;
  console.log(`Fetching messages for conversation: ${sid}`);

  if (!conversations[sid]) {
    return res.status(404).json({
      status: 404,
      message: 'Conversation not found',
      code: 20404
    });
  }

  const conversationMessages = messages[sid] || [];
  res.json({
    messages: conversationMessages,
    meta: {
      page: 0,
      page_size: conversationMessages.length,
      first_page_url: `/v1/Conversations/${sid}/Messages?PageSize=50&Page=0`,
      previous_page_url: null,
      url: `/v1/Conversations/${sid}/Messages?PageSize=50&Page=0`,
      next_page_url: null,
      key: 'messages'
    }
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Twilio Conversations API Stub',
    timestamp: new Date().toISOString()
  });
});

// Webhook registration API (just stubs it, doesn't do anything)
app.post('/v1/Conversations/Webhooks', (req, res) => {
  console.log('Registering webhook:', req.body);

  res.status(201).json({
    sid: 'WH' + generateId(''),
    accountSid: 'AC123456789',
    target: req.body.target,
    configuration: {
      url: req.body.configuration.url,
      method: req.body.configuration.method,
      filters: req.body.configuration.filters
    },
    dateCreated: new Date().toISOString(),
    dateUpdated: new Date().toISOString(),
    url: '/v1/Conversations/Webhooks'
  });
});

// Start server
const PORT = process.env.TWILIO_STUB_PORT || 3001;
app.listen(PORT, () => {
  console.log(`Twilio Conversations API stub server running on port ${PORT}`);
  console.log('Available endpoints:');
  console.log('  - POST /v1/Conversations: Create a conversation');
  console.log('  - GET /v1/Conversations/:sid: Get a conversation');
  console.log('  - POST /v1/Conversations/:sid: Update a conversation');
  console.log('  - POST /v1/Conversations/:sid/Participants: Add a participant');
  console.log('  - POST /v1/Conversations/:sid/Messages: Create a message');
  console.log('  - GET /v1/Conversations/:sid/Messages: Get messages');
  console.log('  - GET /health: Health check endpoint');
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});