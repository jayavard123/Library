const MS_PER_DAY = 24 * 60 * 60 * 1000;
const LOAN_PERIOD_DAYS = 14;
const MAX_ACTIVE_LOANS_PER_MEMBER = 3;

class DomainError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'DomainError';
    this.statusCode = statusCode;
  }
}

function isLoanOverdue(loan, nowMs = Date.now()) {
  if (loan.returnedAt !== null) {
    return false;
  }
  return nowMs > new Date(loan.dueDate).getTime();
}

function enrichLoan(loan, store, nowMs = Date.now()) {
  const book = store.books.find((b) => b.id === loan.bookId);
  const member = store.users.find((u) => u.id === loan.memberId);
  const dueMs = new Date(loan.dueDate).getTime();
  const overdue = isLoanOverdue(loan, nowMs);
  const daysOverdue = overdue ? Math.max(1, Math.ceil((nowMs - dueMs) / MS_PER_DAY)) : 0;
  const daysUntilDue =
    loan.returnedAt === null && !overdue ? Math.max(0, Math.ceil((dueMs - nowMs) / MS_PER_DAY)) : 0;

  return {
    ...loan,
    bookTitle: book ? book.title : 'Unknown Book',
    bookAuthor: book ? book.author : 'Unknown Author',
    memberName: member ? member.name : 'Unknown Member',
    memberEmail: member ? member.email : '',
    isOverdue: overdue,
    daysOverdue,
    daysUntilDue,
  };
}

class LibraryService {
  constructor(store) {
    this.store = store;
  }

  getUsers() {
    return this.store.users.map((u) => ({ ...u }));
  }

  getBooks(searchQuery = '') {
    const normalized = String(searchQuery || '').trim().toLowerCase();
    const filtered = normalized
      ? this.store.books.filter(
          (book) =>
            book.title.toLowerCase().includes(normalized) ||
            book.author.toLowerCase().includes(normalized)
        )
      : this.store.books;

    return filtered.map((b) => ({ ...b }));
  }

  addBook({ title, author, totalCopies, actorId }) {
    const actor = this.requireActor(actorId);
    if (actor.role !== 'librarian') {
      throw new DomainError(403, 'Only librarians can manage the catalogue.');
    }

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanAuthor = typeof author === 'string' ? author.trim() : '';
    const parsedCopies = Number(totalCopies);

    if (!cleanTitle) {
      throw new DomainError(400, 'Book title is required.');
    }
    if (!cleanAuthor) {
      throw new DomainError(400, 'Book author is required.');
    }
    if (!Number.isInteger(parsedCopies) || parsedCopies < 1 || parsedCopies > 1000) {
      throw new DomainError(400, 'Total copies must be a whole number between 1 and 1000.');
    }

    const newBook = {
      id: this.store.nextBookId(),
      title: cleanTitle,
      author: cleanAuthor,
      totalCopies: parsedCopies,
      availableCopies: parsedCopies,
    };

    this.store.books.push(newBook);
    this.store.save();

    return { ...newBook };
  }

