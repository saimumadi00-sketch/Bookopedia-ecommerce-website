// Runs before each test file. DB_* come from globalSetup (throwaway MySQL).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.BCRYPT_ROUNDS = '4';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.SMTP_HOST = '';
