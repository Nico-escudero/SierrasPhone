import { Component } from '@angular/core';
import { WHATSAPP_URL } from '../horario';

@Component({
  selector: 'app-servicios',
  standalone: false,
  templateUrl: './servicios.html',
  styleUrl: './servicios.scss',
})
export class Servicios {
  // Abre WhatsApp con el mensaje ya escrito
  protected readonly consultar =
    WHATSAPP_URL + '?text=' + encodeURIComponent('Hola SierrasPhone! Vengo desde la página web y quiero consultar por el servicio técnico.');
}
