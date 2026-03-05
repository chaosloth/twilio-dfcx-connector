/**
 * k6 Load Test: Basic Conversation Flow
 *
 * Tests typical message exchange with DialogFlow
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const conversationSetupDuration = new Trend('conversation_setup_duration');
const messageDuration = new Trend('message_duration');

// Configuration
export const options = {
  scenarios: {
    // Scenario 1: Ramp-up test
    rampup: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '2m', target: 50 },   // Ramp to 50
        { duration: '3m', target: 200 },  // Ramp to 200
        { duration: '5m', target: 500 },  // Ramp to 500
        { duration: '5m', target: 500 },  // Sustain 500
        { duration: '2m', target: 0 },    // Ramp down
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    'http_req_duration': ['p(95)<300'],  // 95% of requests under 300ms
    'http_req_failed': ['rate<0.01'],    // Error rate under 1%
    'errors': ['rate<0.01'],
  },
};

const BASE_URL = __ENV.CONNECTOR_URL || 'http://localhost:3000';

export default function () {
  const conversationSid = `CH${Date.now()}${__VU}${__ITER}`;

  // Step 1: Create conversation
  const createConvStart = Date.now();
  const createConvRes = http.post(
    `${BASE_URL}/webhook/conversation`,
    JSON.stringify({
      EventType: 'onConversationAdded',
      ConversationSid: conversationSid,
      AccountSid: 'AC00000000000000000000000000000000',
      ChatServiceSid: 'IS00000000000000000000000000000000',
      FriendlyName: `Load Test ${conversationSid}`,
      DateCreated: new Date().toISOString(),
      Attributes: '{}'
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  conversationSetupDuration.add(Date.now() - createConvStart);

  const createSuccess = check(createConvRes, {
    'conversation created': (r) => r.status === 200,
  });
  errorRate.add(!createSuccess);

  sleep(0.5); // Small delay between operations

  // Step 2: Send initial message
  const msg1Start = Date.now();
  const msg1Res = http.post(
    `${BASE_URL}/webhook/message`,
    JSON.stringify({
      EventType: 'onMessageAdded',
      ConversationSid: conversationSid,
      MessageSid: `IM${Date.now()}001`,
      Author: 'customer',
      Body: 'Hello, I need help',
      Index: 0,
      Attributes: '{}',
      DateCreated: new Date().toISOString()
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  messageDuration.add(Date.now() - msg1Start);

  const msg1Success = check(msg1Res, {
    'message 1 sent': (r) => r.status === 200,
  });
  errorRate.add(!msg1Success);

  sleep(1); // Simulate user reading response

  // Step 3: Send follow-up message
  const msg2Start = Date.now();
  const msg2Res = http.post(
    `${BASE_URL}/webhook/message`,
    JSON.stringify({
      EventType: 'onMessageAdded',
      ConversationSid: conversationSid,
      MessageSid: `IM${Date.now()}002`,
      Author: 'customer',
      Body: 'Can you help me with my account?',
      Index: 1,
      Attributes: '{}',
      DateCreated: new Date().toISOString()
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  messageDuration.add(Date.now() - msg2Start);

  const msg2Success = check(msg2Res, {
    'message 2 sent': (r) => r.status === 200,
  });
  errorRate.add(!msg2Success);

  sleep(1); // Simulate user think time
}

export function handleSummary(data) {
  return {
    'summary.json': JSON.stringify(data),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}

function textSummary(data, options) {
  const indent = options.indent || '';
  const enableColors = options.enableColors || false;

  let output = '\n';
  output += `${indent}Test Summary:\n`;
  output += `${indent}  Scenarios: ${Object.keys(data.metrics).length}\n`;
  output += `${indent}  Total Requests: ${data.metrics.http_reqs?.values.count || 0}\n`;
  output += `${indent}  Failed Requests: ${data.metrics.http_req_failed?.values.rate || 0}\n`;
  output += `${indent}  Request Duration (p95): ${data.metrics.http_req_duration?.values['p(95)']?.toFixed(2) || 0}ms\n`;
  output += `${indent}  RPS: ${(data.metrics.http_reqs?.values.rate || 0).toFixed(2)}\n`;

  return output;
}
