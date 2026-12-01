import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Section } from './section/section';
import { adminGuard } from './core/admin-guard';

const routes: Routes = [
  { path: '', component: Section },
  {
    // Panel de administración (se carga aparte, solo cuando se entra a /admin)
    path: 'admin',
    loadComponent: () => import('./admin/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: 'login', title: 'Ingresar · SierrasPhone', loadComponent: () => import('./admin/login/login').then((m) => m.Login) },
      {
        path: '',
        canActivate: [adminGuard],
        canActivateChild: [adminGuard],
        loadComponent: () => import('./admin/panel/panel').then((m) => m.Panel),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'productos' },
          {
            path: 'productos',
            title: 'Productos · Panel',
            loadComponent: () => import('./admin/productos/productos-lista').then((m) => m.ProductosLista),
          },
          {
            path: 'productos/nuevo',
            title: 'Nuevo producto · Panel',
            loadComponent: () => import('./admin/productos/producto-form').then((m) => m.ProductoForm),
          },
          {
            path: 'productos/:id',
            title: 'Editar producto · Panel',
            loadComponent: () => import('./admin/productos/producto-form').then((m) => m.ProductoForm),
          },
          {
            path: 'modelos',
            title: 'Modelos · Panel',
            loadComponent: () => import('./admin/modelos/modelos-lista').then((m) => m.ModelosLista),
          },
          {
            path: 'modelos/nuevo',
            title: 'Nuevo modelo · Panel',
            loadComponent: () => import('./admin/modelos/modelo-form').then((m) => m.ModeloForm),
          },
          {
            path: 'modelos/:id',
            title: 'Editar modelo · Panel',
            loadComponent: () => import('./admin/modelos/modelo-form').then((m) => m.ModeloForm),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

@NgModule({
  imports: [RouterModule.forRoot(routes, {
    anchorScrolling: 'enabled',
    scrollPositionRestoration: 'enabled',
    scrollOffset: [0, 80],   // altura de tu navbar
    bindToComponentInputs: true,
  })],
  exports: [RouterModule],
})
export class AppRoutingModule { }
