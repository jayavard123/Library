const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createApp } = require('../src/app');
const { InMemoryStore, LibraryStore } = require('../src/data/store');
const { createInitialSeedData } = require('../src/data/seed');
const { LOAN_PERIOD_DAYS, MAX_ACTIVE_LOANS_PER_MEMBER } = require('../src/services/libraryService');

function startTestServer(store = new InMemoryStore()) {
  const { app, libraryService } = createApp(store);
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        libraryService,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

async function requestJson(baseUrl, route, { method = 'GET', body, userId } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (userId) {
    headers['X-User-Id'] = userId;
  }

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Seed data requirements', () => {
  it('provides at least 10 books (mix of single and multi-copy), 1 librarian, and at least 2 members', () => {
    const seed = createInitialSeedData();
    assert.ok(seed.books.length >= 10);
    assert.ok(seed.books.some((b) => b.totalCopies === 1));
    assert.ok(seed.books.some((b) => b.totalCopies > 1));
    assert.ok(seed.users.filter((u) => u.role === 'librarian').length >= 1);
    assert.ok(seed.users.filter((u) => u.role === 'member').length >= 2);
  });
});

describe('Library Management API & Business Rules', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    const started = await startTestServer(new InMemoryStore());
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await stopServer(server);
  });

  it('searches books by title and author', async () => {
    const byTitle = await requestJson(baseUrl, '/api/books?search=clean');
    assert.equal(byTitle.status, 200);
    assert.equal(byTitle.data.books.length, 1);
    assert.equal(byTitle.data.books[0].title, 'Clean Code');

    const byAuthor = await requestJson(baseUrl, '/api/books?search=kleppmann');
    assert.equal(byAuthor.status, 200);
    assert.equal(byAuthor.data.books.length, 1);
    assert.equal(byAuthor.data.books[0].id, 'book-2');
  });

  it('enforces a 14-day loan period when borrowing a book', async () => {
    const res = await requestJson(baseUrl, '/api/loans', {
      method: 'POST',
      userId: 'user-mem-3',
      body: { bookId: 'book-4', memberId: 'user-mem-3' },
    });

    assert.equal(res.status, 201);
    const { loan } = res.data;
    const borrowedMs = new Date(loan.borrowedAt).getTime();
    const dueMs = new Date(loan.dueDate).getTime();
    const diffDays = Math.round((dueMs - borrowedMs) / (24 * 60 * 60 * 1000));
    assert.equal(diffDays, LOAN_PERIOD_DAYS);
    assert.equal(loan.isOverdue, false);
  });

  it('enforces the maximum of 3 active loans per member', async () => {
    // Marcus (user-mem-1) starts with 2 active loans in seed data
    const third = await requestJson(baseUrl, '/api/loans', {
      method: 'POST',
      userId: 'user-mem-1',
      body: { bookId: 'book-4', memberId: 'user-mem-1' },
    });
    assert.equal(third.status, 201);

    const fourth = await requestJson(baseUrl, '/api/loans', {
      method: 'POST',
      userId: 'user-mem-1',
      body: { bookId: 'book-5', memberId: 'user-mem-1' },
    });
    assert.equal(fourth.status, 409);
    assert.match(fourth.data.error, new RegExp(String(MAX_ACTIVE_LOANS_PER_MEMBER)));
  });

  it('marks overdue active loans accurately', async () => {
    const res = await requestJson(baseUrl, '/api/loans?activeOnly=true', {
      userId: 'user-lib-1',
    });
    assert.equal(res.status, 200);

    const overdue = res.data.loans.find((l) => l.id === 'loan-2');
    const onTime = res.data.loans.find((l) => l.id === 'loan-1');
    assert.ok(overdue);
    assert.equal(overdue.isOverdue, true);
    assert.ok(overdue.daysOverdue >= 1);

    assert.ok(onTime);
    assert.equal(onTime.isOverdue, false);
  });

  it('handles concurrent borrowing of the last copy atomically', async () => {
    // book-4 (Domain-Driven Design) has totalCopies: 1, availableCopies: 1
    const [r1, r2] = await Promise.all([
      requestJson(baseUrl, '/api/loans', {
        method: 'POST',
        userId: 'user-mem-2',
        body: { bookId: 'book-4', memberId: 'user-mem-2' },
      }),
      requestJson(baseUrl, '/api/loans', {
        method: 'POST',
        userId: 'user-mem-3',
        body: { bookId: 'book-4', memberId: 'user-mem-3' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const failed = r1.status === 409 ? r1 : r2;
    assert.equal(failed.data.error, 'This book is no longer available.');

    const booksRes = await requestJson(baseUrl, '/api/books?search=Domain-Driven');
    assert.equal(booksRes.data.books[0].availableCopies, 0);
  });

  it('enforces role permissions for borrowing, returning, viewing loans, and adding books', async () => {
    // Librarian cannot borrow
    const libBorrow = await requestJson(baseUrl, '/api/loans', {
      method: 'POST',
      userId: 'user-lib-1',
      body: { bookId: 'book-4', memberId: 'user-lib-1' },
    });
    assert.equal(libBorrow.status, 403);

    // Member cannot view another member's loans
    const peek = await requestJson(baseUrl, '/api/loans?memberId=user-mem-1', {
      userId: 'user-mem-2',
    });
    assert.equal(peek.status, 403);

    // Member cannot return another member's loan
    const wrongReturn = await requestJson(baseUrl, '/api/loans/loan-1/return', {
      method: 'POST',
      userId: 'user-mem-2',
      body: { actorId: 'user-mem-2' },
    });
    assert.equal(wrongReturn.status, 403);

    // Librarian CAN mark a member's loan as returned and restore availability
    const libReturn = await requestJson(baseUrl, '/api/loans/loan-2/return', {
      method: 'POST',
      userId: 'user-lib-1',
      body: { actorId: 'user-lib-1' },
    });
    assert.equal(libReturn.status, 200);
    assert.ok(libReturn.data.loan.returnedAt);

    // Double return is rejected
    const doubleReturn = await requestJson(baseUrl, '/api/loans/loan-2/return', {
      method: 'POST',
      userId: 'user-lib-1',
      body: { actorId: 'user-lib-1' },
    });
    assert.equal(doubleReturn.status, 409);

    // Member cannot add a book; Librarian can
    const memAdd = await requestJson(baseUrl, '/api/books', {
      method: 'POST',
      userId: 'user-mem-1',
      body: { title: 'Test Book', author: 'Test Author', totalCopies: 2 },
    });
    assert.equal(memAdd.status, 403);

    const libAdd = await requestJson(baseUrl, '/api/books', {
      method: 'POST',
      userId: 'user-lib-1',
      body: { title: 'Test Book', author: 'Test Author', totalCopies: 2 },
    });
    assert.equal(libAdd.status, 201);
    assert.equal(libAdd.data.book.availableCopies, 2);
  });

  it('persists state to disk across store restarts', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-store-'));
    const filePath = path.join(tmpDir, 'library.json');

    try {
      const store1 = new LibraryStore({ persist: true, filePath });
      const started = await startTestServer(store1);
      try {
        const borrowRes = await requestJson(started.baseUrl, '/api/loans', {
          method: 'POST',
          userId: 'user-mem-3',
          body: { bookId: 'book-4', memberId: 'user-mem-3' },
        });
        assert.equal(borrowRes.status, 201);
      } finally {
        await stopServer(started.server);
      }

      const store2 = new LibraryStore({ persist: true, filePath });
      const book4 = store2.books.find((b) => b.id === 'book-4');
      assert.equal(book4.availableCopies, 0);
      assert.ok(store2.loans.some((l) => l.bookId === 'book-4' && l.memberId === 'user-mem-3'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

