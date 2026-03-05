#!/bin/bash

# Twilio-DialogFlow CX Connector Real DialogFlow Test Harness Runner
# This script runs the test harness with real DialogFlow CX and a Twilio stub
#
# IMPORTANT: This script does NOT modify your .env file.
# Create a .env.dialogflow file with your real DialogFlow credentials.
#
# REQUIRES: Node.js v16 or higher for @google-cloud/dialogflow-cx compatibility

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Print banner
echo -e "${BOLD}${BLUE}=================================================${NC}"
echo -e "${BOLD}${BLUE}  Real DialogFlow CX Test Harness${NC}"
echo -e "${BOLD}${BLUE}=================================================${NC}"

# Check for dependencies
echo -e "\n${CYAN}Checking dependencies...${NC}"
command -v node >/dev/null 2>&1 || { echo -e "${RED}Error: Node.js is required but not installed.${NC}" >&2; exit 1; }
command -v npm >/dev/null 2>&1 || { echo -e "${RED}Error: npm is required but not installed.${NC}" >&2; exit 1; }

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
echo -e "Node.js version: $(node -v)"
if [ "$NODE_VERSION" -lt 16 ]; then
  echo -e "${RED}Error: Node.js v16 or higher is required.${NC}"
  echo -e "${RED}Current version: $(node -v)${NC}"
  echo -e "${RED}The @google-cloud/dialogflow-cx library requires Node.js v16+${NC}"
  echo -e "${YELLOW}Please upgrade Node.js using nvm or your package manager.${NC}"
  exit 1
fi

# Set script directories
SCRIPT_DIR="$(dirname "$0")"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Check if .env.dialogflow exists
if [ ! -f "$ROOT_DIR/.env.dialogflow" ]; then
  echo -e "${RED}Error: .env.dialogflow file not found.${NC}"
  echo -e "${YELLOW}Please create .env.dialogflow with your real DialogFlow CX credentials:${NC}"
  echo -e ""
  echo -e "Example content for .env.dialogflow:"
  echo -e "  GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json"
  echo -e "  DIALOGFLOW_PROJECT_ID=your-project-id"
  echo -e "  DIALOGFLOW_LOCATION=your-location"
  echo -e "  DIALOGFLOW_AGENT_ID=your-agent-id"
  echo -e "  DIALOGFLOW_LANGUAGE_CODE=en"
  echo -e ""
  exit 1
fi

# Install harness dependencies if needed
if [ ! -d "$SCRIPT_DIR/node_modules" ]; then
  echo -e "${YELLOW}Installing test harness dependencies...${NC}"
  cd "$SCRIPT_DIR"
  npm install
  if [ $? -ne 0 ]; then
    echo -e "${RED}Error installing dependencies.${NC}"
    exit 1
  fi
fi

# Load DialogFlow environment
echo -e "\n${CYAN}Loading real DialogFlow environment from .env.dialogflow...${NC}"
export $(grep -v '^#' "$ROOT_DIR/.env.dialogflow" | xargs)

# Set test environment overrides
export NODE_ENV="test"
export SERVER_URL="${SERVER_URL:-http://localhost:3000}"
export TWILIO_API_BASE_URL="${TWILIO_API_BASE_URL:-http://localhost:3001}"
export TWILIO_STUB_PORT="${TWILIO_STUB_PORT:-3001}"
export DISABLE_SIGNATURE_VALIDATION="${DISABLE_SIGNATURE_VALIDATION:-true}"

# Use test Twilio credentials to prevent real API calls
export TWILIO_ACCOUNT_SID="${TWILIO_ACCOUNT_SID:-AC00000000000000000000000000000000}"
export TWILIO_API_KEY="${TWILIO_API_KEY:-TEST_API_KEY}"
export TWILIO_API_SECRET="${TWILIO_API_SECRET:-TEST_API_SECRET}"
export TWILIO_AUTH_TOKEN="${TWILIO_AUTH_TOKEN:-test_auth_token}"

# Display test configuration
echo -e "\n${CYAN}Test Configuration:${NC}"
echo -e "  SERVER_URL: ${SERVER_URL}"
echo -e "  TWILIO_STUB: ${TWILIO_API_BASE_URL}"
echo -e "  DIALOGFLOW_PROJECT_ID: ${DIALOGFLOW_PROJECT_ID}"
echo -e "  DIALOGFLOW_LOCATION: ${DIALOGFLOW_LOCATION}"
echo -e "  NODE_ENV: ${NODE_ENV}"

# Validate required DialogFlow variables
if [ -z "$DIALOGFLOW_PROJECT_ID" ] || [ -z "$DIALOGFLOW_AGENT_ID" ]; then
  echo -e "${RED}Error: Missing required DialogFlow configuration.${NC}"
  echo -e "${RED}Please check your .env.dialogflow file.${NC}"
  exit 1
