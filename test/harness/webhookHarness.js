/**
 * Twilio-DialogFlow CX Connector - Webhook Test Harness
 *
 * This script simulates Twilio Conversations API webhooks for testing the connector.
 * It supports running different conversation scenarios defined in JSON files.
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');

// Configuration
const DEFAULT_CONFIG = {
  baseUrl: 'http://localhost:3000',
  scenarioPath: path.join(__dirname, 'scenarios'),
  delay: 1000, // Delay between webhook calls in ms
  logResponses: true,
};

// Setup console colors
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

// Helper function to pause execution
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Send a webhook request
 * @param {Object} webhook - The webhook payload
 * @param {string} endpoint - The endpoint to send the webhook to
 * @param {Object} config - Configuration options
 */
async function sendWebhook(webhook, endpoint, config) {
  try {
    console.log(`${colors.bright}${colors.blue}➤ Sending webhook to ${endpoint}:${colors.reset}`);
    console.log(JSON.stringify(webhook, null, 2));

    const url = `${config.baseUrl}${endpoint}`;
    const response = await axios.post(url, webhook);

    if (config.logResponses) {
      console.log(`${colors.green}✓ Response (${response.status}):${colors.reset}`);
      if (response.data) {
        console.log(JSON.stringify(response.data, null, 2));
      } else {
        console.log("No response data");
      }
    }

    return response;
  } catch (error) {
    console.error(`${colors.red}✗ Error sending webhook:${colors.reset}`, error.message);
    if (error.response) {
      console.error(`${colors.red}Status:${colors.reset}`, error.response.status);
      console.error(`${colors.red}Data:${colors.reset}`, error.response.data);
    }
    throw error;
  }
}

/**
 * Run a scenario from a JSON file
 * @param {string} scenarioFile - Path to the scenario JSON file
 * @param {Object} config - Configuration options
 */
async function runScenario(scenarioFile, config) {
  try {
    console.log(`\n${colors.bright}${colors.magenta}===== Running Scenario: ${path.basename(scenarioFile)} =====${colors.reset}\n`);

    // Load scenario
    const scenario = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
    console.log(`${colors.cyan}Scenario Description: ${scenario.description}${colors.reset}\n`);

    // Process steps
    for (const [index, step] of scenario.steps.entries()) {
      console.log(`\n${colors.bright}${colors.yellow}Step ${index + 1}: ${step.description}${colors.reset}`);

      // Wait before sending webhook (except for first step)
      if (index > 0) {
        console.log(`Waiting ${config.delay}ms before next webhook...`);
        await sleep(config.delay);
      }

      // Send the webhook
      await sendWebhook(step.webhook, step.endpoint, config);

      // Additional delay if specified in step
      if (step.additionalDelay) {
        console.log(`Additional delay: ${step.additionalDelay}ms`);
        await sleep(step.additionalDelay);
      }
    }

    console.log(`\n${colors.green}${colors.bright}✓ Scenario Completed Successfully: ${scenario.description}${colors.reset}\n`);
    return true;
  } catch (error) {
    console.error(`\n${colors.red}${colors.bright}✗ Scenario Failed: ${error.message}${colors.reset}\n`);
    return false;
  }
}

/**
 * Main function to run all scenarios or a specific one
 */
async function main() {
  // Parse command line args
  const args = process.argv.slice(2);
  const config = { ...DEFAULT_CONFIG };

  // Check for specific scenario to run
  let specificScenario = null;
  if (args.length > 0) {
    if (args[0].endsWith('.json')) {
      specificScenario = args[0];
    } else {
      specificScenario = `${args[0]}.json`;
    }
  }

  // Check for custom base URL
  const baseUrlArg = args.find(arg => arg.startsWith('--url='));
  if (baseUrlArg) {
    config.baseUrl = baseUrlArg.split('=')[1];
  }

  console.log(`${colors.bright}Twilio-DialogFlow CX Connector - Webhook Test Harness${colors.reset}`);
  console.log(`Base URL: ${config.baseUrl}`);

  try {
    // Get list of scenarios to run
    let scenarioFiles;

    if (specificScenario) {
      const specificPath = path.join(config.scenarioPath, specificScenario);
      if (fs.existsSync(specificPath)) {
        scenarioFiles = [specificPath];
      } else {
        throw new Error(`Scenario file not found: ${specificScenario}`);
      }
    } else {
      scenarioFiles = fs.readdirSync(config.scenarioPath)
        .filter(file => file.endsWith('.json'))
        .map(file => path.join(config.scenarioPath, file));
    }

    console.log(`Found ${scenarioFiles.length} scenario(s) to run\n`);

    // Run each scenario
    const results = [];
    for (const scenarioFile of scenarioFiles) {
      const success = await runScenario(scenarioFile, config);
      results.push({ file: path.basename(scenarioFile), success });
    }

    // Summary
    console.log(`\n${colors.bright}===== Test Summary =====${colors.reset}`);
    let passCount = 0;

    results.forEach(result => {
      if (result.success) {
        console.log(`${colors.green}✓ PASS${colors.reset}: ${result.file}`);
        passCount++;
      } else {
        console.log(`${colors.red}✗ FAIL${colors.reset}: ${result.file}`);
      }
    });

    console.log(`\n${passCount} of ${results.length} scenarios passed`);

    // Exit with appropriate code
    if (passCount < results.length) {
      process.exit(1);
    }
  } catch (error) {
    console.error(`${colors.red}${colors.bright}Error: ${error.message}${colors.reset}`);
    process.exit(1);
  }
}

// Run the main function
main();