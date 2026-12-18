// FILE: server/tests/globalTeardown.js — Jest global teardown (runs once after all tests).
// Connected to: globalSetup.js, which stored the throwaway MySQL server in globalThis.__TEST_DB__.
// Exported teardown function.
module.exports = async () => {
  // Stop the throwaway database if it was started.
  await globalThis.__TEST_DB__?.stop();
};
