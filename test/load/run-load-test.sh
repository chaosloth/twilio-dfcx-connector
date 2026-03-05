#!/bin/bash

# Load Test Runner
# Runs complete load test suite with stubbed APIs

set -e

# Load nvm if available
export NVM_DIR="$HOME/.nvm"
if [ -s "$NVM_DIR/nvm.sh" ]; then
    \. "$NVM_DIR/nvm.sh"
    # Use Node 24 if available, otherwise use whatever is default
    if nvm ls 24 &> /dev/null; then
        nvm use 24 > /dev/null 2>&1
    fi
fi

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
CONNECTOR_URL="${CONNECTOR_URL:-http://localhost:3000}"
DIALOGFLOW_STUB_PORT="${DIALOGFLOW_STUB_PORT:-5001}"
TWILIO_STUB_PORT="${TWILIO_STUB_PORT:-3001}"

# Print banner
echo -e "${BOLD}${BLUE}=================================================${NC}"
echo -e "${BOLD}${BLUE}  Load Test Suite - Twilio-DialogFlow Connector${NC}"
echo -e "${BOLD}${BLUE}=================================================${NC}"
echo ""

# Check for k6
if ! command -v k6 &> /dev/null; then
    echo -e "${RED}Error: k6 is not installed${NC}"
    echo -e "${YELLOW}Install k6: https://k6.io/docs/getting-started/installation/${NC}"
    echo ""
    echo -e "Quick install:"
    echo -e "  macOS: ${CYAN}brew install k6${NC}"
    echo -e "  Linux: ${CYAN}sudo gpg -k && sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69 && echo \"deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main\" | sudo tee /etc/apt/sources.list.d/k6.list && sudo apt-get update && sudo apt-get install k6${NC}"
    exit 1
fi

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}Error: Node.js is not installed${NC}"
    exit 1
fi

# Parse command line arguments
TEST_TYPE="${1:-full}"
RESULTS_DIR="$SCRIPT_DIR/results/$(date +%Y%m%d_%H%M%S)"
mkdir -p "$RESULTS_DIR"

echo -e "${CYAN}Configuration:${NC}"
echo -e "  Connector URL: ${CONNECTOR_URL}"
echo -e "  DialogFlow Stub Port: ${DIALOGFLOW_STUB_PORT}"
echo -e "  Twilio Stub Port: ${TWILIO_STUB_PORT}"
echo -e "  Results Directory: ${RESULTS_DIR}"
echo -e "  Test Type: ${TEST_TYPE}"
echo ""

# Cleanup function
cleanup() {
    echo -e "\n${CYAN}Cleaning up...${NC}"
    [ ! -z "$CONNECTOR_PID" ] && kill $CONNECTOR_PID 2>/dev/null
    [ ! -z "$DIALOGFLOW_PID" ] && kill $DIALOGFLOW_PID 2>/dev/null
    [ ! -z "$TWILIO_PID" ] && kill $TWILIO_PID 2>/dev/null
    exit ${1:-0}
}

trap cleanup INT TERM EXIT

# Start DialogFlow stub
echo -e "${CYAN}Starting DialogFlow stub...${NC}"
export DIALOGFLOW_STUB_PORT
node "$SCRIPT_DIR/stubs/dialogflow-load-stub.js" > "$RESULTS_DIR/dialogflow-stub.log" 2>&1 &
DIALOGFLOW_PID=$!
sleep 2

if ! kill -0 $DIALOGFLOW_PID 2>/dev/null; then
    echo -e "${RED}Failed to start DialogFlow stub${NC}"
    cat "$RESULTS_DIR/dialogflow-stub.log"
    cleanup 1
fi
echo -e "${GREEN}✓ DialogFlow stub running (PID: $DIALOGFLOW_PID)${NC}"

# Start Twilio stub
echo -e "${CYAN}Starting Twilio stub...${NC}"
export TWILIO_STUB_PORT
node "$SCRIPT_DIR/stubs/twilio-load-stub.js" > "$RESULTS_DIR/twilio-stub.log" 2>&1 &
TWILIO_PID=$!
sleep 2

if ! kill -0 $TWILIO_PID 2>/dev/null; then
    echo -e "${RED}Failed to start Twilio stub${NC}"
    cat "$RESULTS_DIR/twilio-stub.log"
    cleanup 1
fi
echo -e "${GREEN}✓ Twilio stub running (PID: $TWILIO_PID)${NC}"

# Set up connector environment
export NODE_ENV=production
export LOG_LEVEL=warn
export DIALOGFLOW_ENDPOINT="http://localhost:${DIALOGFLOW_STUB_PORT}"
export TWILIO_API_BASE_URL="http://localhost:${TWILIO_STUB_PORT}"
export DISABLE_SIGNATURE_VALIDATION=true
export TWILIO_ACCOUNT_SID=AC00000000000000000000000000000000
export TWILIO_AUTH_TOKEN=test_auth_token
export TWILIO_API_KEY=TEST_API_KEY
export TWILIO_API_SECRET=test_api_secret
export STUDIO_FLOW_SID=FW00000000000000000000000000000000

# Start connector
echo -e "${CYAN}Starting connector...${NC}"
cd "$ROOT_DIR"
npm run build > /dev/null 2>&1
node dist/src/index.js > "$RESULTS_DIR/connector.log" 2>&1 &
CONNECTOR_PID=$!
sleep 5

if ! kill -0 $CONNECTOR_PID 2>/dev/null; then
    echo -e "${RED}Failed to start connector${NC}"
    cat "$RESULTS_DIR/connector.log"
    cleanup 1
