require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');

require('./src/db');

const { startScheduler } = require('./src/jobs/handlers');
const { requestId, responseTime } = require('./src/middleware/requestMeta');
const { attachUser } = require('./src/middleware/auth');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');
const limits = require('./src/middleware/rateLimit');
const oauth = require('./src/routes/oauth');

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

// Task 1 - server-side rendering with EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Task 8 - middleware pipeline: request id -> timing -> logging -> body parsing -> cookies -> user lookup
morgan.token('id', (req) => req.id);
app.use(requestId);
app.use(responseTime);
if (process.env.NODE_ENV !== 'test') app.use(morgan(':id :method :url :status :response-time ms'));
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.use(attachUser);
app.use((req, res, next) => {
  res.locals.githubEnabled = oauth.enabled();
  res.locals.path = req.path;
  next();
});

app.use('/', require('./src/routes/pages'));
app.use('/auth', oauth);
app.use('/api', limits.api);
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/tasks', require('./src/routes/tasks'));
app.use('/api', require('./src/routes/misc'));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  startScheduler();
  app.listen(PORT, () => console.log(`Cognifyz Task Hub running on http://localhost:${PORT}`));
}

module.exports = app;
