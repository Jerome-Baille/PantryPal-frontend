import { Routes } from '@angular/router';
import { RecipeListComponent } from './features/recipe/recipe-list/recipe-list.component';
import { authGuard } from './core/guards/auth.guard';
import { environment } from 'src/environments/environment';

// The recipe list is the home page: every other page is loaded on demand
const baseRoutes: Routes = [
    { path: 'shopping/list', loadComponent: () => import('./features/shopping-list/shopping-list.component').then(m => m.ShoppingListComponent), canActivate: [authGuard] },
    { path: 'recipe/create', loadComponent: () => import('./features/recipe/recipe-form/recipe-form.component').then(m => m.RecipeFormComponent), canActivate: [authGuard] },
    { path: 'recipe/list', component: RecipeListComponent, canActivate: [authGuard] },
    { path: 'recipe/detail/:id', loadComponent: () => import('./features/recipe/recipe-detail/recipe-detail.component').then(m => m.RecipeDetailComponent), canActivate: [authGuard] },
    { path: 'recipe/update/:id', loadComponent: () => import('./features/recipe/recipe-form/recipe-form.component').then(m => m.RecipeFormComponent), canActivate: [authGuard] },
    { path: 'auth/login', loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent) },
    { path: 'auth/after-login', loadComponent: () => import('./features/login/after-login.component').then(m => m.AfterLoginComponent) },
    { path: 'auth/after-register', loadComponent: () => import('./features/login/after-register.component').then(m => m.AfterRegisterComponent) },
    { path: 'profile', loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent), canActivate: [authGuard] },
    { path: "favorites", component: RecipeListComponent, canActivate: [authGuard] },
    { path: 'share/accept/:token', loadComponent: () => import('./features/share/share-accept/share-accept.component').then(m => m.ShareAcceptComponent) },
    { path: '', pathMatch: 'full', redirectTo: 'recipe/list' }
];

// Add dev-only route during development only — lazy-loaded so production builds can tree-shake it out
export const routes: Routes = ((): Routes => {
    if (!environment.production) {
        return [
            ...baseRoutes,
            { path: 'auth/dev-login', loadComponent: () => import('./features/login/dev-login.component').then(m => m.DevLoginComponent) }
        ];
    }
    return baseRoutes;
})();