  getLoans({ memberId, activeOnly, actorId } = {}) {
    const nowMs = Date.now();
    let effectiveMemberId = memberId;

    if (actorId !== undefined) {
      const actor = this.requireActor(actorId);
      if (actor.role === 'member') {
        if (effectiveMemberId && effectiveMemberId !== actor.id) {
          throw new DomainError(403, 'Members can only view their own loans.');
        }
        effectiveMemberId = actor.id;
      }
    }

    let results = this.store.loans;

    if (effectiveMemberId) {
      results = results.filter((loan) => loan.memberId === effectiveMemberId);
    }

    if (activeOnly === true || activeOnly === 'true') {
      results = results.filter((loan) => loan.returnedAt === null);
    }

    const enriched = results.map((loan) => enrichLoan(loan, this.store, nowMs));

    // Surface overdue active loans first, then sort active loans by soonest due date
    enriched.sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) {
        return a.isOverdue ? -1 : 1;
      }
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });

    return enriched;
  }

  // Synchronous check-and-mutate ensures two concurrent requests cannot both take the last copy
  borrowBook({ bookId, memberId, actorId }) {
    if (!bookId || typeof bookId !== 'string') {
      throw new DomainError(400, 'A valid bookId is required.');
    }
    if (!memberId || typeof memberId !== 'string') {
      throw new DomainError(400, 'A valid memberId is required.');
    }

    if (actorId !== undefined) {
      const actor = this.requireActor(actorId);
      if (actor.role !== 'member') {
        throw new DomainError(403, 'Only members can borrow books.');
      }
      if (actor.id !== memberId) {
        throw new DomainError(403, 'Members can only borrow books for themselves.');
      }
    }

    const member = this.store.users.find((u) => u.id === memberId);
    if (!member) {
      throw new DomainError(404, 'Member not found.');
    }
    if (member.role !== 'member') {
      throw new DomainError(403, 'Only members can borrow books.');
    }

    const book = this.store.books.find((b) => b.id === bookId);
    if (!book) {
      throw new DomainError(404, 'Book not found.');
    }

    const activeLoansCount = this.store.loans.filter(
      (loan) => loan.memberId === memberId && loan.returnedAt === null
    ).length;

    if (activeLoansCount >= MAX_ACTIVE_LOANS_PER_MEMBER) {
      throw new DomainError(
        409,
        `Borrowing limit reached: a member can have at most ${MAX_ACTIVE_LOANS_PER_MEMBER} active loans at once.`
      );
    }

    if (book.availableCopies <= 0) {
      throw new DomainError(409, 'This book is no longer available.');
    }

    // Atomic state transition
    book.availableCopies -= 1;

    const borrowedAtMs = Date.now();
    const dueDateMs = borrowedAtMs + LOAN_PERIOD_DAYS * MS_PER_DAY;

    const newLoan = {
      id: this.store.nextLoanId(),
      bookId: book.id,
      memberId: member.id,
      borrowedAt: new Date(borrowedAtMs).toISOString(),
      dueDate: new Date(dueDateMs).toISOString(),
      returnedAt: null,
    };

    this.store.loans.push(newLoan);
    this.store.save();

    return enrichLoan(newLoan, this.store, borrowedAtMs);
  }

  returnLoan({ loanId, actorId }) {
    if (!loanId || typeof loanId !== 'string') {
      throw new DomainError(400, 'A valid loan id is required.');
    }

    const actor = this.requireActor(actorId);

    const loan = this.store.loans.find((l) => l.id === loanId);
    if (!loan) {
      throw new DomainError(404, 'Loan not found.');
    }

    if (loan.returnedAt !== null) {
      throw new DomainError(409, 'This loan has already been returned.');
    }

    const isLibrarian = actor.role === 'librarian';
    const isBorrower = loan.memberId === actor.id;
    if (!isLibrarian && !isBorrower) {
      throw new DomainError(
        403,
        'You can only return your own loans unless you are a librarian.'
      );
    }

    const nowMs = Date.now();
    loan.returnedAt = new Date(nowMs).toISOString();

    const book = this.store.books.find((b) => b.id === loan.bookId);
    if (book) {
      book.availableCopies = Math.min(book.totalCopies, book.availableCopies + 1);
    }

    this.store.save();

    return enrichLoan(loan, this.store, nowMs);
  }

  resetSeed() {
    this.store.reset();
    return {
      users: this.getUsers(),
      books: this.getBooks(),
      loans: this.getLoans(),
    };
  }

  requireActor(actorId) {
    if (!actorId || typeof actorId !== 'string' || !actorId.trim()) {
      throw new DomainError(400, 'Acting user id (actorId or X-User-Id header) is required.');
    }
    const actor = this.store.users.find((u) => u.id === actorId.trim());
    if (!actor) {
      throw new DomainError(404, 'Acting user not found.');
    }
    return actor;
  }
}

module.exports = {
  LibraryService,
  DomainError,
  LOAN_PERIOD_DAYS,
  MAX_ACTIVE_LOANS_PER_MEMBER,
};
