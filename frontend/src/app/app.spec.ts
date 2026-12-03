import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { SessionService } from './services/session.service';

describe('Library Management App', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('creates the app shell and defaults to the first member user', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const session = TestBed.inject(SessionService);

    fixture.detectChanges();

    const usersReq = httpMock.expectOne('http://localhost:3000/api/users');
    usersReq.flush({
      users: [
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
      ],
    });

    const loansReq = httpMock.expectOne(
      'http://localhost:3000/api/loans?memberId=user-mem-1&activeOnly=true'
    );
    loansReq.flush({ loans: [] });

    expect(app).toBeTruthy();
    expect(session.currentUser()?.id).toBe('user-mem-1');
    expect(session.isMember()).toBeTrue();
  });
});

