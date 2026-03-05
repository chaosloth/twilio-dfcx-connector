# Test Harness Updates - March 2026

This document summarizes the updates made to the test harness to align with recent connector changes.

## Changes Made to the Connector

### 1. Removed Agent-Joined Notifications
- Removed `handleAgentJoined()` method from conversationService
- Simplified `handleParticipantAdded()` to only log at debug level
- No longer sends automated "agent has joined" messages to customers

### 2. Removed Direct Agent Handover Endpoint
- Removed `POST /agent-handover` endpoint
- All handovers now go through DialogFlow detection → Studio Flow webhook

### 3. Optimized Conversation Setup
- `initializeConversation()` now generates and stores dialogflowSessionId upfront
- Custom parameters stored in single atomic update with dialogflowSessionId
- `triggerWelcomeMessage()` accepts sessionId and customParameters as parameters
- Eliminated 3 unnecessary API calls during setup

### 4. Enhanced Handover Flow
- Added `xTwilioWebhookEnabled: true` to handover message
- Studio webhook added BEFORE sending handover message
- Studio Flow receives onMessageAdded event for handover message
- Support for configurable handoff intents via `DIALOGFLOW_HANDOFF_INTENTS`

### 5. Studio Flow Integration
- `/conversation/setup` endpoint supports custom parameters
- All parameters except `conversationSid` and `text` stored as custom DialogFlow parameters
- Custom parameters passed to every `detectIntent` call
- Studio webhook removal on conversation re-initialization

## Test Harness Updates

### Updated Scenarios

#### 1. Agent Handover Scenario (`agent-handover-scenario.json`)
**Changes:**
- Removed participant added step (agent joining)
- Removed agent message step
- Scenario now ends after customer requests handover
- Tests DialogFlow handover detection and webhook switching

**What it Tests:**
- Conversation creation via webhook
- Customer messages routed to DialogFlow
- Handover request detection
- DialogFlow webhook removal
- Studio webhook addition (when STUDIO_FLOW_SID is configured)

#### 2. Virtual Agent Only Scenario (`virtual-agent-only-scenario.json`)
**Changes:**
- No changes needed
- Still tests normal conversation flow without handover

**What it Tests:**
- DialogFlow conversation flow
- Multiple message exchanges
- No handover triggers

#### 3. NEW: Studio Flow Integration Scenario (`studio-flow-integration-scenario.json`)
**Purpose:**
- Tests `/conversation/setup` endpoint
- Tests custom parameter storage and passing
- Tests handover with Studio Flow context

**What it Tests:**
- Conversation initialization via API with custom parameters
- Custom parameters (ExecutionSid, FlowSid, userId, accountType) stored
- Parameters passed to DialogFlow on every request
- Handover triggers Studio webhook

**Steps:**
1. Studio Flow calls `/conversation/setup` with custom params
2. Customer sends follow-up message
3. Customer requests handover
4. Connector switches to Studio webhook

### Removed Scenarios

#### Direct API Handover Scenario (DELETED)
**Reason:** The `/agent-handover` endpoint no longer exists

**Replacement:** Use Studio Flow Integration Scenario instead, which tests the new handover flow through DialogFlow detection

### DialogFlow Stub Updates

#### Added Features:
1. **New Handoff Intent**: `small_talk.agent_hand_off`
   - Triggered by: "escalate", "supervisor", "manager"
   - Tests configurable handoff intents

2. **Custom Parameters Logging**
   - Logs received custom parameters
   - Returns parameters in response for verification

3. **Enhanced Response**
   - Returns custom parameters in `queryResult.parameters`
   - Allows verification that parameters flow through correctly

#### Intent Triggers:
- `human.agent.transfer`: "human", "agent", "person", "speak", "talk to someone", "representative"
- `small_talk.agent_hand_off`: "escalate", "supervisor", "manager"
- `greeting`: "hello", "hi", "hey", "greetings"
- `goodbye`: "bye", "goodbye", "see you", "farewell"
- `thanks`: "thank", "thanks", "appreciate"
- `help`: "help", "assist", "support"

Both handoff intents include:
- `liveAgentHandoff` response message
- Custom payload with `handover: true`

## Running the Tests

### Prerequisites
```bash
cd test/harness
npm install
```

### Start DialogFlow Stub
```bash
node dialogflowStub.js
```

### Configure Connector Environment
```bash
# Point to DialogFlow stub
export DIALOGFLOW_ENDPOINT=http://localhost:5001

# Configure Studio Flow SID (for handover testing)
export STUDIO_FLOW_SID=FWxxxxx

# Configure handoff intents
export DIALOGFLOW_HANDOFF_INTENTS=small_talk.agent_hand_off,human.agent.transfer

# Disable signature validation for testing
export DISABLE_SIGNATURE_VALIDATION=true
```

### Run All Tests
```bash
node webhookHarness.js
```

### Run Specific Test
```bash
node webhookHarness.js studio-flow-integration-scenario.json
```

## Expected Results

### Agent Handover Scenario
- ✓ Conversation created
- ✓ Customer greeting processed by DialogFlow
- ✓ Customer requests handover
- ✓ DialogFlow detects handover intent
- ✓ Connector removes DialogFlow webhook
- ✓ Connector adds Studio webhook (if configured)
- ✓ Handover message sent with webhook enabled

### Virtual Agent Only Scenario
- ✓ All messages processed by DialogFlow
- ✓ No handover triggered
- ✓ DialogFlow webhook remains active

### Studio Flow Integration Scenario
- ✓ `/conversation/setup` endpoint returns 200
- ✓ Custom parameters stored in conversation attributes
- ✓ DialogFlow receives custom parameters
- ✓ Initial message sent from DialogFlow
- ✓ Follow-up messages include custom parameters
- ✓ Handover switches to Studio webhook

## Verification Points

### For Each Scenario:
1. **Check Logs** - Verify custom parameters are logged
2. **Check Responses** - Verify 200 status codes
3. **Check DialogFlow Stub** - Verify parameters received
4. **Check Handover Flow** - Verify webhook switching

### Custom Parameters Verification:
1. Check connector logs for "Stored custom parameters"
2. Check DialogFlow stub logs for "Custom parameters received"
3. Verify parameters appear in every detectIntent call after setup

### Handover Verification:
1. Check for "Studio webhook added for handover" log
2. Check for "DialogFlow webhook removed" log
3. Verify handover message sent with xTwilioWebhookEnabled

## Troubleshooting

### Common Issues:

**Issue**: Custom parameters not received by DialogFlow
- **Solution**: Check that parameters are being stored in conversation attributes
- **Verification**: Add debug logging in `getConversationAttributes()`

**Issue**: Handover doesn't trigger
- **Solution**: Ensure message contains trigger words
- **Solution**: Check `DIALOGFLOW_HANDOFF_INTENTS` configuration

**Issue**: Studio webhook not added
- **Solution**: Verify `STUDIO_FLOW_SID` is configured
- **Solution**: Check logs for "STUDIO_FLOW_SID not configured" warning

**Issue**: Messages not routed after handover
- **Solution**: Verify DialogFlow webhook was removed
- **Solution**: Verify Studio webhook was added successfully
- **Solution**: Check that handover message has xTwilioWebhookEnabled set

## Future Enhancements

Potential test improvements:
1. Add scenario for conversation re-initialization (removing existing Studio webhook)
2. Add scenario testing multiple concurrent conversations
3. Add scenario testing various handoff intent patterns
4. Add assertions to verify actual webhook state changes
5. Add integration with real Studio Flow (not just stub)
