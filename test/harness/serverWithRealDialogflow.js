/**
 * Test server for REAL DialogFlow CX testing
 * Uses official Google Cloud client libraries
 * NO FALLBACK TO SIMULATION - Authentication failures will cause the test to fail
 */

const express = require('express');
const axios = require('axios');
const app = express();
require('dotenv').config();

// Configuration
const config = {
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || 'test',
  GOOGLE_APPLICATION_CREDENTIALS: process.env.GOOGLE_APPLICATION_CREDENTIALS,
  DIALOGFLOW_PROJECT_ID: process.env.DIALOGFLOW_PROJECT_ID,
  DIALOGFLOW_LOCATION: process.env.DIALOGFLOW_LOCATION || 'us-central1',
  DIALOGFLOW_AGENT_ID: process.env.DIALOGFLOW_AGENT_ID,
  TWILIO_API_BASE_URL: process.env.TWILIO_API_BASE_URL || 'http://localhost:3001'
};

console.log('Starting server with config:', {
  PORT: config.PORT,
  NODE_ENV: config.NODE_ENV,
  DIALOGFLOW_PROJECT_ID: config.DIALOGFLOW_PROJECT_ID,
  DIALOGFLOW_LOCATION: config.DIALOGFLOW_LOCATION,
  DIALOGFLOW_AGENT_ID: config.DIALOGFLOW_AGENT_ID,
  TWILIO_API_BASE_URL: config.TWILIO_API_BASE_URL
});

// Validate required configuration
if (!config.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('FATAL ERROR: GOOGLE_APPLICATION_CREDENTIALS environment variable is not set');
  process.exit(1);
}

if (!config.DIALOGFLOW_PROJECT_ID) {
  console.error('FATAL ERROR: DIALOGFLOW_PROJECT_ID environment variable is not set');
  process.exit(1);
}

if (!config.DIALOGFLOW_AGENT_ID) {
  console.error('FATAL ERROR: DIALOGFLOW_AGENT_ID environment variable is not set');
  process.exit(1);
}

// Initialize DialogFlow CX client
let dialogflowClient;
let clientInitialized = false;
let initializationError = null;

console.log('Attempting to initialize DialogFlow CX client...');
console.log('Node.js version:', process.version);

try {
  // Try to load the Google Cloud client library
  const { SessionsClient } = require('@google-cloud/dialogflow-cx');

  // Initialize the client
  dialogflowClient = new SessionsClient();
  clientInitialized = true;
  console.log('✓ Successfully initialized DialogFlow CX client');
} catch (error) {
  initializationError = error;
  console.error('✗ FATAL ERROR: Failed to initialize DialogFlow CX client');
  console.error('Error details:', error.message);

  // Check if it's a syntax error due to Node.js version incompatibility
  if (error.message && error.message.includes('Unexpected token')) {
    console.error('\nThis error is likely due to Node.js version incompatibility.');
    console.error('Current Node.js version:', process.version);
    console.error('The @google-cloud/dialogflow-cx library requires Node.js v16 or higher.');
    console.error('\nPlease upgrade Node.js or downgrade the library:');
    console.error('  Option 1 (Recommended): Upgrade Node.js to v16 or higher');
    console.error('  Option 2: npm install @google-cloud/dialogflow-cx@3.x');
  }

  process.exit(1);
}

// Store conversation sessions
const conversationSessions = new Map();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Middleware to check if DialogFlow client is ready
function requireDialogflowClient(req, res, next) {
  if (!clientInitialized || !dialogflowClient) {
    console.error('DialogFlow client not initialized');
    return res.status(503).json({
      error: 'DialogFlow client not initialized',
      message: initializationError ? initializationError.message : 'Unknown error'
    });
  }
  next();
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: clientInitialized ? 'ok' : 'error',
    service: 'Twilio-DialogFlow CX Connector Test',
    version: '1.0.0',
    dialogflowConnected: clientInitialized,
    environment: config.NODE_ENV,
    nodeVersion: process.version,
    error: initializationError ? initializationError.message : null,
    timestamp: new Date().toISOString()
  });
});

