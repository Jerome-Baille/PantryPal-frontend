import { Component, Input, inject, ChangeDetectionStrategy } from '@angular/core';
import { RecipeService } from 'src/app/core/services/recipe.service';
import { SnackbarService } from 'src/app/core/services/snackbar.service';

import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { SharingUsersDialogComponent } from '../sharing-users-dialog/sharing-users-dialog.component';

@Component({
    selector: 'app-share-options',
    standalone: true,
    imports: [MatIconModule, MatMenuModule, MatButtonModule, MatDialogModule, TranslateModule],
    templateUrl: './share-options.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./share-options.component.scss']
})
export class ShareOptionsComponent {
  private recipeService = inject(RecipeService);
  private dialog = inject(MatDialog);
  private snackbarService = inject(SnackbarService);
  private translate = inject(TranslateService);

  @Input() recipe!: { id: number; title: string };

  downloadPDF(): void {
    this.fetchPDF(file => this.saveFile(file));
  }

  isWebShareSupported = !!navigator.share;

  shareContent() {
    this.fetchPDF(file => {
      const shareData: ShareData = {
        title: this.recipe.title,
        text: 'Check out this amazing recipe!',
        files: [file],
      };

      // Not every browser can share files: download the PDF instead
      if (!navigator.canShare?.(shareData)) {
        this.saveFile(file);
        return;
      }

      navigator.share(shareData)
        .catch((error) => console.error('Error sharing content:', error));
    });
  }

  private fetchPDF(onReady: (file: File) => void): void {
    const { title } = this.recipe;
    const lang = localStorage.getItem('preferredLanguage') || 'en';

    this.recipeService.downloadRecipeAsPDF(this.recipe, lang).subscribe({
      next: (pdf) => onReady(new File([pdf], `${title}.pdf`, { type: 'application/pdf' })),
      error: (error: unknown) => {
        console.error('Error downloading PDF:', error);
        this.snackbarService.showError(this.translate.instant('PDF_ERROR'));
      }
    });
  }

  private saveFile(file: File): void {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    // Leave the browser time to start the download before releasing the file
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /**
   * Opens a dialog to manage sharing permissions for the current recipe
   */
  manageSharing(): void {
    this.dialog.open(SharingUsersDialogComponent, {
      width: '600px',
      data: {
        recipeId: this.recipe.id,
        recipeTitle: this.recipe.title
      },
      panelClass: 'sharing-dialog'
    });
  }
}
