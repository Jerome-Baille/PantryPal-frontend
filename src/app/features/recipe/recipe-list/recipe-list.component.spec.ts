import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateModule } from '@ngx-translate/core';
import { RecipeListComponent } from './recipe-list.component';
import { FilterService } from 'src/app/core/services/filter.service';
import { SearchService } from 'src/app/core/services/search.service';
import { environment } from 'src/environments/environment';

describe('RecipeListComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let savedPageSize: string | null;

  const wait = async () => { await new Promise(resolve => setTimeout(resolve, 400)); harness.detectChanges(); };
  // Pending list requests, the cancelled ones excluded
  const listRequests = (url = environment.recipesURL) =>
    http.match(req => req.url === url).filter(req => !req.cancelled);
  const params = (req: { request: { params: { keys(): string[]; get(key: string): string | null } } }) =>
    Object.fromEntries(req.request.params.keys().map(key => [key, req.request.params.get(key)]));
  const response = { recipes: [{ id: 1, title: 'Cake' }], totalRecipes: 45, totalPages: 5, currentPage: 1 };

  beforeEach(async () => {
    savedPageSize = localStorage.getItem('recipesPageSize');
    localStorage.removeItem('recipesPageSize');
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideRouter([
          { path: 'recipe/list', component: RecipeListComponent },
          { path: 'favorites', component: RecipeListComponent }
        ])
      ]
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    if (savedPageSize === null) localStorage.removeItem('recipesPageSize');
    else localStorage.setItem('recipesPageSize', savedPageSize);
  });

  it('sends a single request when it opens', async () => {
    await harness.navigateByUrl('/recipe/list?page=3');
    await wait();
    const requests = listRequests();
    expect(requests.map(params)).toEqual([{ page: '3', limit: '10' }]);
    requests[0].flush(response);
    await wait();
    expect(listRequests().length).toBe(0);
    expect(harness.routeNativeElement!.textContent).toContain('Cake');
  });

  it('goes back to the first page when filters or search change, and encodes them', async () => {
    const component = await harness.navigateByUrl('/recipe/list?page=3', RecipeListComponent);
    await wait();
    listRequests()[0].flush(response);

    TestBed.inject(FilterService).applyFilters({ ingredientNames: 'salt & pepper' });
    await wait();
    let requests = listRequests();
    expect(requests.map(params)).toEqual([{ page: '1', limit: '10', ingredientNames: 'salt & pepper' }]);
    expect(requests[0].request.urlWithParams).toContain('ingredientNames=salt%20%26%20pepper');
    requests[0].flush(response);

    TestBed.inject(SearchService).setSearchValue('pie');
    await wait();
    requests = listRequests();
    expect(requests.map(params)).toEqual([{ page: '1', limit: '10', ingredientNames: 'salt & pepper', title: 'pie' }]);
    requests[0].flush(response);
    await wait();
    expect(harness.routeNativeElement!.querySelector('.search-chip')!.textContent).toContain('pie');

    component.clearSearch();
    await wait();
    expect(listRequests().map(params)).toEqual([{ page: '1', limit: '10', ingredientNames: 'salt & pepper' }]);
  });

  it('changes page and page size', async () => {
    const component = await harness.navigateByUrl('/recipe/list', RecipeListComponent);
    listRequests()[0].flush(response);
    component.handlePageEvent({ pageIndex: 1, pageSize: 10, length: 45 });
    await wait();
    expect(listRequests().map(params)).toEqual([{ page: '2', limit: '10' }]);
    component.handlePageEvent({ pageIndex: 0, pageSize: 25, length: 45 });
    await wait();
    expect(listRequests().map(params)).toEqual([{ page: '1', limit: '25' }]);
  });

  it('gives access to every page of favorites', async () => {
    const component = await harness.navigateByUrl('/favorites', RecipeListComponent);
    const url = `${environment.favoriteURL}/user`;
    listRequests(url)[0].flush(response);
    component.handlePageEvent({ pageIndex: 1, pageSize: 10, length: 45 });
    await wait();
    expect(listRequests(url).map(params)).toEqual([{ page: '2', limit: '10' }]);
    expect(listRequests().length).toBe(0);
  });
});
