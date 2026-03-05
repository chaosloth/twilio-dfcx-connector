import express from "express";
import cookieParser from "cookie-parser";
import { twilioAuthMiddleware } from "./middleware/twilioAuthMiddleware";
import { errorHandlerMiddleware } from "./middleware/errorHandlerMiddleware";
import { sessionAffinityMiddleware } from "./middleware/sessionAffinityMiddleware";
import { WebhookController } from "./controllers/webhookController";
import { HealthController } from "./controllers/healthController";
import { ConversationService } from "./services/conversationService";
import { DialogflowService } from "./services/dialogflowService";
import { TwilioService } from "./services/twilioService";

// Create services
const dialogflowService = new DialogflowService();
const twilioService = new TwilioService();
const conversationService = new ConversationService(dialogflowService, twilioService);

// Create controllers
const webhookController = new WebhookController(conversationService);
const healthController = new HealthController();

// Create Express app
const app = express();

// Middleware
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(cookieParser());

// Session affinity for load balancing (sets sticky session cookie)
app.use(sessionAffinityMiddleware);

// Health check route - no auth required
app.get("/health", (req, res) => healthController.check(req, res));

// Twilio webhook routes
app.post("/webhook/message", twilioAuthMiddleware, (req, res) => webhookController.handleIncomingMessage(req, res));

app.post("/webhook/conversation", twilioAuthMiddleware, (req, res) =>
  webhookController.handleConversationAdded(req, res),
);

app.post("/webhook/participant", twilioAuthMiddleware, (req, res) =>
  webhookController.handleParticipantAdded(req, res),
);

// Conversation setup endpoint
app.post("/conversation/setup", twilioAuthMiddleware, (req, res) =>
  webhookController.setupConversation(req, res)
);

// Error handling
app.use(errorHandlerMiddleware);

// Export for use in index.ts
export { app };
