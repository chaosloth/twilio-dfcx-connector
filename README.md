# Twilio-Dialogflow CX Connector

A TypeScript-based connector that integrates Twilio's communication platform with Google's Dialogflow CX conversational AI. The connector facilitates the exchange of messages between Twilio's Conversations API and Dialogflow CX virtual agents, with support for escalating conversations to human agents when needed.

## Features

- **API Integration**: Connect Twilio Conversations API with Google Dialogflow CX API
- **Message Transformation**: Convert messages between Twilio and Dialogflow CX formats
- **Conversation Context**: Maintain conversation state and context using Twilio Conversations attributes
- **Agent Handover**: Detect handover signals from Dialogflow and integrate with Studio Flow for agent routing
- **Conversation Management**: Manage conversation participants and webhooks
- **Conversation Setup API**: Initialize conversations with bot, trigger DialogFlow, and pass custom parameters
- **Studio Flow Integration**: Hand off conversations to Studio Flow for agent routing and orchestration
- **Error Handling**: Robust error handling and logging for operational visibility

## System Architecture

The connector follows a modular architecture with services for handling Twilio interactions, Dialogflow CX interactions, and the overall conversation flow. All conversation state is stored in Twilio's Conversations API, making the connector stateless and horizontally scalable.

```mermaid
graph TB
    subgraph "Communication Layer"
        Customer[Customer]
        Twilio[Twilio Conversations API]
    end

    subgraph "Connector Layer"
        Connector[Twilio-DFCX Connector]
        TWService[Twilio Service]
        DFService[Dialogflow Service]
        ConvService[Conversation Service]
    end

    subgraph "AI & Orchestration"
        Dialogflow[Dialogflow CX Virtual Agent]
        Studio[Studio Flow]
    end

    subgraph "Human Support"
        Agent[Human Agents]
    end

    subgraph "Operations"
        Logs[Logs & Monitoring]
    end

    Customer <-->|Messages| Twilio
    Twilio <-->|Webhooks & API| Connector
    Connector --> TWService
    Connector --> DFService
    Connector --> ConvService
    DFService <-->|detectIntent API| Dialogflow
    TWService <-->|Conversations API| Twilio
    Connector -->|Handover Webhook| Studio
    Studio --> Agent
    Agent -->|Join Conversation| Twilio
    Connector --> Logs

    style Connector fill:#4285f4,stroke:#333,stroke-width:2px,color:#fff
    style Dialogflow fill:#f4b400,stroke:#333,stroke-width:2px
    style Studio fill:#0d122b,stroke:#333,stroke-width:2px,color:#fff
```

**Key Architectural Features:**
- **Stateless Design**: All conversation state stored in Twilio Conversations API attributes
- **Horizontal Scalability**: Deploy multiple instances behind a load balancer
- **Service-Oriented**: Modular services for Twilio, Dialogflow, and conversation management
- **Event-Driven**: Webhook-based architecture for real-time message processing
- **Studio Integration**: Seamless handover to Studio Flow for agent routing

## Conversation Flows

### Conversation Setup from Studio Flow

This sequence diagram shows how Studio Flow initializes a conversation with the connector:

