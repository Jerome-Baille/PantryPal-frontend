import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormGroup, FormControl, Validators, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BookService } from 'src/app/core/services/book.service';
import { Book as BookModel } from 'src/app/shared/models/book.model';

import { MatRadioModule } from '@angular/material/radio';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatOptionModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-book-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatRadioModule,
    MatInputModule,
    MatFormFieldModule,
    MatOptionModule,
    MatSelectModule,
    TranslateModule
],
  templateUrl: './book-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./book-form.component.scss'],
})
export class BookFormComponent implements OnInit, OnDestroy {
  private bookService = inject(BookService);
  private fb = inject(FormBuilder);
  private languageService = inject(LanguageService);

  @Input() recipeForm!: FormGroup;
  @Output() bookSelected = new EventEmitter<BookModel>();

  bookForm: FormGroup;
  bookList: BookModel[] = [];
  private languageSubscription?: Subscription;
  currentLang: string;

  constructor() {
    const languageService = this.languageService;

    this.bookForm = this.fb.group({
      bookSelection: new FormControl('existing', Validators.required),
      id: new FormControl(''),
      title: new FormControl(''),
      author: new FormControl('')
    });
    this.currentLang = languageService.getCurrentLanguage();
  }

  ngOnInit() {
    this.fetchExistingBooks();
    this.languageSubscription = this.languageService.currentLanguage$.subscribe(
      lang => this.currentLang = lang
    );
  }

  ngOnDestroy() {
    if (this.languageSubscription) {
      this.languageSubscription.unsubscribe();
    }
  }

  private fetchExistingBooks() {
    this.bookService.getBooks().subscribe((books: BookModel[]) => {
      this.bookList = books;

      const selectedBook = this.recipeForm.get('Book')?.value;
      if (selectedBook) {
        this.bookForm.patchValue(selectedBook);
      }
    });
  }

  onBookSelectionChange() {
    const bookSelection = this.bookForm.get('bookSelection')?.value;

    if (bookSelection === 'existing') {
      const bookId = this.bookForm.get('id')?.value;
      const selectedBook = this.bookList.find(book => book.id === bookId);

      if (selectedBook) {
        this.bookSelected.emit(selectedBook);
      }
    } else if (bookSelection === 'new') {
      if (this.bookForm.valid) {
        const { title, author } = this.bookForm.value;
        this.bookSelected.emit({ title, author });
      }
    }
  }
}
