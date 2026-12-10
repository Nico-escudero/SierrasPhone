import { Component } from '@angular/core';
import { WHATSAPP_URL } from '../horario';

@Component({
  selector: 'app-plan-canje',
  standalone: false,
  templateUrl: './plan-canje.html',
  styleUrl: './plan-canje.scss',
})
export class PlanCanje {
  // Abre WhatsApp con el mensaje ya escrito
  protected readonly cotizar = WHATSAPP_URL + '?text=' + encodeURIComponent('Hola! Quiero cotizar mi usado para el Plan Canje.');
}
