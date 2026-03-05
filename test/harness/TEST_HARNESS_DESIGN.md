# Twilio-DialogFlow CX Connector Test Harness Design

## Overview

The test harness is designed to validate the agent handover functionality in the Twilio-DialogFlow CX Connector. It simulates Twilio Conversations API webhooks and DialogFlow responses to test various conversation scenarios, especially focusing on the handover from virtual agent to human agents.

## Design Goals

1. **End-to-End Testing**: Test the complete flow from conversation creation to agent handover
2. **Scenario-based Testing**: Enable the definition of complex conversation scenarios as JSON files
3. **Simulated Dependencies**: Provide a stub for DialogFlow CX to avoid external dependencies
4. **Ease of Use**: Simple scripts to run the tests with minimal setup
5. **Extensibility**: Easy to add new scenarios without code changes

## Architecture

The test harness consists of three main components:

### 1. Webhook Harness (`webhookHarness.js`)

This is the core component that sends simulated webhooks to the connector:

- Reads scenario files from the `scenarios` directory
- Sequentially sends webhooks according to the scenario steps
- Reports results and generates a summary

### 2. DialogFlow CX Stub (`dialogflowStub.js`)

A lightweight Express server that simulates DialogFlow CX responses:

- Responds to `detectIntent` requests
- Recognizes trigger words to detect specific intents
- Simulates handover signals in responses (for agent handover scenarios)
- Includes customizable response templates

### 3. Test Scenarios

JSON files defining different conversation flows:

- `agent-handover-scenario.json`: Tests escalation to a human agent
- `virtual-agent-only-scenario.json`: Tests non-escalated conversations
- `direct-api-handover-scenario.json`: Tests direct API-based handover

## Key Scenarios

### Agent Handover Scenario Flow

1. Conversation is created (webhook to `/webhook/conversation`)
2. Customer sends a greeting (webhook to `/webhook/message`)
3. Customer requests a human agent (webhook to `/webhook/message`)
   - DialogFlow stub detects human agent keywords
   - DialogFlow response includes handover signal
   - Connector detects handover request and processes it
4. Human agent joins the conversation (webhook to `/webhook/participant`)
5. Human agent sends a message (webhook to `/webhook/message`)

### Virtual Agent Only Scenario Flow

1. Conversation is created (webhook to `/webhook/conversation`)
2. Customer sends a greeting (webhook to `/webhook/message`)
3. Customer asks questions (webhooks to `/webhook/message`)
4. Customer thanks the bot (webhook to `/webhook/message`)
5. Customer says goodbye (webhook to `/webhook/message`)
   - No handover signals are triggered
   - Conversation stays with the virtual agent

### Direct API Handover Scenario Flow

1. Conversation is created (webhook to `/webhook/conversation`)
2. Customer sends a message (webhook to `/webhook/message`)
3. External system directly triggers handover (API call to `/agent-handover`)
   - Bypasses DialogFlow detection of handover intent
   - Tests direct API handover functionality
4. Human agent joins (webhook to `/webhook/participant`)
5. Human agent and customer exchange messages (webhooks to `/webhook/message`)

## Test Environment Setup

The `setupTestEnv.js` script configures the test environment:

- Backs up the current `.env` file
- Modifies environment variables to use the DialogFlow stub
- Restores the original environment after testing

## Running Tests

The `run-tests.sh` script orchestrates the testing process:

1. Sets up the test environment
2. Starts the connector in the background
3. Starts the DialogFlow stub in the background
4. Runs the webhook harness with all scenarios
5. Shuts down processes and restores the environment
6. Reports test results

## Extending the Test Harness

### Adding New Scenarios

1. Create a new JSON file in the `scenarios` directory
2. Follow the existing format with `name`, `description`, and `steps`
3. Define the webhook payloads for each step in the conversation flow
4. Add delay between steps if needed with `additionalDelay`

### Modifying DialogFlow Stub Behavior

To add new intent triggers or responses:

1. Add to the `INTENT_TRIGGERS` object in `dialogflowStub.js`
2. Add new response templates to the `RESPONSES` object

### Adding New Test Features

The test harness can be extended with:

- More complex conversation patterns
- Error scenarios and recovery testing
- Performance and load testing
- Random conversation simulations

This test harness provides a comprehensive solution for testing the Twilio-DialogFlow CX Connector's agent handover functionality. It enables automated testing of various conversation scenarios without requiring actual Twilio or DialogFlow services.