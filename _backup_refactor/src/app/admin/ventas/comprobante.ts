import { VentaCompleta } from '../gestion-datos';
import { aUsd } from './ventas-stats';
import { dinero } from './ventas-util';

/** Datos del local que salen en el pie del comprobante */
const LOCAL = {
  direccion: '9 de Julio 423 · Tandil, Buenos Aires',
  whatsapp: '+54 9 2262 32-2272',
  instagram: '@sierrasphone',
};

function esc(t: unknown): string {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function lista(it: { precio_lista: number | null; precio: number }): number {
  const l = it.precio_lista === null ? null : Number(it.precio_lista);
  return l !== null && l >= Number(it.precio) ? l : Number(it.precio);
}

/**
 * Comprobante de venta para el cliente (HTML completo, A4, listo para imprimir o guardar en PDF).
 * Solo datos para el cliente: no incluye notas internas, costos ni comisiones.
 */
export function htmlComprobante(v: VentaCompleta, origen: string): string {
  const tc = v.tc_dolar ? Number(v.tc_dolar) : null;
  const fecha = new Date(v.fecha ?? v.creado_en);
  const fechaTexto = fecha.toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' });
  const horaTexto = fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const numero = String(v.numero).padStart(6, '0');

  let original = 0;
  for (const it of v.venta_items) original += aUsd(lista(it) * it.cantidad, it.moneda, tc);
  const total = Number(v.total_usd);
  const descuento = Math.max(0, original - total);
  const pagado = v.venta_pagos.reduce((t, p) => t + aUsd(Number(p.monto), p.moneda, tc), 0);
  const saldo = Math.round((total - pagado) * 100) / 100;

  const items = v.venta_items
    .map((it) => {
      const l = lista(it);
      const conDesc = l - Number(it.precio) > 0.009;
      const tags = [it.categoria, it.codigo_serie ? `S/N <span class="mono">${esc(it.codigo_serie)}</span>` : '']
        .filter(Boolean)
        .join('<span class="punto">·</span>');
      return `<tr>
        <td><strong>${esc(it.descripcion)}</strong>${tags ? `<div class="tags">${tags}</div>` : ''}</td>
        <td class="c">${it.cantidad}</td>
        <td class="n">${conDesc ? `<s>${esc(dinero(l, it.moneda))}</s><br>` : ''}${esc(dinero(Number(it.precio), it.moneda))}</td>
        <td class="n fuerte">${esc(dinero(Number(it.precio) * it.cantidad, it.moneda))}</td>
      </tr>`;
    })
    .join('');

  const pagos = v.venta_pagos
    .map((p) => {
      const extra = p.cuentas_cobro?.nombre ?? p.detalle ?? '';
      return `<li><span>${esc(p.metodo)}${extra ? `<small>${esc(extra)}</small>` : ''}</span><b>${esc(dinero(Number(p.monto), p.moneda))}</b></li>`;
    })
    .join('');

  const estadoPago = !v.venta_pagos.length
    ? ''
    : Math.abs(saldo) < 0.01
      ? '<span class="sello sello--ok">Pagado</span>'
      : saldo > 0
        ? `<span class="sello sello--pend">Saldo pendiente ${esc(dinero(saldo, 'USD'))}</span>`
        : '';

  const notas = [
    v.observaciones ? `<div><h3>Observaciones</h3><p>${esc(v.observaciones)}</p></div>` : '',
    v.instrucciones_pickup ? `<div><h3>Retiro</h3><p>${esc(v.instrucciones_pickup)}</p></div>` : '',
  ].join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Comprobante N° ${numero} · SierrasPhone</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Roboto+Serif:opsz,wght@8..144,500;8..144,600&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; background: #e9e5dd; color: #111; font: 13px/1.5 'Archivo', system-ui, sans-serif; }
  .hoja { width: 210mm; min-height: 297mm; margin: 24px auto; padding: 16mm 16mm 14mm; background: #fff;
          box-shadow: 0 20px 50px -24px rgba(40, 30, 15, .45); display: flex; flex-direction: column; }
  .barra { position: sticky; top: 0; display: flex; justify-content: center; gap: 10px; padding: 12px; background: rgba(233,229,221,.92);
           backdrop-filter: blur(6px); z-index: 2; }
  .barra button { font: 600 13px 'Archivo', sans-serif; padding: 9px 18px; border-radius: 999px; border: 1px solid #111; background: #111;
                  color: #fff; cursor: pointer; }
  .barra button + button { background: transparent; color: #111; }

  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 18px;
           border-bottom: 2px solid #111; }
  header img { height: 30px; display: block; }
  header .local { margin-top: 10px; color: #6b645a; font-size: 11.5px; line-height: 1.55; }
  .doc { text-align: right; }
  .doc .tipo { font-size: 10.5px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #6b645a; }
  .doc .num { font: 600 26px/1.1 'Roboto Serif', Georgia, serif; letter-spacing: -.01em; margin: 4px 0 6px; }
  .doc .fecha { color: #4a453e; }

  .partes { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 22px 0 26px; }
  .parte { background: #f8f6f1; border: 1px solid #e6e0d5; border-radius: 10px; padding: 12px 14px; }
  .parte h3, .notas h3, .pagos h3 { margin: 0 0 6px; font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #8b8378; }
  .parte p { margin: 0; }
  .parte .nombre { font-weight: 600; font-size: 14px; }
  .parte .dato { color: #4a453e; }

  table { width: 100%; border-collapse: collapse; }
  thead th { font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #8b8378; text-align: left;
             padding: 0 10px 8px; border-bottom: 1px solid #d9d2c6; }
  tbody td { padding: 12px 10px; border-bottom: 1px solid #eee9e0; vertical-align: top; }
  tbody tr { break-inside: avoid; }
  td strong { font-weight: 600; font-size: 13.5px; }
  .tags { margin-top: 3px; color: #6b645a; font-size: 11.5px; }
  .punto { margin: 0 6px; color: #b9b1a4; }
  .mono { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: .02em; }
  .c { text-align: center; width: 60px; }
  .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; width: 120px; }
  .n s { color: #a39b8e; font-size: 11.5px; }
  .fuerte { font-weight: 600; }
  th.c, th.n { text-align: inherit; }
  thead th.c { text-align: center; } thead th.n { text-align: right; }

  .cierre { display: grid; grid-template-columns: 1fr 260px; gap: 28px; margin-top: 22px; align-items: start; }
  .pagos ul { list-style: none; margin: 0; padding: 0; }
  .pagos li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px dashed #e0d9cd;
              font-variant-numeric: tabular-nums; }
  .pagos li small { display: block; color: #8b8378; font-size: 11px; }
  .sello { display: inline-block; margin-top: 12px; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 700;
           letter-spacing: .08em; text-transform: uppercase; }
  .sello--ok { background: #e8f4ea; color: #23613a; }
  .sello--pend { background: #fdf3df; color: #8a5a00; }

  .totales { border-radius: 12px; overflow: hidden; border: 1px solid #e6e0d5; }
  .totales div { display: flex; justify-content: space-between; padding: 8px 14px; font-variant-numeric: tabular-nums; color: #4a453e; }
  .totales .total { background: #111; color: #fff; padding: 14px; align-items: baseline; }
  .totales .total span { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
  .totales .total b { font: 600 22px 'Roboto Serif', Georgia, serif; }
  .totales .ars { background: #f8f6f1; font-size: 11.5px; color: #6b645a; }

  .notas { display: grid; gap: 12px; margin-top: 24px; }
  .notas p { margin: 0; white-space: pre-line; }

  footer { margin-top: auto; padding-top: 28px; }
  .gracias { font: 500 18px 'Roboto Serif', Georgia, serif; margin: 0 0 6px; }
  .legal { display: flex; justify-content: space-between; gap: 16px; padding-top: 12px; margin-top: 12px; border-top: 1px solid #e6e0d5;
           color: #8b8378; font-size: 10.5px; }

  @media print {
    body { background: #fff; }
    .barra { display: none; }
    .hoja { width: auto; min-height: calc(297mm - 28mm); margin: 0; padding: 0; box-shadow: none; }
  }
</style>
</head>
<body>
<div class="barra">
  <button type="button" onclick="window.print()">Imprimir / Guardar PDF</button>
  <button type="button" onclick="window.close()">Cerrar</button>
</div>
<main class="hoja">
  <header>
    <div>
      <img src="${esc(origen)}/sierrasphone-logo-nav.svg" alt="SierrasPhone">
      <div class="local">${esc(LOCAL.direccion)}<br>WhatsApp ${esc(LOCAL.whatsapp)} · Instagram ${esc(LOCAL.instagram)}</div>
    </div>
    <div class="doc">
      <div class="tipo">Comprobante de venta</div>
      <div class="num">N° ${numero}</div>
      <div class="fecha">${esc(fechaTexto)} · ${esc(horaTexto)} h</div>
    </div>
  </header>

  <section class="partes">
    <div class="parte">
      <h3>Cliente</h3>
      ${
        v.clientes
          ? `<p class="nombre">${esc(v.clientes.nombre)}</p><p class="dato">DNI ${esc(v.clientes.dni)}${v.clientes.celular ? ` · ${esc(v.clientes.celular)}` : ''}</p>`
          : '<p class="dato">Consumidor final</p>'
      }
    </div>
    <div class="parte">
      <h3>Atendido por</h3>
      <p class="nombre">${esc(v.staff?.nombre ?? 'SierrasPhone')}</p>
      <p class="dato">${tc ? `Cotización del día: ${esc(dinero(tc, 'ARS'))}` : 'Precios en dólares'}</p>
    </div>
  </section>

  <table>
    <thead><tr><th>Producto</th><th class="c">Cant.</th><th class="n">Precio unit.</th><th class="n">Importe</th></tr></thead>
    <tbody>${items}</tbody>
  </table>

  <section class="cierre">
    <div class="pagos">
      ${pagos ? `<h3>Forma de pago</h3><ul>${pagos}</ul>` : ''}
      ${estadoPago}
    </div>
    <div class="totales">
      <div><span>Subtotal</span><span>${esc(dinero(original, 'USD'))}</span></div>
      ${descuento > 0.009 ? `<div><span>Descuentos</span><span>− ${esc(dinero(descuento, 'USD'))}</span></div>` : ''}
      <div class="total"><span>Total</span><b>${esc(dinero(total, 'USD'))}</b></div>
      ${v.total_ars ? `<div class="ars"><span>Equivalente en pesos</span><span>${esc(dinero(Number(v.total_ars), 'ARS'))}</span></div>` : ''}
    </div>
  </section>

  ${notas ? `<section class="notas">${notas}</section>` : ''}

  <footer>
    <p class="gracias">¡Gracias por elegirnos!</p>
    <div class="dato">Guardá este comprobante: lo vas a necesitar para cualquier consulta o garantía.</div>
    <div class="legal"><span>Documento no válido como factura.</span><span>SierrasPhone · Comprobante N° ${numero}</span></div>
  </footer>
</main>
<script>
  // imprime cuando cargaron el logo y las fuentes (si no, el PDF sale con la letra de sistema)
  window.addEventListener('load', () => {
    const listo = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([listo, new Promise((r) => setTimeout(r, 1500))]).then(() => window.print());
  });
</script>
</body>
</html>`;
}
