const express = require('express');
const { getActorId } = require('./actor');

function createLoansRouter(libraryService) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const memberId =
        typeof req.query.memberId === 'string' && req.query.memberId.trim() !== ''
          ? req.query.memberId.trim()
          : undefined;
      const activeOnly = req.query.activeOnly;
      const actorId = getActorId(req);
      const loans = libraryService.getLoans({ memberId, activeOnly, actorId });
      res.status(200).json({ loans });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const { bookId, memberId } = req.body || {};
      const actorId = getActorId(req);
      const loan = libraryService.borrowBook({ bookId, memberId, actorId });
      res.status(201).json({ loan });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/return', (req, res, next) => {
    try {
      const loanId = req.params.id;
      const actorId = getActorId(req);
      const loan = libraryService.returnLoan({ loanId, actorId });
      res.status(200).json({ loan });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createLoansRouter };
