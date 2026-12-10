import { NgModule, provideBrowserGlobalErrorListeners } from '@angular/core';
import { BrowserModule, provideClientHydration, withEventReplay } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { Hero } from './hero/hero';
import { Catalogo } from './catalogo/catalogo';
import { Servicios } from './servicios/servicios';
import { Ubicacion } from './ubicacion/ubicacion';
import { Marquee } from './marquee/marquee';
import { PlanCanje } from './plan-canje/plan-canje';
import { Section } from './section/section';
import { Loader } from './loader/loader';
import { Footer } from './footer/footer';
import { CatalogoDetalle } from './catalogo/catalogo-detalle';
import { Revelar } from './revelar';
import { Opiniones } from './opiniones/opiniones';

@NgModule({
  declarations: [App, Hero, Catalogo, Servicios, Ubicacion, Marquee, PlanCanje, Section, Loader, Footer, Opiniones],
  imports: [BrowserModule, AppRoutingModule, CatalogoDetalle, Revelar],
  providers: [provideBrowserGlobalErrorListeners(), provideClientHydration(withEventReplay())],
  bootstrap: [App],
})
export class AppModule {}
