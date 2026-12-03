function daysFromNowIso(offsetDays) {
  const ms = Date.now() + offsetDays * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString();
}

function createInitialSeedData() {
  const users = [
    {
      id: 'user-lib-1',
      name: 'Clara Bennett',
      email: 'clara.librarian@example.com',
      role: 'librarian',
    },
    {
      id: 'user-mem-1',
      name: 'Marcus Vance',
      email: 'marcus.member@example.com',
      role: 'member',
    },
    {
      id: 'user-mem-2',
      name: 'Priya Nair',
      email: 'priya.member@example.com',
      role: 'member',
    },
    {
      id: 'user-mem-3',
      name: 'Devon Brooks',
      email: 'devon.member@example.com',
      role: 'member',
    },
  ];

  // At least 10 books: mix of multiple copies and exact 1 copy
  const books = [
    {
      id: 'book-1',
      title: 'Clean Code',
      author: 'Robert C. Martin',
      totalCopies: 3,
      availableCopies: 2,
    },
    {
      id: 'book-2',
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      totalCopies: 1,
      availableCopies: 0,
    },
    {
      id: 'book-3',
      title: 'The Pragmatic Programmer',
      author: 'Andrew Hunt',
      totalCopies: 2,
      availableCopies: 1,
    },
    {
      id: 'book-4',
      title: 'Domain-Driven Design',
      author: 'Eric Evans',
      totalCopies: 1,
      availableCopies: 1,
    },
    {
      id: 'book-5',
      title: 'Structure and Interpretation of Computer Programs',
      author: 'Harold Abelson',
      totalCopies: 2,
      availableCopies: 2,
    },
    {
      id: 'book-6',
      title: 'Refactoring',
      author: 'Martin Fowler',
      totalCopies: 1,
      availableCopies: 1,
    },
    {
      id: 'book-7',
      title: 'Database Internals',
      author: 'Alex Petrov',
      totalCopies: 1,
      availableCopies: 1,
    },
    {
      id: 'book-8',
      title: 'Operating Systems: Three Easy Pieces',
      author: 'Remzi H. Arpaci-Dusseau',
      totalCopies: 4,
      availableCopies: 4,
    },
    {
      id: 'book-9',
      title: 'Computer Networking: A Top-Down Approach',
      author: 'James F. Kurose',
      totalCopies: 2,
      availableCopies: 2,
    },
    {
      id: 'book-10',
      title: 'The Mythical Man-Month',
      author: 'Frederick P. Brooks Jr.',
      totalCopies: 1,
      availableCopies: 1,
    },
    {
      id: 'book-11',
      title: 'Code: The Hidden Language of Computer Hardware and Software',
      author: 'Charles Petzold',
      totalCopies: 3,
      availableCopies: 3,
    },
  ];

  // Initial loans:
  // - loan-1: Marcus Vance has Clean Code, due in 9 days (active, not overdue)
  // - loan-2: Marcus Vance has Designing Data-Intensive Applications (last copy), due 3 days ago (active, OVERDUE)
  // - loan-3: Priya Nair has The Pragmatic Programmer, due in 11 days (active, not overdue)
  // - loan-4: Devon Brooks previously borrowed & returned Clean Code (historical/returned)
  const loans = [
    {
      id: 'loan-1',
      bookId: 'book-1',
      memberId: 'user-mem-1',
      borrowedAt: daysFromNowIso(-5),
      dueDate: daysFromNowIso(9),
      returnedAt: null,
    },
    {
      id: 'loan-2',
      bookId: 'book-2',
      memberId: 'user-mem-1',
      borrowedAt: daysFromNowIso(-17),
      dueDate: daysFromNowIso(-3),
      returnedAt: null,
    },
    {
      id: 'loan-3',
      bookId: 'book-3',
      memberId: 'user-mem-2',
      borrowedAt: daysFromNowIso(-3),
      dueDate: daysFromNowIso(11),
      returnedAt: null,
    },
    {
      id: 'loan-4',
      bookId: 'book-1',
      memberId: 'user-mem-3',
      borrowedAt: daysFromNowIso(-25),
      dueDate: daysFromNowIso(-11),
      returnedAt: daysFromNowIso(-12),
    },
  ];

  return { users, books, loans };
}

if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const data = createInitialSeedData();

  if (process.argv.includes('--verify')) {
    const librarians = data.users.filter((u) => u.role === 'librarian').length;
    const members = data.users.filter((u) => u.role === 'member').length;
    console.log(
      `Seed verified: ${data.users.length} users (${librarians} librarian, ${members} members), ${data.books.length} books, ${data.loans.length} loans.`
    );
  } else {
    const dbPath = path.join(__dirname, '..', '..', 'data', 'library.json');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const payload = {
      users: data.users,
      books: data.books,
      loans: data.loans,
      loanCounter: data.loans.length + 1,
      bookCounter: data.books.length + 1,
    };
    fs.writeFileSync(dbPath, JSON.stringify(payload, null, 2), 'utf8');
    console.log(
      `Seeded ${dbPath}: ${data.users.length} users, ${data.books.length} books, ${data.loans.length} loans.`
    );
  }
}

module.exports = { createInitialSeedData };