#!/bin/bash

# Twilio-DialogFlow CX Connector Test Harness Runner
# This script runs the complete test harness with DialogFlow stub
#
# IMPORTANT: This script does NOT modify your .env file.
# Set environment variables before running or use .env.test file.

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
echo -e "${BOLD}${BLUE}  Twilio-DialogFlow CX Connector Test Harness${NC}"
echo -e "${BOLD}${BLUE}=================================================${NC}"

# Check for dependencies
echo -e "\n${CYAN}Checking dependencies...${NC}"
command -v node >/dev/null 2>&1 || { echo -e "${RED}Error: Node.js is required but not installed.${NC}" >&2; exit 1; }
command -v npm >/dev/null 2>&1 || { echo -e "${RED}Error: npm is required but not installed.${NC}" >&2; exit 1; }

# Set script directories
SCRIPT_DIR="$(dirname "$0")"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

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

# Check for .env.test file
if [ -f "$ROOT_DIR/.env.test" ]; then
  echo -e "${CYAN}Loading test environment from .env.test...${NC}"
  export $(grep -v '^#' "$ROOT_DIR/.env.test" | xargs)
else
  echo -e "${YELLOW}No .env.test file found. Using existing environment variables.${NC}"
  echo -e "${YELLOW}To customize test settings, create a .env.test file.${NC}"
fi

# Set required test environment variables (if not already set)
export NODE_ENV="${NODE_ENV:-test}"
export SERVER_URL="${SERVER_URL:-http://localhost:3000}"
export DIALOGFLOW_ENDPOINT="${DIALOGFLOW_ENDPOINT:-http://localhost:5001}"
export DIALOGFLOW_STUB_PORT="${DIALOGFLOW_STUB_PORT:-5001}"
export DISABLE_SIGNATURE_VALIDATION="${DISABLE_SIGNATURE_VALIDATION:-true}"

# Set test Twilio credentials if not already set
export TWILIO_ACCOUNT_SID="${TWILIO_ACCOUNT_SID:-AC00000000000000000000000000000000}"
export TWILIO_AUTH_TOKEN="${TWILIO_AUTH_TOKEN:-test_auth_token}"
export TWILIO_API_KEY="${TWILIO_API_KEY:-TEST_API_KEY}"
export TWILIO_API_SECRET="${TWILIO_API_SECRET:-test_api_secret}"

# Display test configuration
echo -e "\n${CYAN}Test Configuration:${NC}"
echo -e "  SERVER_URL: ${SERVER_URL}"
echo -e "  DIALOGFLOW_ENDPOINT: ${DIALOGFLOW_ENDPOINT}"
echo -e "  NODE_ENV: ${NODE_ENV}"
echo -e "  DISABLE_SIGNATURE_VALIDATION: ${DISABLE_SIGNATURE_VALIDATION}"

# Trap to ensure cleanup on exit
cleanup() {
  echo -e "\n${CYAN}Shutting down test processes...${NC}"
  if [ ! -z "$DIALOGFLOW_STUB_PID" ]; then
    kill $DIALOGFLOW_STUB_PID 2>/dev/null
  fi
  if [ ! -z "$CONNECTOR_PID" ]; then
    kill $CONNECTOR_PID 2>/dev/null
  fi
  exit $1
}

trap 'cleanup $?' INT TERM EXIT

# Start the connector in the background
echo -e "\n${CYAN}Starting the connector in the background...${NC}"
cd "$ROOT_DIR"
node "$SCRIPT_DIR/test-server.js" &
CONNECTOR_PID=$!

# Wait for the connector to start
echo -e "${YELLOW}Waiting for the connector to start (5 seconds)...${NC}"
sleep 5

# Check if connector is running
if ! kill -0 $CONNECTOR_PID 2>/dev/null; then
  echo -e "${RED}Error: Connector failed to start. Check the logs above.${NC}"
  cleanup 1
fi

# Start the DialogFlow stub in the background
echo -e "\n${CYAN}Starting the DialogFlow CX stub in the background...${NC}"
cd "$SCRIPT_DIR"
node dialogflowStub.js &
DIALOGFLOW_STUB_PID=$!

# Wait for the DialogFlow stub to start
echo -e "${YELLOW}Waiting for the DialogFlow stub to start (2 seconds)...${NC}"
sleep 2

# Check if stub is running
if ! kill -0 $DIALOGFLOW_STUB_PID 2>/dev/null; then
  echo -e "${RED}Error: DialogFlow stub failed to start. Check the logs above.${NC}"
  cleanup 1
fi

# Run the webhook harness
echo -e "\n${MAGENTA}${BOLD}Running the webhook harness...${NC}"
node webhookHarness.js
HARNESS_EXIT_CODE=$?

# Display result
echo -e "\n${BOLD}=================================================${NC}"
if [ $HARNESS_EXIT_CODE -eq 0 ]; then
  echo -e "${GREEN}${BOLD}✓ All tests completed successfully!${NC}"
else
  echo -e "${RED}${BOLD}✗ Tests failed with exit code $HARNESS_EXIT_CODE${NC}"
fi
echo -e "${BOLD}=================================================${NC}"

# Cleanup will be called automatically by the trap
exit $HARNESS_EXIT_CODE
