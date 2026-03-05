/**
 * DialogFlow CX Stub Server
 *
 * This script creates a simple stub server that simulates DialogFlow CX responses.
 * It's used alongside the webhook harness for testing the connector without
 * requiring a real DialogFlow CX instance.
 */

const express = require('express');
const bodyParser = require('body-parser');

// Create express app
const app = express();
app.use(bodyParser.json());

// Map of intent triggers to detect certain phrases and trigger specific intents
const INTENT_TRIGGERS = {
  'human': {
    pattern: /human|agent|person|speak|talk to someone|representative/i,
    intent: 'human.agent.transfer',
    includeHandoverPayload: true
  },
  'escalate': {
    pattern: /escalate|supervisor|manager/i,
    intent: 'small_talk.agent_hand_off',
    includeHandoverPayload: true
  },
  'greeting': {
    pattern: /hello|hi|hey|greetings/i,
    intent: 'greeting'
  },
  'goodbye': {
    pattern: /bye|goodbye|see you|farewell/i,
    intent: 'goodbye'
  },
  'thanks': {
    pattern: /thank|thanks|appreciate/i,
    intent: 'thanks'
  },
  'help': {
    pattern: /help|assist|support/i,
    intent: 'help'
  }
};

// Response templates
const RESPONSES = {
  'greeting': [
    'Hello! How can I assist you today?',
    'Hi there! What can I help you with?',
    'Welcome! What brings you here today?'
  ],
  'goodbye': [
    'Goodbye! Have a great day!',
    'Thanks for chatting. Come back anytime!',
    'Farewell! Let us know if you need anything else.'
  ],
  'thanks': [
    'You\'re welcome!',
    'Happy to help!',
    'No problem at all!'
  ],
  'help': [
    'I can help with product information, troubleshooting, or connect you with an agent.',
    'What kind of help do you need today?',
    'I\'m here to assist. What\'s your question?'
  ],
  'human.agent.transfer': [
    'I\'ll connect you with a human agent right away.',
    'Let me transfer you to one of our representatives.',
    'I\'ll hand you over to a human agent who can better assist you.'
  ],
  'small_talk.agent_hand_off': [
    'I understand you need to speak with someone. Let me connect you with a supervisor.',
    'I\'ll escalate this to a supervisor right away.',
    'Connecting you with a supervisor who can help.'
  ],
  'fallback': [
    'I\'m not sure I understand. Could you rephrase that?',
    'I didn\'t catch that. Can you say it differently?',
    'I\'m having trouble understanding. Could you try again?'
  ]
};

// Helper function to get a random item from an array
function getRandomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
}

// Endpoint to simulate detectIntent
app.post('/detectIntent', (req, res) => {
  console.log('Received detectIntent request:', JSON.stringify(req.body, null, 2));

  const { session, queryInput, queryParams } = req.body;
  const text = queryInput.text.text;
  let detectedIntent = 'fallback';
  let confidence = 0.6;

  // Log custom parameters if present
  if (queryParams && queryParams.parameters) {
    console.log('Custom parameters received:', JSON.stringify(queryParams.parameters, null, 2));
  }

  // Check for intent triggers in the text
  for (const [key, trigger] of Object.entries(INTENT_TRIGGERS)) {
    if (trigger.pattern.test(text)) {
      detectedIntent = trigger.intent;
      confidence = 0.9;
      break;
    }
  }

  // Extract session ID from session path
  const sessionIdMatch = session.match(/([^/]+)$/);
  const sessionId = sessionIdMatch ? sessionIdMatch[1] : 'unknown-session';

  // Build response messages
  const responseMessages = [];

  // Add text response
  const responseText = getRandomItem(RESPONSES[detectedIntent] || RESPONSES.fallback);
  responseMessages.push({
    text: {
      text: [responseText]
    }
  });

  // Add handover payload for human agent transfer intent if applicable
  const intentTrigger = Object.values(INTENT_TRIGGERS).find(t => t.intent === detectedIntent);
  if (intentTrigger && intentTrigger.includeHandoverPayload) {
    // Add live agent handoff
    responseMessages.push({
      liveAgentHandoff: {
        metadata: {}
      }
    });

    // Also add custom payload with additional details
    responseMessages.push({
      payload: {
        handover: true,
        reason: "Customer requested human agent",
        agentIdentity: "support-agent",
        message: "I'm connecting you with a human agent who can assist you further. Please wait a moment."
      }
    });
  }

  // Construct full response
  const response = {
    responseId: `response-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`,
    queryResult: {
      text: text,
      languageCode: 'en',
      responseMessages: responseMessages,
      intent: {
        name: `projects/test-project/locations/global/agents/test-agent/intents/${detectedIntent}`,
        displayName: detectedIntent
      },
      intentDetectionConfidence: confidence,
      parameters: queryParams && queryParams.parameters ? queryParams.parameters : {}
    },
    session: session
  };

  console.log('Sending response:', JSON.stringify(response, null, 2));
  res.json(response);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'DialogFlow CX Stub',
    timestamp: new Date().toISOString()
  });
});

// Start server
const PORT = process.env.DIALOGFLOW_STUB_PORT || 5001;
app.listen(PORT, () => {
  console.log(`DialogFlow CX stub server running on port ${PORT}`);
  console.log('Available endpoints:');
  console.log('  - POST /detectIntent: Simulate DialogFlow CX detectIntent');
  console.log('  - GET /health: Health check endpoint');
  console.log('\nTrigger words for intents:');
  for (const [key, trigger] of Object.entries(INTENT_TRIGGERS)) {
    console.log(`  - ${trigger.intent}: ${trigger.pattern.toString()}`);
  }
});