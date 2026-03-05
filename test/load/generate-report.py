#!/usr/bin/env python3
"""
Load Test Results HTML Report Generator
Creates an interactive HTML report with charts (no external dependencies)
"""

import json
import sys
from pathlib import Path
from datetime import datetime

def parse_k6_results(json_file):
    """Parse k6 JSON output file (newline-delimited JSON)"""
    with open(json_file, 'r') as f:
        lines = f.readlines()

    # Collect all data points by metric
    metrics_data = {}

    for line in lines:
        try:
            data = json.loads(line)
            if data.get('type') == 'Point':
                metric_name = data.get('metric')
                value = data.get('data', {}).get('value', 0)

                if metric_name not in metrics_data:
                    metrics_data[metric_name] = []
                metrics_data[metric_name].append(value)
        except (json.JSONDecodeError, KeyError):
            continue

    # Calculate statistics for each metric
    aggregated_metrics = {}

    for metric_name, values in metrics_data.items():
        if not values:
            continue

        values_sorted = sorted(values)
        n = len(values)

        aggregated_metrics[metric_name] = {
            'values': {
                'count': n,
                'rate': sum(values) / (n / len(values)) if n > 0 else 0,  # Approximation
                'avg': sum(values) / n,
                'min': min(values),
                'max': max(values),
                'med': values_sorted[n // 2],
                'p(75)': values_sorted[int(n * 0.75)] if n > 0 else 0,
                'p(90)': values_sorted[int(n * 0.90)] if n > 0 else 0,
                'p(95)': values_sorted[int(n * 0.95)] if n > 0 else 0,
                'p(99)': values_sorted[int(n * 0.99)] if n > 0 else 0,
            }
        }

    # Handle specific metrics differently
    if 'http_reqs' in metrics_data:
        total_requests = len([v for v in metrics_data['http_reqs'] if v > 0])
        aggregated_metrics['http_reqs']['values']['count'] = total_requests
        # Approximate RPS based on data points
        aggregated_metrics['http_reqs']['values']['rate'] = total_requests / 60  # Assuming 60 second test

    if 'http_req_failed' in metrics_data:
        failed_count = sum(metrics_data['http_req_failed'])
        total_count = len(metrics_data.get('http_reqs', [0]))
        if total_count > 0:
            aggregated_metrics['http_req_failed'] = {
                'values': {
                    'rate': failed_count / total_count,
                    'count': int(failed_count)
                }
            }

    return {'metrics': aggregated_metrics}

def generate_html_report(metrics_data, output_file):
    """Generate HTML report with embedded charts"""
    metrics = metrics_data.get('metrics', {})

    # Extract key metrics
    duration_metrics = metrics.get('http_req_duration', {}).get('values', {})
    http_reqs = metrics.get('http_reqs', {}).get('values', {})
    failed_reqs = metrics.get('http_req_failed', {}).get('values', {})
    iterations = metrics.get('iterations', {}).get('values', {})
    vus_data = metrics.get('vus', {}).get('values', {})

    # Calculate derived metrics
    rps = http_reqs.get('rate', 0)
    total_requests = http_reqs.get('count', 0)
    error_rate = failed_reqs.get('rate', 0) * 100
    success_rate = 100 - error_rate
    p95_latency = duration_metrics.get('p(95)', 0)
    avg_latency = duration_metrics.get('avg', 0)

    # Determine test status
    tests_passed = []
    tests_failed = []

    if rps >= 100:
        tests_passed.append(f"✓ Throughput: {rps:.2f} RPS (≥100 required)")
    else:
        tests_failed.append(f"✗ Throughput: {rps:.2f} RPS (<100 required)")

    if error_rate < 1:
        tests_passed.append(f"✓ Error Rate: {error_rate:.2f}% (<1% required)")
    else:
        tests_failed.append(f"✗ Error Rate: {error_rate:.2f}% (≥1%)")

    if p95_latency < 300:
        tests_passed.append(f"✓ P95 Latency: {p95_latency:.2f}ms (<300ms target)")
    elif p95_latency < 500:
        tests_passed.append(f"⚠ P95 Latency: {p95_latency:.2f}ms (<500ms acceptable)")
    else:
        tests_failed.append(f"✗ P95 Latency: {p95_latency:.2f}ms (≥500ms)")

    overall_status = "PASS" if not tests_failed and len(tests_passed) >= 2 else "FAIL"
    status_color = "#2ecc71" if overall_status == "PASS" else "#e74c3c"

    html_content = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Load Test Results</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            padding: 20px;
            color: #333;
        }}
        .container {{
            max-width: 1400px;
            margin: 0 auto;
            background: white;
            border-radius: 15px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            overflow: hidden;
        }}
        header {{
            background: {status_color};
            color: white;
            padding: 30px;
            text-align: center;
        }}
        header h1 {{
            font-size: 2.5em;
            margin-bottom: 10px;
        }}
        header .status {{
            font-size: 1.5em;
            font-weight: bold;
            margin-top: 10px;
        }}
        .metrics-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 20px;
            padding: 30px;
            background: #f8f9fa;
        }}
        .metric-card {{
            background: white;
            padding: 25px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            text-align: center;
        }}
        .metric-card h3 {{
            color: #666;
            font-size: 0.9em;
            text-transform: uppercase;
            margin-bottom: 10px;
        }}
        .metric-card .value {{
            font-size: 2.5em;
            font-weight: bold;
            color: #333;
        }}
        .metric-card .subtext {{
            color: #999;
            font-size: 0.9em;
            margin-top: 5px;
        }}
        .charts-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
            gap: 30px;
            padding: 30px;
        }}
        .chart-container {{
            background: white;
            padding: 25px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }}
        .chart-container h2 {{
            margin-bottom: 20px;
            color: #333;
            border-bottom: 3px solid #667eea;
            padding-bottom: 10px;
        }}
        .test-results {{
            padding: 30px;
            background: white;
        }}
        .test-results h2 {{
            margin-bottom: 20px;
            color: #333;
        }}
        .test-list {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 15px;
        }}
        .test-item {{
            padding: 15px;
            border-radius: 8px;
            font-size: 1.1em;
        }}
        .test-pass {{
            background: #d5f4e6;
            color: #27ae60;
            border-left: 4px solid #27ae60;
        }}
        .test-fail {{
            background: #fadbd8;
            color: #e74c3c;
            border-left: 4px solid #e74c3c;
        }}
        footer {{
            padding: 20px;
            text-align: center;
            background: #f8f9fa;
            color: #666;
        }}
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>🚀 Load Test Results</h1>
            <div class="status">Status: {overall_status}</div>
            <p>{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}</p>
        </header>

        <div class="metrics-grid">
            <div class="metric-card">
                <h3>Total Requests</h3>
                <div class="value">{total_requests:.0f}</div>
                <div class="subtext">{rps:.2f} requests/sec</div>
            </div>
            <div class="metric-card">
                <h3>Success Rate</h3>
                <div class="value">{success_rate:.2f}%</div>
                <div class="subtext">{error_rate:.3f}% errors</div>
            </div>
            <div class="metric-card">
                <h3>Avg Latency</h3>
                <div class="value">{avg_latency:.0f}ms</div>
                <div class="subtext">Mean response time</div>
            </div>
            <div class="metric-card">
                <h3>P95 Latency</h3>
                <div class="value">{p95_latency:.0f}ms</div>
                <div class="subtext">95th percentile</div>
            </div>
        </div>

        <div class="charts-grid">
            <div class="chart-container">
                <h2>Response Time Distribution</h2>
                <canvas id="latencyChart"></canvas>
            </div>
            <div class="chart-container">
                <h2>Success vs Errors</h2>
                <canvas id="errorChart"></canvas>
            </div>
            <div class="chart-container">
                <h2>Throughput Analysis</h2>
                <canvas id="throughputChart"></canvas>
            </div>
            <div class="chart-container">
                <h2>Latency Percentiles</h2>
                <canvas id="percentilesChart"></canvas>
            </div>
        </div>

        <div class="test-results">
            <h2>Test Criteria</h2>
            <div class="test-list">
                {"".join([f'<div class="test-item test-pass">{item}</div>' for item in tests_passed])}
                {"".join([f'<div class="test-item test-fail">{item}</div>' for item in tests_failed])}
            </div>
        </div>

        <footer>
            Generated by Twilio-DialogFlow CX Connector Load Testing Framework
        </footer>
    </div>

    <script>
        // Latency Distribution Chart
        new Chart(document.getElementById('latencyChart'), {{
            type: 'bar',
            data: {{
                labels: ['Min', 'Avg', 'Median', 'Max', 'P90', 'P95', 'P99'],
                datasets: [{{
                    label: 'Response Time (ms)',
                    data: [{duration_metrics.get('min', 0):.2f}, {avg_latency:.2f}, {duration_metrics.get('med', 0):.2f},
                           {duration_metrics.get('max', 0):.2f}, {duration_metrics.get('p(90)', 0):.2f},
                           {p95_latency:.2f}, {duration_metrics.get('p(99)', 0):.2f}],
                    backgroundColor: ['#3498db', '#2ecc71', '#2ecc71', '#e74c3c', '#f39c12', '#f39c12', '#e74c3c'],
                    borderColor: '#2c3e50',
                    borderWidth: 1
                }}]
            }},
            options: {{
                responsive: true,
                plugins: {{
                    legend: {{ display: false }}
                }},
                scales: {{
                    y: {{
                        beginAtZero: true,
                        title: {{ display: true, text: 'Milliseconds' }}
                    }}
                }}
            }}
        }});

        // Error Rate Pie Chart
        new Chart(document.getElementById('errorChart'), {{
            type: 'doughnut',
            data: {{
                labels: ['Success', 'Errors'],
                datasets: [{{
                    data: [{success_rate:.2f}, {error_rate:.2f}],
                    backgroundColor: ['#2ecc71', '#e74c3c'],
                    borderWidth: 2,
                    borderColor: '#fff'
                }}]
            }},
            options: {{
                responsive: true,
                plugins: {{
                    legend: {{ position: 'bottom' }}
                }}
            }}
        }});

        // Throughput Comparison
        new Chart(document.getElementById('throughputChart'), {{
            type: 'bar',
            data: {{
                labels: ['Actual', 'Target', 'Minimum'],
                datasets: [{{
                    label: 'Requests per Second',
                    data: [{rps:.2f}, 200, 100],
                    backgroundColor: ['#3498db', '#2ecc71', '#95a5a6'],
                    borderColor: '#2c3e50',
                    borderWidth: 1
                }}]
            }},
            options: {{
                responsive: true,
                plugins: {{
                    legend: {{ display: false }}
                }},
                scales: {{
                    y: {{
                        beginAtZero: true,
                        title: {{ display: true, text: 'RPS' }}
                    }}
                }}
            }}
        }});

        // Percentiles Line Chart
        new Chart(document.getElementById('percentilesChart'), {{
            type: 'line',
            data: {{
                labels: ['P50', 'P75', 'P90', 'P95', 'P99'],
                datasets: [{{
                    label: 'Response Time (ms)',
                    data: [{duration_metrics.get('med', 0):.2f}, {duration_metrics.get('p(75)', 0):.2f},
                           {duration_metrics.get('p(90)', 0):.2f}, {p95_latency:.2f}, {duration_metrics.get('p(99)', 0):.2f}],
                    borderColor: '#9b59b6',
                    backgroundColor: 'rgba(155, 89, 182, 0.1)',
                    tension: 0.4,
                    fill: true,
                    pointRadius: 6,
                    pointHoverRadius: 8
                }},
                {{
                    label: 'Target (300ms)',
                    data: [300, 300, 300, 300, 300],
                    borderColor: '#2ecc71',
                    borderDash: [5, 5],
                    borderWidth: 2,
                    pointRadius: 0,
                    fill: false
                }}]
            }},
            options: {{
                responsive: true,
                plugins: {{
                    legend: {{ position: 'bottom' }}
                }},
                scales: {{
                    y: {{
                        beginAtZero: true,
                        title: {{ display: true, text: 'Milliseconds' }}
                    }}
                }}
            }}
        }});
    </script>
</body>
</html>
"""

    with open(output_file, 'w') as f:
        f.write(html_content)

    print(f"\n✓ HTML report generated: {output_file}")
    return output_file

def main():
    if len(sys.argv) < 2:
        print("Usage: python3 generate-report.py <k6-json-file>")
        sys.exit(1)

    json_file = sys.argv[1]
    output_dir = Path(json_file).parent
    output_file = output_dir / 'load-test-report.html'

    print(f"Analyzing results from: {json_file}")

    metrics_data = parse_k6_results(json_file)
    report_path = generate_html_report(metrics_data, output_file)

    print(f"\nOpen the report in your browser:")
    print(f"  file://{report_path.absolute()}")

if __name__ == '__main__':
    main()
