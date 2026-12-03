const express = require('express');
const cors = require('cors');
const { store } = require('./data/store');
const { LibraryService, DomainError } = require('./services/libraryService');
const { createBooksRouter } = require('./routes/books');
const { createLoansRouter } = require('./routes/loans');

const PORT = Number(process.env.PORT) || 3000;

function createApp(customStore = store) {
  const app = express();
  const libraryService = new LibraryService(customStore);

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/users', (_req, res, next) => {
    try {
      const users = libraryService.getUsers();
      res.status(200).json({ users });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/books', createBooksRouter(libraryService));
  app.use('/api/loans', createLoansRouter(libraryService));

  app.post('/api/seed/reset', (_req, res, next) => {
    try {
      const data = libraryService.resetSeed();
      res.status(200).json({ message: 'Seed data reset.', ...data });
    } catch (err) {
      next(err);
    }
  });

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (err instanceof DomainError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Unexpected error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, libraryService };
}

if (require.main === module) {
  const { app } = createApp();
  app.listen(PORT, () => {
    console.log(`Library Management backend listening on http://localhost:${PORT}`);
  });
}

module.exports = { createApp };