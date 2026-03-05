# Load Testing

Comprehensive load testing suite for the Twilio-DialogFlow CX Connector with fully stubbed external APIs.

## Overview

This load test evaluates maximum server performance with:
- ✅ **Stubbed DialogFlow**: No real DialogFlow API calls
- ✅ **Stubbed Twilio**: No real Twilio API calls
- ✅ **Realistic scenarios**: Actual conversation flows
- ✅ **Multiple test types**: Ramp-up, sustained, spike, soak

## Quick Start

### Prerequisites

```bash
# Install k6 (load testing tool)
# macOS
brew install k6

# Linux
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
  --keyserver hkp://keyserver.ubuntu.com:80 \
  --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | \
  sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6

# Windows
choco install k6
```

### Run Tests

```bash
# Quick test (1 minute, 10 VUs)
cd test/load
./run-load-test.sh quick

# Run full test suite (~45 minutes)
./run-load-test.sh full

# Run specific test
./run-load-test.sh basic    # Basic conversation flow
./run-load-test.sh setup    # Conversation setup endpoint
./run-load-test.sh spike    # Spike test
```

## Test Scenarios

### 1. Basic Conversation (`basic`)
**Duration**: ~17 minutes
**Peak Load**: 500 VUs

Tests typical message exchange:
1. Create conversation
2. Send customer message
3. Receive DialogFlow response
4. Send follow-up message
5. Repeat

**Targets**:
- p95 latency: < 300ms
- Throughput: 200+ RPS
- Error rate: < 1%

### 2. Conversation Setup (`setup`)
**Duration**: 10 minutes
**Peak Load**: 100 VUs (constant)

Tests `/conversation/setup` endpoint:
1. POST with custom parameters
2. Verify bot added
3. Verify webhook configured
4. Verify DialogFlow triggered
5. Send follow-up message

**Targets**:
- p95 latency: < 400ms
- Throughput: 100+ RPS
- Error rate: < 1%

### 3. Spike Test (`spike`)
**Duration**: ~15 minutes
**Pattern**: 50 → 500 → 50 VUs (repeated)

Tests behavior under sudden load:
1. Baseline: 50 VUs
2. Spike: 500 VUs for 1 minute
3. Recover: Back to 50 VUs
4. Repeat

**Targets**:
- No errors during spike
- Recovery within 30 seconds
- p95 latency: < 500ms

### 4. Full Suite (`full`)
**Duration**: ~45 minutes

Runs all scenarios sequentially:
1. Basic conversation test
2. Conversation setup test
3. Spike test

## Architecture

```
┌────────────────┐
│  k6 Load Test  │
│  (HTTP Client) │
└───────┬────────┘
        │ POST webhooks
        ↓
┌────────────────┐      ┌─────────────────┐
│   Connector    │─────▶│  DialogFlow     │
│ (Under Test)   │      │  Stub (5001)    │
└───────┬────────┘      └─────────────────┘
        │ API calls
        ↓
┌────────────────┐
│  Twilio Stub   │
│  (Port 3001)   │
└────────────────┘
```

## Stubs

### DialogFlow Stub (Port 5001)

**Features**:
- 10-50ms simulated latency
- Intent detection from message text
- Handover trigger on keywords
- Session parameter support
- Metrics endpoint: `GET /metrics`

**Keywords**:
- Handover: "human", "agent", "transfer", "escalate", "supervisor"
- Greeting: "hello", "hi", "hey"
- Help: "help", "assist"

### Twilio Stub (Port 3001)

**Features**:
- 5-20ms simulated latency
- In-memory conversation storage (Maps)
- Full Conversations API support
- Webhook management
- Participant management
- Metrics endpoint: `GET /metrics`

**Optimizations**:
- O(1) lookups with Maps
- Minimal validation
- No persistence overhead

## Results

Results are saved to `test/load/results/YYYYMMDD_HHMMSS/`:

```
results/
├── basic-conversation.json    # k6 test results (JSON)
├── conversation-setup.json    # k6 test results (JSON)
├── spike-test.json           # k6 test results (JSON)
├── load-test-report.html     # Interactive HTML report with charts ⭐
├── dialogflow-metrics.json   # Stub metrics
├── twilio-metrics.json       # Stub metrics
├── connector.log             # Connector logs
├── dialogflow-stub.log       # DialogFlow stub logs
└── twilio-stub.log          # Twilio stub logs
```

**View Results**: Open `load-test-report.html` in your browser for interactive charts showing:
- Response time distribution
- Success vs error rates
- Throughput analysis
- Latency percentiles
- Performance summary table

### Analyzing Results

#### Interactive HTML Report (Recommended)

An HTML report with interactive charts is automatically generated after each test:

```bash
# Open the report in your browser
open results/YYYYMMDD_HHMMSS/load-test-report.html
```

The report includes:
- 📊 Response time distribution bar chart
- 🎯 Success vs error rate pie chart
- 📈 Throughput comparison
- 📉 Latency percentiles line chart
- ✅ Pass/fail test criteria
- 📝 Performance summary table

#### Manual Report Generation

To regenerate or create a report for an existing test:

