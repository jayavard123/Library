import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Loan } from '../../models/library.models';
import { LibraryApiService } from '../../services/library-api.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-librarian-loans',
  standalone: true,
  imports: [CommonModule, DatePipe],
  template: `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>All Active Loans</h2>
          <p class="panel-subtitle">
            Every book currently checked out across all members.
          </p>
        </div>
        <div class="header-badges">
          <span class="badge">{{ session.activeLoansCount() }} active</span>
          <span class="badge badge-danger" *ngIf="session.overdueLoansCount() > 0">
            {{ session.overdueLoansCount() }} overdue
          </span>
        </div>
      </div>

      <div class="filter-bar" *ngIf="session.activeLoansCount() > 0">
        <button
          type="button"
          class="filter-btn"
          [class.active]="filterMode() === 'all'"
          (click)="filterMode.set('all')"
        >
          All Active ({{ session.activeLoansCount() }})
        </button>
        <button
          type="button"
          class="filter-btn"
          [class.active]="filterMode() === 'overdue'"
          (click)="filterMode.set('overdue')"
        >
          Overdue Only ({{ session.overdueLoansCount() }})
        </button>
      </div>

      <table class="data-table" *ngIf="filteredLoans().length > 0; else noLoans">
        <thead>
          <tr>
            <th>Member</th>
            <th>Book</th>
            <th>Borrowed</th>
            <th>Due Date</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let loan of filteredLoans()" [class.overdue-row]="loan.isOverdue">
            <td>
              <div class="primary-cell">{{ loan.memberName }}</div>
              <div class="muted-text">{{ loan.memberEmail }}</div>
            </td>
            <td>
              <div class="primary-cell">{{ loan.bookTitle }}</div>
              <div class="muted-text">{{ loan.bookAuthor }}</div>
            </td>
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
                (click)="markReturned(loan)"
              >
                {{ busyLoanId === loan.id ? 'Marking...' : 'Mark as Returned' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <ng-template #noLoans>
        <p class="empty-state">
          {{
            filterMode() === 'overdue'
              ? 'There are no overdue loans right now.'
              : 'There are no active loans right now.'
          }}
        </p>
      </ng-template>
    </div>
  `,
})
export class LibrarianLoansComponent {
  private readonly api = inject(LibraryApiService);
  readonly session = inject(SessionService);

  readonly filterMode = signal<'all' | 'overdue'>('all');
  readonly filteredLoans = computed<Loan[]>(() => {
    const loans = this.session.activeLoans();
    return this.filterMode() === 'overdue' ? loans.filter((l) => l.isOverdue) : loans;
  });

  busyLoanId: string | null = null;

  markReturned(loan: Loan): void {
    const user = this.session.currentUser();
    if (!user || user.role !== 'librarian') {
      return;
    }

    this.session.clearMessages();
    this.busyLoanId = loan.id;

    this.api.returnLoan(loan.id, user.id).subscribe({
      next: (updatedLoan) => {
        this.busyLoanId = null;
        this.session.setFeedback(
          `Marked "${updatedLoan.bookTitle}" (borrowed by ${updatedLoan.memberName}) as returned.`
        );
        this.session.notifyDataChanged();
      },
      error: (err: HttpErrorResponse) => {
        this.busyLoanId = null;
        this.session.setError(this.session.extractError(err, 'Could not mark loan as returned.'));
        this.session.notifyDataChanged();
      },
    });
  }
}

