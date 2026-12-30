import { Component, OnInit, OnDestroy, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { BehaviorSubject, Observable, Subject, combineLatest, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, startWith, switchMap, takeUntil } from 'rxjs/operators';
import { RecipeListFilters, RecipeService } from '../../../core/services/recipe.service';
import { SearchService } from '../../../core/services/search.service';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { AddToShoppingListComponent } from 'src/app/shared/components/add-to-shopping-list/add-to-shopping-list.component';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatChipsModule } from '@angular/material/chips';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BookService } from 'src/app/core/services/book.service';
import { IngredientService } from 'src/app/core/services/ingredient.service';
import { TranslateModule } from '@ngx-translate/core';
import { FavoriteService } from '../../../core/services/favorite.service';
import { getLocalStorageData, setLocalStorageData } from '../../../shared/helpers/local-storage.helper';
import { FilterOptions, FilterService } from 'src/app/core/services/filter.service';

interface ListRequest {
    page: number;
    limit: number;
    filters: RecipeListFilters;
}

// Local storage key for page size
const PAGE_SIZE_KEY = 'recipesPageSize';

@Component({
    selector: 'app-recipe-list',
    standalone: true,
    imports: [
        CommonModule,
        MatButtonModule,
        MatIconModule,
        MatCardModule,
        AddToShoppingListComponent,
        MatPaginator,
        MatSelectModule,
        MatAutocompleteModule,
        MatChipsModule,
        MatInputModule,
        MatFormFieldModule,
        ReactiveFormsModule,
        TranslateModule
    ],
    templateUrl: './recipe-list.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./recipe-list.component.scss']
})
export class RecipeListComponent implements OnInit, OnDestroy {
    private router = inject(Router);
    private route = inject(ActivatedRoute);
    private recipeService = inject(RecipeService);
    private searchService = inject(SearchService);
    private snackbarService = inject(SnackbarService);
    private favoriteService = inject(FavoriteService);
    private bookService = inject(BookService);
    private ingredientService = inject(IngredientService);

    // Services
    private filterService = inject(FilterService);
    
    // Subscription management
    private destroy$ = new Subject<void>();
    private pageSize$ = new BehaviorSubject(getLocalStorageData<number>(PAGE_SIZE_KEY) || 0);
    
    recipes: { id: number; title: string; thumbnail?: string }[] = [];
    totalRecipes = 0;
    pageSize = 10;
    currentPage = 0;
    pageSizeOptions: number[] = [5, 10, 25, 50];
    searchValue = '';
    books: { id: number; title: string; author: string }[] = [];
    ingredients: string[] = [];
    isFavoritesView = false;
    
    // Autocomplete search controls
    bookSearchControl = new FormControl('');
    ingredientSearchControl = new FormControl('');
    mealTypeSearchControl = new FormControl('');
    
    // Selected items arrays
    selectedBooks: { id: number; title: string; author: string }[] = [];
    selectedIngredients: string[] = [];
    selectedMealTypes: string[] = [];
    
    // Filtered observables for autocomplete
    filteredBooks!: Observable<{ id: number; title: string; author: string }[]>;
    filteredIngredients!: Observable<string[]>;
    filteredMealTypes!: Observable<{ name: string; value: string }[]>;
    
    // Meal types data
    mealTypes = [
        { name: 'STARTER', value: 'starter' },
        { name: 'MAIN_COURSE', value: 'main-course' },
        { name: 'DESSERT', value: 'dessert' }
    ];

    constructor() {
        // Initialize filtered observables for autocomplete
        this.filteredBooks = this.bookSearchControl.valueChanges.pipe(
            startWith(''),
            map(value => this.filterBooks(value || ''))
        );
        
        this.filteredIngredients = this.ingredientSearchControl.valueChanges.pipe(
            startWith(''),
            map(value => this.filterIngredients(value || ''))
        );
        
        this.filteredMealTypes = this.mealTypeSearchControl.valueChanges.pipe(
            startWith(''),
            map(value => this.filterMealTypes(value || ''))
        );
    }

    ngOnInit() {
        this.isFavoritesView = this.route.snapshot.url[0]?.path === 'favorites';

        this.getListRequests().pipe(
            distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
            // A new request cancels the previous one, so an old response can never replace a newer one
            switchMap(request => this.loadPage(request)),
            takeUntil(this.destroy$)
        ).subscribe(response => {
            this.recipes = response.recipes;
            this.totalRecipes = response.totalRecipes;
        });

        if (!this.isFavoritesView) {
            this.loadFilterData();
        }
    }

