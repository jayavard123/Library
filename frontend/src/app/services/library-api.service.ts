import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { Book, Loan, MockUser, NewBookPayload } from '../models/library.models';

@Injectable({
  providedIn: 'root',
})
export class LibraryApiService {
  private readonly baseUrl = 'http://localhost:3000/api';

  constructor(private readonly http: HttpClient) {}

  private buildHeaders(actorId?: string): HttpHeaders {
    let headers = new HttpHeaders();
    if (actorId) {
      headers = headers.set('X-User-Id', actorId);
    }
    return headers;
  }

  getUsers(): Observable<MockUser[]> {
    return this.http
      .get<{ users: MockUser[] }>(`${this.baseUrl}/users`)
      .pipe(map((res) => res.users));
  }

  getBooks(search = ''): Observable<Book[]> {
    let params = new HttpParams();
    if (search.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http
      .get<{ books: Book[] }>(`${this.baseUrl}/books`, { params })
      .pipe(map((res) => res.books));
  }

  addBook(payload: NewBookPayload, actorId: string): Observable<Book> {
    return this.http
      .post<{ book: Book }>(`${this.baseUrl}/books`, payload, {
        headers: this.buildHeaders(actorId),
      })
      .pipe(map((res) => res.book));
  }

  getLoans(options?: {
    memberId?: string;
    activeOnly?: boolean;
    actorId?: string;
  }): Observable<Loan[]> {
    let params = new HttpParams();
    if (options?.memberId) {
      params = params.set('memberId', options.memberId);
    }
    if (options?.activeOnly !== undefined) {
      params = params.set('activeOnly', String(options.activeOnly));
    }
    return this.http
      .get<{ loans: Loan[] }>(`${this.baseUrl}/loans`, {
        params,
        headers: this.buildHeaders(options?.actorId),
      })
      .pipe(map((res) => res.loans));
  }

  borrowBook(bookId: string, memberId: string): Observable<Loan> {
    return this.http
      .post<{ loan: Loan }>(
        `${this.baseUrl}/loans`,
        { bookId, memberId },
        { headers: this.buildHeaders(memberId) }
      )
      .pipe(map((res) => res.loan));
  }

  returnLoan(loanId: string, actorId: string): Observable<Loan> {
    return this.http
      .post<{ loan: Loan }>(
        `${this.baseUrl}/loans/${encodeURIComponent(loanId)}/return`,
        { actorId },
        { headers: this.buildHeaders(actorId) }
      )
      .pipe(map((res) => res.loan));
  }

  resetSeed(): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/seed/reset`, {});
  }
}
