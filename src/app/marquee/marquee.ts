import { Component } from '@angular/core';

interface ItemMarquee {
  texto: string;
  // Serif itálica (como "sellados")
  acento?: boolean;
}

@Component({
  selector: 'app-marquee',
  standalone: false,
  templateUrl: './marquee.html',
  styleUrl: './marquee.scss',
})
export class Marquee {
  protected readonly items: ItemMarquee[] = [
    { texto: 'Equipos nuevos' },
    { texto: 'sellados'},
    { texto: 'Usados revisados' },
    { texto: 'Plan Canje' },
    { texto: 'Servicio técnico' },
    { texto: 'Atención por WhatsApp' },
    { texto: '9 de Julio 423 · Tandil' },
  ];

  // 4 copias de la lista: la pista (lista x2) duplicada. La animación va de 0 a -50 %
  // y como la segunda mitad es idéntica a la primera, el salto no se nota.
  // Solo la copia 0 la leen los lectores de pantalla.
  protected readonly copias = [0, 1, 2, 3];
}