    // What to display, from the URL, the page size, the filters and the search.
    // Changing the filters or the search goes back to the first page.
    private getListRequests(): Observable<ListRequest> {
        const noFilters: FilterOptions = {};
        let currentFilters: string | undefined;

        return combineLatest([
            this.route.queryParams,
            this.pageSize$,
            this.isFavoritesView ? of(noFilters) : this.filterService.activeFilters,
            this.isFavoritesView ? of('') : this.searchService.searchValue$
        ]).pipe(
            map(([params, savedPageSize, activeFilters, searchValue]) => {
                const filters: RecipeListFilters = { ...activeFilters, title: searchValue.trim() || undefined };
                const filtersKey = JSON.stringify(filters);
                const filtersChanged = currentFilters !== undefined && currentFilters !== filtersKey;
                currentFilters = filtersKey;

                this.searchValue = filters.title ?? '';
                this.pageSize = savedPageSize || parseInt(params['limit'], 10) || 10;
                this.currentPage = filtersChanged ? 0 : Math.max((parseInt(params['page'], 10) || 1) - 1, 0);
                if (filtersChanged && params['page'] && params['page'] !== '1') {
                    this.router.navigate([], { relativeTo: this.route, queryParams: { page: 1 }, queryParamsHandling: 'merge' });
                }

                return { page: this.currentPage + 1, limit: this.pageSize, filters };
            })
        );
    }

    private loadPage({ page, limit, filters }: ListRequest) {
        const page$: Observable<{ recipes: { id: number; title: string }[]; totalRecipes: number }> = this.isFavoritesView
            ? this.favoriteService.getUsersFavorites(page, limit)
            : this.recipeService.getRecipes(page, limit, filters);

        return page$.pipe(
            catchError((error: unknown) => {
                console.error(error);
                if (this.isFavoritesView) {
                    this.snackbarService.showError('Failed to load favorites');
                }
                return of({ recipes: [], totalRecipes: 0 });
            })
        );
    }

    clearSearch(): void {
        this.searchService.setSearchValue('');
    }

