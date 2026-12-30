import { Component, ElementRef, Injector, Input, OnInit, OnDestroy, afterNextRender, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormArray, AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { ItemService } from 'src/app/core/services/item.service';
import { SnackbarService } from 'src/app/core/services/snackbar.service';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { map, startWith } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { CommonModule } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatOptionModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { ConfirmationDialogComponent } from 'src/app/shared/components/confirmation-dialog/confirmation-dialog.component';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { LanguageService } from '../../../core/services/language.service';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';

export interface IngredientSection {
  id: number;
  name: string;
  displayOrder: number;
}

interface IngredientGroupView {
  key: string;
  id: number | null;
  name: string | null;
}

type UnitOption = { value: string; key: string };

@Component({
  selector: 'app-ingredient-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatOptionModule,
    MatIconModule,
    MatInputModule,
    MatButtonModule,
    MatAutocompleteModule,
    TranslateModule,
    DragDropModule
  ],
  templateUrl: './ingredient-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./ingredient-form.component.scss'],
})
export class IngredientFormComponent implements OnInit, OnDestroy {
  private formBuilder = inject(FormBuilder);
  private itemService = inject(ItemService);
  private snackbarService = inject(SnackbarService);
  private route = inject(ActivatedRoute);
  private dialog = inject(MatDialog);
  private languageService = inject(LanguageService);
  private translateService = inject(TranslateService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  /**
   * Le formulaire parent doit contenir :
   *  - `ingredients` : FormArray
   *  - `sections`    : FormArray  (groupes { id, name, displayOrder })
   */
  @Input() recipeForm!: FormGroup;

  ingredients!: FormArray;
  addingSection = false;
  newSectionName = '';

  private recipeId: number | null = null;
  // Les sections créées avant que la recette existe reçoivent un id négatif temporaire.
  // Le composant parent les remplace par les vrais ids lors de la soumission.
  private nextTempSectionId = -1;
  private languageSubscription?: Subscription;
  private filteredUnits = new WeakMap<AbstractControl, Observable<UnitOption[]>>();
  currentLang: string;

  units: UnitOption[] = [
    { value: 'teaspoon', key: 'UNIT_TEASPOON' },
    { value: 'tablespoon', key: 'UNIT_TABLESPOON' },
    { value: 'cup', key: 'UNIT_CUP' },
    { value: 'ml', key: 'UNIT_MILLILITER' },
    { value: 'cl', key: 'UNIT_CENTILITER' },
    { value: 'l', key: 'UNIT_LITER' },
    { value: 'g', key: 'UNIT_GRAM' },
    { value: 'kg', key: 'UNIT_KILOGRAM' },
    { value: 'oz', key: 'UNIT_OUNCE' },
    { value: 'lb', key: 'UNIT_POUND' },
    { value: 'pinch', key: 'UNIT_PINCH' },
    { value: 'dash', key: 'UNIT_DASH' },
    { value: 'clove', key: 'UNIT_CLOVE' },
    { value: 'piece', key: 'UNIT_PIECE' },
    { value: 'slice', key: 'UNIT_SLICE' },
    { value: 'can', key: 'UNIT_CAN' },
    { value: 'package', key: 'UNIT_PACKAGE' },
    { value: 'packet', key: 'UNIT_PACKET' },
    { value: 'stick', key: 'UNIT_STICK' },
    { value: 'sprig', key: 'UNIT_SPRIG' },
    { value: 'bunch', key: 'UNIT_BUNCH' },
    { value: 'sheet', key: 'UNIT_SHEET' },
    { value: 'fillet', key: 'UNIT_FILLET' },
    { value: 'unit', key: 'UNIT_UNIT' },
    { value: 'serving', key: 'UNIT_SERVING' },
    { value: 'to taste', key: 'UNIT_TO_TASTE' },
    { value: 'as needed', key: 'UNIT_AS_NEEDED' },
    { value: 'leaf', key: 'UNIT_LEAF' },
    { value: 'leaves', key: 'UNIT_LEAVES' }
  ];

  constructor() {
    this.currentLang = this.languageService.getCurrentLanguage();
  }

  // Affiche le libellé traduit tout en conservant la valeur stockée
  displayUnit = (unitValue: string | null): string => {
    if (!unitValue) return '';
    const matched = this.units.find(u => u.value === unitValue);
    return matched ? this.translateService.instant(matched.key) : unitValue;
  };

  ngOnInit() {
    this.ingredients = this.recipeForm.get('ingredients') as FormArray;
    this.route.params.subscribe(params => {
      this.recipeId = params['id'] ? +params['id'] : null;
      if (this.recipeId) {
        this.loadRecipeSections(this.recipeId);
        this.loadIngredients();
      }
    });
    this.languageSubscription = this.languageService.currentLanguage$.subscribe(
      lang => this.currentLang = lang
    );
  }

  ngOnDestroy() {
    this.languageSubscription?.unsubscribe();
  }

  // ---------------------------------------------------------------- Sections

  private get sectionsArray(): FormArray {
    return this.recipeForm.get('sections') as FormArray;
  }

  get sections(): IngredientSection[] {
    return [...(this.sectionsArray.value as IngredientSection[])]
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
  }

  get hasSections(): boolean {
    return this.sectionsArray.length > 0;
  }

  /** Cartes affichées : toujours "sans section" (pour pouvoir y ajouter des ingrédients), puis chaque section, même vide. */
  get groups(): IngredientGroupView[] {
    return [
      { key: 'none', id: null, name: null },
      ...this.sections.map(s => ({ key: String(s.id), id: s.id, name: s.name }))
    ];
  }

  private loadRecipeSections(recipeId: number) {
    this.itemService.getRecipeSectionsByRecipeId(recipeId).subscribe({
      next: (sections) => {
        this.sectionsArray.clear();
        [...sections]
          .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0))
          .forEach((s, i) => this.sectionsArray.push(
            this.buildSectionGroup({ id: s.id, name: s.name, displayOrder: s.displayOrder ?? i + 1 })
          ));
      },
      error: (error: unknown) => console.error('Error loading recipe sections:', error)
    });
  }

  private buildSectionGroup(section: IngredientSection): FormGroup {
    return this.formBuilder.group({
      id: [section.id],
      name: [section.name],
      displayOrder: [section.displayOrder]
    });
  }

  startAddSection() {
    this.addingSection = true;
    this.newSectionName = '';
    this.focusAfterRender('#new-section-name');
  }

  cancelAddSection() {
    this.addingSection = false;
    this.newSectionName = '';
  }

  confirmAddSection() {
    const name = this.newSectionName.trim();
    if (!name) return;
    const displayOrder = this.sections.length + 1;

    if (this.recipeId) {
      // Mode modification : la recette existe, on crée la section tout de suite
      this.itemService.createRecipeSection({ name, displayOrder, recipeId: this.recipeId }).subscribe({
        next: (created) => this.onSectionAdded(
          created as { id: number; name?: string; displayOrder?: number }, name, displayOrder
        ),
        error: (error: unknown) => this.snackbarService.showError(String(error))
      });
    } else {
      // Mode création : section locale, créée côté serveur à la soumission
      this.onSectionAdded({ id: this.nextTempSectionId-- }, name, displayOrder);
    }
  }

  private onSectionAdded(created: { id: number; name?: string; displayOrder?: number }, name: string, displayOrder: number) {
    this.sectionsArray.push(this.buildSectionGroup({
      id: created.id,
      name: created.name ?? name,
      displayOrder: created.displayOrder ?? displayOrder
    }));
    this.addingSection = false;
    this.newSectionName = '';
    // On enchaîne directement sur un premier ingrédient dans la nouvelle section
    this.addIngredient(created.id);
  }

  // ------------------------------------------------------------- Ingrédients

  private buildIngredientGroup(v: {
    id?: number | null;
    ingredientId?: number | null;
    name?: string;
    quantity?: number | null;
    unit?: string;
    sectionId?: number | null;
    displayOrder?: number;
  }): FormGroup {
    return this.formBuilder.group({
      id: [v.id ?? null],
      Ingredient: this.formBuilder.group({
        id: [v.ingredientId ?? null],
        name: [v.name ?? '', Validators.required]
      }),
      quantity: [v.quantity ?? null, Validators.required],
      unit: [v.unit ?? 'unit'],
      recipeSectionId: [v.sectionId ?? null],
      displayOrder: [v.displayOrder ?? 0]
    });
  }

  loadIngredients() {
    if (!this.recipeId) return;
    this.itemService.getRecipeIngredientsByRecipeId(this.recipeId).subscribe({
      next: (ingredientsData) => {
        this.ingredients.clear();
        ingredientsData.forEach((ing, index) => {
          this.ingredients.push(this.buildIngredientGroup({
            id: ing.id ?? null,
            ingredientId: ing.Ingredient.id,
            name: ing.Ingredient.name,
            quantity: ing.quantity,
            unit: ing.unit,
            sectionId: ing.RecipeSection ? ing.RecipeSection.id : (ing.recipeSectionId ?? null),
            displayOrder: ing.displayOrder ?? index
          }));
        });
      },
      error: (error: unknown) => console.error('Error loading ingredients:', error)
    });
  }

  getIngredientsForSection(sectionId: number | null): FormGroup[] {
    return (this.ingredients.controls as FormGroup[])
      .filter(control => (control.get('recipeSectionId')?.value ?? null) === sectionId)
      .sort((a, b) => (Number(a.get('displayOrder')?.value) || 0) - (Number(b.get('displayOrder')?.value) || 0));
  }

  getFormGroupIndex(control: AbstractControl): number {
    return this.ingredients.controls.indexOf(control);
  }

  private nextDisplayOrder(sectionId: number | null): number {
    const orders = this.getIngredientsForSection(sectionId).map(c => Number(c.get('displayOrder')?.value) || 0);
    return orders.length ? Math.max(...orders) + 1 : 0;
  }

  addIngredient(sectionId: number | null = null) {
    const group = this.buildIngredientGroup({
      sectionId,
      displayOrder: this.nextDisplayOrder(sectionId)
    });
    group.markAsDirty();
    this.ingredients.push(group);
    // La ligne apparaît dans sa carte : on place directement le curseur dessus
    this.focusAfterRender(`#ingredient-name-${this.ingredients.length - 1}`);
  }

  addSaltAndPepper() {
    ['Sel', 'Poivre'].forEach(name => {
      const group = this.buildIngredientGroup({
        name,
        quantity: 1,
        unit: 'pinch',
        sectionId: null,
        displayOrder: this.nextDisplayOrder(null)
      });
      group.markAsDirty();
      this.ingredients.push(group);
    });
  }

  onRemoveIngredient(control: AbstractControl) {
    const ingredientId = control.get('id')?.value;

    // Ligne jamais enregistrée : pas besoin de confirmation
    if (!ingredientId) {
      this.removeControl(control);
      return;
    }

    const title = this.translateService.instant('CONFIRM_DELETE_INGREDIENT_TITLE');
    const message = this.translateService.instant('CONFIRM_DELETE_INGREDIENT_MESSAGE');
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      width: '350px',
      data: { title, message }
    });
    dialogRef.afterClosed().subscribe(result => {
      if (!result) return;
      this.itemService.deleteRecipeIngredient(ingredientId).subscribe({
        next: () => this.removeControl(control),
        error: (error: unknown) => console.error('Error deleting ingredient:', error)
      });
    });
  }

  private removeControl(control: AbstractControl) {
    const index = this.getFormGroupIndex(control);
    if (index >= 0) {
      this.ingredients.removeAt(index);
    }
  }

  // ------------------------------------------------------------ Drag & drop

  /**
   * Réordonne dans une section ou déplace vers une autre section.
   * Rien n'est envoyé au serveur ici : les displayOrder / recipeSectionId
   * modifiés sont marqués "dirty" et enregistrés à la soumission du formulaire.
   */
  drop(event: CdkDragDrop<number | null>) {
    const source = event.previousContainer.data;
    const target = event.container.data;
    const sourceList = this.getIngredientsForSection(source);
    const moved = sourceList[event.previousIndex];
    if (!moved) return;
    if (source === target && event.previousIndex === event.currentIndex) return;

    sourceList.splice(event.previousIndex, 1);
    const targetList = source === target ? sourceList : this.getIngredientsForSection(target);
    targetList.splice(event.currentIndex, 0, moved);

    if (source !== target) {
      const sectionCtrl = moved.get('recipeSectionId');
      sectionCtrl?.setValue(target);
      sectionCtrl?.markAsDirty();
    }
    this.reindex(targetList);
    if (source !== target) this.reindex(sourceList);
  }

  private reindex(list: FormGroup[]) {
    list.forEach((ctrl, i) => {
      const order = ctrl.get('displayOrder');
      if (order && order.value !== i) {
        order.setValue(i);
        order.markAsDirty();
      }
    });
  }

  // ----------------------------------------------------------------- Unités

  getFilteredUnits(control: AbstractControl): Observable<UnitOption[]> {
    let filtered$ = this.filteredUnits.get(control);
    if (!filtered$) {
      const unitCtrl = control.get('unit')!;
      filtered$ = unitCtrl.valueChanges.pipe(
        startWith(''),
        map(value => this.filterUnits(String(value ?? '')))
      );
      this.filteredUnits.set(control, filtered$);
    }
    return filtered$;
  }

  private filterUnits(value: string): UnitOption[] {
    const filterValue = value.toLowerCase();
    return this.units.filter(unit => unit.value.toLowerCase().includes(filterValue));
  }

  // ---------------------------------------------------------------- Helpers

  private focusAfterRender(selector: string) {
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLInputElement>(selector)?.focus();
    }, { injector: this.injector });
  }
}