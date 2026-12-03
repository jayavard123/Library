export type UserRole = 'member' | 'librarian';

export interface MockUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  totalCopies: number;
  availableCopies: number;
}

export interface NewBookPayload {
  title: string;
  author: string;
  totalCopies: number;
}

export interface Loan {
  id: string;
  bookId: string;
  memberId: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt: string | null;
  bookTitle: string;
  bookAuthor: string;
  memberName: string;
  memberEmail: string;
  isOverdue: boolean;
  daysOverdue: number;
  daysUntilDue: number;
}