    handlePageEvent(event: PageEvent) {
        // Save page size to local storage
        setLocalStorageData(PAGE_SIZE_KEY, event.pageSize);

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { 
                page: event.pageIndex + 1,
                limit: event.pageSize 
            },
            queryParamsHandling: 'merge'
        }).then(() => {
            if (event.pageSize !== this.pageSize$.value) {
                this.pageSize$.next(event.pageSize);
            }
        });
    }

    goToRecipeDetails(id: number): void {
        this.router.navigate(['/recipe/detail', id]);
    }

    // Utility method to check if component state is in sync with service
    isFilterStateSynced(): boolean {
        const activeFilters = this.filterService.getFilters();
        
        const currentBookIds = this.selectedBooks.map(b => b.id.toString()).sort().join(',');
        const currentIngredients = this.selectedIngredients.sort().join(',');
        const currentMealTypes = this.selectedMealTypes.sort().join(',');
        
        const activeBookIds = (activeFilters.bookIds || '').split(',').filter(id => id.trim()).sort().join(',');
        const activeIngredients = (activeFilters.ingredientNames || '').split(',').filter(name => name.trim()).sort().join(',');
        const activeMealTypes = (activeFilters.typeOfMeals || '').split(',').filter(type => type.trim()).sort().join(',');
        
        return currentBookIds === activeBookIds && 
               currentIngredients === activeIngredients && 
               currentMealTypes === activeMealTypes;
    }


    // Filter-related methods
    loadFilterData(): void {
        let booksLoaded = false;
        let ingredientsLoaded = false;

        const checkAndSync = () => {
            if (booksLoaded && ingredientsLoaded) {
                this.syncFiltersFromService();
            }
        };

        this.loadBooks(() => {
            booksLoaded = true;
            checkAndSync();
        });

        this.loadIngredients(() => {
            ingredientsLoaded = true;
            checkAndSync();
        });
    }

    loadBooks(callback?: () => void): void {
        this.bookService.getBooks().subscribe({
            next: (books) => {
                this.books = books as { id: number; title: string; author: string }[];
                if (callback) callback();
            },
            error: (error: unknown) => {
                console.error('Error loading books:', error);
                this.books = [];
                if (callback) callback();
            }
        });
    }

    loadIngredients(callback?: () => void): void {
        this.ingredientService.getSetOfIngredients().subscribe({
            next: (ingredients) => {
                this.ingredients = ingredients;
                if (callback) callback();
            },
            error: (error: unknown) => {
                console.error('Error loading ingredients:', error);
                this.ingredients = [];
                if (callback) callback();
            }
        });
    }

    // Filter methods for autocomplete
    filterBooks(value: string): { id: number; title: string; author: string }[] {
        const filterValue = value.toLowerCase();
        return this.books.filter(book => 
            (book.title.toLowerCase().includes(filterValue) || 
             book.author.toLowerCase().includes(filterValue)) &&
            !this.selectedBooks.find(b => b.id === book.id)
        );
    }

    filterIngredients(value: string): string[] {
        const filterValue = value.toLowerCase();
        return this.ingredients.filter(ingredient => 
            ingredient.toLowerCase().includes(filterValue) &&
            !this.selectedIngredients.includes(ingredient)
        );
    }

    filterMealTypes(value: string): { name: string; value: string }[] {
        const filterValue = value.toLowerCase();
        return this.mealTypes.filter(mealType => 
            mealType.name.toLowerCase().includes(filterValue) &&
            !this.selectedMealTypes.includes(mealType.value)
        );
    }

    // Selection methods
    onBookSelected(book: { id: number; title: string; author: string }): void {
        if (book && !this.selectedBooks.find(b => b.id === book.id)) {
            this.selectedBooks.push(book);
            this.bookSearchControl.setValue('');
            this.applyFiltersFromSelections();
        }
    }

    onIngredientSelected(ingredient: string): void {
        if (ingredient && !this.selectedIngredients.includes(ingredient)) {
            this.selectedIngredients.push(ingredient);
            this.ingredientSearchControl.setValue('');
            this.applyFiltersFromSelections();
        }
    }

    onMealTypeSelected(mealType: { name: string; value: string }): void {
        if (mealType && !this.selectedMealTypes.includes(mealType.value)) {
            this.selectedMealTypes.push(mealType.value);
            this.mealTypeSearchControl.setValue('');
            this.applyFiltersFromSelections();
        }
    }

    // Remove methods
    removeBook(book: { id: number }): void {
        const index = this.selectedBooks.findIndex(b => b.id === book.id);
        if (index >= 0) {
            this.selectedBooks.splice(index, 1);
            this.applyFiltersFromSelections();
        }
    }

    removeIngredient(ingredient: string): void {
        const index = this.selectedIngredients.indexOf(ingredient);
        if (index >= 0) {
            this.selectedIngredients.splice(index, 1);
            this.applyFiltersFromSelections();
        }
    }

    removeMealType(mealTypeValue: string): void {
        const index = this.selectedMealTypes.indexOf(mealTypeValue);
        if (index >= 0) {
            this.selectedMealTypes.splice(index, 1);
            this.applyFiltersFromSelections();
        }
    }

    applyFiltersFromSelections(): void {
        const bookIds = this.selectedBooks.map(b => b.id).join(',') || undefined;
        const ingredientNames = this.selectedIngredients.join(',') || undefined;
        const typeOfMeals = this.selectedMealTypes.join(',') || undefined;

        this.filterService.applyFilters({
            bookIds,
            ingredientNames,
            typeOfMeals
        });
    }

    getSelectedBooksCount(): number {
        return this.selectedBooks.length;
    }

    getSelectedIngredientsCount(): number {
        return this.selectedIngredients.length;
    }

    getSelectedMealTypesCount(): number {
        return this.selectedMealTypes.length;
    }

    hasActiveFilters(): boolean {
        return this.getSelectedBooksCount() > 0 || 
               this.getSelectedIngredientsCount() > 0 || 
               this.getSelectedMealTypesCount() > 0;
    }

    clearAllFilters(): void {
        this.selectedBooks = [];
        this.selectedIngredients = [];
        this.selectedMealTypes = [];
        this.bookSearchControl.setValue('');
        this.ingredientSearchControl.setValue('');
        this.mealTypeSearchControl.setValue('');
        this.applyFiltersFromSelections();
    }

    getMealTypeLabel(value: string): string {
        const mealType = this.mealTypes.find(mt => mt.value === value);
        return mealType ? mealType.name : value;
    }

    syncFiltersFromService(): void {
        const activeFilters = this.filterService.getFilters();
        
        // Reset all selections first
        this.selectedBooks = [];
        this.selectedIngredients = [];
        this.selectedMealTypes = [];
        
        // Sync books
        if (activeFilters.bookIds && activeFilters.bookIds.trim()) {
            const bookIds = activeFilters.bookIds.split(',').map(id => id.trim());
            this.selectedBooks = this.books.filter(book => 
                bookIds.includes(book.id.toString())
            );
        }
        
        // Sync ingredients
        if (activeFilters.ingredientNames && activeFilters.ingredientNames.trim()) {
            const ingredientNames = activeFilters.ingredientNames.split(',').map(name => name.trim());
            this.selectedIngredients = ingredientNames.filter(name => 
                this.ingredients.includes(name)
            );
        }
        
        // Sync meal types
        if (activeFilters.typeOfMeals && activeFilters.typeOfMeals.trim()) {
            const mealTypeValues = activeFilters.typeOfMeals.split(',').map(type => type.trim());
            this.selectedMealTypes = mealTypeValues.filter(value => 
                this.mealTypes.some(mt => mt.value === value)
            );
        }
    }

    getThumbnailUrl(recipe: { id: number; title: string; thumbnail?: string }): string {
        if (recipe.thumbnail) {
            return `${recipe.thumbnail}`;
        }
        return 'assets/images/recipe-placeholder.webp';
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}