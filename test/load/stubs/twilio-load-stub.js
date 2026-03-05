/**
 * Twilio Conversations API Load Testing Stub
 *
 * High-performance in-memory stub for load testing
 */

const express = require('express');

const app = express();

// Parse and accept any HTTP Basic Auth for load testing
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;

  // If Authorization header is present, validate it
  if (authHeader) {
    if (!authHeader.startsWith('Basic ')) {
      // Invalid auth format
      return res.status(401).json({
        code: 20003,
        message: 'Authenticate',
        status: 401
      });
    }

    try {
      // Decode Base64 credentials
      const base64Credentials = authHeader.split(' ')[1];
      const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
      const [username, password] = credentials.split(':');

      // For load testing, accept any credentials that are present
      if (!username || !password) {
        return res.status(401).json({
          code: 20003,
          message: 'Authentication Error - invalid username or password',
          status: 401
        });
      }

      // Store credentials for logging (optional)
      req.twilioAuth = { username, password };
    } catch (err) {
      // Invalid Base64 or malformed header
      return res.status(401).json({
        code: 20003,
        message: 'Authentication Error - invalid format',
        status: 401
      });
    }
  }

  // Continue to next middleware
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// In-memory storage (optimized with Maps for O(1) lookups)
const conversations = new Map();
const webhooks = new Map();
const participants = new Map();
const messages = new Map();

// Metrics
const metrics = {
  conversations_created: 0,
  webhooks_created: 0,
  participants_added: 0,
  messages_sent: 0,
  api_calls: 0,
  startTime: Date.now()
};

// Simulate network latency (5-20ms)
const simulateLatency = () => {
  return new Promise(resolve => {
    const delay = 5 + Math.random() * 15;
    setTimeout(resolve, delay);
  });
};

// Generate SIDs
const generateSid = (prefix) => `${prefix}${Date.now()}${Math.random().toString(36).substr(2, 9)}`;

// Get or create conversation
app.get('/v1/Conversations/:sid', async (req, res) => {
  metrics.api_calls++;
  await simulateLatency();

  const { sid } = req.params;
  let conv = conversations.get(sid);

  if (!conv) {
    // Auto-create if not exists (for load testing convenience)
    conv = {
      sid,
      date_created: new Date().toISOString(),
      attributes: '{}',
      friendly_name: `Load Test ${sid}`
    };
    conversations.set(sid, conv);
  }

  res.json(conv);
});

// Update conversation attributes
app.post('/v1/Conversations/:sid', async (req, res) => {
  metrics.api_calls++;
  await simulateLatency();

  const { sid } = req.params;
  let conv = conversations.get(sid);

  if (!conv) {
    conv = {
      sid,
      date_created: new Date().toISOString(),
      attributes: '{}',
      friendly_name: `Load Test ${sid}`
    };
  }

  if (req.body.Attributes) {
    conv.attributes = req.body.Attributes;
  }
  if (req.body.FriendlyName) {
    conv.friendly_name = req.body.FriendlyName;
  }

  conversations.set(sid, conv);
  res.json(conv);
});

// Add participant
app.post('/v1/Conversations/:sid/Participants', async (req, res) => {
  metrics.api_calls++;
  metrics.participants_added++;
  await simulateLatency();

  const { sid } = req.params;
  const { Identity } = req.body;

  const participantSid = generateSid('MB');
  const participant = {
    sid: participantSid,
    conversation_sid: sid,
    identity: Identity,
    date_created: new Date().toISOString(),
    attributes: req.body.Attributes || '{}'
  };

  const key = `${sid}:${participantSid}`;
  participants.set(key, participant);

  res.json(participant);
});

// List webhooks
app.get('/v1/Conversations/:sid/Webhooks', async (req, res) => {
  metrics.api_calls++;
  await simulateLatency();

  const { sid } = req.params;
  const convWebhooks = [];

  for (const [key, webhook] of webhooks) {
    if (webhook.conversation_sid === sid) {
      convWebhooks.push(webhook);
    }
  }

  res.json({ webhooks: convWebhooks });
});

// Add webhook
app.post('/v1/Conversations/:sid/Webhooks', async (req, res) => {
  metrics.api_calls++;
  metrics.webhooks_created++;
  await simulateLatency();

  const { sid } = req.params;
  const webhookSid = generateSid('WH');

  const webhook = {
    sid: webhookSid,
    conversation_sid: sid,
    target: req.body.Target || 'webhook',
    configuration: {
      url: req.body['Configuration.Url'],
      method: req.body['Configuration.Method'] || 'POST',
      filters: (req.body['Configuration.Filters'] || '').split(',').filter(Boolean),
      flowSid: req.body['Configuration.FlowSid']
    },
    date_created: new Date().toISOString()
  };

  webhooks.set(webhookSid, webhook);
  res.json(webhook);
});

// Delete webhook
app.delete('/v1/Conversations/:convSid/Webhooks/:webhookSid', async (req, res) => {
  metrics.api_calls++;
  await simulateLatency();

  const { webhookSid } = req.params;
  webhooks.delete(webhookSid);

  res.status(204).send();
});

// Send message
app.post('/v1/Conversations/:sid/Messages', async (req, res) => {
  metrics.api_calls++;
  metrics.messages_sent++;
  await simulateLatency();

  const { sid } = req.params;
  const messageSid = generateSid('IM');

  const message = {
    sid: messageSid,
    conversation_sid: sid,
    author: req.body.Author || 'system',
    body: req.body.Body || '',
    date_created: new Date().toISOString(),
    attributes: req.body.Attributes || '{}'
  };

  messages.set(messageSid, message);
  res.json(message);
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  const uptime = (Date.now() - metrics.startTime) / 1000;
  const rps = metrics.api_calls / uptime;

  res.json({
    ...metrics,
    conversations_count: conversations.size,
    webhooks_count: webhooks.size,
    participants_count: participants.size,
    messages_count: messages.size,
    uptime: uptime.toFixed(2),
    rps: rps.toFixed(2)
  });
});

// Reset data and metrics
app.post('/reset', (req, res) => {
  conversations.clear();
  webhooks.clear();
  participants.clear();
  messages.clear();

  metrics.conversations_created = 0;
  metrics.webhooks_created = 0;
  metrics.participants_added = 0;
  metrics.messages_sent = 0;
  metrics.api_calls = 0;
  metrics.startTime = Date.now();

  res.json({ message: 'Data and metrics reset' });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Twilio Load Stub' });
});

const PORT = process.env.TWILIO_STUB_PORT || 3001;
app.listen(PORT, () => {
  console.log(`Twilio Load Stub listening on port ${PORT}`);
  console.log('Optimized for load testing - in-memory storage with minimal latency');
  console.log(`Memory efficient: Using Maps for O(1) lookups`);
});
