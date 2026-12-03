import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../services/session.service';

export const memberGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);

  return session.ensureInitialized().pipe(
    map((ok) => {
      if (!ok) {
        return true;
      }
      if (session.isMember()) {
        return true;
      }
      return router.createUrlTree(['/librarian/loans']);
    })
  );
};

export const librarianGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);

  return session.ensureInitialized().pipe(
    map((ok) => {
      if (!ok) {
        return true;
      }
      if (session.isLibrarian()) {
        return true;
      }
      return router.createUrlTree(['/catalogue']);
    })
  );
};

