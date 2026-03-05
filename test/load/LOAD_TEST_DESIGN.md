# Load Test Design

## Overview

This load test evaluates the maximum performance of the Twilio-DialogFlow CX Connector with both external APIs stubbed. No real API calls are made to Twilio or DialogFlow.

## Architecture

```
┌─────────────────┐
│   Load Test     │
│   (k6)          │
└────────┬────────┘
         │ HTTP Webhooks
         ↓
┌─────────────────┐       ┌─────────────────┐
│   Connector     │──────▶│  DialogFlow     │
│   (Under Test)  │       │  Stub           │
└────────┬────────┘       └─────────────────┘
         │ API Calls
         ↓
┌─────────────────┐
│   Twilio        │
│   Stub          │
└─────────────────┘
```

## Test Objectives

### Primary Metrics
1. **Throughput**: Requests per second (RPS)
2. **Latency**: Response times (p50, p95, p99)
3. **Error Rate**: Percentage of failed requests
4. **Concurrent Users**: Maximum simultaneous conversations

### Secondary Metrics
1. **Memory Usage**: Connector memory consumption under load
2. **CPU Usage**: CPU utilization patterns
3. **Database Operations**: Conversation attribute read/write performance (via Twilio stub)
4. **Session Management**: Cookie handling and session affinity

### Performance Targets

**Minimum Acceptable Performance:**
- Throughput: 100 RPS sustained
- p95 Latency: < 500ms
- Error Rate: < 1%
- Concurrent Conversations: 1000+

**Target Performance:**
- Throughput: 500+ RPS sustained
- p95 Latency: < 200ms
- Error Rate: < 0.1%
- Concurrent Conversations: 5000+

## Test Scenarios

### Scenario 1: Basic Conversation Flow
**Purpose**: Test typical message exchange with DialogFlow

**Flow:**
1. Create conversation webhook
2. Send customer message
3. Wait for DialogFlow response
4. Send follow-up message
5. Repeat 3-5 times

**Load Pattern**: Ramp from 1 to 500 VUs over 5 minutes, sustain 5 minutes

**Expected Performance:**
- p95 latency: < 200ms
- Throughput: 200+ RPS

### Scenario 2: Conversation Setup (Studio Flow)
**Purpose**: Test `/conversation/setup` endpoint with custom parameters

**Flow:**
1. POST to `/conversation/setup` with custom parameters
2. Verify bot added
3. Verify webhook configured
4. Verify DialogFlow triggered

**Load Pattern**: Constant 100 VUs for 10 minutes

**Expected Performance:**
- p95 latency: < 300ms (more operations)
- Throughput: 100+ RPS
- No database conflicts

### Scenario 3: Agent Handover
**Purpose**: Test handover flow with webhook switching

**Flow:**
1. Create conversation
2. Send messages until handover trigger
3. Verify DialogFlow webhook removed
4. Verify Studio webhook added

**Load Pattern**: Ramp from 1 to 200 VUs over 5 minutes

**Expected Performance:**
- p95 latency: < 400ms (webhook operations)
- Throughput: 80+ RPS
- No webhook conflicts

### Scenario 4: Mixed Workload
**Purpose**: Realistic mix of all operations

**Flow:**
- 60% basic messages
- 25% conversation setup
- 10% handover
- 5% health checks

**Load Pattern**: Ramp to 300 VUs, sustain 15 minutes

**Expected Performance:**
- p95 latency: < 300ms
- Throughput: 200+ RPS
- Error rate: < 0.5%

### Scenario 5: Spike Test
**Purpose**: Test behavior under sudden load increase

**Load Pattern:**
- Baseline: 50 VUs for 2 minutes
- Spike: 500 VUs for 1 minute
- Return: 50 VUs for 2 minutes
- Repeat 3 times

**Expected Performance:**
- No errors during spike
- Recovery within 30 seconds
- Memory returns to baseline

### Scenario 6: Soak Test
**Purpose**: Test stability over extended period

**Load Pattern**: Constant 100 VUs for 2 hours

**Expected Performance:**
- No memory leaks
- Consistent latency
- No error rate increase
- No connection leaks

## Stub Requirements

### DialogFlow Stub
**Capabilities:**
- Respond within 10-50ms (simulate network)
- Support session parameters
- Return handover responses for specific triggers
- Track request count for verification

**Endpoints:**
- `POST /detectIntent` - Main DialogFlow endpoint

### Twilio Stub
**Capabilities:**
- Conversation CRUD operations (in-memory)
- Participant management (in-memory)
- Webhook management (in-memory)
- Message sending (record only)
- Respond within 5-20ms

**Endpoints:**
- `GET /v1/Conversations/:sid`
- `POST /v1/Conversations/:sid`
- `PATCH /v1/Conversations/:sid`
- `POST /v1/Conversations/:sid/Participants`
- `POST /v1/Conversations/:sid/Webhooks`
- `POST /v1/Conversations/:sid/Messages`

## Test Execution Plan

### Phase 1: Baseline (10 minutes)
1. Single user test - verify functionality
2. 10 users - establish baseline
3. Collect metrics

### Phase 2: Ramp-Up (20 minutes)
1. Scenario 1: 1 → 500 VUs
2. Monitor for bottlenecks
3. Identify breaking point

### Phase 3: Sustained Load (30 minutes)
1. Run at 70% of breaking point
2. Monitor memory and CPU
3. Check for leaks

