import { Injectable, computed, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { Loan, MockUser } from '../models/library.models';
import { LibraryApiService } from './library-api.service';

export const MAX_ACTIVE_LOANS = 3;

@Injectable({
  providedIn: 'root',
})
export class SessionService {
  readonly users = signal<MockUser[]>([]);
  readonly selectedUserId = signal<string>('');
  readonly activeLoans = signal<Loan[]>([]);
  readonly initialized = signal<boolean>(false);
  readonly loading = signal<boolean>(false);
  readonly feedbackMessage = signal<string>('');
  readonly errorMessage = signal<string>('');
  readonly dataVersion = signal<number>(0);

  readonly currentUser = computed<MockUser | undefined>(() =>
    this.users().find((u) => u.id === this.selectedUserId())
  );

  readonly isMember = computed<boolean>(() => this.currentUser()?.role === 'member');
  readonly isLibrarian = computed<boolean>(() => this.currentUser()?.role === 'librarian');
  readonly activeLoansCount = computed<number>(() => this.activeLoans().length);
  readonly overdueLoansCount = computed<number>(
    () => this.activeLoans().filter((loan) => loan.isOverdue).length
  );
  readonly hasReachedLoanLimit = computed<boolean>(
    () => this.isMember() && this.activeLoansCount() >= MAX_ACTIVE_LOANS
  );

  constructor(private readonly api: LibraryApiService) {}

  ensureInitialized(): Observable<boolean> {
    if (this.initialized()) {
      return of(true);
    }
    this.loading.set(true);
    return this.api.getUsers().pipe(
      tap((users) => {
        this.users.set(users);
        if (!this.selectedUserId() && users.length > 0) {
          const defaultMember = users.find((u) => u.role === 'member') || users[0];
          this.selectedUserId.set(defaultMember.id);
        }
        this.initialized.set(true);
        this.loading.set(false);
        this.refreshActiveLoans();
      }),
      map(() => true),
      catchError((err: HttpErrorResponse) => {
        this.loading.set(false);
        this.setError(this.extractError(err, 'Failed to connect to library backend.'));
        return of(false);
      })
    );
  }

  selectUser(userId: string): void {
    this.clearMessages();
    this.selectedUserId.set(userId);
    this.refreshActiveLoans();
    this.dataVersion.update((v) => v + 1);
  }

  refreshActiveLoans(): void {
    const user = this.currentUser();
    if (!user) {
      this.activeLoans.set([]);
      return;
    }

    const request$ =
      user.role === 'member'
        ? this.api.getLoans({ memberId: user.id, activeOnly: true, actorId: user.id })
        : this.api.getLoans({ activeOnly: true, actorId: user.id });

    request$.subscribe({
      next: (loans) => {
        // Ignore stale response if user switched while request was in flight
        if (this.selectedUserId() === user.id) {
          this.activeLoans.set(loans);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.setError(this.extractError(err, 'Failed to load active loans.'));
      },
    });
  }

  notifyDataChanged(): void {
    this.refreshActiveLoans();
    this.dataVersion.update((v) => v + 1);
  }

  resetSeedData(): void {
    this.clearMessages();
    this.loading.set(true);
    this.api.resetSeed().subscribe({
      next: () => {
        this.loading.set(false);
        this.setFeedback('Seed data restored to initial state.');
        this.notifyDataChanged();
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.setError(this.extractError(err, 'Failed to reset seed data.'));
      },
    });
  }

  setFeedback(message: string): void {
    this.errorMessage.set('');
    this.feedbackMessage.set(message);
  }

  setError(message: string): void {
    this.feedbackMessage.set('');
    this.errorMessage.set(message);
  }

  clearMessages(): void {
    this.feedbackMessage.set('');
    this.errorMessage.set('');
  }

  extractError(err: HttpErrorResponse, fallback: string): string {
    if (err.error && typeof err.error === 'object' && typeof err.error.error === 'string') {
      return err.error.error;
    }
    return err.message || fallback;
  }
}