// Create or get a session for a conversation
function getDialogflowSession(conversationSid) {
  if (!conversationSessions.has(conversationSid)) {
    const sessionId = `twilio-${conversationSid}-${Date.now()}`;
    const sessionPath = dialogflowClient.projectLocationAgentSessionPath(
      config.DIALOGFLOW_PROJECT_ID,
      config.DIALOGFLOW_LOCATION,
      config.DIALOGFLOW_AGENT_ID,
      sessionId
    );
    conversationSessions.set(conversationSid, sessionPath);
    console.log(`Created new DialogFlow session for conversation ${conversationSid}: ${sessionId}`);
    console.log(`Session path: ${sessionPath}`);
  }
  return conversationSessions.get(conversationSid);
}

// Send message to DialogFlow - NO FALLBACK, THROW ON ERROR
async function sendToDialogflow(conversationSid, messageText) {
  const sessionPath = getDialogflowSession(conversationSid);
  console.log(`Sending message to DialogFlow: "${messageText}"`);
  console.log(`Session: ${sessionPath}`);

  try {
    const request = {
      session: sessionPath,
      queryInput: {
        text: {
          text: messageText
        },
        languageCode: 'en'
      }
    };

    console.log('Making detectIntent API call...');
    const [response] = await dialogflowClient.detectIntent(request);

    console.log('✓ Received response from DialogFlow');
    console.log('Response ID:', response.responseId);
    console.log('Detected intent:', response.queryResult?.intent?.displayName || 'Unknown');
    console.log('Response messages:', response.queryResult?.responseMessages?.length || 0);

    return response;
  } catch (error) {
    console.error('✗ ERROR: Failed to send message to DialogFlow');
    console.error('Error code:', error.code);
    console.error('Error message:', error.message);
    console.error('Error details:', error.details);

    // Re-throw the error - DO NOT FALL BACK TO SIMULATION
    throw error;
  }
}

// Process DialogFlow response and send to Twilio
async function processDialogflowResponse(conversationSid, response) {
  try {
    const responseMessages = response?.queryResult?.responseMessages || [];

    // Extract text messages
    const textMessages = [];
    let needsHandover = false;

    for (const message of responseMessages) {
      if (message.text) {
        textMessages.push(...message.text.text);
      }

      // Check for handover
      if (message.liveAgentHandoff) {
        needsHandover = true;
      }

      if (message.payload && message.payload.fields) {
        const fields = message.payload.fields;
        if (fields.handover && fields.handover.boolValue) {
          needsHandover = true;
        }
      }
    }

    console.log(`Processing DialogFlow response for ${conversationSid}:`);
    console.log(`- Text messages: ${JSON.stringify(textMessages)}`);
    console.log(`- Needs handover: ${needsHandover}`);

    // Send each text message to the Twilio conversation via the stub
    for (const text of textMessages) {
      try {
        console.log(`Sending response to Twilio stub: "${text}"`);

        const response = await axios.post(
          `${config.TWILIO_API_BASE_URL}/v1/Conversations/${conversationSid}/Messages`,
          {
            author: 'DialogFlow',
            body: text
          }
        );

        console.log('✓ Successfully sent message to Twilio stub');
      } catch (error) {
        console.error('✗ Error sending message to Twilio stub:', error.message);
        if (error.response) {
          console.error('Response status:', error.response.status);
          console.error('Response data:', error.response.data);
        }
        throw error;
      }
    }

    // Handle agent handover if needed
    if (needsHandover) {
      console.log(`Initiating agent handover for conversation ${conversationSid}`);

      try {
        await axios.post(
          `${config.TWILIO_API_BASE_URL}/v1/Conversations/${conversationSid}/Participants`,
          {
            identity: 'support-agent',
            attributes: JSON.stringify({ role: 'agent' })
          }
        );

        console.log('✓ Successfully initiated handover to agent');
      } catch (error) {
        console.error('✗ Error initiating handover to agent:', error.message);
        throw error;
      }
    }

    return { messages: textMessages, handover: needsHandover };
  } catch (error) {
    console.error('✗ Error processing DialogFlow response:', error.message);
    throw error;
  }
}

