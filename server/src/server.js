// FILE: server/src/server.js — starts the legacy Express API on a port (npm start in server/).
// Connected to: app.js (the application), config/env.js (port).

// Configuration (port).
const env = require('./config/env');
// The built application.
const app = require('./app');

// Start listening for HTTP requests.
app.listen(env.port, () => {
  // Log the address once the server is ready.
  console.log(`Bookopedia API listening on http://localhost:${env.port}`);
});
