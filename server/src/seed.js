require('dotenv').config();
const { connectDB, disconnectDB } = require('./config/db');
const { seedDemoData, DEMO_EMAIL, DEMO_PASSWORD } = require('./seedData');

/** Usage: npm run seed — creates demo@splitease.app / demo1234 with sample data. */
async function run() {
  await connectDB();
  await seedDemoData();
  console.log(`[seed] Demo account ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  await disconnectDB();
  process.exit(0);
}
run().catch((err) => { console.error('[seed] Failed:', err.message); process.exit(1); });
