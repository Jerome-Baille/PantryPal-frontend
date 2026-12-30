import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { RecipeIngredient } from 'src/app/shared/models/recipe-ingredient.model';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class IngredientService {
  private http = inject(HttpClient);

  private ingredientsURL = environment.ingredientsURL;

  // Create all the ingredients of a recipe with a single request, in the given order
  createIngredients(ingredients: RecipeIngredient[], recipeId: number): Observable<unknown> {
    if (ingredients.length === 0) {
      return of([]);
    }

    const body = ingredients.map(ingredient => ({
      name: ingredient.Ingredient?.name,
      recipeId,
      quantity: ingredient.quantity || 1,
      unit: ingredient.unit || 'unit',
      recipeSectionId: ingredient.recipeSectionId || null
    }));
    return this.http.post(this.ingredientsURL, body, { params: { recipeId }, withCredentials: true });
  }

  getSetOfIngredients(): Observable<string[]> {
    return this.http.get<string[]>(`${this.ingredientsURL}/set`, { withCredentials: true });
  }

  updateIngredient(id: number, ingredient: { name: string }): Observable<{ id: number; name: string }> {
    return this.http.put<{ id: number; name: string }>(`${this.ingredientsURL}/${id}`, ingredient, { withCredentials: true });
  }

  deleteIngredient(id: number): Observable<void> {
    return this.http.delete<void>(`${this.ingredientsURL}/${id}`, { withCredentials: true });
  }
}