import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './token-interceptor.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let refreshToken: jasmine.Spy;

  beforeEach(() => {
    refreshToken = jasmine.createSpy('refreshToken').and.returnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { refreshToken, logout: () => of({}) } }
      ]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('refreshes the token and retries when a file download gets a 401', () => {
    const pdf = new Blob(['%PDF-'], { type: 'application/pdf' });
    let received: Blob | undefined;
    http.get('/pdf', { responseType: 'blob' }).subscribe(body => received = body);

    backend.expectOne('/pdf').flush(new Blob(['{"error":"token_expired"}']), { status: 401, statusText: 'Unauthorized' });
    expect(refreshToken).toHaveBeenCalledTimes(1);
    backend.expectOne('/pdf').flush(pdf);

    expect(received).toBe(pdf);
  });

  it('does not refresh the token on a 403', () => {
    let status = 0;
    http.get('/pdf', { responseType: 'blob' }).subscribe({ error: error => status = error.status });
    backend.expectOne('/pdf').flush(new Blob(['{}']), { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(403);
    expect(refreshToken).not.toHaveBeenCalled();
  });
});
