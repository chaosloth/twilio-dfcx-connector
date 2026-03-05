// Setup file for Jest tests

// Load environment variables for tests
import dotenv from "dotenv";
dotenv.config({ path: ".env.test" });

// Mock config to avoid Zod issues
jest.mock("../src/config/environment", () => ({
  config: {
    PORT: 3000,
    NODE_ENV: "test",
    LOG_LEVEL: "info",
    TWILIO_ACCOUNT_SID: "ACtest123456789",
    TWILIO_AUTH_TOKEN: "test_auth_token",
    GOOGLE_APPLICATION_CREDENTIALS: "test-credentials.json",
    DIALOGFLOW_PROJECT_ID: "test-project-id",
    DIALOGFLOW_LOCATION: "us-central1",
    DIALOGFLOW_AGENT_ID: "test-agent-id",
  },
}));

// Mock logger to avoid noisy test output
jest.mock("../src/utils/logger", () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));
