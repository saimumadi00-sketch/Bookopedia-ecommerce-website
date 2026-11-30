const env = require('./config/env');
const app = require('./app');

app.listen(env.port, () => {
  console.log(`Bookopedia API listening on http://localhost:${env.port}`);
});
