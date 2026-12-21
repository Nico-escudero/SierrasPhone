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
            title: 'Inventario · Panel',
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
            title: 'Plantillas · Panel',
            loadComponent: () => import('./admin/modelos/modelos-lista').then((m) => m.ModelosLista),
          },
          {
            path: 'modelos/nuevo',
            title: 'Nueva plantilla · Panel',
            loadComponent: () => import('./admin/modelos/modelo-form').then((m) => m.ModeloForm),
          },
          {
            path: 'modelos/:id',
            title: 'Editar plantilla · Panel',
            loadComponent: () => import('./admin/modelos/modelo-form').then((m) => m.ModeloForm),
          },
          {
            path: 'ventas',
            title: 'Ventas · Panel',
            loadComponent: () => import('./admin/ventas/ventas-lista').then((m) => m.VentasLista),
          },
          {
            // la nueva venta se carga directo en el panel de Ventas
            path: 'ventas/nueva',
            redirectTo: 'ventas',
          },
          {
            path: 'ventas/:id/editar',
            title: 'Editar venta · Panel',
            loadComponent: () => import('./admin/ventas/venta-form').then((m) => m.VentaForm),
          },
          {
            path: 'tecnico',
            title: 'Servicio técnico · Panel',
            loadComponent: () => import('./admin/tecnico/tecnico-lista').then((m) => m.TecnicoLista),
          },
          {
            path: 'clientes',
            title: 'Clientes · Panel',
            loadComponent: () => import('./admin/clientes/clientes-lista').then((m) => m.ClientesLista),
          },
          {
            path: 'staff',
            title: 'Staff · Panel',
            loadComponent: () => import('./admin/staff/staff-lista').then((m) => m.StaffLista),
          },
          {
            path: 'analiticas',
            title: 'Analíticas · Panel',
            loadComponent: () => import('./admin/analiticas/analiticas').then((m) => m.Analiticas),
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
    // altura de la navbar: 64px en celular, 80px desde $desktop (992px), igual que --sp-nav
    scrollOffset: () => [0, typeof window !== 'undefined' && window.innerWidth >= 992 ? 80 : 64],
    bindToComponentInputs: true,
  })],
  exports: [RouterModule],
})
export class AppRoutingModule { }