```mermaid
sequenceDiagram
    participant Customer
    participant Studio as Studio Flow
    participant Connector as Twilio-DFCX Connector
    participant Twilio as Twilio Conversations
    participant Dialogflow as Dialogflow CX

    Customer->>Studio: Send initial message
    Note over Studio: Trigger: onMessageAdded

    Studio->>Connector: POST /conversation/setup
    Note over Studio,Connector: Required: ConversationSid, text<br>Optional: Any custom parameters<br>{<br>  "text": "{{trigger.conversation.Body}}",<br>  "ConversationSid": "{{trigger.conversation.ConversationSid}}",<br>  "ExecutionSid": "{{flow.sid}}",<br>  "FlowSid": "{{flow.flow_sid}}"<br>}

    Connector->>Connector: initializeConversation()
    Note over Connector: Runs in parallel:<br>1. Add bot participant<br>2. Setup webhook<br>3. Store custom parameters

    par Initialize Conversation
        Connector->>Twilio: addConversationParticipant("bot")
        Connector->>Twilio: Remove existing Studio webhooks (if any)
        Connector->>Twilio: Add DialogFlow webhook (/webhook/message)
        Connector->>Twilio: Store custom parameters as attributes
        Note over Connector,Twilio: Custom params available in DialogFlow context:<br>{ ExecutionSid, FlowSid, ... }
    end

    Connector->>Connector: triggerWelcomeMessage()

    Connector->>Twilio: getConversationAttributes()
    Note over Connector,Twilio: Fetch custom parameters

    Connector->>Dialogflow: detectIntent(text, customParameters)
    Note over Connector,Dialogflow: sessionId: "CH123"<br>message: "I need help"<br>parameters: { ExecutionSid, FlowSid, ... }

    Dialogflow->>Connector: Response
    Note over Dialogflow,Connector: text: "How can I help you today?"

    Connector->>Twilio: sendMessage()
    Note over Connector,Twilio: message: "How can I help you today?"<br>author: "system"

    Connector->>Studio: HTTP 200 OK
    Note over Connector,Studio: {<br>  "status": "success",<br>  "data": {<br>    "botAdded": true,<br>    "webhookConfigured": true,<br>    "customParametersStored": true,<br>    "dialogflowTriggered": true<br>  }<br>}

    Note over Twilio: DialogFlow webhook handles<br>all subsequent messages<br>until handover is triggered

    Customer->>Twilio: Send follow-up message
    Twilio->>Connector: Webhook: onMessageAdded
    Connector->>Dialogflow: detectIntent(message, customParameters)
    Note over Connector,Dialogflow: Custom params passed to every request
```

### Successful Agent Handover

The following sequence diagram illustrates a successful agent handover flow with Studio integration:

```mermaid
sequenceDiagram
    participant Customer
    participant Twilio as Twilio Conversations
    participant Connector as Twilio-DFCX Connector
    participant Dialogflow as Dialogflow CX
    participant Studio as Studio Flow
    participant Agent as Human Agent

    Customer->>Twilio: Send message
    Twilio->>Connector: Webhook: onMessageAdded
    Note over Connector: conversationSid: "CH123"<br>author: "customer"<br>body: "I need to speak with a human"

    Connector->>Dialogflow: detectIntent(message, customParameters)
    Note over Connector,Dialogflow: sessionId: "twilio-dfcx-1234"<br>message: "I need to speak with a human"<br>parameters: { ExecutionSid, FlowSid, ... }

    Dialogflow->>Connector: Response with handover signal
    Note over Dialogflow,Connector: Handover detected via:<br>- liveAgentHandoff message<br>- payload: { handover: true }<br>- intent matching DIALOGFLOW_HANDOFF_INTENTS

    Connector->>Connector: isHandoverRequested() = true
    Connector->>Connector: handleAgentHandover()

    Connector->>Twilio: updateConversationAttributes()
    Note over Connector,Twilio: Store handover data:<br>{ handoverRequested: true,<br>handoverTimestamp,<br>dialogflowContext: { sessionId, lastIntent, parameters } }

    Connector->>Twilio: removeConversationWebhook()
    Note over Connector,Twilio: Remove DialogFlow webhook<br>(stops bot responses)

    Connector->>Twilio: addConversationWebhook()
    Note over Connector,Twilio: Add Studio webhook:<br>target: "studio"<br>flowSid: STUDIO_FLOW_SID<br>filter: ["onMessageAdded"]

    Connector->>Twilio: sendMessage(message, enableWebhook=true)
    Note over Connector,Twilio: Send handover message:<br>"I'm connecting you with a human agent"<br>xTwilioWebhookEnabled: true

    Twilio->>Studio: Webhook: onMessageAdded
    Note over Studio: Studio Flow receives handover message<br>and routes to agent queue

    Studio->>Agent: Route to agent (TaskRouter/Flex)
    Agent->>Twilio: Join conversation
    Twilio->>Customer: Agent message
    Customer->>Twilio: Customer response
    Twilio->>Studio: Webhook: onMessageAdded
    Studio->>Agent: Forward to agent
```

