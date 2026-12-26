const fs = require('fs');
const path = require('path');
const { pool, query } = require('../config/database');
const { hashPassword } = require('../helpers/password.helper');
const ROLES = require('../core/constants/roles');

async function initDb() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  await query(sql);
  console.log('Database schema initialized successfully.');

  const adminEmail = 'admin@smartrag.local';
  const existing = await query('SELECT id FROM users WHERE email = $1', [adminEmail]);
  if (existing.rows.length === 0) {
    const passwordHash = await hashPassword('Admin@123');
    await query(
      'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
      ['System Admin', adminEmail, passwordHash, ROLES.ADMIN]
    );
    console.log(`Seeded default admin: ${adminEmail} / Admin@123`);
  }
}

if (require.main === module) {
  initDb()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

module.exports = initDb;
