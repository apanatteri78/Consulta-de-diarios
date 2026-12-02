/* ============================================================
   Parser de existencias y períodos (texto libre -> rangos año/mes)
   Mismo algoritmo que se usó para depurar las planillas originales.
   Se usa en el servidor (Apps Script) y en el navegador.
   ============================================================ */
var Parser = (function () {
  var MESES = {
    ene: 1, enero: 1, january: 1, jan: 1, feb: 2, febrero: 2, february: 2, mar: 3, marzo: 3, march: 3,
    abr: 4, abril: 4, april: 4, apr: 4, may: 5, mayo: 5, jun: 6, junio: 6, june: 6, jul: 7, julio: 7, july: 7,
    ago: 8, agosto: 8, august: 8, aug: 8, set: 9, sep: 9, sept: 9, setiembre: 9, septiembre: 9, september: 9,
    oct: 10, octubre: 10, october: 10, nov: 11, noviembre: 11, november: 11, dic: 12, diciembre: 12, december: 12, dec: 12
  };
  var MES_NOMBRE = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var YMIN = 1700, YMAX = 2030;

  function sinAcentos(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  function limpiar(texto) {
    var t = String(texto == null ? '' : texto), notas = [];
    t.replace(/\[([^\]]*)\]/g, function (_, g) { notas.push(g.trim()); return ''; });
    t = t.replace(/\[[^\]]*\]/g, ' ');
    var m = /(en\s+)?berm+an+/i.exec(t);
    if (m) { notas.push(t.slice(m.index).trim().slice(0, 200)); t = t.slice(0, m.index); }
    var reF = /\(([^()]*(no\s+disponible|falta|faltan|no\s+se\s+encuentra|no\s+est[aá])[^()]*)\)/gi;
    t.replace(reF, function (_, g) { notas.push('FALTANTE: ' + g.trim()); return ''; });
    t = t.replace(reF, ' ');
    t = t.replace(/([A-Za-zé]{3,})\.?\s*\/\s*([A-Za-zé]{3,})/g, function (all, a, b) {
      return (MESES[sinAcentos(a.toLowerCase())] && MESES[sinAcentos(b.toLowerCase())]) ? a + '-' + b : all;
    });
    t = t.replace(/relevam[^)]*\d{4}/gi, ' ');
    t = t.replace(/\b(\d{4})-(\d{2})-\d{2}( 00:00:00)?/g, function (_, y, mm) { return ' ' + (MES_NOMBRE[+mm] || '') + ' ' + y + ' '; });
    t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, function (_, d, mm, y) { return ' ' + ((+mm >= 1 && +mm <= 12) ? MES_NOMBRE[+mm] : '') + ' ' + y + ' '; });
    t = t.replace(/\b(\d{1,2})\/(\d{4})\b/g, function (_, mm, y) { return ' ' + ((+mm >= 1 && +mm <= 12) ? MES_NOMBRE[+mm] : '') + ' ' + y + ' '; });
    t = t.replace(/\b(1[789]\d\d)\/(\d\d)\b/g, function (_, a, b) { return a + '-' + a.slice(0, 2) + b; });
    t = t.replace(/\b(1[789]\d\d|20[0-3]\d)\s*\/\s*(1[789]\d\d|20[0-3]\d)\b/g, '$1-$2');
    return { t: t, notas: notas };
  }

  function tokenizar(t) {
    var re = /\d+|[a-záéíóúñ]+|[-–—]|[(),;:?]|\s+|./gi, toks = [], m;
    while ((m = re.exec(t)) !== null) {
      var s = m[0];
      if (/^\s+$/.test(s)) continue;
      var low = sinAcentos(s.toLowerCase());
      if (/^\d+$/.test(s)) {
        var n = parseInt(s, 10);
        toks.push((s.length === 4 && n >= YMIN && n <= YMAX) ? ['Y', n] : ['N', n]);
      } else if (MESES[low]) toks.push(['M', MESES[low]]);
      else if ('-–—'.indexOf(s) >= 0) toks.push(['D', s]);
      else if (low === 'a' || low === 'al' || low === 'hasta') toks.push(['A', low]);
      else if (s === ',' || s === ';' || low === 'y' || low === 'e') toks.push(['S', s]);
      else if (s === '(') toks.push(['LP', s]);
      else if (s === ')') toks.push(['RP', s]);
      else if (s === ':') toks.push(['C', s]);
      else if (s === '?' || low === 'o') toks.push(['Q', s]);
      else if ('."\'“”«»*/'.indexOf(s) >= 0) continue;
      else toks.push(['W', low]);
    }
    return toks;
  }

  function mesesSpec(toks, i) {
    var meses = {}, j = i, leido = false;
    while (j < toks.length && toks[j][0] === 'M') {
      var ini = toks[j][1], jj = j + 1;
      while (jj < toks.length && toks[jj][0] === 'W' && toks[jj][1] === 'de') jj++;
      if (jj + 1 < toks.length && (toks[jj][0] === 'D' || toks[jj][0] === 'A') && toks[jj + 1][0] === 'M') {
        var fin = toks[jj + 1][1], hasta = fin >= ini ? fin : 12;
        for (var q = ini; q <= hasta; q++) meses[q] = true;
        j = jj + 2;
      } else { meses[ini] = true; j++; }
      leido = true;
      if (j < toks.length && toks[j][0] === 'S' && j + 1 < toks.length && toks[j + 1][0] === 'M') j++;
    }
    return { meses: leido ? meses : null, j: j };
  }

  function claves(o) { return Object.keys(o || {}).map(Number).sort(function (a, b) { return a - b; }); }

  function fusionar(segs) {
    if (!segs.length) return [];
    var s = segs.slice().sort(function (a, b) { return (a[0] * 12 + a[1]) - (b[0] * 12 + b[1]) || (a[2] * 12 + a[3]) - (b[2] * 12 + b[3]); });
    var out = [s[0].slice()];
    for (var k = 1; k < s.length; k++) {
      var last = out[out.length - 1], finLast = last[2] * 12 + last[3];
      if (s[k][0] * 12 + s[k][1] <= finLast + 1) {
        if (s[k][2] * 12 + s[k][3] > finLast) { last[2] = s[k][2]; last[3] = s[k][3]; }
      } else out.push(s[k].slice());
    }
    return out;
  }

  /** Devuelve {segmentos:[[a1,m1,a2,m2]], abierto, confianza, notas} */
  function parse(texto) {
    var res = { segmentos: [], abierto: false, confianza: 'alta', notas: [] };
    var original = String(texto == null ? '' : texto).trim();
    if (!original) { res.confianza = 'sin_dato'; return res; }
    var L = limpiar(original), toks = tokenizar(L.t);
    res.notas = L.notas;
    if (toks.some(function (x) { return x[0] === 'Q'; })) res.confianza = 'baja';
    if (!toks.some(function (x) { return x[0] === 'Y'; })) { res.confianza = 'no_interpretable'; return res; }

    var atomos = [], i = 0, pendientes = null;
    while (i < toks.length) {
      var k = toks[i][0], v = toks[i][1];
      if (k === 'M') {
        var sp = mesesSpec(toks, i), nxt = sp.j;
        while (nxt < toks.length && toks[nxt][0] === 'W' && toks[nxt][1] === 'de') nxt++;
        var sigueAnio = nxt < toks.length && toks[nxt][0] === 'Y';
        if (!sigueAnio && atomos.length && atomos[atomos.length - 1].libres) {
          var a0 = atomos[atomos.length - 1];
          a0.meses = a0.meses || {};
          Object.keys(sp.meses).forEach(function (q) { a0.meses[q] = true; });
          a0.fin = sp.j;
        } else pendientes = sp.meses;
        i = sp.j; continue;
      }
      if (k === 'Y') {
        if (atomos.length) atomos[atomos.length - 1].libres = false;
        var a = { y: v, meses: null, pos: i, fin: i + 1, libres: true };
        if (pendientes) { a.meses = pendientes; pendientes = null; }
        atomos.push(a); i++; continue;
      }
      if (k === 'N' && i + 1 < toks.length && toks[i + 1][0] === 'M') { i++; continue; }
      i++;
    }

    var segs = [], usados = {};
    for (var idx = 0; idx < atomos.length; idx++) {
      if (usados[idx]) continue;
      var A = atomos[idx], B = atomos[idx + 1], conector = false;
      if (B) {
        var entre = toks.slice(A.fin, B.pos), posCon = null;
        for (var q = 0; q < entre.length; q++) {
          if (entre[q][0] === 'D' || entre[q][0] === 'A') {
            if (entre[q][0] === 'D' && q > 0 && q < entre.length - 1 && entre[q - 1][0] === 'N' && entre[q + 1][0] === 'N') continue;
            posCon = q; break;
          }
        }
        if (posCon !== null) {
          var ok = true;
          for (q = 0; q < entre.length; q++) {
            if (entre[q][0] === 'S' && !(q > posCon && q > 0 && q < entre.length - 1 && entre[q - 1][0] === 'N' && entre[q + 1][0] === 'N')) ok = false;
            if (entre[q][0] === 'M' && q < posCon) ok = false;
          }
          conector = ok;
        }
      }
      var mA = claves(A.meses), m1 = mA.length ? mA[0] : 1;
      if (conector) {
        var mB = claves(B.meses), m2 = mB.length ? mB[mB.length - 1] : 12;
        if (B.y * 12 + m2 >= A.y * 12 + m1) segs.push([A.y, m1, B.y, m2]);
        else { segs.push([A.y, m1, A.y, mA.length ? mA[mA.length - 1] : 12]); res.confianza = 'baja'; }
        usados[idx + 1] = true;
      } else if (mA.length) {
        var ini = mA[0], prev = mA[0];
        for (var z = 1; z < mA.length; z++) {
          if (mA[z] === prev + 1) { prev = mA[z]; continue; }
          segs.push([A.y, ini, A.y, prev]); ini = prev = mA[z];
        }
        segs.push([A.y, ini, A.y, prev]);
      } else segs.push([A.y, 1, A.y, 12]);
    }
    var ult = atomos[atomos.length - 1];
    var cola = toks.slice(ult.fin).map(function (x) { return x[0]; }).filter(function (x) { return x !== 'RP' && x !== 'W'; });
    if (cola[0] === 'D' && cola.indexOf('Y') < 0) res.abierto = true;
    res.segmentos = fusionar(segs);
    return res;
  }

  function fmt(seg) {
    var y1 = seg[0], m1 = seg[1], y2 = seg[2], m2 = seg[3];
    if (y2 === '' || y2 == null) return (m1 !== 1 ? MES_NOMBRE[m1] + ' ' : '') + y1 + ' en adelante';
    if (m1 === 1 && m2 === 12) return y1 === y2 ? String(y1) : y1 + '-' + y2;
    if (y1 === y2) return m1 === m2 ? MES_NOMBRE[m1] + ' ' + y1 : MES_NOMBRE[m1] + '-' + MES_NOMBRE[m2] + ' ' + y1;
    return MES_NOMBRE[m1] + ' ' + y1 + ' - ' + MES_NOMBRE[m2] + ' ' + y2;
  }

  return { parse: parse, fmt: fmt, fusionar: fusionar, MES_NOMBRE: MES_NOMBRE, sinAcentos: sinAcentos };
})();
if (typeof module !== 'undefined') module.exports = Parser;
