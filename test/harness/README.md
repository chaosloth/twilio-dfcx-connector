# Twilio-DialogFlow CX Connector Test Harness

This directory contains a test harness for simulating Twilio Conversations API webhooks and testing the connector's functionality, including agent handover flows.

## ⚠️ Important: No .env File Modification

**The test harness does NOT modify your `.env` file.** All test configuration is done through:
- `.env.test` file (optional, for test-specific config)
- `.env.dialogflow` file (optional, for real DialogFlow testing)
- Environment variables (exported before running tests)

Your main `.env` file is never touched, moved, backed up, or modified by any test script.

## Components

1. **Webhook Harness (`webhookHarness.js`)**: Sends simulated Twilio Conversations API webhooks to the connector according to predefined scenarios.
2. **DialogFlow Stub (`dialogflowStub.js`)**: A simple server that simulates DialogFlow CX responses, supporting both normal conversations and handover triggers.
3. **Scenario Files**: JSON files in the `scenarios` directory that define different conversation flows.

## Available Scenarios

1. **Agent Handover Scenario** (`agent-handover-scenario.json`): Tests a conversation that gets escalated to a human agent via DialogFlow handover detection. Verifies that the connector properly removes DialogFlow webhook and adds Studio webhook.
2. **Virtual Agent Only Scenario** (`virtual-agent-only-scenario.json`): Tests a conversation that remains with the virtual agent without escalation. Verifies normal DialogFlow conversation flow.
3. **Studio Flow Integration Scenario** (`studio-flow-integration-scenario.json`): Tests Studio Flow integration using the `/conversation/setup` endpoint with custom parameters (ExecutionSid, FlowSid, userId, accountType). Verifies parameter storage and handover to Studio Flow.

## Prerequisites

- Node.js and npm installed
- Dependencies will be installed automatically by the test scripts

## Environment Configuration

⚠️ **IMPORTANT**: The test harness **DOES NOT** modify your `.env` file.

### Option 1: Use .env.test file (Recommended)

Create a `.env.test` file in the project root with your test configuration:

```bash
# Copy the example file
cp .env.test.example .env.test

# Edit as needed (or use the defaults)
```

The test scripts will automatically load `.env.test` if it exists.

### Option 2: Use existing environment

The test scripts will use sensible defaults if no `.env.test` file exists:
- DialogFlow stub at `http://localhost:5001`
- Connector at `http://localhost:3000`
- Test Twilio credentials (no real API calls)
- Signature validation disabled

### Option 3: Export environment variables

```bash
export DIALOGFLOW_ENDPOINT=http://localhost:5001
export DISABLE_SIGNATURE_VALIDATION=true
./test/harness/run-tests.sh
```

## Usage

### Quick Start - Run All Tests

Run the complete test suite with DialogFlow stub:

```bash
cd test/harness
./run-tests.sh
```

This script will:
1. Load `.env.test` if it exists (or use defaults)
2. Start the connector with test configuration
3. Start the DialogFlow stub
4. Run all test scenarios
5. Clean up and report results

**Your `.env` file is never modified.**

### Run Individual Scenarios

To run a specific test scenario manually:

```bash
# Start DialogFlow stub
node dialogflowStub.js

# In another terminal, start the connector
cd ../..
npm run dev

# In another terminal, run specific scenario
cd test/harness
node webhookHarness.js agent-handover-scenario.json
```

### Run with Custom Connector URL

```bash
node webhookHarness.js --url=https://your-connector-url.com
```

### Run with Real DialogFlow CX

To test with a real DialogFlow agent:

1. Create `.env.dialogflow` with your credentials:
   ```bash
   cp .env.dialogflow.example .env.dialogflow
   # Edit with your real DialogFlow credentials
   ```

2. Run the DialogFlow test script:
   ```bash
   ./run-dialogflow-tests.sh
   ```

This uses a Twilio stub and connects to your real DialogFlow agent.

### Understanding Test Scenario Files

Test scenarios are defined in JSON files with the following structure:

```json
{
  "name": "scenario-name",
  "description": "Scenario description",
  "steps": [
    {
      "description": "Step description",
      "endpoint": "/webhook/endpoint",
      "webhook": {
        // Webhook payload
      },
      "additionalDelay": 1000 // Optional delay in ms
    }
  ]
}
```

### Scenario Outputs

The test harness will:
1. Print each webhook as it's sent
2. Show the server's response
3. Indicate success or failure
4. Generate a summary of all executed scenarios

## Creating New Test Scenarios

To create a new test scenario:

1. Create a new JSON file in the `scenarios` directory
2. Follow the structure shown above
3. Ensure the webhook payloads match the expected Twilio format
4. Run your new scenario using the test harness

## Trigger Words for DialogFlow Stub

The DialogFlow stub server recognizes specific keywords to trigger different intents:

- **Human Agent Request** (`human.agent.transfer`): "human", "agent", "person", "speak", "talk to someone", "representative"
- **Escalation** (`small_talk.agent_hand_off`): "escalate", "supervisor", "manager"
- **Greeting**: "hello", "hi", "hey", "greetings"
- **Goodbye**: "bye", "goodbye", "see you", "farewell"
- **Thanks**: "thank", "thanks", "appreciate"
- **Help**: "help", "assist", "support"

Any unmatched input will trigger the fallback intent.

**Note**: Both handover intents (`human.agent.transfer` and `small_talk.agent_hand_off`) will trigger the same handover flow, simulating the `DIALOGFLOW_HANDOFF_INTENTS` environment variable functionality.
## Migration from Old Test Scripts

**Previous versions** of the test harness included `setupTestEnv.js` and `setupRealDialogflowEnv.js` scripts that modified your `.env` file. These have been **deprecated and removed**.

### What Changed

**OLD Approach (Deprecated):**
```bash
# Old scripts that modified .env
node setupTestEnv.js        # Modified .env file
./run-tests.sh              # Ran tests
node setupTestEnv.js --restore  # Restored .env
```

**NEW Approach:**
```bash
# Create .env.test once (optional)
cp .env.test.example .env.test

# Run tests - your .env is never touched
./run-tests.sh
```

### Benefits of New Approach

1. **Safe**: Never modifies your working `.env` file
2. **Simple**: No backup/restore needed
3. **Flexible**: Easy to switch between test configs
4. **Isolated**: Test config separate from dev config

### If You Have Old Backup Files

Old test scripts may have created backup files. You can safely delete them:

```bash
# Remove old backup files (if they exist)
rm -f ../../.env.test.backup
rm -f ../../.env.dialogflow.backup
```

### Deprecated Scripts

The following scripts have been deprecated and renamed:
- `setupTestEnv.js` → `setupTestEnv.js.deprecated.old`
- `setupRealDialogflowEnv.js` → `setupRealDialogflowEnv.js.deprecated.old`

These files will not run and can be deleted.
