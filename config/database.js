const { Pool } = require('pg');
const pgvector = require('pgvector/pg');
const config = require('./index');

const poolConfig = config.db.connectionString
  ? { connectionString: config.db.connectionString }
  : {
      host: config.db.host,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
    };

const pool = new Pool(poolConfig);
const registeredClients = new WeakSet();

async function ensureVectorType(client) {
  if (registeredClients.has(client)) return;
  try {
    await pgvector.registerType(client);
  } catch (err) {
    // vector extension may not exist yet before db:init
  }
  registeredClients.add(client);
}

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

const query = async (text, params) => {
  const client = await pool.connect();
  try {
    await ensureVectorType(client);
    return await client.query(text, params);
  } finally {
    client.release();
  }
};

const getClient = async () => {
  const client = await pool.connect();
  await ensureVectorType(client);
  return client;
};

module.exports = {
  pool,
  query,
  getClient,
  pgvector,
};