### Unsuccessful Handover (Missing Studio Flow Configuration)

⚠️ **IMPORTANT**: This scenario represents a misconfiguration. Always configure `STUDIO_FLOW_SID` for production use.

```mermaid
sequenceDiagram
    participant Customer
    participant Twilio as Twilio Conversations
    participant Connector as Twilio-DFCX Connector
    participant Dialogflow as Dialogflow CX

    Customer->>Twilio: Send message
    Twilio->>Connector: Webhook: onMessageAdded
    Note over Connector: conversationSid: "CH123"<br>author: "customer"<br>body: "I need to speak with a human"

    Connector->>Dialogflow: detectIntent()
    Note over Connector,Dialogflow: sessionId: "twilio-dfcx-1234"<br>message: "I need to speak with a human"

    Dialogflow->>Connector: Response with handover signal
    Note over Dialogflow,Connector: Handover detected

    Connector->>Connector: isHandoverRequested() = true
    Connector->>Connector: handleAgentHandover()

    Connector->>Twilio: updateConversationAttributes()
    Note over Connector,Twilio: Store handover data

    Connector->>Twilio: removeConversationWebhook()
    Note over Connector,Twilio: Remove DialogFlow webhook

    Connector->>Connector: Check STUDIO_FLOW_SID
    Note over Connector: STUDIO_FLOW_SID not configured!<br>⚠️ WARNING logged

    Connector->>Twilio: sendMessage(message, enableWebhook=true)
    Note over Connector,Twilio: Send handover message<br>but NO webhook to receive it

    Note over Connector: ❌ Handover FAILED<br>DialogFlow stopped responding<br>No Studio webhook added<br>Conversation is orphaned<br><br>Manual intervention required
```

## Installation

### Prerequisites

- Node.js (version 18+)
- npm (version 7+)
- A Twilio account with API credentials
- A Google Cloud project with Dialogflow CX configured
- Valid Google Cloud credentials (service account)

### Step 1: Clone the Repository

```bash
# Clone the repository
git clone <repository-url>
cd twilio-dfcx-connector
```

### Step 2: Install Dependencies

```bash
# Install all dependencies
npm install
```

### Step 3: Configure Environment Variables

Create a `.env` file in the project root with the following variables:

```
# Server
PORT=3000
NODE_ENV=development
LOG_LEVEL=info
SERVER_URL=https://your-server-url.com  # Public URL where your server is hosted

# Twilio
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token    # Used for webhook signature validation
TWILIO_API_KEY=your_twilio_api_key          # Used for API calls to Twilio
TWILIO_API_SECRET=your_twilio_api_secret    # Used for API calls to Twilio

# Twilio Studio (optional)
STUDIO_FLOW_SID=your_studio_flow_sid        # Studio Flow SID for webhook target on agent handover (optional)

# Google Cloud Configuration
GOOGLE_APPLICATION_CREDENTIALS=path/to/your/service-account-key.json
DIALOGFLOW_PROJECT_ID=your_gcp_project_id
DIALOGFLOW_LOCATION=your_dialogflow_location  # e.g., us-central1
DIALOGFLOW_AGENT_ID=your_dialogflow_agent_id
DIALOGFLOW_LANGUAGE_CODE=en                    # Language code for Dialogflow (default: en)
DIALOGFLOW_DEFAULT_HANDOVER_MESSAGE="I'm connecting you with a human agent who can assist you further. Please wait a moment."  # Default message when handing over to agent
DIALOGFLOW_HANDOFF_INTENTS=small_talk.agent_hand_off,human.agent.transfer  # Comma-separated list of intent display names that trigger agent handoff (optional)
```

### Step 4: Setup Twilio API Key Authentication

The connector uses API Key authentication to securely communicate with Twilio APIs. To create an API Key:

