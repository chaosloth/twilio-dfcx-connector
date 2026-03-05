/**
 * k6 Load Test: Spike Test
 *
 * Tests behavior under sudden load increase
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

export const options = {
  scenarios: {
    spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },    // Baseline
        { duration: '30s', target: 500 },  // Spike up
        { duration: '1m', target: 500 },   // Sustain spike
        { duration: '30s', target: 50 },   // Drop back
        { duration: '2m', target: 50 },    // Recover
        { duration: '30s', target: 500 },  // Spike again
        { duration: '1m', target: 500 },   // Sustain
        { duration: '30s', target: 50 },   // Drop
        { duration: '2m', target: 50 },    // Recover
        { duration: '30s', target: 0 },    // Ramp down
      ],
    },
  },
  thresholds: {
    'http_req_duration': ['p(95)<500'],  // Relaxed during spikes
    'http_req_failed': ['rate<0.05'],    // Allow 5% error during spikes
    'errors': ['rate<0.05'],
  },
};

const BASE_URL = __ENV.CONNECTOR_URL || 'http://localhost:3000';

export default function () {
  const conversationSid = `CH${Date.now()}${__VU}${__ITER}`;

  // Simple message flow
  const res = http.post(
    `${BASE_URL}/webhook/message`,
    JSON.stringify({
      EventType: 'onMessageAdded',
      ConversationSid: conversationSid,
      MessageSid: `IM${Date.now()}`,
      Author: 'customer',
      Body: 'Hello',
      Index: 0,
      Attributes: '{}',
      DateCreated: new Date().toISOString()
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );

  const success = check(res, {
    'status is 200': (r) => r.status === 200,
  });

  errorRate.add(!success);

  sleep(0.5);
}
