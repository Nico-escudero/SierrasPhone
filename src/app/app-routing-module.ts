import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Section } from './section/section';

const routes: Routes = [{ path: '', component: Section }, { path: '**', redirectTo: '' }];

@NgModule({
  imports: [RouterModule.forRoot(routes, {
    anchorScrolling: 'enabled',
    scrollPositionRestoration: 'enabled',
    scrollOffset: [0, 80],   // altura de tu navbar
  })],
  exports: [RouterModule],
})
export class AppRoutingModule { }
