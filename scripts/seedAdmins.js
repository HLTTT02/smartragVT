const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');

const INITIAL_ADMINS = [
  {
    username: 'admin0001',
    email: 'admin0001@smartrag.local',
    password: process.env.SEED_ADMIN1_PASSWORD || '123456',
    fullName: 'Quản trị viên 01',
    department: 'Quản trị hệ thống',
  },
  {
    username: 'admin0002',
    email: 'admin0002@smartrag.local',
    password: process.env.SEED_ADMIN2_PASSWORD || '123456',
    fullName: 'Quản trị viên 02',
    department: 'Quản trị hệ thống',
  },
];

async function run() {
  try {
    const migrationSql = fs.readFileSync(
      path.join(__dirname, '..', 'migrations', '005_enable_admins.sql'),
      'utf8'
    );
    await pool.query(migrationSql);

    for (const acc of INITIAL_ADMINS) {
      const hash = await bcrypt.hash(acc.password, 10);
      const existing = await pool.query(
        'SELECT id FROM admins WHERE lower(username) = lower($1) AND deleted_at IS NULL',
        [acc.username]
      );
      if (existing.rows.length) {
        await pool.query(
          `UPDATE admins
           SET password_hash = $2, status = 'ACTIVE', updated_at = now()
           WHERE id = $1`,
          [existing.rows[0].id, hash]
        );
        console.log(`Updated existing admin: ${acc.username} (id=${existing.rows[0].id})`);
      } else {
        const ins = await pool.query(
          `INSERT INTO admins (username, email, password_hash, full_name, department, status)
           VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
           RETURNING id, username, full_name`,
          [acc.username, acc.email, hash, acc.fullName, acc.department]
        );
        console.log(`Created admin: ${ins.rows[0].username} (id=${ins.rows[0].id})`);
      }
    }

    const list = await pool.query(
      'SELECT id, username, email, full_name, status FROM admins WHERE deleted_at IS NULL ORDER BY id ASC'
    );
    console.log('Active admins in DB:', JSON.stringify(list.rows));
  } catch (err) {
    console.error('Seed admins failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
