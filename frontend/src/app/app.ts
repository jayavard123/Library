import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MAX_ACTIVE_LOANS, SessionService } from './services/session.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, TitleCasePipe, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly router = inject(Router);
  readonly session = inject(SessionService);
  readonly maxActiveLoans = MAX_ACTIVE_LOANS;

  ngOnInit(): void {
    this.session.ensureInitialized().subscribe((ok) => {
      if (ok) {
        this.navigateForCurrentRole();
      }
    });
  }

  onUserChange(userId: string): void {
    this.session.selectUser(userId);
    this.navigateForCurrentRole();
  }

  private navigateForCurrentRole(): void {
    const user = this.session.currentUser();
    if (!user) {
      return;
    }
    if (user.role === 'librarian') {
      if (!this.router.url.startsWith('/librarian')) {
        void this.router.navigate(['/librarian/loans']);
      }
    } else if (this.router.url.startsWith('/librarian') || this.router.url === '/') {
      void this.router.navigate(['/catalogue']);
    }
  }
}