```bash
python3 generate-report.py results/YYYYMMDD_HHMMSS/basic-conversation.json
```

#### Raw JSON Analysis

View detailed metrics from raw JSON:
```bash
# k6 results (JSON)
cat results/YYYYMMDD_HHMMSS/basic-conversation.json | jq '.metrics'

# Stub metrics
cat results/YYYYMMDD_HHMMSS/dialogflow-metrics.json
cat results/YYYYMMDD_HHMMSS/twilio-metrics.json
```

## Performance Targets

### Minimum Acceptable
- ✅ Throughput: 100 RPS sustained
- ✅ p95 Latency: < 500ms
- ✅ Error Rate: < 1%
- ✅ Concurrent Conversations: 1000+

### Target Performance
- 🎯 Throughput: 500+ RPS sustained
- 🎯 p95 Latency: < 200ms
- 🎯 Error Rate: < 0.1%
- 🎯 Concurrent Conversations: 5000+

## Metrics

### k6 Metrics
- `http_reqs`: Total HTTP requests
- `http_req_duration`: Request latency (avg, p95, p99)
- `http_req_failed`: Failed request rate
- `vus`: Active virtual users
- `iterations`: Completed test iterations

### Custom Metrics
- `conversation_setup_duration`: Setup endpoint timing
- `message_duration`: Message processing time
- `errors`: Custom error rate

### Stub Metrics

**DialogFlow**:
```json
{
  "requests": 12453,
  "handovers": 342,
  "uptime": "600.00",
  "rps": "20.75"
}
```

**Twilio**:
```json
{
  "api_calls": 45678,
  "conversations_count": 1234,
  "webhooks_count": 2468,
  "messages_sent": 18765,
  "uptime": "600.00",
  "rps": "76.13"
}
```

## Troubleshooting

### Port already in use

```bash
# Check what's using the port
lsof -ti:3000  # Connector
lsof -ti:3001  # Twilio stub
lsof -ti:5001  # DialogFlow stub

# Kill the process
kill -9 $(lsof -ti:3000)
```

### Out of file descriptors

```bash
# Increase limit
ulimit -n 65536

# Check current limit
ulimit -n
```

### High memory usage

Monitor with:
```bash
# During test
watch -n 1 'ps aux | grep node'

# Check for leaks
node --expose-gc --inspect dist/index.js
```

### Test fails to start

Check logs:
```bash
tail -f results/YYYYMMDD_HHMMSS/*.log
```

## Advanced Usage

### Custom Test Duration

```bash
# Override test duration
k6 run --duration 5m --vus 100 k6/basic-conversation.js
```

### Custom Target

```bash
# Test against remote server
CONNECTOR_URL=https://staging.example.com ./run-load-test.sh basic
```

### Run Only Stubs

```bash
# Start DialogFlow stub
npm run stub:dialogflow

# Start Twilio stub (in another terminal)
npm run stub:twilio
```

### Manual k6 Test

```bash
# Run k6 directly
CONNECTOR_URL=http://localhost:3000 k6 run k6/basic-conversation.js

# With custom options
k6 run --vus 50 --duration 2m k6/basic-conversation.js
```

## Optimization Tips

### Before Testing

1. **Build in production mode**:
   ```bash
   NODE_ENV=production npm run build
   ```

2. **Increase system limits**:
   ```bash
   ulimit -n 65536
   sysctl -w net.core.somaxconn=4096
   ```

3. **Reduce logging**:
   ```bash
   export LOG_LEVEL=warn
   ```

4. **Close other applications** to free resources

### During Testing

1. Monitor system resources:
   ```bash
   htop  # or top
   ```

2. Watch connector logs:
   ```bash
   tail -f results/YYYYMMDD_HHMMSS/connector.log
   ```

3. Check stub metrics:
   ```bash
   curl http://localhost:5001/metrics
   curl http://localhost:3001/metrics
   ```

### After Testing

1. Analyze results for bottlenecks
2. Check for memory leaks
3. Review error logs
4. Compare with previous runs

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Load Test

on:
  schedule:
    - cron: '0 2 * * 0'  # Weekly
  workflow_dispatch:

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2

      - name: Install k6
        run: |
          sudo gpg -k
          sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
            --keyserver hkp://keyserver.ubuntu.com:80 \
            --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
          echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | \
            sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt-get update
          sudo apt-get install k6

      - name: Install dependencies
        run: npm install

      - name: Run load test
        run: cd test/load && ./run-load-test.sh quick

      - name: Upload results
        uses: actions/upload-artifact@v2
        with:
          name: load-test-results
          path: test/load/results/
```

## Next Steps

1. **Baseline**: Run quick test to establish baseline
2. **Full Suite**: Run complete test suite
3. **Analysis**: Review metrics and identify bottlenecks
4. **Optimization**: Make improvements based on findings
5. **Retest**: Verify optimizations improved performance
6. **Documentation**: Document findings and recommendations

## References

- [k6 Documentation](https://k6.io/docs/)
- [Load Test Design](LOAD_TEST_DESIGN.md)
- [Test Harness](../harness/README.md)
