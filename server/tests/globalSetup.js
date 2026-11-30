/* Starts a throwaway MySQL 8.4 (downloaded once, then cached) and applies the real
 * migrations and seed, so tests run against the same SQL as production. */
const { createDB } = require('mysql-memory-server');

module.exports = async () => {
  const db = await createDB({ version: '8.4.x', logLevel: 'ERROR' });
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DB_HOST: '127.0.0.1',
    DB_PORT: String(db.port),
    DB_USER: db.username,
    DB_PASSWORD: '',
    DB_NAME: 'bookopedia_test',
    JWT_SECRET: 'test-secret-not-for-production',
    BCRYPT_ROUNDS: '4',
  });
  globalThis.__TEST_DB__ = db;

  await require('../src/db/migrate')({ fresh: true, silent: true });
  await require('../src/db/seed')({ silent: true });
  await require('../src/db/pool').end();
};
