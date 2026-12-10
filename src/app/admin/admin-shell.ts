import { Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Contenedor de todo /admin: carga los estilos compartidos del panel */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet],
  template: `<div class="adm"><router-outlet /></div>`,
  styleUrls: ['./admin.scss', './admin-modulos.scss', './animaciones.scss', './gestion.scss', './ventas/ventas.scss', './ventas/ventas-panel.scss', './ventas/venta-detalle.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class AdminShell {}
