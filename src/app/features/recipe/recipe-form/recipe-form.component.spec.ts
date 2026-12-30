import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { BookService } from 'src/app/core/services/book.service';
import { IngredientService } from 'src/app/core/services/ingredient.service';
import { ItemService } from 'src/app/core/services/item.service';
import { LanguageService } from 'src/app/core/services/language.service';
import { RecipeService } from 'src/app/core/services/recipe.service';
import { SnackbarService } from 'src/app/core/services/snackbar.service';
import { RecipeFormComponent } from './recipe-form.component';

describe('RecipeFormComponent (update)', () => {
  const recipe = { id: 1, title: 'Cake', instructions: '1. Mix', servings: 2, Book: { id: 10, title: 'Old', author: 'A' } };
  let component: RecipeFormComponent;
  let updateRecipe: jasmine.Spy;
  let createBook: jasmine.Spy;
  let updateRecipeIngredient: jasmine.Spy;

  beforeEach(() => {
    updateRecipe = jasmine.createSpy('updateRecipe').and.returnValue(of({}));
    createBook = jasmine.createSpy('createBook').and.returnValue(of({ id: 30, title: 'New', author: 'B' }));
    updateRecipeIngredient = jasmine.createSpy('updateRecipeIngredient').and.returnValue(of({}));
    TestBed.configureTestingModule({
      imports: [RecipeFormComponent],
      providers: [
        { provide: RecipeService, useValue: { getRecipe: () => of(recipe), updateRecipe } },
        { provide: BookService, useValue: { createBook } },
        { provide: IngredientService, useValue: {} },
        { provide: ItemService, useValue: { updateRecipeIngredient } },
        { provide: LanguageService, useValue: { currentLanguage$: of('en'), getCurrentLanguage: () => 'en' } },
        { provide: SnackbarService, useValue: { showSuccess: () => undefined, showError: fail } },
        { provide: Router, useValue: { navigate: () => undefined } },
        { provide: ActivatedRoute, useValue: { url: of([{ path: 'update' }]), params: of({ id: 1 }) } }
      ]
    });
    // Only the form logic is tested here
    TestBed.overrideComponent(RecipeFormComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecipeFormComponent);
    component = fixture.componentInstance;
    component.ngOnInit();
  });

  const sentBookId = () => updateRecipe.calls.mostRecent().args[3];

  it('sends the selected existing book', () => {
    component.handleBookSelected({ id: 20, title: 'Other', author: 'C' });
    component.onSubmit();
    expect(updateRecipe).toHaveBeenCalledTimes(1);
    expect(sentBookId()).toBe(20);
    expect(createBook).not.toHaveBeenCalled();
  });

  it('creates a new book only on submit, with its final values', () => {
    component.handleBookSelected({ title: 'New', author: 'A' });
    component.handleBookSelected({ title: 'New', author: 'B' });
    expect(createBook).not.toHaveBeenCalled();
    component.onSubmit();
    expect(createBook).toHaveBeenCalledOnceWith({ title: 'New', author: 'B' });
    expect(sentBookId()).toBe(30);
  });

  it('does not send the book when it is unchanged', () => {
    component.recipeForm.get('recipe.title')!.setValue('Better cake');
    component.onSubmit();
    expect(updateRecipe).toHaveBeenCalledTimes(1);
    expect(sentBookId()).toBeUndefined();
  });
});