// Webhook route for conversation events
app.post('/webhook/conversation', requireDialogflowClient, async (req, res) => {
  try {
    console.log('\n=== Conversation Webhook ===');
    console.log('Event:', req.body.EventType);
    console.log('ConversationSid:', req.body.ConversationSid);

    // For onConversationAdded events, set up a DialogFlow session
    if (req.body.EventType === 'onConversationAdded') {
      const conversationSid = req.body.ConversationSid;
      getDialogflowSession(conversationSid);

      // Create the conversation in the Twilio stub first
      try {
        await axios.post(
          `${config.TWILIO_API_BASE_URL}/v1/Conversations`,
          {
            uniqueName: conversationSid,
            friendlyName: req.body.FriendlyName || 'Test Conversation',
            attributes: req.body.Attributes || '{}'
          }
        );
        console.log('✓ Created conversation in Twilio stub');
      } catch (error) {
        // Conversation might already exist, that's ok
        if (error.response && error.response.status !== 409) {
          console.error('✗ Error creating conversation in stub:', error.message);
        }
      }

      // Send a welcome message
      try {
        await axios.post(
          `${config.TWILIO_API_BASE_URL}/v1/Conversations/${conversationSid}/Messages`,
          {
            author: 'DialogFlow',
            body: 'Welcome! How can I help you today?'
          }
        );

        console.log('✓ Sent welcome message');
      } catch (error) {
        console.error('✗ Error sending welcome message:', error.message);
        // Don't fail the webhook for this
      }
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('✗ Error handling conversation webhook:', error);
    res.status(500).json({ error: error.message });
  }
});

// Webhook route for message events
app.post('/webhook/message', requireDialogflowClient, async (req, res) => {
  try {
    console.log('\n=== Message Webhook ===');

    // Extract message details
    const messageSid = req.body.MessageSid;
    const conversationSid = messageSid.ConversationSid;
    const author = messageSid.Author;
    const messageText = messageSid.Body;

    console.log('ConversationSid:', conversationSid);
    console.log('Author:', author);
    console.log('Message:', messageText);

    // Only process messages from customers (not from the bot or agents)
    if (author === 'customer') {
      console.log('Processing customer message...');

      try {
        // Send message to DialogFlow
        const dialogflowResponse = await sendToDialogflow(conversationSid, messageText);

        // Process DialogFlow response and send to Twilio
        await processDialogflowResponse(conversationSid, dialogflowResponse);

        console.log('✓ Message processing completed successfully');
      } catch (error) {
        console.error('✗ FATAL ERROR processing message:', error.message);
        // Return error to caller
        return res.status(500).json({
          error: 'Failed to process message with DialogFlow',
          message: error.message
        });
      }
    } else {
      console.log('Ignoring message from non-customer author');
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('✗ Error handling message webhook:', error);
    res.status(500).json({ error: error.message });
  }
});

// Webhook route for participant events
app.post('/webhook/participant', (req, res) => {
  console.log('\n=== Participant Webhook ===');
  console.log('Event:', req.body.EventType);
  console.log('ParticipantSid:', req.body.ParticipantSid);
  res.status(200).send('OK');
});

// Direct handover endpoint
app.post('/agent-handover', requireDialogflowClient, async (req, res) => {
  console.log('\n=== Agent Handover Request ===');

  const { conversationSid, agentIdentity } = req.body;
  console.log('ConversationSid:', conversationSid);
  console.log('Agent Identity:', agentIdentity);

  try {
    // Call Twilio stub to add agent participant
    await axios.post(
      `${config.TWILIO_API_BASE_URL}/v1/Conversations/${conversationSid}/Participants`,
      {
        identity: agentIdentity || 'support-agent',
        attributes: JSON.stringify({ role: 'agent' })
      }
    );

    console.log(`✓ Initiated handover for conversation ${conversationSid}`);
    res.status(200).send('OK');
  } catch (error) {
    console.error('✗ Error initiating handover:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Start server
const PORT = config.PORT;
app.listen(PORT, () => {
  console.log('\n==============================================');
  console.log(`✓ Test server running on port ${PORT}`);
  console.log(`  Health check: http://localhost:${PORT}/health`);
  console.log(`  DialogFlow client: ${clientInitialized ? 'READY' : 'NOT INITIALIZED'}`);
  console.log('==============================================\n');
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