const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const dns = require('dns');

// Some home networks cannot look up Atlas addresses. Hosts use their own DNS.
if (env.nodeEnv !== 'production') dns.setServers(['8.8.8.8', '8.8.4.4']);

async function start() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`Triage API listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
