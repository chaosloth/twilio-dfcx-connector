/**
 * k6 Load Test: Conversation Setup Endpoint
 *
 * Tests /conversation/setup with custom parameters
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const setupDuration = new Trend('setup_duration');

export const options = {
  scenarios: {
    constant_load: {
      executor: 'constant-vus',
      vus: 100,
      duration: '10m',
    },
  },
  thresholds: {
    'http_req_duration': ['p(95)<400'],
    'http_req_failed': ['rate<0.01'],
    'errors': ['rate<0.01'],
  },
};

const BASE_URL = __ENV.CONNECTOR_URL || 'http://localhost:3000';

export default function () {
  const conversationSid = `CH${Date.now()}${__VU}${__ITER}`;

  // Call /conversation/setup with custom parameters
  const setupStart = Date.now();
  const setupRes = http.post(
    `${BASE_URL}/conversation/setup`,
    JSON.stringify({
      ConversationSid: conversationSid,
      text: 'I need help with my account',
      ExecutionSid: `FN${Date.now()}`,
      FlowSid: 'FW00000000000000000000000000000000',
      userId: `user-${__VU}-${__ITER}`,
      accountType: 'premium',
      language: 'en-US'
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  setupDuration.add(Date.now() - setupStart);

  const setupSuccess = check(setupRes, {
    'setup successful': (r) => r.status === 200,
    'bot added': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.data && body.data.botAdded === true;
      } catch {
        return false;
      }
    },
    'webhook configured': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.data && body.data.webhookConfigured === true;
      } catch {
        return false;
      }
    },
    'dialogflow triggered': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.data && body.data.dialogflowTriggered === true;
      } catch {
        return false;
      }
    },
  });

  errorRate.add(!setupSuccess);

  // Simulate user interaction after setup
  sleep(2);

  // Send a follow-up message
  const msgRes = http.post(
    `${BASE_URL}/webhook/message`,
    JSON.stringify({
      EventType: 'onMessageAdded',
      ConversationSid: conversationSid,
      MessageSid: `IM${Date.now()}001`,
      Author: 'customer',
      Body: 'What are my account details?',
      Index: 1,
      Attributes: '{}',
      DateCreated: new Date().toISOString()
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  const msgSuccess = check(msgRes, {
    'follow-up message sent': (r) => r.status === 200,
  });
  errorRate.add(!msgSuccess);

  sleep(1);
}
