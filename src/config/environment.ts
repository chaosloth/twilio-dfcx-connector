import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

// Define schema for environment variables
const envSchema = z.object({
  // Server
  PORT: z.string().default("3000").transform(Number).pipe(z.number()),
  NODE_ENV: z.enum(["development", "staging", "production", "test"]).default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  SERVER_URL: z.string().optional(),

  // Debug/Development
  DISABLE_SIGNATURE_VALIDATION: z.string().optional().transform(val => val === "true"),

  // Twilio
  TWILIO_ACCOUNT_SID: z.string().min(1),
  TWILIO_AUTH_TOKEN: z.string().min(1), // Used for webhook signature validation
  TWILIO_API_KEY: z.string().min(1),
  TWILIO_API_SECRET: z.string().min(1),
  TWILIO_API_BASE_URL: z.string().optional(), // Optional: Override Twilio API base URL for testing

  // Twilio Studio
  STUDIO_FLOW_SID: z.string().optional(),

  // Google Cloud / DialogFlow
  GOOGLE_APPLICATION_CREDENTIALS: z.string().min(1),
  DIALOGFLOW_PROJECT_ID: z.string().min(1),
  DIALOGFLOW_LOCATION: z.string().default("us-central1"),
  DIALOGFLOW_AGENT_ID: z.string().min(1),
  DIALOGFLOW_LANGUAGE_CODE: z.string().default("en"),
  DIALOGFLOW_DEFAULT_HANDOVER_MESSAGE: z.string().default("I'm connecting you with a human agent who can assist you further. Please wait a moment."),
  DIALOGFLOW_HANDOFF_INTENTS: z.string().optional().transform(val => val ? val.split(',').map(s => s.trim()) : []),
});

// Parse and validate environment variables
export const config = envSchema.parse(process.env);
