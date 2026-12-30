const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const config = require('./config');
const { pool } = require('./config/database');
const apiRoutes = require('./routes/api');
const adminRoutes = require('./routes/admin');
const clientRoutes = require('./routes/client');
const errorHandler = require('./middlewares/error.middleware');
const { assertSafeAdminDevMode } = require('./middlewares/admin-auth.middleware');
const { NotFoundError } = require('./core/response/error-response');

assertSafeAdminDevMode();
config.assertSafeJwtSecret();

const app = express();

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public'), { redirect: false }));

app.use('/api', apiRoutes);
app.use('/admin', adminRoutes);
app.use('/', clientRoutes);

app.use((req, res, next) => {
  next(new NotFoundError(`Route not found: ${req.originalUrl}`));
});

app.use(errorHandler);

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('PostgreSQL connected.');
  } catch (err) {
    console.warn('Warning: PostgreSQL connection check failed:', err.message);
  }

  app.listen(config.port, () => {
    console.log(`SmartRag server running on http://localhost:${config.port} (${config.env})`);
    console.log(`AI Provider: ${config.ai.provider}`);
  });
}

startServer();

module.exports = app;
