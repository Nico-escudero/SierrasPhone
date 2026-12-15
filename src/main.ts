import { platformBrowser } from '@angular/platform-browser';
import { AppModule } from './app/app-module';
// Bootstrap JS: solo el offcanvas del menú (data-bs-toggle / data-bs-dismiss de app.html)
import 'bootstrap/js/dist/offcanvas';

platformBrowser()
  .bootstrapModule(AppModule, {})
  .catch((err) => console.error(err));
