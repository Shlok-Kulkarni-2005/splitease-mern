require('dotenv').config();
const app = require('./app');
const { connectDB, isMemoryDB } = require('./config/db');
const { seedDemoData, DEMO_EMAIL, DEMO_PASSWORD } = require('./seedData');

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  // Auto-seed demo data in in-memory demo mode (or when SEED_DEMO=true),
  // so a fresh clone shows a working app immediately.
  if (isMemoryDB() || process.env.SEED_DEMO === 'true') {
    if (process.env.SEED_DEMO !== 'false') {
      await seedDemoData();
      console.log(`[seed] Demo account ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    }
  }
  app.listen(PORT, () => console.log(`[server] SplitEase API listening on http://localhost:${PORT}`));
}
start().catch((err) => { console.error('[server] Failed to start:', err.message); process.exit(1); });
