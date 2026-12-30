import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { RecipeService } from 'src/app/core/services/recipe.service';
import { SnackbarService } from 'src/app/core/services/snackbar.service';
import { ShareOptionsComponent } from './share-options.component';

describe('ShareOptionsComponent', () => {
  let component: ShareOptionsComponent;
  let fixture: ComponentFixture<ShareOptionsComponent>;
  let downloadRecipeAsPDF: jasmine.Spy;
  let showError: jasmine.Spy;
  let click: jasmine.Spy;

  beforeEach(() => {
    downloadRecipeAsPDF = jasmine.createSpy('downloadRecipeAsPDF').and.returnValue(of(new Blob(['%PDF-'])));
    showError = jasmine.createSpy('showError');
    click = spyOn(HTMLAnchorElement.prototype, 'click');
    TestBed.configureTestingModule({
      imports: [ShareOptionsComponent, TranslateModule.forRoot()],
      providers: [
        { provide: RecipeService, useValue: { downloadRecipeAsPDF } },
        { provide: SnackbarService, useValue: { showError } }
      ]
    });
    fixture = TestBed.createComponent(ShareOptionsComponent);
    component = fixture.componentInstance;
    component.recipe = { id: 1, title: 'Cake' };
    fixture.detectChanges();
  });

  const mockShare = (canShare: boolean) => {
    const share = jasmine.createSpy('share').and.resolveTo();
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => canShare, configurable: true });
    return share;
  };

  afterEach(() => {
    // Remove the mocks to uncover the native methods
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });

  it('downloads the PDF from a local URL', () => {
    component.downloadPDF();
    const link = click.calls.mostRecent().object as HTMLAnchorElement;
    expect(link.href).toMatch(/^blob:/);
    expect(link.download).toBe('Cake.pdf');
  });

  it('shares the PDF file, not a public link', () => {
    const share = mockShare(true);
    component.shareContent();
    const data = share.calls.mostRecent().args[0] as ShareData;
    expect(data.files?.[0].name).toBe('Cake.pdf');
    expect(data.url).toBeUndefined();
    expect(click).not.toHaveBeenCalled();
  });

  it('downloads the PDF when files cannot be shared', () => {
    const share = mockShare(false);
    component.shareContent();
    expect(share).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('shows an error when the PDF cannot be generated', () => {
    downloadRecipeAsPDF.and.returnValue(throwError(() => new Error('500')));
    component.downloadPDF();
    expect(showError).toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });
});
