# Neighbourhood Library Management System

A full-stack Library Management web application built with **Angular (TypeScript)** on the frontend and **Node.js + Express** on the backend.

Members can browse and search the catalogue, borrow available books (subject to backend-enforced 14-day loan periods and a 3-active-loan limit), view their borrowed books with overdue markers, and return books. Librarians can view all active loans across members, mark any loan as returned, and manage the book catalogue.

---

## Tech Stack

- **Frontend:** Angular 19 (standalone components, Angular Router with role guards, TypeScript)
- **Backend:** Node.js + Express
- **Storage:** File-backed JSON store (`backend/data/library.json`) initialized via a seed script, with synchronous atomic transitions in Node's single-threaded event loop

---

## Prerequisites

- **Node.js** 18+ (tested with Node.js v20)
- **npm** 9+

---

## Installation & Running Locally

### 1. Backend setup & seed data

```bash
cd backend
npm install
npm run seed
npm start
```

The backend API listens on `http://localhost:3000`.

- `npm run seed` writes fresh seed data to `backend/data/library.json`.
- `npm run seed -- --verify` validates and prints the seed dataset summary without overwriting data.
- `npm run dev` starts the backend in watch mode (`node --watch src/app.js`).

### 2. Frontend setup & dev server

Open a second terminal:

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:4200` in your browser.

### 3. Running tests & production build

```bash
# Backend unit, integration & concurrency tests
cd backend
npm test

# Frontend TypeScript & Angular production build check
cd frontend
npm run build
```

---

## Mock Users (Role Switcher Dropdown)

There is no password or login flow. Use the **Mock User** dropdown in the top bar to switch personas; the navigation tabs, routes, and backend permissions update immediately to match the selected user's role.

| User ID | Name | Email | Role | Initial Seed State |
| :--- | :--- | :--- | :--- | :--- |
| `user-lib-1` | Clara Bennett | `clara.librarian@example.com` | `librarian` | Views all active loans, marks loans returned, adds books to catalogue |
| `user-mem-1` | Marcus Vance | `marcus.member@example.com` | `member` | 2 active loans (1 on time, 1 **OVERDUE** by 3 days) |
| `user-mem-2` | Priya Nair | `priya.member@example.com` | `member` | 1 active loan (on time) |
| `user-mem-3` | Devon Brooks | `devon.member@example.com` | `member` | 0 active loans (1 historical returned loan) |

> A **Reset Seed Data** button in the header lets you restore the initial seed state (`POST /api/seed/reset`) at any time during testing.

---

## Data Model

### `User`
| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Unique identifier (e.g. `user-mem-1`) |
| `name` | `string` | Display name |
| `email` | `string` | Fake `@example.com` email |
| `role` | `'member' \| 'librarian'` | Role governing permitted views & API actions |

### `Book`
| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Unique identifier (e.g. `book-1`) |
| `title` | `string` | Book title |
| `author` | `string` | Book author |
| `totalCopies` | `number` | Total copies owned by the library (`>= 1`) |
| `availableCopies` | `number` | Copies currently available to borrow (`0..totalCopies`) |

Seed data includes **11 books** (a mix of single-copy and multi-copy titles).

### `Loan`
| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Unique identifier (e.g. `loan-1`) |
| `bookId` | `string` | Referenced `Book.id` |
| `memberId` | `string` | Referenced borrowing `User.id` |
| `borrowedAt` | `string` (ISO 8601) | Timestamp when borrowed |
| `dueDate` | `string` (ISO 8601) | Computed as `borrowedAt + 14 days` by the backend |
| `returnedAt` | `string \| null` | `null` while active; ISO timestamp once returned |

API responses enrich loans with `bookTitle`, `bookAuthor`, `memberName`, `memberEmail`, `isOverdue`, `daysOverdue`, and `daysUntilDue`.

---

## API Endpoints Summary

All endpoints are rooted at `http://localhost:3000/api`. State-changing and member-scoped requests use the `X-User-Id` header (or `actorId` in the request body) so the backend enforces role rules independently of the UI.

| Method & Path | Description | Backend Rules Enforced |
| :--- | :--- | :--- |
| `GET /api/health` | Health check | Returns `{ status: 'ok' }` |
| `GET /api/users` | List all mock users for the dropdown | Returns seeded users |
| `GET /api/books?search=` | List or search books by `title` or `author` | Case-insensitive substring match |
| `POST /api/books` | Add a new book (`title`, `author`, `totalCopies`) | Requires `librarian` role (`403` otherwise); validates fields |
| `GET /api/loans?memberId=&activeOnly=` | List loans (overdue loans sorted first) | If `X-User-Id` is a `member`, restricts access to that member's own loans (`403` for others) |
| `POST /api/loans` | Borrow a book (`{ bookId, memberId }`) | Requires `member` role, `dueDate = borrowedAt + 14d`, max **3** active loans (`409`), atomic last-copy check (`409` if `availableCopies <= 0`) |
| `POST /api/loans/:id/return` | Return an active loan | Requires `actorId`/`X-User-Id`; allowed only for the borrowing member or a `librarian` (`403` otherwise); rejects double returns (`409`) |
| `POST /api/seed/reset` | Restore initial seed data | Resets users, books, and loans to the seeded baseline |

### Concurrent "Last Copy" Handling

`LibraryService.borrowBook` performs the availability check (`book.availableCopies <= 0`), decrements `availableCopies`, creates the loan record, and saves synchronously with no `await` gaps in between. Because Node.js executes JavaScript on a single-threaded event loop, two simultaneous `POST /api/loans` requests for the last copy are serialized cleanly: the first receives `201 Created` and the second receives `409 Conflict` (`"This book is no longer available."`). This is verified by an automated `Promise.all` concurrency test in `backend/tests/library.test.js`.

---

## AI Usage Note

- **Tools used:** Antigravity (AI coding assistant).
- **What it was used for:** Setting up the Angular 19 project configuration, structuring role-guarded routes and components, implementing the file-backed JSON store, writing the Express route/service layer, and creating the Node.js `node:test` integration and concurrency test suite.
- **Example of a suggestion changed/rejected and why:** An initial frontend draft placed both the Member Catalogue and My Borrowed Books tables on a single combined template and relied on a pure in-memory store with no disk persistence. We changed both:
  1. We split the UI into dedicated role-guarded Angular routes (`/catalogue`, `/my-books`, `/librarian/loans`, `/librarian/catalogue`) so members get a true "My Borrowed Books" page and role separation is enforced at the router level as well as the backend.
  2. We replaced the purely ephemeral in-memory store with `LibraryStore`, a file-backed JSON store (`backend/data/library.json`), so running `npm run seed` genuinely persists seed data across process restarts while still supporting an isolated `InMemoryStore` for fast unit tests.

