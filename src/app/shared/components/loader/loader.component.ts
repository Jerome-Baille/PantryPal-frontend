import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { LoaderService } from 'src/app/core/services/loader.service';


@Component({
    selector: 'app-loader',
    standalone: true,
    imports: [],
    templateUrl: './loader.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./loader.component.scss']
})
export class LoaderComponent {
  loaderService = inject(LoaderService);

}