fi

# Trap to ensure cleanup on exit
cleanup() {
  echo -e "\n${CYAN}Cleaning up...${NC}"
  if [ ! -z "$TWILIO_STUB_PID" ]; then
    kill $TWILIO_STUB_PID 2>/dev/null
  fi
  if [ ! -z "$CONNECTOR_PID" ]; then
    kill $CONNECTOR_PID 2>/dev/null
  fi
  exit $1
}

trap 'cleanup $?' INT TERM EXIT

# Start the Twilio stub server in the background
echo -e "\n${CYAN}Starting the Twilio Conversations API stub in the background...${NC}"
cd "$SCRIPT_DIR"
node twilioStub.js &
TWILIO_STUB_PID=$!

# Wait for the Twilio stub to start
echo -e "${YELLOW}Waiting for the Twilio stub to start (2 seconds)...${NC}"
sleep 2

# Check if stub is running
if ! kill -0 $TWILIO_STUB_PID 2>/dev/null; then
  echo -e "${RED}Error: Twilio stub failed to start. Check the logs above.${NC}"
  cleanup 1
fi

# Start the connector with real DialogFlow in the background
echo -e "\n${CYAN}Starting the connector with real DialogFlow in the background...${NC}"
cd "$ROOT_DIR"
node "$SCRIPT_DIR/serverWithRealDialogflow.js" &
CONNECTOR_PID=$!

# Wait for the connector to start
echo -e "${YELLOW}Waiting for the connector to start (5 seconds)...${NC}"
sleep 5

# Check if connector is running
if ! kill -0 $CONNECTOR_PID 2>/dev/null; then
  echo -e "${RED}Error: Connector failed to start. Check the logs above.${NC}"
  cleanup 1
fi

# Run a simple test to verify the setup
echo -e "\n${MAGENTA}${BOLD}Running a basic test to verify setup...${NC}"
echo -e "Connector is running at: ${SERVER_URL}"
echo -e "Twilio stub is running at: ${TWILIO_API_BASE_URL}"

# Create a test conversation
TEST_CONV_SID="CH$(date +%s)"
echo -e "\n${CYAN}Creating a test conversation with SID: ${TEST_CONV_SID}${NC}"

# Using curl to interact with the connector
curl -X POST "${SERVER_URL}/webhook/conversation" \
  -H "Content-Type: application/json" \
  -d "{
    \"EventType\": \"onConversationAdded\",
    \"ConversationSid\": \"$TEST_CONV_SID\",
    \"AccountSid\": \"AC123456789\",
    \"ChatServiceSid\": \"IS123456789\",
    \"FriendlyName\": \"Test DialogFlow Conversation\",
    \"DateCreated\": \"$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")\",
    \"Attributes\": \"{}\"
  }"

sleep 2

# Send a test message to DialogFlow
echo -e "\n${CYAN}Sending a test message to DialogFlow...${NC}"
curl -X POST "${SERVER_URL}/webhook/message" \
  -H "Content-Type: application/json" \
  -d "{
    \"EventType\": \"onMessageAdded\",
    \"MessageSid\": {
      \"ConversationSid\": \"$TEST_CONV_SID\",
      \"MessageSid\": \"IM$(date +%s)\",
      \"Author\": \"customer\",
      \"Body\": \"Hello\",
      \"Index\": 0,
      \"Attributes\": \"{}\",
      \"DateCreated\": \"$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")\"
    }
  }"

# Wait for response
echo -e "\n${YELLOW}Waiting for DialogFlow response (5 seconds)...${NC}"
sleep 5

# Display instructions for manual testing
echo -e "\n${GREEN}${BOLD}Setup Complete!${NC}"
echo -e ""
echo -e "You can now manually test the integration with:"
echo -e "1. Send messages to the connector:"
echo -e "   ${CYAN}curl -X POST ${SERVER_URL}/webhook/message \\${NC}"
echo -e "   ${CYAN}-H \"Content-Type: application/json\" \\${NC}"
echo -e "   ${CYAN}-d '{\"EventType\":\"onMessageAdded\",\"MessageSid\":{\"ConversationSid\":\"$TEST_CONV_SID\",\"Author\":\"customer\",\"Body\":\"What can you help me with?\"}}'${NC}"
echo -e ""
echo -e "2. Test handover by saying:"
echo -e "   ${CYAN}\"I need to speak with a human agent\"${NC}"
echo -e ""
echo -e "3. When finished, press ${BOLD}Ctrl+C${NC} to stop the test and clean up"
echo -e ""

# Wait for user to press Ctrl+C
echo -e "${YELLOW}Press Ctrl+C when you're finished testing...${NC}"
wait $CONNECTOR_PID

# Cleanup will be called automatically by the trap
echo -e "\n${BOLD}${GREEN}Test completed.${NC}"
echo -e "${BOLD}=================================================${NC}"
