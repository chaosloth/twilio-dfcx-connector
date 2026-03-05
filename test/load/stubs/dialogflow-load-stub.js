/**
 * DialogFlow CX Load Testing Stub
 *
 * High-performance stub for load testing with minimal overhead
 */

const express = require('express');

const app = express();
app.use(express.json());

// Metrics
const metrics = {
  requests: 0,
  handovers: 0,
  startTime: Date.now()
};

// Fast random response selector
const responses = {
  greeting: ['Hello! How can I help?', 'Hi there!', 'Welcome!'],
  help: ['I can assist you.', 'What do you need?', 'How can I help?'],
  fallback: ['I understand.', 'Go on.', 'Tell me more.']
};

const getRandomResponse = (type) => {
  const arr = responses[type] || responses.fallback;
  return arr[Math.floor(Math.random() * arr.length)];
};

// Simulate network latency (10-50ms)
const simulateLatency = () => {
  return new Promise(resolve => {
    const delay = 10 + Math.random() * 40;
    setTimeout(resolve, delay);
  });
};

// Main detectIntent endpoint
app.post('/detectIntent', async (req, res) => {
  metrics.requests++;

  // Simulate processing time
  await simulateLatency();

  const { queryInput, queryParams } = req.body;
  const text = queryInput?.text?.text || '';
  const sessionParams = queryParams?.parameters || {};

  // Detect intent from text
  let intent = 'fallback';
  let responseType = 'fallback';
  let shouldHandover = false;

  if (/hello|hi|hey/i.test(text)) {
    intent = 'greeting';
    responseType = 'greeting';
  } else if (/help|assist/i.test(text)) {
    intent = 'help';
    responseType = 'help';
  } else if (/human|agent|transfer|escalate|supervisor/i.test(text)) {
    intent = 'human.agent.transfer';
    responseType = 'help';
    shouldHandover = true;
    metrics.handovers++;
  }

  // Build response messages
  const responseMessages = [{
    text: {
      text: [shouldHandover ? "I'll connect you with an agent." : getRandomResponse(responseType)]
    }
  }];

  // Add handover payloads if needed
  if (shouldHandover) {
    responseMessages.push({
      liveAgentHandoff: {
        metadata: {}
      }
    });
    responseMessages.push({
      payload: {
        handover: true,
        reason: 'Customer requested agent',
        message: "Connecting you with an agent."
      }
    });
  }

  // Fast response construction
  res.json({
    responseId: `load-${metrics.requests}-${Date.now()}`,
    queryResult: {
      text,
      languageCode: 'en',
      responseMessages,
      intent: {
        name: `projects/load-test/intents/${intent}`,
        displayName: intent
      },
      intentDetectionConfidence: 0.95,
      parameters: sessionParams
    }
  });
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  const uptime = (Date.now() - metrics.startTime) / 1000;
  const rps = metrics.requests / uptime;

  res.json({
    ...metrics,
    uptime: uptime.toFixed(2),
    rps: rps.toFixed(2)
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'DialogFlow Load Stub' });
});

// Reset metrics
app.post('/reset', (req, res) => {
  metrics.requests = 0;
  metrics.handovers = 0;
  metrics.startTime = Date.now();
  res.json({ message: 'Metrics reset' });
});

const PORT = process.env.DIALOGFLOW_STUB_PORT || 5001;
app.listen(PORT, () => {
  console.log(`DialogFlow Load Stub listening on port ${PORT}`);
  console.log('Optimized for load testing - minimal latency and overhead');
});
