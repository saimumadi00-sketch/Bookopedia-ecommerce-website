// FILE: server/tests/setupEnv.js — sets test-only environment variables before each test file loads the app.
// Connected to: src/config/env.js (reads these), server/package.json (jest setupFiles).
// Runs before each test file. DB_* come from globalSetup (throwaway MySQL).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.BCRYPT_ROUNDS = '4';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.SMTP_HOST = '';