fi
echo -e "${GREEN}✓ Connector running (PID: $CONNECTOR_PID)${NC}"

# Verify services
echo -e "\n${CYAN}Verifying services...${NC}"
for i in {1..5}; do
    if curl -s http://localhost:3000/health > /dev/null; then
        echo -e "${GREEN}✓ Connector health check passed${NC}"
        break
    fi
    if [ $i -eq 5 ]; then
        echo -e "${RED}Connector health check failed${NC}"
        cleanup 1
    fi
    sleep 1
done

echo ""
echo -e "${BOLD}${GREEN}All services running!${NC}"
echo ""

# Run tests based on type
case "$TEST_TYPE" in
    "quick")
        echo -e "${CYAN}Running quick test (1 minute)...${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --duration 1m \
            --vus 10 \
            --out json="$RESULTS_DIR/quick-test.json" \
            "$SCRIPT_DIR/k6/basic-conversation.js"
        ;;

    "basic")
        echo -e "${CYAN}Running basic conversation test...${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/basic-conversation.json" \
            "$SCRIPT_DIR/k6/basic-conversation.js"
        ;;

    "setup")
        echo -e "${CYAN}Running conversation setup test...${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/conversation-setup.json" \
            "$SCRIPT_DIR/k6/conversation-setup.js"
        ;;

    "spike")
        echo -e "${CYAN}Running spike test...${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/spike-test.json" \
            "$SCRIPT_DIR/k6/spike-test.js"
        ;;

    "full")
        echo -e "${CYAN}Running full test suite...${NC}"
        echo ""

        echo -e "${YELLOW}1/3: Basic conversation test${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/basic-conversation.json" \
            "$SCRIPT_DIR/k6/basic-conversation.js" || true

        echo ""
        echo -e "${YELLOW}2/3: Conversation setup test${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/conversation-setup.json" \
            "$SCRIPT_DIR/k6/conversation-setup.js" || true

        echo ""
        echo -e "${YELLOW}3/3: Spike test${NC}"
        CONNECTOR_URL=$CONNECTOR_URL k6 run \
            --out json="$RESULTS_DIR/spike-test.json" \
            "$SCRIPT_DIR/k6/spike-test.js" || true
        ;;

    *)
        echo -e "${RED}Unknown test type: $TEST_TYPE${NC}"
        echo -e "Usage: $0 [quick|basic|setup|spike|full]"
        cleanup 1
        ;;
esac

# Collect metrics from stubs
echo ""
echo -e "${CYAN}Collecting stub metrics...${NC}"
curl -s "http://localhost:${DIALOGFLOW_STUB_PORT}/metrics" > "$RESULTS_DIR/dialogflow-metrics.json" 2>/dev/null
curl -s "http://localhost:${TWILIO_STUB_PORT}/metrics" > "$RESULTS_DIR/twilio-metrics.json" 2>/dev/null

# Generate HTML report
echo -e "${CYAN}Generating HTML report...${NC}"
if [ -f "$RESULTS_DIR/basic-conversation.json" ]; then
    python3 "$SCRIPT_DIR/generate-report.py" "$RESULTS_DIR/basic-conversation.json" 2>/dev/null || echo "  (report generation skipped)"
elif [ -f "$RESULTS_DIR/quick-test.json" ]; then
    python3 "$SCRIPT_DIR/generate-report.py" "$RESULTS_DIR/quick-test.json" 2>/dev/null || echo "  (report generation skipped)"
fi

# Print results summary
echo ""
echo -e "${BOLD}${GREEN}=================================================${NC}"
echo -e "${BOLD}${GREEN}  Load Test Complete!${NC}"
echo -e "${BOLD}${GREEN}=================================================${NC}"
echo ""
echo -e "${CYAN}Results saved to: ${RESULTS_DIR}${NC}"
echo ""

# Parse and display key metrics
if [ -f "$RESULTS_DIR/basic-conversation.json" ]; then
    echo -e "${BOLD}Basic Conversation Test:${NC}"
    node -e "
        const data = require('$RESULTS_DIR/basic-conversation.json');
        const metrics = data.metrics;
        console.log('  Total Requests:', metrics.http_reqs?.values?.count || 0);
        console.log('  Failed Requests:', (metrics.http_req_failed?.values?.rate * 100 || 0).toFixed(2) + '%');
        console.log('  Avg Duration:', (metrics.http_req_duration?.values?.avg || 0).toFixed(2) + 'ms');
        console.log('  P95 Duration:', (metrics.http_req_duration?.values['p(95)'] || 0).toFixed(2) + 'ms');
        console.log('  RPS:', (metrics.http_reqs?.values?.rate || 0).toFixed(2));
    " 2>/dev/null || echo "  (Results parsing failed)"
    echo ""
fi

echo -e "${CYAN}Stub Metrics:${NC}"
node -e "
    const df = require('$RESULTS_DIR/dialogflow-metrics.json');
    const tw = require('$RESULTS_DIR/twilio-metrics.json');
    console.log('  DialogFlow Requests:', df.requests, '(' + df.rps + ' RPS)');
    console.log('  DialogFlow Handovers:', df.handovers);
    console.log('  Twilio API Calls:', tw.api_calls, '(' + tw.rps + ' RPS)');
    console.log('  Messages Sent:', tw.messages_sent);
    console.log('  Webhooks Created:', tw.webhooks_created);
" 2>/dev/null || echo "  (Metrics parsing failed)"

echo ""
echo -e "${YELLOW}For detailed analysis, see:${NC}"
echo -e "  ${RESULTS_DIR}/"
echo ""

cleanup 0
