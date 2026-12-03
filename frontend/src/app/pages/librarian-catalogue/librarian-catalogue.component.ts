import { Component, DestroyRef, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Book } from '../../models/library.models';
import { LibraryApiService } from '../../services/library-api.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-librarian-catalogue',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="role-section">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Add Book to Catalogue</h2>
            <p class="panel-subtitle">Register a new title and its number of copies.</p>
          </div>
        </div>

        <form class="add-book-form" (ngSubmit)="addBook()">
          <div class="form-field">
            <label for="bookTitle">Title</label>
            <input
              id="bookTitle"
              name="title"
              type="text"
              [(ngModel)]="newTitle"
              placeholder="e.g. Designing Distributed Systems"
              required
            />
          </div>
          <div class="form-field">
            <label for="bookAuthor">Author</label>
            <input
              id="bookAuthor"
              name="author"
              type="text"
              [(ngModel)]="newAuthor"
              placeholder="e.g. Brendan Burns"
              required
            />
          </div>
          <div class="form-field form-field-small">
            <label for="bookCopies">Copies</label>
            <input
              id="bookCopies"
              name="totalCopies"
              type="number"
              min="1"
              max="1000"
              [(ngModel)]="newTotalCopies"
              required
            />
          </div>
          <div class="form-actions">
            <button type="submit" [disabled]="submittingBook">
              {{ submittingBook ? 'Adding...' : 'Add Book' }}
            </button>
          </div>
        </form>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Catalogue Overview</h2>
            <p class="panel-subtitle">All titles and current copy availability.</p>
          </div>
          <span class="badge">{{ books.length }} titles</span>
        </div>

        <div class="search-row">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (ngModelChange)="onSearchChange($event)"
            placeholder="Filter catalogue by title or author..."
            aria-label="Filter catalogue by title or author"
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

        <table class="data-table" *ngIf="books.length > 0; else emptyCatalogue">
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Available</th>
              <th>Total Copies</th>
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
                  {{ book.availableCopies }}
                </span>
              </td>
              <td>{{ book.totalCopies }}</td>
            </tr>
          </tbody>
        </table>

        <ng-template #emptyCatalogue>
          <p class="empty-state">No books match your filter.</p>
        </ng-template>
      </div>
    </div>
  `,
})
export class LibrarianCatalogueComponent implements OnInit {
  private readonly api = inject(LibraryApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly session = inject(SessionService);

  private readonly search$ = new Subject<string>();

  books: Book[] = [];
  searchQuery = '';
  newTitle = '';
  newAuthor = '';
  newTotalCopies = 1;
  submittingBook = false;

  constructor() {
    effect(() => {
      this.session.dataVersion();
      this.fetchBooks(this.searchQuery);
    });
  }

  ngOnInit(): void {
    this.search$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((query) =>
          this.api.getBooks(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.session.setError(this.session.extractError(err, 'Failed to filter catalogue.'));
              return of(this.books);
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((books) => {
        this.books = books;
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
    this.api.getBooks(query).subscribe({
      next: (books) => {
        this.books = books;
      },
      error: (err: HttpErrorResponse) => {
        this.session.setError(this.session.extractError(err, 'Failed to load catalogue.'));
      },
    });
  }

  addBook(): void {
    const user = this.session.currentUser();
    if (!user || user.role !== 'librarian') {
      return;
    }

    const title = this.newTitle.trim();
    const author = this.newAuthor.trim();
    const totalCopies = Number(this.newTotalCopies);

    if (!title || !author || !Number.isInteger(totalCopies) || totalCopies < 1) {
      this.session.setError('Please enter a title, author, and at least 1 copy.');
      return;
    }

    this.session.clearMessages();
    this.submittingBook = true;

    this.api.addBook({ title, author, totalCopies }, user.id).subscribe({
      next: (book) => {
        this.submittingBook = false;
        this.newTitle = '';
        this.newAuthor = '';
        this.newTotalCopies = 1;
        this.session.setFeedback(`Added "${book.title}" (${book.totalCopies} copies) to catalogue.`);
        this.session.notifyDataChanged();
      },
      error: (err: HttpErrorResponse) => {
        this.submittingBook = false;
        this.session.setError(this.session.extractError(err, 'Could not add book.'));
      },
    });
  }
}

