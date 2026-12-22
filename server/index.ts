import { env } from './env.js';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';

const db = getDb();
const seedResult = seedDatabase(db);
console.log(`[db] ${seedResult.message}`);

const app = createApp();
app.listen(env.port, () => {
  console.log(`[server] ElevateIQ API running at http://localhost:${env.port} (provider: ${env.aiProvider})`);
});
