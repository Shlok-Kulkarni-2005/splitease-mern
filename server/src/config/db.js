const mongoose = require('mongoose');

let memoryServer = null;
let usingMemoryDB = false;

/**
 * Connect to MongoDB.
 * - MONGO_URI set   -> connect to that database (local MongoDB / Atlas).
 * - MONGO_URI unset -> in-memory MongoDB (mongodb-memory-server) so the
 *   project demos with zero configuration. Data resets on restart;
 *   set MONGO_URI in server/.env for persistent storage.
 */
async function connectDB() {
  let uri = process.env.MONGO_URI;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    usingMemoryDB = true;
    console.log('[db] MONGO_URI not set — using in-memory MongoDB for local demo. Data resets on restart.');
  }
  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
  await mongoose.connect(uri);
  return uri;
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) { await memoryServer.stop(); memoryServer = null; }
}

module.exports = { connectDB, disconnectDB, isMemoryDB: () => usingMemoryDB };
