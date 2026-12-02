/* ============================================================
   Cálculo del estado de un diario para un año (y mes opcional).
   Cruza: EXISTENCIAS + RESTRICCIONES + INCIDENCIAS + VERIFICACIONES.
   Lo usan la interfaz pública, el panel y el servidor.
   ============================================================ */
var Estado = (function () {
  var MES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? null : n; }

  /** Agrupa las tablas por titulo_id para consultas rápidas. */
  function indexar(d) {
    var idx = { titulos: {}, ex: {}, re: {}, inc: {}, ver: {} };
    (d.titulos || []).forEach(function (t) { idx.titulos[t.id] = t; });
    function agrupar(lista, destino) {
      (lista || []).forEach(function (r) { (destino[r.titulo_id] = destino[r.titulo_id] || []).push(r); });
    }
    agrupar(d.existencias, idx.ex); agrupar(d.restricciones, idx.re);
    agrupar((d.incidencias || []).filter(function (i) { return String(i.vigente).toUpperCase() !== 'NO'; }), idx.inc);
    agrupar(d.verificaciones, idx.ver);
    return idx;
  }

  /** ¿El rango (a1,m1)-(a2,m2) incluye el año/mes pedido? Si no hay mes, alcanza con que toque el año. */
  function cubre(r, anio, mes, completo) {
    var a1 = num(r.anio_desde), m1 = num(r.mes_desde) || 1, a2 = num(r.anio_hasta), m2 = num(r.mes_hasta) || 12;
    if (a1 === null) return !!completo; // registro sin período: aplica a todo el título
    if (a2 === null) { a2 = (r.abierto === false) ? a1 : 9999; m2 = 12; }
    var ini = a1 * 12 + m1, fin = a2 * 12 + m2;
    if (mes) { var x = anio * 12 + mes; return x >= ini && x <= fin; }
    if (completo) return ini <= anio * 12 + 1 && fin >= anio * 12 + 12;
    return ini <= anio * 12 + 12 && fin >= anio * 12 + 1;
  }

  function restringido(lista, soporte, anio) {
    return (lista || []).filter(function (r) {
      if (r.soporte_restringido !== soporte || String(r.tipo) === 'Aviso') return false;
      var a1 = num(r.anio_desde), a2 = num(r.anio_hasta);
      if (a1 === null) return true;
      return anio >= a1 && anio <= (a2 === null ? 9999 : a2);
    })[0];
  }

  var ORDEN = ['Papel', 'Microfilm', 'Digital', 'DVD'];

  /**
   * Devuelve {codigo, etiqueta, tono, soporte, notas[], puedePedir, verificado, confianza}
   * codigo: DISPONIBLE | PROBABLE | NO_DISPONIBLE | FUERA_BM | NO_FIGURA | A_VERIFICAR
   */
  function calcular(idx, tituloId, anio, mes) {
    var t = idx.titulos[tituloId];
    anio = num(anio); mes = num(mes);
    var out = { codigo: 'A_VERIFICAR', etiqueta: '', tono: 'gris', soporte: '', notas: [], puedePedir: true, verificado: '', confianza: '' };
    if (!t || !anio) { out.etiqueta = 'Indicá el año'; out.puedePedir = false; return out; }
    var periodo = (mes ? MES[mes] + ' de ' : '') + anio;

    if (/fuera de bm|donado/i.test(t.estado_titulo || '')) {
      out.codigo = 'FUERA_BM'; out.tono = 'rojo'; out.puedePedir = false;
      out.etiqueta = 'No está en la Biblioteca';
      out.notas.push('Este título fue donado a otra institución.');
      return out;
    }

    // 1. Incidencias vigentes (no encontrado / malas condiciones)
    // Verificaciones positivas (la más reciente primero)
    var vers = (idx.ver[tituloId] || []).filter(function (v) { return cubre(v, anio, mes, false); })
      .sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)); });
    var ver = vers[0];
    // Una incidencia queda superada si después hubo una consulta exitosa del mismo período
    var inc = (idx.inc[tituloId] || []).filter(function (i) {
      if (!cubre(i, anio, mes, false)) return false;
      var superada = vers.some(function (v) {
        var vi = num(v.anio_desde) * 12 + (num(v.mes_desde) || 1), vf = (num(v.anio_hasta) || num(v.anio_desde)) * 12 + (num(v.mes_hasta) || 12);
        var ii = num(i.anio_desde) * 12 + (num(i.mes_desde) || 1), iF = (num(i.anio_hasta) || num(i.anio_desde)) * 12 + (num(i.mes_hasta) || 12);
        var posterior = String(v.fecha).slice(0, 10) > String(i.fecha_registro || '0000').slice(0, 10).padEnd(10, '-');
        return posterior && vi >= ii && vf <= iF; // misma porción del período, verificada después
      });
      return !superada;
    });
    var incTotal = inc.filter(function (i) { return mes || cubre(i, anio, null, true); });

    // 2. Existencias y restricciones
    var ex = idx.ex[tituloId] || [], res = idx.re[tituloId] || [];
    var cubren = ex.filter(function (e) { return cubre(e, anio, mes, false); });
    var porSoporte = {};
    cubren.forEach(function (e) { (porSoporte[e.soporte] = porSoporte[e.soporte] || []).push(e); });

    var elegido = null, motivoRes = null;
    for (var k = 0; k < ORDEN.length; k++) {
      var s = ORDEN[k];
      if (!porSoporte[s]) continue;
      var r = restringido(res, s, anio);
      if (r) { motivoRes = motivoRes || r; continue; }
      if (s === 'Papel' && incTotal.length) continue; // el papel de ese período no está disponible
      elegido = { soporte: s, filas: porSoporte[s] };
      break;
    }


    if (incTotal.length && !elegido) {
      var i0 = incTotal[0];
      out.codigo = 'NO_DISPONIBLE'; out.tono = 'rojo'; out.puedePedir = false;
      out.etiqueta = 'No disponible para consulta';
      out.notas.push((/malas|roto/i.test(i0.tipo) ? 'El ejemplar de ' + periodo + ' está en malas condiciones y no se presta.' :
        'El ejemplar de ' + periodo + ' no pudo ser localizado en el depósito.') + (i0.fecha_registro ? ' (registrado en ' + String(i0.fecha_registro).slice(0, 4) + ')' : ''));
      return out;
    }

    if (elegido) {
      var conf = elegido.filas.some(function (e) { return e.confianza === 'alta'; }) ? 'alta' : 'baja';
      out.soporte = elegido.soporte; out.confianza = conf;
      if (conf === 'alta' || ver) {
        out.codigo = 'DISPONIBLE'; out.tono = 'verde';
        out.etiqueta = { Papel: 'Disponible en papel', Microfilm: 'Disponible en microfilm', Digital: 'Disponible en formato digital', DVD: 'Disponible en DVD' }[elegido.soporte];
      } else {
        out.codigo = 'PROBABLE'; out.tono = 'amarillo';
        out.etiqueta = 'Figura en la colección (' + elegido.soporte.toLowerCase() + '), a confirmar';
        out.notas.push('La colección está registrada en forma general; el personal confirmará el tomo por correo.');
      }
      if (motivoRes && elegido.soporte !== 'Papel') out.notas.push('El papel de este período no se presta: se consulta en ' + elegido.soporte.toLowerCase() + '.');
      if (elegido.soporte === 'Microfilm') out.notas.push('Se consulta con turno, de lunes a viernes de 9 a 12 h.');
      if (elegido.soporte === 'Digital') out.notas.push('Se comparte por Google Drive, solo lectura, durante 5 días hábiles (hasta 3 meses o archivos).');
      if (elegido.soporte === 'Papel') {
        var ub = elegido.filas[0].ubicacion || t.ubicacion || '';
        if (/ciudad univ/i.test(ub)) out.notas.push('Está en el depósito de Ciudad Universitaria: la búsqueda puede demorar hasta 15 días.');
        if (/reserva/i.test(ub)) out.notas.push('Material de Reserva: se consulta en el CENDOC.');
        if (anio < 1910) out.notas.push('Material anterior a 1910: requiere evaluación previa del estado físico antes de autorizar la consulta.');
        if (/mala|pésima/i.test(t.conservacion || '')) out.notas.push('El estado de conservación registrado es "' + t.conservacion + '".');
      }
      if (inc.length && !incTotal.length) out.notas.push('Atención: algunos meses de ' + anio + ' figuran como no disponibles.');
      (res || []).filter(function (r) { return r.soporte_restringido === elegido.soporte && String(r.tipo) === 'Aviso'; })
        .forEach(function (r) { out.notas.push(r.motivo); });
      if (ver) out.verificado = 'Consultado con éxito en ' + String(ver.fecha).slice(0, 7).split('-').reverse().join('/');
      if (/no localizado|falta/i.test(t.estado_titulo || '')) {
        out.codigo = 'PROBABLE'; out.tono = 'amarillo';
        out.notas.push('La ubicación de este título se está verificando.');
      }
      return out;
    }

    if (motivoRes) {
      out.codigo = 'NO_DISPONIBLE'; out.tono = 'rojo'; out.puedePedir = false;
      out.etiqueta = 'No disponible en papel';
      out.notas.push(motivoRes.motivo || 'Este período no se presta en papel.');
      return out;
    }

    var detallada = ex.some(function (e) { return e.confianza === 'alta'; });
    if (detallada) {
      out.codigo = 'NO_FIGURA'; out.tono = 'rojo'; out.puedePedir = false;
      out.etiqueta = 'No figura en la colección';
      out.notas.push('La Biblioteca no registra ' + periodo + ' de este título. Si creés que es un error, escribinos.');
      return out;
    }
    out.codigo = 'A_VERIFICAR'; out.tono = 'gris';
    out.etiqueta = 'Sin datos verificados para ese período';
    out.notas.push('Podés enviar la solicitud: el personal revisará el depósito y te responderá por correo.');
    return out;
  }

  return { indexar: indexar, calcular: calcular, cubre: cubre, MES: MES };
})();
if (typeof module !== 'undefined') module.exports = Estado;
