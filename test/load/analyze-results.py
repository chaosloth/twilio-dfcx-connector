#!/usr/bin/env python3
"""
Load Test Results Analyzer
Generates graphs from k6 JSON output
"""

import json
import sys
from datetime import datetime
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from pathlib import Path

def parse_k6_results(json_file):
    """Parse k6 JSON output file"""
    with open(json_file, 'r') as f:
        # k6 outputs newline-delimited JSON
        lines = f.readlines()

    # Parse metrics from the last line (summary)
    metrics_data = None
    for line in reversed(lines):
        try:
            data = json.loads(line)
            if data.get('type') == 'Point' and 'metric' in data:
                continue
            if 'metrics' in data:
                metrics_data = data
                break
        except json.JSONDecodeError:
            continue

    if not metrics_data:
        print("Error: Could not find metrics in k6 output")
        sys.exit(1)

    return metrics_data

def create_graphs(metrics_data, output_dir):
    """Create visualization graphs from metrics data"""
    metrics = metrics_data.get('metrics', {})

    # Create figure with subplots
    fig = plt.figure(figsize=(16, 10))
    fig.suptitle('Load Test Results', fontsize=16, fontweight='bold')

    # 1. Request Duration (Latency) - Bar chart
    ax1 = plt.subplot(2, 3, 1)
    duration_metrics = metrics.get('http_req_duration', {}).get('values', {})
    if duration_metrics:
        latency_labels = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)']
        latency_values = [
            duration_metrics.get('avg', 0),
            duration_metrics.get('min', 0),
            duration_metrics.get('med', 0),
            duration_metrics.get('max', 0),
            duration_metrics.get('p(90)', 0),
            duration_metrics.get('p(95)', 0),
            duration_metrics.get('p(99)', 0)
        ]
        colors = ['#2ecc71' if v < 300 else '#e74c3c' if v > 500 else '#f39c12'
                  for v in latency_values]
        bars = ax1.bar(latency_labels, latency_values, color=colors, alpha=0.7)
        ax1.set_ylabel('Duration (ms)')
        ax1.set_title('Request Duration (Latency)')
        ax1.axhline(y=300, color='g', linestyle='--', label='Target (300ms)')
        ax1.axhline(y=500, color='r', linestyle='--', label='Max (500ms)')
        ax1.legend(loc='upper left')
        ax1.grid(axis='y', alpha=0.3)

        # Add value labels on bars
        for bar, value in zip(bars, latency_values):
            height = bar.get_height()
            ax1.text(bar.get_x() + bar.get_width()/2., height,
                    f'{value:.1f}',
                    ha='center', va='bottom', fontsize=9)

    # 2. Throughput (RPS)
    ax2 = plt.subplot(2, 3, 2)
    http_reqs = metrics.get('http_reqs', {}).get('values', {})
    if http_reqs:
        rps = http_reqs.get('rate', 0)
        total_reqs = http_reqs.get('count', 0)

        ax2.bar(['Actual RPS', 'Target RPS', 'Min Required'],
                [rps, 200, 100],
                color=['#3498db', '#2ecc71', '#95a5a6'],
                alpha=0.7)
        ax2.set_ylabel('Requests per Second')
        ax2.set_title('Throughput (RPS)')
        ax2.grid(axis='y', alpha=0.3)

        # Add value labels
        ax2.text(0, rps, f'{rps:.2f}', ha='center', va='bottom', fontweight='bold')
        ax2.text(1, 200, '200', ha='center', va='bottom')
        ax2.text(2, 100, '100', ha='center', va='bottom')

        # Add total requests annotation
        ax2.annotate(f'Total Requests: {total_reqs}',
                    xy=(0.5, 0.95), xycoords='axes fraction',
                    ha='center', va='top',
                    bbox=dict(boxstyle='round', facecolor='wheat', alpha=0.5))

    # 3. Error Rate
    ax3 = plt.subplot(2, 3, 3)
    failed_reqs = metrics.get('http_req_failed', {}).get('values', {})
    if failed_reqs:
        error_rate = failed_reqs.get('rate', 0) * 100
        success_rate = 100 - error_rate

        colors = ['#2ecc71', '#e74c3c']
        explode = (0.05, 0) if error_rate > 0 else (0, 0)

        ax3.pie([success_rate, error_rate],
                labels=['Success', 'Failed'],
                colors=colors,
                autopct='%1.2f%%',
                startangle=90,
                explode=explode)
        ax3.set_title('Success vs Error Rate')

        # Add pass/fail indicator
        if error_rate < 1:
            status = '✓ PASS'
            status_color = 'green'
        else:
            status = '✗ FAIL'
            status_color = 'red'
        ax3.text(0, -1.3, status, ha='center', fontsize=14,
                fontweight='bold', color=status_color)

    # 4. Virtual Users
    ax4 = plt.subplot(2, 3, 4)
    vus_data = metrics.get('vus', {}).get('values', {})
    if vus_data:
        vus_min = vus_data.get('min', 0)
        vus_max = vus_data.get('max', 0)
        vus_avg = vus_data.get('value', 0)

        ax4.plot([0, 1, 2], [vus_min, vus_avg, vus_max],
                marker='o', linewidth=2, markersize=10, color='#9b59b6')
        ax4.fill_between([0, 1, 2], [vus_min, vus_avg, vus_max], alpha=0.3, color='#9b59b6')
        ax4.set_xticks([0, 1, 2])
        ax4.set_xticklabels(['Min', 'Avg', 'Max'])
        ax4.set_ylabel('Virtual Users')
        ax4.set_title('Virtual Users Over Time')
        ax4.grid(axis='y', alpha=0.3)

        # Add value labels
        for i, v in enumerate([vus_min, vus_avg, vus_max]):
            ax4.text(i, v, f'{v:.0f}', ha='center', va='bottom')

    # 5. Iterations
    ax5 = plt.subplot(2, 3, 5)
    iterations = metrics.get('iterations', {}).get('values', {})
    if iterations:
        total_iter = iterations.get('count', 0)
        iter_rate = iterations.get('rate', 0)

        ax5.bar(['Total\nIterations', 'Iterations\nper Second'],
                [total_iter, iter_rate],
                color=['#e67e22', '#1abc9c'],
                alpha=0.7)
        ax5.set_title('Test Iterations')
        ax5.grid(axis='y', alpha=0.3)

        # Add value labels
        ax5.text(0, total_iter, f'{total_iter:.0f}', ha='center', va='bottom')
        ax5.text(1, iter_rate, f'{iter_rate:.2f}', ha='center', va='bottom')

    # 6. Performance Summary Table
    ax6 = plt.subplot(2, 3, 6)
    ax6.axis('off')

    # Build summary data
    summary_data = [
        ['Metric', 'Value', 'Status'],
        ['─' * 20, '─' * 15, '─' * 8],
        ['Total Requests', f"{http_reqs.get('count', 0):.0f}", ''],
        ['Throughput (RPS)', f"{http_reqs.get('rate', 0):.2f}",
         '✓' if http_reqs.get('rate', 0) >= 100 else '✗'],
        ['Error Rate', f"{failed_reqs.get('rate', 0) * 100:.2f}%",
         '✓' if failed_reqs.get('rate', 0) < 0.01 else '✗'],
        ['Avg Latency', f"{duration_metrics.get('avg', 0):.2f}ms", ''],
        ['P95 Latency', f"{duration_metrics.get('p(95)', 0):.2f}ms",
         '✓' if duration_metrics.get('p(95)', 0) < 300 else '✗'],
        ['P99 Latency', f"{duration_metrics.get('p(99)', 0):.2f}ms", ''],
        ['Total Iterations', f"{iterations.get('count', 0):.0f}", ''],
        ['Virtual Users', f"{vus_data.get('max', 0):.0f}", ''],
    ]

    table = ax6.table(cellText=summary_data,
                     cellLoc='left',
                     loc='center',
                     colWidths=[0.5, 0.3, 0.2])
    table.auto_set_font_size(False)
    table.set_fontsize(10)
    table.scale(1, 2)

    # Style header row
    for i in range(3):
        table[(0, i)].set_facecolor('#34495e')
        table[(0, i)].set_text_props(weight='bold', color='white')

    # Color status column
    for i in range(2, len(summary_data)):
        cell = table[(i, 2)]
        if cell.get_text().get_text() == '✓':
            cell.set_facecolor('#d5f4e6')
            cell.set_text_props(color='green', weight='bold')
        elif cell.get_text().get_text() == '✗':
            cell.set_facecolor('#fadbd8')
            cell.set_text_props(color='red', weight='bold')

    ax6.set_title('Performance Summary', fontweight='bold', pad=20)

    plt.tight_layout()

    # Save graph
    output_file = Path(output_dir) / 'load-test-results.png'
    plt.savefig(output_file, dpi=150, bbox_inches='tight')
    print(f"\n✓ Graph saved to: {output_file}")

    # Also display if in interactive mode
    try:
        plt.show()
    except:
        pass

def main():
    if len(sys.argv) < 2:
        print("Usage: python3 analyze-results.py <k6-json-file>")
        sys.exit(1)

    json_file = sys.argv[1]
    output_dir = Path(json_file).parent

    print(f"Analyzing results from: {json_file}")

    metrics_data = parse_k6_results(json_file)
    create_graphs(metrics_data, output_dir)

    print("\nAnalysis complete!")

if __name__ == '__main__':
    main()