### Phase 4: Spike Test (15 minutes)
1. Run Scenario 5
2. Monitor recovery
3. Check error handling

### Phase 5: Soak Test (2 hours)
1. Run Scenario 6
2. Monitor stability
3. Check for degradation

### Phase 6: Stress Test (30 minutes)
1. Push beyond breaking point
2. Identify failure mode
3. Test graceful degradation

## Metrics Collection

### k6 Metrics
- `http_reqs`: Total HTTP requests
- `http_req_duration`: Request latency
- `http_req_failed`: Failed requests
- `vus`: Virtual users
- `iterations`: Completed scenarios

### Custom Metrics
- `conversation_setup_duration`: Setup endpoint timing
- `handover_duration`: Handover flow timing
- `dialogflow_calls`: DialogFlow requests
- `twilio_calls`: Twilio API calls
- `session_cookie_set`: Session affinity cookies

### System Metrics (via Prometheus/Grafana)
- `process_cpu_percent`: CPU usage
- `process_resident_memory_bytes`: Memory usage
- `nodejs_eventloop_lag_seconds`: Event loop lag
- `nodejs_heap_size_used_bytes`: Heap usage

## Success Criteria

### Functional
- ✅ All scenarios complete without errors
- ✅ No data corruption in stubs
- ✅ Proper error handling under load
- ✅ Session affinity maintained

### Performance
- ✅ Sustained 200+ RPS for 30 minutes
- ✅ p95 latency < 300ms under load
- ✅ Error rate < 1%
- ✅ Support 1000+ concurrent conversations

### Stability
- ✅ No memory leaks over 2 hours
- ✅ Consistent latency (no degradation)
- ✅ Graceful recovery from spikes
- ✅ No connection leaks

### Scalability
- ✅ Linear scaling up to breaking point
- ✅ Predictable degradation beyond capacity
- ✅ No cascading failures

## Bottleneck Analysis

### Expected Bottlenecks

1. **Event Loop Blocking**
   - Symptom: Increasing latency, high event loop lag
   - Solution: Profile with clinic.js, optimize synchronous code

2. **Memory Pressure**
   - Symptom: Increasing memory, GC pauses
   - Solution: Check for leaks, optimize data structures

3. **Database Operations** (Twilio API calls)
   - Symptom: Slow conversation attribute operations
   - Solution: Connection pooling, caching

4. **External API Latency** (Even stubbed)
   - Symptom: Variance in response times
   - Solution: Circuit breakers, timeouts

5. **CPU Saturation**
   - Symptom: High CPU, request queueing
   - Solution: Horizontal scaling, optimize hot paths

## Failure Modes

### Graceful Degradation
1. **High Load**: Increased latency, but no errors
2. **Resource Exhaustion**: 503 Service Unavailable
3. **Timeout**: 504 Gateway Timeout
4. **Rate Limiting**: 429 Too Many Requests

### Catastrophic Failures (Should Not Occur)
1. ❌ Process crash
2. ❌ Data corruption
3. ❌ Unhandled exceptions
4. ❌ Memory exhaustion (OOM kill)

## Reporting

### Real-time Dashboard
- Current RPS
- Active VUs
- Error rate
- p95 latency
- CPU/Memory graphs

### Summary Report
1. **Executive Summary**
   - Maximum sustained RPS
   - Breaking point
   - Recommended capacity

2. **Detailed Metrics**
   - Latency percentiles
   - Error breakdown
   - Resource utilization

3. **Recommendations**
   - Scaling strategy
   - Configuration tuning
   - Code optimizations

4. **Comparison**
   - vs. Previous tests
   - vs. Target performance
   - vs. Production metrics (if available)

## Environment Configuration

### Connector Configuration
```bash
NODE_ENV=production
LOG_LEVEL=warn  # Reduce logging overhead
DIALOGFLOW_ENDPOINT=http://localhost:5001
TWILIO_API_BASE_URL=http://localhost:3001
DISABLE_SIGNATURE_VALIDATION=true  # No validation overhead
STUDIO_FLOW_SID=FWload-test-stub
```

### Resource Limits
```bash
# Increase file descriptors
ulimit -n 65536

# Increase connection limits
sysctl -w net.core.somaxconn=4096
sysctl -w net.ipv4.tcp_max_syn_backlog=8192
```

### Node.js Tuning
```bash
# Increase heap size
NODE_OPTIONS="--max-old-space-size=4096"

# Enable CPU profiling (if needed)
NODE_OPTIONS="--prof"

# Enable heap snapshots (if needed)
NODE_OPTIONS="--heapsnapshot-signal=SIGUSR2"
```

## Tools

### Load Generation
- **k6**: Primary load testing tool
- **Artillery**: Alternative for comparison
- **autocannon**: Quick benchmarking

### Monitoring
- **k6 dashboard**: Real-time metrics
- **Grafana**: System metrics visualization
- **Prometheus**: Metrics collection
- **clinic.js**: Node.js profiling

### Analysis
- **0x**: CPU flame graphs
- **heapdump**: Memory leak detection
- **why-is-node-running**: Connection leak detection

## Next Steps

1. Implement stub servers
2. Create k6 test scripts
3. Set up monitoring
4. Run baseline tests
5. Execute full test suite
6. Analyze results
7. Optimize and retest
8. Document findings