1. Log in to your [Twilio Console](https://www.twilio.com/console)
2. Navigate to "Settings" > "API Keys"
3. Click "Create API Key"
4. Enter a friendly name (e.g., "DFCX Connector")
5. Select "Standard" for the Key Type
6. Click "Create API Key"
7. Copy the "SID" (this is your `TWILIO_API_KEY`)
8. Copy the "SECRET" (this is your `TWILIO_API_SECRET`) - Note: This will only be shown once!
9. Update your `.env` file with these values

**Important Security Notes:**
- API Keys provide more granular security control than Auth Tokens
- Store your API Secret securely; it cannot be retrieved if lost
- Consider using environment-specific API Keys for development, staging, and production

### Step 5: Setup Google Cloud Authentication

Download your Google Cloud service account key and save it to a secure location. Update the `GOOGLE_APPLICATION_CREDENTIALS` environment variable to point to this file.

```bash
# Example: Set Google application credentials
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/your/service-account-key.json"
```

### Step 6: Configure Twilio Webhooks

1. Go to your Twilio Console
2. Navigate to Conversations > Configuration > Webhooks
3. Configure the following webhooks:

   **Conversation Webhook:**
   - URL: `https://your-server-url.com/webhook/conversation`
   - Events: `onConversationAdded`
   - HTTP Method: `POST`

   **Participant Webhook:**
   - URL: `https://your-server-url.com/webhook/participant`
   - Events: `onParticipantAdded`
   - HTTP Method: `POST`

   **Message Webhook:**
   - URL: `https://your-server-url.com/webhook/message`
   - Events: `onMessageAdded`
   - HTTP Method: `POST`

### Step 7: Configure Dialogflow CX

1. Create a fulfillment in your Dialogflow CX agent that contains a custom payload for handover scenarios:

```json
{
  "handover": true,
  "reason": "Customer requested human agent",
  "agentIdentity": "support-agent",
  "message": "Connecting you with a human agent now. Please wait a moment."
}
```

2. Add handover intents in your Dialogflow CX agent (e.g., `human.agent.transfer`, `small_talk.agent_hand_off`) and link them to appropriate fulfillment responses.

3. Configure the `DIALOGFLOW_HANDOFF_INTENTS` environment variable with a comma-separated list of intent display names that should trigger agent handover. The connector will check if the detected intent's display name includes any of these configured values.

   Example:
   ```bash
   DIALOGFLOW_HANDOFF_INTENTS=small_talk.agent_hand_off,human.agent.transfer
   ```

   The connector automatically detects handovers through:
   - Live Agent Handoff response messages
   - Custom payloads with `handover`, `handoverToAgent`, or `requiresHumanAgent` set to true
   - Intent display names matching configured handoff intents (partial match)

### Step 8: Start the Connector

For development:
```bash
npm run dev
```

For production:
```bash
# Build TypeScript
npm run build

# Start the server
npm start
```

### Step 9: Verify Installation

Make a test request to your health endpoint to verify that the connector is running:

```bash
curl https://your-server-url.com/health
```

You should receive a response with the service status and version.

## Docker Deployment

### Build and Run with Docker

```bash
# Build Docker image
docker build -t twilio-dfcx-connector:latest .

# Run Docker container
docker run -p 3000:3000 --env-file .env twilio-dfcx-connector:latest
```

### Docker Compose

```bash
# Start with Docker Compose
docker-compose up -d
```

## Security

### Twilio Authentication

This connector uses **two types** of Twilio credentials for different purposes:

#### 1. Auth Token (for Webhook Validation)
The **Auth Token** is used to validate that incoming webhooks actually come from Twilio:
- Twilio signs all webhook requests using your Auth Token
- The connector validates the `X-Twilio-Signature` header using this token
- This prevents unauthorized requests from spoofing Twilio webhooks
- **Required for**: Webhook signature validation

#### 2. API Key/Secret (for API Calls)
The **API Key and Secret** are used to authenticate when making API calls TO Twilio:
- Used for sending messages, managing conversations, adding participants, etc.
- Provides enhanced security compared to using Auth Token for API calls
- **Benefits**:
  - **Revocable**: API Keys can be revoked without changing your main Auth Token
  - **Scoped Access**: Can be restricted to specific resources and operations
  - **Auditability**: Each API Key can be named for better tracking and auditing
  - **Rotation**: Keys can be rotated regularly without affecting other services
  - **Environment Separation**: Use different keys for development and production

When setting up a Twilio API Key for this connector, we recommend:

1. Creating a dedicated key with a descriptive name
2. Using a standard key type (not a master key)
3. Storing the API Secret securely in environment variables
4. Rotating keys periodically according to your security policy

### Required Credentials Summary

```bash
TWILIO_ACCOUNT_SID=ACxxxxx         # Your Twilio Account SID
TWILIO_AUTH_TOKEN=your_token       # For validating incoming webhooks
TWILIO_API_KEY=SKxxxxx             # For making API calls to Twilio
TWILIO_API_SECRET=your_secret      # For making API calls to Twilio
```

### Debug Mode: Disabling Signature Validation

⚠️ **WARNING: INSECURE - Development/Testing Only** ⚠️

For local development and testing, you can disable Twilio signature validation by setting:

```bash
DISABLE_SIGNATURE_VALIDATION=true
```

**IMPORTANT:**
- This completely disables webhook authentication
- Anyone can send requests to your webhook endpoints
- **NEVER use this in production, staging, or any publicly accessible environment**
- Only use when testing locally without exposing your server to the internet
- The server will log prominent warnings when this is enabled

**When to use:**
- Testing webhooks locally without ngrok
- Debugging webhook payloads with tools like Postman
- Development without configuring Twilio webhook signatures

**When NOT to use:**
- Production environments
- Staging environments
- Any server accessible from the internet
- Any environment handling real customer data

## Studio Flow Integration

⚠️ **IMPORTANT**: A Twilio Studio Flow is **REQUIRED** for agent handover functionality. Configure the `STUDIO_FLOW_SID` environment variable with your Studio Flow SID. Without this configuration, handover will fail.

The connector integrates with Twilio Studio Flow for agent routing and orchestration:

1. **Initialization**: Studio Flow calls `/conversation/setup` to hand off the conversation to DialogFlow
2. **DialogFlow Handling**: The connector manages the conversation through DialogFlow CX
3. **Agent Handover**: When DialogFlow triggers an agent handover:
   - The connector removes the DialogFlow webhook
   - Adds a Studio webhook (using the configured `STUDIO_FLOW_SID`)
   - Sends the handover message to the customer **with webhook enabled** so Studio receives the event
   - Studio Flow receives the `onMessageAdded` webhook event and routes to appropriate agent/queue

### Studio Flow Setup

#### Initial Conversation Setup

In your Studio Flow, use an **HTTP Request widget** to initialize the conversation with DialogFlow:

**URL:** `https://your-server.com/conversation/setup`
**Method:** `POST`
**Content Type:** `application/json`

**Required Parameters:**
- `ConversationSid` (or `conversationSid`) - The Twilio Conversation SID
- `text` (or `Text`) - Optional initial message to send to DialogFlow (defaults to "Hello" if not provided)

**Optional Parameters:**
- Any additional parameters are stored as custom DialogFlow session parameters and passed to every DialogFlow request

**Request Body Example:**
```json
{
  "text": "{{trigger.conversation.Body}}",
  "ConversationSid": "{{trigger.conversation.ConversationSid}}",
  "ExecutionSid": "{{flow.sid}}",
  "FlowSid": "{{flow.flow_sid}}"
}
```

In this example:
- `text` - The customer's initial message
- `ConversationSid` - Required: The conversation identifier
- `ExecutionSid` - Optional: Stored as custom parameter, available in DialogFlow context
- `FlowSid` - Optional: Stored as custom parameter, available in DialogFlow context

All parameters except `ConversationSid` and `text` are stored as custom parameters and passed to DialogFlow in every `detectIntent` call for context.

#### Handover Flow Configuration

After calling `/conversation/setup`, your Studio Flow should:
1. **Wait for webhook** - The connector manages the conversation via DialogFlow
2. **On agent handover** - Studio Flow receives the handover message event with `onMessageAdded`
3. **Route to agent** - Use Studio widgets to route to TaskRouter, Flex, or direct agent assignment

After DialogFlow triggers handover, Studio Flow will receive webhook events for all subsequent messages and can route to agents.

## Agent Handover Flow

⚠️ **PREREQUISITE**: Agent handover requires a configured Studio Flow. You must set the `STUDIO_FLOW_SID` environment variable to enable handover functionality. Without this configuration, conversations will be orphaned when DialogFlow triggers a handover.

### Handover Detection

The connector detects agent handover requests through multiple mechanisms:

1. **Live Agent Handoff Message**: DialogFlow CX native `liveAgentHandoff` response message
2. **Custom Payload**: Response messages with `payload.handover`, `payload.handoverToAgent`, or `payload.requiresHumanAgent` set to `true`
3. **Intent Matching**: Intent display names matching any value in `DIALOGFLOW_HANDOFF_INTENTS` environment variable (comma-separated list)

Example handoff intent configuration:
```bash
DIALOGFLOW_HANDOFF_INTENTS=small_talk.agent_hand_off,human.agent.transfer,escalate
```

### What Happens During Handover

When DialogFlow triggers an agent handover, the connector performs these steps in order:

1. **Store Handover Context**: Saves handover metadata to conversation attributes including:
   - Handover timestamp
   - DialogFlow session ID
   - Last detected intent
   - Intent parameters
   - Last query text

2. **Remove DialogFlow Webhook**: Removes the `/webhook/message` webhook so the bot stops responding to messages

3. **Add Studio Webhook**: Creates a new webhook with:
   - Target: `studio`
   - FlowSid: Value from `STUDIO_FLOW_SID` environment variable
   - Filter: `onMessageAdded` events

4. **Send Handover Message**: Sends the final message to the customer with `xTwilioWebhookEnabled: true` to ensure Studio Flow receives the message event

5. **Studio Takes Over**: Studio Flow receives the `onMessageAdded` webhook and can route the conversation to agents via TaskRouter, Flex, or custom routing logic

**Important**: The handover message is sent **after** the Studio webhook is added to ensure Studio Flow receives the message event and can act on it.

## API Reference

### Webhooks

The connector provides webhook endpoints for handling Twilio Conversations events:

- **POST /webhook/message**: Processes incoming messages from Twilio Conversations
- **POST /webhook/conversation**: Handles conversation creation events
- **POST /webhook/participant**: Handles participant events (e.g., agent joining)

### Conversation Management API

#### POST /conversation/setup

Initializes a conversation with the DialogFlow bot, adds the bot participant, configures webhooks, stores custom parameters, and triggers the initial DialogFlow interaction.

**Required Parameters:**
- `conversationSid` (or `ConversationSid`): Twilio Conversation SID

**Optional Parameters:**
- `text` (or `Text`): Initial message to send to DialogFlow (defaults to "Hello" if not provided)
- **Any additional parameters**: Stored as custom DialogFlow session parameters and passed to every `detectIntent` call for context

**Parameter Handling:**
- Both camelCase (`conversationSid`, `text`) and PascalCase (`ConversationSid`, `Text`) are supported for Studio Flow compatibility
- All parameters except `conversationSid` and `text` are stored as custom parameters
- Custom parameters are available in DialogFlow context for the entire conversation lifecycle

**Example Request (Studio Flow):**
```json
{
  "text": "{{trigger.conversation.Body}}",
  "ConversationSid": "{{trigger.conversation.ConversationSid}}",
  "ExecutionSid": "{{flow.sid}}",
  "FlowSid": "{{flow.flow_sid}}"
}
```

In this example:
- `text` - The customer's initial message (required for natural conversation start)
- `ConversationSid` - The Twilio conversation identifier (required)
- `ExecutionSid` - Studio Flow execution ID (stored as custom parameter, available in DialogFlow)
- `FlowSid` - Studio Flow SID (stored as custom parameter, available in DialogFlow)

**Example Request (Custom Parameters):**
```json
{
  "ConversationSid": "CHxxxxx",
  "text": "I need help with billing",
  "userId": "user123",
  "accountType": "premium",
  "language": "en-US",
  "region": "us-west"
}
```

**Response (Success):**
```json
{
  "status": "success",
  "message": "Conversation CHxxxxx successfully initialized and DialogFlow triggered",
  "data": {
    "conversationSid": "CHxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    "botAdded": true,
    "webhookConfigured": true,
    "webhookSid": "WHxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    "customParametersStored": true,
    "dialogflowTriggered": true,
    "initialTextProvided": true
  }
}
```

**Response (Error - Missing ConversationSid):**
```json
{
  "status": "error",
  "error": "Missing conversationSid parameter (use 'conversationSid' or 'ConversationSid')"
}
```

**Response (Error - Initialization Failed):**
```json
{
  "status": "error",
  "error": "Failed to initialize conversation: [error details]"
}
```

**Use Cases:**
- Initialize conversations from Studio Flow with dynamic parameters
- Start DialogFlow conversation with user's actual message instead of generic greeting
- Pass contextual data (userId, account info, execution context) to DialogFlow for personalized responses
- Re-initialize conversations after agent handover (removes Studio webhooks, adds DialogFlow webhooks)

### Health Check

- **GET /health**: Returns the service status and version

## Advanced Concepts

### Load Balancing and High Availability

The connector supports session affinity (sticky sessions) for load balancing behind nginx or other reverse proxies. A `DFCX_SESSION` cookie is automatically set on all requests to enable consistent routing to the same backend server.

#### Key Features

- **Automatic Session Affinity**: Cookie-based routing for consistent backend selection
- **Stateless Design**: The connector stores all state in Twilio Conversations API
- **Graceful Failover**: If a backend fails, nginx routes to another and maintains stickiness
- **Simple Configuration**: Works with standard nginx directives

#### Quick nginx Configuration

**Option 1: IP Hash (Simplest)**
```nginx
upstream dfcx_backend {
    ip_hash;
    server backend1.example.com:3000;
    server backend2.example.com:3000;
}
```

**Option 2: Cookie-based Hash (Recommended)**
```nginx
upstream dfcx_backend {
    hash $cookie_DFCX_SESSION consistent;
    server backend1.example.com:3000;
    server backend2.example.com:3000;
}
```

**Option 3: Nginx Plus Sticky**
```nginx
upstream dfcx_backend {
    sticky cookie DFCX_SESSION expires=1h;
    server backend1.example.com:3000;
    server backend2.example.com:3000;
}
```

#### Full Documentation

For complete nginx configuration examples, SSL setup, health checks, and troubleshooting, see:

📖 **[Nginx Load Balancing Configuration Guide](docs/nginx-load-balancing.md)**

The guide includes:
- Multiple load balancing strategies
- Production-ready SSL/TLS configuration
- Health check setup
- Monitoring and troubleshooting
- Testing procedures

### Testing

#### Unit Tests

Run the unit test suite:

```bash
npm test
```

#### Integration Tests with Test Harness

The project includes a comprehensive test harness for simulating Twilio Conversations API webhooks and testing the connector's functionality, including agent handover flows.

⚠️ **Important**: The test harness **DOES NOT modify your `.env` file**. All test configuration is handled through `.env.test` or environment variables.

**Quick Start:**

1. **Run all tests** (automatically installs dependencies, starts connector and DialogFlow stub):

```bash
cd test/harness
./run-tests.sh
```

2. **Optional: Create custom test config**

```bash
# Copy example config
cp .env.test.example .env.test

# Edit with your test settings
```

3. **Run with real DialogFlow** (requires `.env.dialogflow` with real credentials):

```bash
cd test/harness
./run-dialogflow-tests.sh
```

**Alternative: Use npm scripts**

```bash
# Install dependencies
npm run test:harness:install

# Run complete test harness
npm run test:harness

# Run DialogFlow stub only
npm run test:dialogflow-stub

# Run webhook tests only
npm run test:webhook-harness
```

See the [test harness documentation](/test/harness/README.md) for more details on available scenarios and configuration options.

#### Load Testing

The connector includes load testing scripts using k6 to simulate high-volume concurrent conversations. Load testing helps validate:

- Horizontal scalability
- Session affinity under load
- Error rates and response times
- Resource usage patterns

See the [load testing documentation](test/load/README.md) for detailed information on running load tests and analyzing results.

## License

[MIT](LICENSE)

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.