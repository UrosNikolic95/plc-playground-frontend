import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StatsComponent } from './stats.component';
import { reportVisit } from './visit';

describe('Site statistics', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('reports a visit once per browser session', () => {
    TestBed.runInInjectionContext(reportVisit);
    TestBed.runInInjectionContext(reportVisit);
    http.expectOne({ method: 'POST', url: '/api/stats/visit' }).flush(null);
    http.verify();
  });

  it('shows every number', async () => {
    const f = TestBed.createComponent(StatsComponent);
    http.expectOne('/api/stats').flush({
      visits: 1234,
      apiCalls: 56789,
      countingSince: '2026-12-28T10:00:00.000Z',
      registeredUsers: 40,
      active7Days: 5,
      active30Days: 12,
      activeYear: 30,
    });
    await f.whenStable();
    f.detectChanges();
    const cells = [...(f.nativeElement as HTMLElement).querySelectorAll('td')].map((c) => c.textContent);
    expect(cells).toEqual(['40', '5', '12', '30', '1,234', '56,789']);
  });

  it('tells others that only the developer may look', async () => {
    const f = TestBed.createComponent(StatsComponent);
    http.expectOne('/api/stats').flush({}, { status: 403, statusText: 'Forbidden' });
    await f.whenStable();
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Only the developer');
  });
});
