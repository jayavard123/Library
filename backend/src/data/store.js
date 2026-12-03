const fs = require('fs');
const path = require('path');
const { createInitialSeedData } = require('./seed');

const DEFAULT_DB_PATH = path.join(__dirname, '..', '..', 'data', 'library.json');

function extractNumericSuffix(items, prefix) {
  let max = 0;
  for (const item of items) {
    if (typeof item.id === 'string' && item.id.startsWith(prefix)) {
      const n = Number.parseInt(item.id.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) {
        max = n;
      }
    }
  }
  return max;
}

class LibraryStore {
  constructor({ persist = true, filePath = DEFAULT_DB_PATH } = {}) {
    this.persist = persist;
    this.filePath = filePath;
    this.users = [];
    this.books = [];
    this.loans = [];
    this.loanCounter = 1;
    this.bookCounter = 1;

    if (this.persist && this.loadFromDisk()) {
      return;
    }
    this.reset();
  }

  loadFromDisk() {
    try {
      if (!fs.existsSync(this.filePath)) {
        return false;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        !Array.isArray(parsed.users) ||
        !Array.isArray(parsed.books) ||
        !Array.isArray(parsed.loans)
      ) {
        return false;
      }
      this.users = parsed.users.map((u) => ({ ...u }));
      this.books = parsed.books.map((b) => ({ ...b }));
      this.loans = parsed.loans.map((l) => ({ ...l }));
      this.loanCounter =
        typeof parsed.loanCounter === 'number'
          ? Math.max(parsed.loanCounter, extractNumericSuffix(this.loans, 'loan-') + 1)
          : extractNumericSuffix(this.loans, 'loan-') + 1;
      this.bookCounter =
        typeof parsed.bookCounter === 'number'
          ? Math.max(parsed.bookCounter, extractNumericSuffix(this.books, 'book-') + 1)
          : extractNumericSuffix(this.books, 'book-') + 1;
      return true;
    } catch (_err) {
      return false;
    }
  }

  save() {
    if (!this.persist) {
      return;
    }
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = {
      users: this.users,
      books: this.books,
      loans: this.loans,
      loanCounter: this.loanCounter,
      bookCounter: this.bookCounter,
    };
    fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), 'utf8');
  }

  reset() {
    const seed = createInitialSeedData();
    this.users = seed.users.map((u) => ({ ...u }));
    this.books = seed.books.map((b) => ({ ...b }));
    this.loans = seed.loans.map((l) => ({ ...l }));
    this.loanCounter = extractNumericSuffix(this.loans, 'loan-') + 1;
    this.bookCounter = extractNumericSuffix(this.books, 'book-') + 1;
    this.save();
  }

  nextLoanId() {
    const id = `loan-${this.loanCounter}`;
    this.loanCounter += 1;
    return id;
  }

  nextBookId() {
    const id = `book-${this.bookCounter}`;
    this.bookCounter += 1;
    return id;
  }
}

class InMemoryStore extends LibraryStore {
  constructor() {
    super({ persist: false });
  }
}

const store = new LibraryStore({ persist: true });

module.exports = { store, LibraryStore, InMemoryStore, DEFAULT_DB_PATH };
