const express = require('express');
const app = express();

// Middleware
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Health check route
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Twilio-DialogFlow CX Connector Test Server',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Webhook routes
app.post('/webhook/message', (req, res) => {
  console.log('Received message webhook:', JSON.stringify(req.body, null, 2));
  res.status(200).send('OK');
});

app.post('/webhook/conversation', (req, res) => {
  console.log('Received conversation webhook:', JSON.stringify(req.body, null, 2));
  res.status(200).send('OK');
});

app.post('/webhook/participant', (req, res) => {
  console.log('Received participant webhook:', JSON.stringify(req.body, null, 2));
  res.status(200).send('OK');
});

// Direct handover endpoint
app.post('/agent-handover', (req, res) => {
  console.log('Received agent handover request:', JSON.stringify(req.body, null, 2));
  res.status(200).send('OK');
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Test server running on port ${PORT}`);
  console.log(`Health check available at http://localhost:${PORT}/health`);
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});