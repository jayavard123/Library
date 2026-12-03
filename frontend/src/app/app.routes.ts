import { Routes } from '@angular/router';
import { librarianGuard, memberGuard } from './guards/role.guards';
import { CatalogueComponent } from './pages/catalogue/catalogue.component';
import { MyBooksComponent } from './pages/my-books/my-books.component';
import { LibrarianLoansComponent } from './pages/librarian-loans/librarian-loans.component';
import { LibrarianCatalogueComponent } from './pages/librarian-catalogue/librarian-catalogue.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalogue' },
  {
    path: 'catalogue',
    component: CatalogueComponent,
    canActivate: [memberGuard],
  },
  {
    path: 'my-books',
    component: MyBooksComponent,
    canActivate: [memberGuard],
  },
  {
    path: 'librarian/loans',
    component: LibrarianLoansComponent,
    canActivate: [librarianGuard],
  },
  {
    path: 'librarian/catalogue',
    component: LibrarianCatalogueComponent,
    canActivate: [librarianGuard],
  },
  { path: '**', redirectTo: 'catalogue' },
];

