const express = require('express');
const { getActorId } = require('./actor');

function createBooksRouter(libraryService) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const books = libraryService.getBooks(search);
      res.status(200).json({ books });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const { title, author, totalCopies } = req.body || {};
      const actorId = getActorId(req);
      const book = libraryService.addBook({ title, author, totalCopies, actorId });
      res.status(201).json({ book });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createBooksRouter };
