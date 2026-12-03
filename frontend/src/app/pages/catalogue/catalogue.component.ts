import { Component, DestroyRef, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Book } from '../../models/library.models';
import { LibraryApiService } from '../../services/library-api.service';
import { MAX_ACTIVE_LOANS, SessionService } from '../../services/session.service';

@Component({
  selector: 'app-catalogue',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>Book Catalogue</h2>
          <p class="panel-subtitle">
            Browse and search by title or author. Loans are due in 14 days.
          </p>
        </div>
        <div class="header-badges">
          <span
            class="badge"
            [class.badge-warn]="session.hasReachedLoanLimit()"
          >
            Active Loans: {{ session.activeLoansCount() }} / {{ maxActiveLoans }}
          </span>
          <span class="badge badge-danger" *ngIf="session.overdueLoansCount() > 0">
            {{ session.overdueLoansCount() }} Overdue
          </span>
        </div>
      </div>

      <div class="warning-banner" *ngIf="session.hasReachedLoanLimit()">
        Borrowing limit reached ({{ maxActiveLoans }}/{{ maxActiveLoans }} active loans). Return a
        book to borrow another.
      </div>

      <div class="search-row">
        <input
          type="text"
          [(ngModel)]="searchQuery"
          (ngModelChange)="onSearchChange($event)"
          placeholder="Search by title or author..."
          aria-label="Search books by title or author"
        />
        <button
          *ngIf="searchQuery"
          type="button"
          class="secondary-btn"
          (click)="clearSearch()"
        >
          Clear
        </button>
      </div>

      <div class="loading" *ngIf="loadingBooks">Loading catalogue...</div>

      <table class="data-table" *ngIf="!loadingBooks && books.length > 0; else emptyState">
        <thead>
          <tr>
            <th>Title</th>
            <th>Author</th>
            <th>Available Copies</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let book of books">
            <td class="primary-cell">{{ book.title }}</td>
            <td>{{ book.author }}</td>
            <td>
              <span
                class="availability-pill"
                [class.out-of-stock]="book.availableCopies === 0"
                [class.low-stock]="book.availableCopies === 1"
              >
                {{ book.availableCopies }} / {{ book.totalCopies }}
              </span>
            </td>
            <td>
              <button
                type="button"
                [disabled]="
                  book.availableCopies <= 0 ||
                  session.hasReachedLoanLimit() ||
                  busyBookId === book.id
                "
                (click)="borrowBook(book)"
              >
                <ng-container *ngIf="busyBookId === book.id">Borrowing...</ng-container>
                <ng-container *ngIf="busyBookId !== book.id && book.availableCopies <= 0">
                  Unavailable
                </ng-container>
                <ng-container
                  *ngIf="
                    busyBookId !== book.id &&
                    book.availableCopies > 0 &&
                    session.hasReachedLoanLimit()
                  "
                >
                  Limit Reached
                </ng-container>
                <ng-container
                  *ngIf="
                    busyBookId !== book.id &&
                    book.availableCopies > 0 &&
                    !session.hasReachedLoanLimit()
                  "
                >
                  Borrow
                </ng-container>
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <ng-template #emptyState>
        <p class="empty-state" *ngIf="!loadingBooks">No books match your search.</p>
      </ng-template>
    </div>
  `,
})
export class CatalogueComponent implements OnInit {
  private readonly api = inject(LibraryApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly session = inject(SessionService);

  readonly maxActiveLoans = MAX_ACTIVE_LOANS;
  private readonly search$ = new Subject<string>();

  books: Book[] = [];
  searchQuery = '';
  loadingBooks = false;
  busyBookId: string | null = null;

  constructor() {
    effect(() => {
      // Re-fetch when seed resets or loan actions occur
      this.session.dataVersion();
      this.fetchBooks(this.searchQuery);
    });
  }

  ngOnInit(): void {
    this.search$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((query) => {
          this.loadingBooks = true;
          return this.api.getBooks(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.session.setError(this.session.extractError(err, 'Failed to search books.'));
              return of(this.books);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((books) => {
        this.books = books;
        this.loadingBooks = false;
      });
  }

  onSearchChange(query: string): void {
    this.search$.next(query);
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.fetchBooks('');
  }

  fetchBooks(query: string): void {
    this.loadingBooks = true;
    this.api.getBooks(query).subscribe({
      next: (books) => {
        this.books = books;
        this.loadingBooks = false;
      },
      error: (err: HttpErrorResponse) => {
        this.loadingBooks = false;
        this.session.setError(this.session.extractError(err, 'Failed to load catalogue.'));
      },
    });
  }

  borrowBook(book: Book): void {
    const user = this.session.currentUser();
    if (!user || user.role !== 'member') {
      return;
    }

    this.session.clearMessages();
    this.busyBookId = book.id;

    this.api.borrowBook(book.id, user.id).subscribe({
      next: (loan) => {
        this.busyBookId = null;
        this.session.setFeedback(
          `Borrowed "${loan.bookTitle}" (due ${new Date(loan.dueDate).toLocaleDateString()}).`
        );
        this.session.notifyDataChanged();
      },
      error: (err: HttpErrorResponse) => {
        this.busyBookId = null;
        this.session.setError(this.session.extractError(err, 'Could not borrow book.'));
        this.session.notifyDataChanged();
      },
    });
  }
}

