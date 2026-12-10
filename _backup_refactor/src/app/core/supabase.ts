import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Cliente único de Supabase. Se crea recién en el navegador
 * (en el prerender/SSR no hay localStorage para la sesión).
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly esNavegador = isPlatformBrowser(inject(PLATFORM_ID));
  private _cliente: SupabaseClient | null = null;

  get disponible(): boolean {
    return this.esNavegador;
  }

  get cliente(): SupabaseClient {
    if (!this.esNavegador) {
      throw new Error('Supabase solo se usa en el navegador');
    }
    this._cliente ??= createClient(environment.supabaseUrl, environment.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
    return this._cliente;
  }
}
