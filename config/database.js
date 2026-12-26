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

pool.on('connect', async (client) => {
  try {
    await pgvector.registerType(client);
  } catch (err) {
    // vector extension may not exist yet before db:init
  }
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

const query = (text, params) => pool.query(text, params);

const getClient = () => pool.connect();

module.exports = {
  pool,
  query,
  getClient,
  pgvector,
};
