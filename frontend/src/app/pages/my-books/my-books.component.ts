import { Component, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Loan } from '../../models/library.models';
import { LibraryApiService } from '../../services/library-api.service';
import { MAX_ACTIVE_LOANS, SessionService } from '../../services/session.service';

@Component({
  selector: 'app-my-books',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink],
  template: `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>My Borrowed Books</h2>
          <p class="panel-subtitle">
            Active loans for {{ session.currentUser()?.name }}.
          </p>
        </div>
        <div class="header-badges">
          <span class="badge">
            {{ session.activeLoansCount() }} / {{ maxActiveLoans }} borrowed
          </span>
          <span class="badge badge-danger" *ngIf="session.overdueLoansCount() > 0">
            {{ session.overdueLoansCount() }} Overdue
          </span>
        </div>
      </div>

      <div class="danger-banner" *ngIf="session.overdueLoansCount() > 0">
        You have {{ session.overdueLoansCount() }} overdue
        {{ session.overdueLoansCount() === 1 ? 'book' : 'books' }}. Please return
        {{ session.overdueLoansCount() === 1 ? 'it' : 'them' }} as soon as possible.
      </div>

      <table class="data-table" *ngIf="session.activeLoans().length > 0; else noLoans">
        <thead>
          <tr>
            <th>Book</th>
            <th>Author</th>
            <th>Borrowed</th>
            <th>Due Date</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let loan of session.activeLoans()" [class.overdue-row]="loan.isOverdue">
            <td class="primary-cell">{{ loan.bookTitle }}</td>
            <td>{{ loan.bookAuthor }}</td>
            <td>{{ loan.borrowedAt | date: 'mediumDate' }}</td>
            <td>{{ loan.dueDate | date: 'mediumDate' }}</td>
            <td>
              <span class="overdue-badge" *ngIf="loan.isOverdue">
                OVERDUE ({{ loan.daysOverdue }}d)
              </span>
              <span class="on-time-badge" *ngIf="!loan.isOverdue">
                {{ loan.daysUntilDue === 0 ? 'Due today' : 'Due in ' + loan.daysUntilDue + 'd' }}
              </span>
            </td>
            <td>
              <button
                type="button"
                [disabled]="busyLoanId === loan.id"
                (click)="returnLoan(loan)"
              >
                {{ busyLoanId === loan.id ? 'Returning...' : 'Return' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <ng-template #noLoans>
        <div class="empty-state">
          <p>You have no active borrowed books.</p>
          <a routerLink="/catalogue" class="inline-link">Browse the catalogue to borrow a book</a>
        </div>
      </ng-template>
    </div>
  `,
})
export class MyBooksComponent {
  private readonly api = inject(LibraryApiService);
  readonly session = inject(SessionService);
  readonly maxActiveLoans = MAX_ACTIVE_LOANS;

  busyLoanId: string | null = null;

  returnLoan(loan: Loan): void {
    const user = this.session.currentUser();
    if (!user) {
      return;
    }

    this.session.clearMessages();
    this.busyLoanId = loan.id;

    this.api.returnLoan(loan.id, user.id).subscribe({
      next: (updatedLoan) => {
        this.busyLoanId = null;
        this.session.setFeedback(`Returned "${updatedLoan.bookTitle}".`);
        this.session.notifyDataChanged();
      },
      error: (err: HttpErrorResponse) => {
        this.busyLoanId = null;
        this.session.setError(this.session.extractError(err, 'Could not return book.'));
        this.session.notifyDataChanged();
      },
    });
  }
}

