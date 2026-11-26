/*
  app.js · painel com um mapa só, agregação por zoom, filtros, busca e ficha
  Escrito com auxílio de IA (Claude). Não faz parte do ebook do curso: usa a biblioteca MapLibre GL JS
  (https://maplibre.org/maplibre-gl-js/docs/), que desenha mapas no navegador sem precisar de chave.

  Ideia geral:
  1. Lê os arquivos da pasta dados/ (gerados em Python, caderno 04). sitios.json tem um registro por sítio,
     SEM coordenadas: só o município da ficha do IPHAN, período, altitude, ano etc.
  2. A cada filtro, conta os sítios que passam, por município, e soma em regiões imediatas e intermediárias.
  3. Pinta cada polígono. Qual nível aparece depende do zoom.
  4. Busca (município, região ou sítio), ficha ao clicar, comparação de dois lugares e botão "Voltar para Minas".
*/

// Zoom em que o mapa troca de escala
const ZOOM_IMEDIATA = 6.6;
const ZOOM_MUNICIPIO = 8.0;
const LIMITES_MG = [[-51.05, -22.93], [-39.85, -14.23]];
// Código IPHAN no formato da ficha: MG3159001BAST00019 -> MG-3159001-BA-ST-00019 (sem link: o SICG mostra a coordenada)
const codigo = (c) => String(c).replace(/^([A-Z]{2})(\d{7})([A-Z]{2})([A-Z]{2})(\d+)$/, '$1-$2-$3-$4-$5');

const NIVEIS = {
  intermediaria: { nome: 'Região intermediária' },
  imediata: { nome: 'Região imediata' },
  municipio: { nome: 'Município' },
};

// Cortes da legenda para contagens (mudam com a escala, porque regiões somam mais sítios)
const CORTES_N = { intermediaria: [1, 50, 120, 250, 500], imediata: [1, 10, 30, 80, 200], municipio: [1, 3, 10, 25, 60] };
const CORTES_CASOS = [1, 2, 4, 8, 15];
const CORTES_PCT = [0, 20, 40, 60, 80];

const METRICAS = {
  n: { titulo: 'Número de sítios', tipo: 'contagem' },
  pct_reg: { titulo: '% com registro formal', tipo: 'pct' },
  pct_lote: { titulo: '% vindos do lote de 2019', tipo: 'pct' },
  pct_ficha: { titulo: '% com ficha completa', tipo: 'pct' },
  casos: { titulo: 'Casos a verificar', tipo: 'casos' },
};

// Grupos de período (campo "periodo" do IPHAN)
const PERIODOS = {
  'Pré-colonial': 'pre', 'Histórico': 'hist', 'Pré-colonial e Histórico': 'ambos', 'Sem classificação': 'sem',
};
const grupoPeriodo = (p) => PERIODOS[p] || 'outro';

// Faixas de altitude (as mesmas do gráfico da H2)
const FAIXAS_ALT = [
  { id: 'a1', nome: '< 500 m', min: -Infinity, max: 500 },
  { id: 'a2', nome: '500–800 m', min: 500, max: 800 },
  { id: 'a3', nome: '800–1.100 m', min: 800, max: 1100 },
  { id: 'a4', nome: '> 1.100 m', min: 1100, max: Infinity },
];
const faixaAlt = (m) => (m === null ? null : FAIXAS_ALT.find((f) => m > f.min && m <= f.max) || FAIXAS_ALT[0]);

const PADRAO = { metrica: 'pct_reg', lote: 'todos', altitude: 'todos', ficha: 'todos', periodo: 'todos', ano: 'todos' };
const estado = { ...PADRAO, destaque: true };
let mapa, resultados, sitios = [], geo = {}, rotulos = [], nomes = [], indice = {}, mediaMG = null;
let selecao = [], comparando = false;

const fmt = new Intl.NumberFormat('pt-BR');
const fmt1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fmtOR = (v) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: v < 1 ? 2 : 1 }).format(v);
const css = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vazio = () => ({ n: 0, reg: 0, lote: 0, ficha: 0, casos: 0 });

/* ---------- 1. filtrar e somar ---------- */
function passaFiltro(s) {
  if (estado.lote === 'lote' && !s.lote2019) return false;
  if (estado.lote === 'fora' && s.lote2019) return false;
  if (estado.ficha === 'completa' && !s.completa) return false;
  if (estado.ficha === 'incompleta' && s.completa) return false;
  if (estado.periodo !== 'todos' && s.grupo !== estado.periodo) return false;
  if (estado.ano !== 'todos' && String(s.ano) !== estado.ano) return false;
  if (estado.altitude !== 'todos') {
    if (estado.altitude === 'sem') return s.altitude_m === null;
    if (!s.faixa || s.faixa.id !== estado.altitude) return false;
  }
  return true;
}

function somarSitio(t, s) {
  t.n += 1;
  t.reg += s.registro;
  t.lote += s.lote2019;
  t.ficha += s.completa;
  t.casos += s.completa && !s.registro ? 1 : 0;
  return t;
}

function juntar(a, b) {
  for (const k in b) a[k] += b[k];
  return a;
}

function valor(s, metrica) {
  if (metrica === 'n') return s.n;
  if (metrica === 'casos') return s.casos;
  if (!s.n) return null;
  if (metrica === 'pct_reg') return (s.reg / s.n) * 100;
  if (metrica === 'pct_lote') return (s.lote / s.n) * 100;
  if (metrica === 'pct_ficha') return (s.ficha / s.n) * 100;
}

function cortesAtuais(nivel) {
  const tipo = METRICAS[estado.metrica].tipo;
  if (tipo === 'pct') return CORTES_PCT;
  if (tipo === 'casos') return CORTES_CASOS;
  return CORTES_N[nivel];
}

function cor(v, nivel) {
  const rampa = [1, 2, 3, 4, 5].map((i) => css(`--rampa-${i}`));
  if (v === null || v === undefined) return css('--vazio');
  const tipo = METRICAS[estado.metrica].tipo;
  if (tipo !== 'pct' && v === 0) return css('--vazio');
  const c = cortesAtuais(nivel);
  let k = 0;
  for (let i = 0; i < c.length; i++) if (v >= c[i]) k = i;
  if (tipo === 'pct' && v === 100) k = 4;
  return rampa[k];
}

/* ---------- 2. recalcular e pintar ---------- */
function recalcular() {
  const porMun = {}, porImed = {}, porInter = {};
  for (const s of sitios) if (passaFiltro(s)) somarSitio(porMun[s.municipio] || (porMun[s.municipio] = vazio()), s);
  for (const f of geo.municipio.features) {
    const p = f.properties, s = porMun[p.code] || vazio();
    juntar(porImed[p.rgi] || (porImed[p.rgi] = vazio()), s);
    juntar(porInter[p.rgint] || (porInter[p.rgint] = vazio()), s);
  }
  const tabelas = { municipio: porMun, imediata: porImed, intermediaria: porInter };
  for (const nivel of Object.keys(NIVEIS)) {
    for (const f of geo[nivel].features) {
      const s = tabelas[nivel][f.properties.code] || vazio();
      const v = valor(s, estado.metrica);
      Object.assign(f.properties, s, {
        v,
        cor: cor(v, nivel),
        // porcentagem calculada com menos de 5 sítios fica mais transparente (pouca informação)
        op: METRICAS[estado.metrica].tipo === 'pct' && s.n > 0 && s.n < 5 ? 0.45 : 0.88,
      });
    }
    const src = mapa.getSource(nivel);
    if (src) src.setData(geo[nivel]);
  }
  const total = Object.values(porMun).reduce((a, s) => juntar(a, s), vazio());
  if (!mediaMG) mediaMG = total; // média de Minas sem filtro (primeira conta)
  document.getElementById('n-casos').textContent = fmt.format(total.casos);
  document.getElementById('contagem').textContent =
    `${fmt.format(total.n)} sítios no filtro · ${fmt1.format(total.n ? (total.reg / total.n) * 100 : 0)}% com registro`;
  desenharCasos();
  desenharLegenda();
  desenharFicha();
}

// Casos a verificar: um círculo no ponto central de cada região ou município (nunca no local do sítio),
// com tamanho proporcional ao número de casos. Segue a escala do zoom e os filtros.
function desenharCasos() {
  const src = mapa.getSource('casos');
  if (!src) return;
  const nivel = nivelDoZoom(mapa.getZoom());
  const pontos = estado.destaque ? geo[nivel].features.filter((f) => f.properties.casos > 0).map((f) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [f.properties.lon, f.properties.lat] },
    properties: { casos: f.properties.casos, nome: f.properties.nome },
  })) : [];
  src.setData({ type: 'FeatureCollection', features: pontos });
}

function nivelDoZoom(z) {
  if (z < ZOOM_IMEDIATA) return 'intermediaria';
  if (z < ZOOM_MUNICIPIO) return 'imediata';
  return 'municipio';
}

function desenharLegenda() {
  const nivel = nivelDoZoom(mapa.getZoom());
  const c = cortesAtuais(nivel);
  const tipo = METRICAS[estado.metrica].tipo;
  const cores = [1, 2, 3, 4, 5].map((i) => css(`--rampa-${i}`));
  const rot = tipo === 'pct' ? [...c.map((x) => x + '%'), '100%'] : c.map((x) => fmt.format(x) + (x === c[c.length - 1] ? '+' : ''));
  document.getElementById('legenda').innerHTML = `
    <div class="faixas">${cores.map((k) => `<span style="background:${k}"></span>`).join('')}</div>
    <div class="rotulos">${rot.slice(0, tipo === 'pct' ? 6 : 5).map((r) => `<span>${r}</span>`).join('')}</div>
    <div class="extra"><span><i class="amostra" style="background:${css('--vazio')}"></i>sem sítios no filtro</span>
    ${tipo === 'pct' ? '<span>claro e transparente: menos de 5 sítios</span>' : ''}</div>
    ${estado.destaque ? `<div class="extra-casos"><i class="bola" style="background:${css('--lote')}"></i>casos a verificar (ficha completa, sem registro), no centro da área</div>` : ''}`;
  document.getElementById('nivel').textContent = NIVEIS[nivel].nome;
  rotulos.forEach((m) => (m.getElement().style.display = nivel === 'intermediaria' ? '' : 'none'));
}

/* ---------- 3. montar o mapa ---------- */
function estilo() {
  return {
    version: 8,
    sources: {},
    layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': css('--mapa-fundo') } }],
  };
}

function adicionarCamadas() {
  mapa.addSource('estados', { type: 'geojson', data: geo.estados });
  mapa.addLayer({ id: 'estados', type: 'fill', source: 'estados', filter: ['!=', ['get', 'uf'], '31'],
    paint: { 'fill-color': css('--mapa-vizinho'), 'fill-outline-color': css('--mapa-vizinho') } });

  const faixas = { intermediaria: [0, ZOOM_IMEDIATA], imediata: [ZOOM_IMEDIATA, ZOOM_MUNICIPIO], municipio: [ZOOM_MUNICIPIO, 24] };
  for (const nivel of Object.keys(NIVEIS)) {
    mapa.addSource(nivel, { type: 'geojson', data: geo[nivel], promoteId: 'code' });
    const [min, max] = faixas[nivel];
    mapa.addLayer({ id: `${nivel}-fill`, type: 'fill', source: nivel, minzoom: min, maxzoom: max,
      paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': ['get', 'op'] } });
    mapa.addLayer({ id: `${nivel}-linha`, type: 'line', source: nivel, minzoom: min, maxzoom: max,
      paint: { 'line-color': css('--mapa-borda'), 'line-width': nivel === 'municipio' ? 0.5 : 1 } });
    // lugar escolhido (ou município do sítio buscado): contorno claro largo por baixo + contorno escuro por cima
    mapa.addLayer({ id: `${nivel}-halo`, type: 'line', source: nivel, minzoom: min, maxzoom: max,
      paint: { 'line-color': css('--cartao'), 'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 7, 0] } });
    mapa.addLayer({ id: `${nivel}-destaque`, type: 'line', source: nivel, minzoom: min, maxzoom: max,
      paint: {
        'line-color': css('--tinta'),
        'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.5, ['boolean', ['feature-state', 'hover'], false], 2, 0],
      } });
    mapa.on('mousemove', `${nivel}-fill`, (e) => mostrarDica(e, nivel));
    mapa.on('mouseleave', `${nivel}-fill`, esconderDica);
    mapa.on('click', `${nivel}-fill`, (e) => {
      if (mapa.queryRenderedFeatures(e.point, { layers: ['marca'] }).length) return; // clique no círculo preto
      escolherLugar(nivel, e.features[0].properties.code, false);
    });
  }
  mapa.addLayer({ id: 'mg-contorno', type: 'line', source: 'estados', filter: ['==', ['get', 'uf'], '31'],
    paint: { 'line-color': css('--tinta'), 'line-width': 1.2 } });

  mapa.addSource('casos', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  mapa.addLayer({ id: 'casos', type: 'circle', source: 'casos',
    paint: {
      'circle-radius': ['+', 3, ['*', 3.2, ['sqrt', ['get', 'casos']]]],
      'circle-color': css('--lote'), 'circle-opacity': 0.9,
      'circle-stroke-color': css('--cartao'), 'circle-stroke-width': 1.5,
    } });

  // círculo preto no lugar buscado/escolhido: no ponto central do município ou região, NUNCA no local do sítio
  mapa.addSource('marca', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  mapa.addLayer({ id: 'marca', type: 'circle', source: 'marca',
    paint: { 'circle-radius': 17, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#1d1512', 'circle-stroke-width': 4 } });
  // contorno claro por fora do círculo preto, para aparecer também sobre cores escuras
  mapa.addLayer({ id: 'marca-halo', type: 'circle', source: 'marca',
    paint: { 'circle-radius': 19.5, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#fbf7f0', 'circle-stroke-width': 1.5 } }, 'marca');
  mapa.on('click', 'marca', (e) => { e.preventDefault(); document.getElementById('ficha').scrollTop = 0; desenharFicha(); });
  mapa.on('mouseenter', 'marca', () => (mapa.getCanvas().style.cursor = 'pointer'));
  mapa.on('mouseleave', 'marca', () => (mapa.getCanvas().style.cursor = ''));

  // nomes das 13 regiões intermediárias (só na escala mais aberta)
  rotulos = geo.intermediaria.features.map((f) => {
    const el = document.createElement('div');
    el.className = 'rotulo-regiao';
    el.textContent = f.properties.nome;
    return new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 12] }).setLngLat([f.properties.lon, f.properties.lat]).addTo(mapa);
  });
}

// nomes das cidades (escala de município) e das regiões imediatas: só os que estão na tela
const MAX_NOMES = 140;
function desenharNomes() {
  nomes.forEach((m) => m.remove());
  nomes = [];
  const z = mapa.getZoom();
  const nivel = z >= ZOOM_MUNICIPIO ? 'municipio' : z >= ZOOM_IMEDIATA ? 'imediata' : null;
  if (!nivel) return;
  const b = mapa.getBounds();
  const escolhidos = new Set(selecao.filter((l) => l.nivel === nivel).map((l) => l.code));
  // primeiro o lugar escolhido, depois os que têm mais sítios; um nome que cobriria outro já posto fica de fora
  const ordem = geo[nivel].features.filter((f) => b.contains([f.properties.lon, f.properties.lat]))
    .sort((a, c) => (escolhidos.has(c.properties.code) - escolhidos.has(a.properties.code)) || ((c.properties.n || 0) - (a.properties.n || 0)));
  const caixas = [], lista = [];
  for (const f of ordem) {
    const pt = mapa.project([f.properties.lon, f.properties.lat]);
    const w = f.properties.nome.length * 6.2 + 6;
    const cx = { x0: pt.x - w / 2, x1: pt.x + w / 2, y0: pt.y + 6, y1: pt.y + 22 };
    if (caixas.some((o) => cx.x0 < o.x1 && cx.x1 > o.x0 && cx.y0 < o.y1 && cx.y1 > o.y0)) continue;
    caixas.push(cx); lista.push(f);
    if (lista.length >= MAX_NOMES) break;
  }
  nomes = lista.map((f) => {
    const el = document.createElement('div');
    el.className = 'rotulo-cidade' + (escolhidos.has(f.properties.code) ? ' escolhido' : '');
    el.textContent = f.properties.nome;
    return new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 9] }).setLngLat([f.properties.lon, f.properties.lat]).addTo(mapa);
  });
}

let hover = null;
function mostrarDica(e, nivel) {
  const f = e.features[0];
  if (hover) mapa.setFeatureState(hover, { hover: false });
  hover = { source: nivel, id: f.properties.code };
  mapa.setFeatureState(hover, { hover: true });
  mapa.getCanvas().style.cursor = 'pointer';
  const p = f.properties;
  const pct = (a) => (p.n ? fmt1.format((a / p.n) * 100) + '%' : '–');
  const dica = document.getElementById('dica');
  dica.innerHTML = `<div class="tipo">${NIVEIS[nivel].nome}</div><h3>${escapar(p.nome)}</h3>
    <table>
      <tr><td>Sítios no filtro</td><td>${fmt.format(p.n)}</td></tr>
      <tr><td>Com registro formal</td><td>${fmt.format(p.reg)} · ${pct(p.reg)}</td></tr>
      <tr><td>Do lote 10/05/2019</td><td>${fmt.format(p.lote)} · ${pct(p.lote)}</td></tr>
      <tr><td>Ficha completa</td><td>${fmt.format(p.ficha)} · ${pct(p.ficha)}</td></tr>
      <tr><td>Casos a verificar</td><td>${fmt.format(p.casos)}</td></tr>
    </table><p class="clique">Clique para abrir a ficha</p>`;
  dica.hidden = false;
  const palco = document.querySelector('.palco').getBoundingClientRect();
  const x = Math.min(e.point.x + 14, palco.width - dica.offsetWidth - 8);
  const y = Math.min(e.point.y + 14, palco.height - dica.offsetHeight - 8);
  dica.style.left = Math.max(8, x) + 'px';
  dica.style.top = Math.max(8, y) + 'px';
}
function esconderDica() {
  if (hover) mapa.setFeatureState(hover, { hover: false });
  hover = null;
  mapa.getCanvas().style.cursor = '';
  document.getElementById('dica').hidden = true;
}

/* ---------- 4. ficha do lugar, comparação e ficha do sítio ---------- */
function caixa(geometria) {
  // retângulo que envolve o polígono, para o mapa ir até ele
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const varrer = (c) => {
    if (typeof c[0] === 'number') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
    else c.forEach(varrer);
  };
  varrer(geometria.coordinates);
  return [[x0, y0], [x1, y1]];
}

function margem() {
  return window.innerWidth <= 820 ? { top: 20, bottom: 90, left: 20, right: 20 } : { top: 40, bottom: 40, left: 470, right: 290 };
}

function marcar(on) {
  for (const l of selecao) mapa.setFeatureState({ source: l.nivel, id: l.code }, { sel: on });
}

// lugar = município ou região. irAte: o mapa vai até ele (busca) ou fica onde está (clique)
function escolherLugar(nivel, code, irAte, sitio) {
  const f = indice[nivel][code];
  if (!f) return;
  marcar(false);
  const novo = { tipo: sitio ? 'sitio' : 'lugar', nivel, code, sitio };
  if (comparando && selecao.length) selecao = [selecao[0], novo];
  else selecao = [novo];
  comparando = false;
  marcar(true);
  if (irAte) {
    const zoomMin = nivel === 'municipio' ? ZOOM_MUNICIPIO + 0.2 : nivel === 'imediata' ? ZOOM_IMEDIATA + 0.2 : 0;
    mapa.fitBounds(caixa(f.geometry), { padding: margem(), maxZoom: 10, duration: 900 });
    mapa.once('moveend', () => { if (mapa.getZoom() < zoomMin) mapa.easeTo({ zoom: zoomMin, duration: 400 }); });
  }
  desenharFicha();
}

function resumoLugar(l) {
  // conta os sítios do lugar com os filtros atuais
  const t = vazio();
  const lista = [];
  for (const s of sitios) {
    const m = indice.municipio[s.municipio].properties;
    const dentro = l.nivel === 'municipio' ? s.municipio === l.code : l.nivel === 'imediata' ? m.rgi === l.code : m.rgint === l.code;
    if (dentro && passaFiltro(s)) { somarSitio(t, s); lista.push(s); }
  }
  return { t, lista };
}

function barraComMedia(rotulo, v, media, corBarra) {
  const w = v === null ? 0 : v;
  return `<div class="linha-f"><span>${rotulo}</span>
    <span class="barra-f"><i style="width:${w}%;background:${corBarra}"></i>${media === null ? '' : `<b style="left:${media}%"></b>`}</span>
    <span class="val">${v === null ? '–' : fmt1.format(v) + '%'}</span></div>`;
}

function blocoLugar(l, comMedia) {
  const f = indice[l.nivel][l.code], p = f.properties;
  const { t, lista } = resumoLugar(l);
  const pct = (a) => (t.n ? (a / t.n) * 100 : null);
  const m = mediaMG, mp = (a) => (comMedia && m.n ? (a / m.n) * 100 : null);
  const onde = l.nivel === 'municipio'
    ? `região imediata de ${escapar(indice.imediata[p.rgi].properties.nome)}`
    : l.nivel === 'imediata' ? `região intermediária de ${escapar(indice.intermediaria[p.rgint].properties.nome)}` : 'Minas Gerais';
  const itens = lista.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((s) =>
    `<li>${escapar(s.nome)} <small class="cod">${escapar(codigo(s.codigo_iphan))}</small>${s.registro ? '' : ' <small>· sem registro</small>'}</li>`).join('');
  return `<div class="tipo">${NIVEIS[l.nivel].nome}</div>
    <h3>${escapar(p.nome)}</h3>
    <p class="sub">${fmt.format(t.n)} sítios no filtro · ${onde}</p>
    ${barraComMedia('Com registro', pct(t.reg), mp(m.reg), css('--acento'))}
    ${barraComMedia('Do lote 2019', pct(t.lote), mp(m.lote), css('--lote'))}
    ${barraComMedia('Ficha completa', pct(t.ficha), mp(m.ficha), css('--acento'))}
    <div class="linha-f"><span>Casos a verificar</span><span></span><span class="val">${fmt.format(t.casos)}</span></div>
    ${l.nivel === 'municipio' && t.n ? `<details class="lista-sitios"><summary>Ver os ${fmt.format(t.n)} sítios e seus códigos IPHAN</summary><ul>${itens}</ul></details>` : ''}`;
}

function blocoSitio(s) {
  const mun = indice.municipio[s.municipio].properties;
  const data = s.data.split('-').reverse().join('/');
  return `<div class="tipo">Sítio arqueológico · ficha do IPHAN</div>
    <h3>${escapar(s.nome)}</h3>
    <p class="sub">${escapar(mun.nome)} · região imediata de ${escapar(indice.imediata[mun.rgi].properties.nome)}</p>
    <table class="tab-sitio">
      <tr><td>Registro formal</td><td class="${s.registro ? 'sim' : 'nao'}">${s.registro ? 'Sim' : 'Não'}</td></tr>
      <tr><td>Período</td><td>${escapar(s.periodo)}</td></tr>
      <tr><td>Polígono (área)</td><td>${s.poligono ? 'Sim' : 'Não'}</td></tr>
      <tr><td>Altitude</td><td>${s.faixa ? s.faixa.nome : 'sem dado'}</td></tr>
      <tr><td>Cadastro</td><td>${data}${s.lote2019 ? ' · lote de 2019' : ''}</td></tr>
      <tr><td>Código IPHAN</td><td class="cod">${escapar(codigo(s.codigo_iphan))}</td></tr>
    </table>
    <p class="nota-cod">No mapa, o círculo preto e o contorno marcam o município do sítio, não o local exato.</p>
    ${s.completa && !s.registro ? '<p class="alerta">Caso a verificar: ficha completa e sem registro.</p>' : ''}
    ${s.sintese ? `<p class="sint">“${escapar(s.sintese)}” <small>(síntese do IPHAN)</small></p>` : ''}
    <p class="nota-cod">Para mais informações, consulte o código IPHAN no SICG.</p>`;
}

function desenharMarca() {
  const fs = selecao.map((l) => {
    const p = indice[l.nivel][l.code].properties;
    return { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } };
  });
  if (mapa && mapa.getSource('marca')) mapa.getSource('marca').setData({ type: 'FeatureCollection', features: fs });
}

function desenharFicha() {
  const el = document.getElementById('ficha');
  document.getElementById('clique').hidden = selecao.length > 0;
  desenharMarca();
  if (!selecao.length) { el.hidden = true; desenharNomes(); return; }
  el.hidden = false;
  const dois = selecao.length === 2;
  const corpo = selecao.map((l) => `<section class="col">${l.tipo === 'sitio' ? blocoSitio(l.sitio) : blocoLugar(l, !dois)}</section>`).join('');
  const podeComparar = !dois && selecao[0].tipo !== 'sitio';
  el.classList.toggle('dupla', dois);
  el.innerHTML = `<button type="button" class="fechar" id="bt-fechar" aria-label="Fechar ficha">×</button>
    <div class="cols">${corpo}</div>
    ${!dois && selecao[0].tipo !== 'sitio' ? '<p class="leg-media"><b></b>traço = média de Minas Gerais (todos os sítios)</p>' : ''}
    <p class="leg-media"><i class="bola-preta"></i>círculo preto no mapa = ${dois ? 'os dois lugares' : 'o lugar desta ficha'} (no centro do município ou da região)</p>
    <div class="acoes">
      ${podeComparar ? `<button type="button" class="chip" id="bt-comparar" aria-pressed="${comparando}">${comparando ? 'Agora clique ou busque o 2º lugar' : 'Comparar com outro lugar'}</button>` : ''}
      ${dois ? '<button type="button" class="chip" id="bt-sem-comparar">Fechar comparação</button>' : ''}
    </div>`;
  document.getElementById('bt-fechar').onclick = () => { marcar(false); selecao = []; comparando = false; desenharFicha(); };
  const c = document.getElementById('bt-comparar');
  if (c) c.onclick = () => { comparando = !comparando; desenharFicha(); };
  const sc = document.getElementById('bt-sem-comparar');
  if (sc) sc.onclick = () => { marcar(false); selecao = [selecao[0]]; marcar(true); desenharFicha(); };
  desenharNomes();
}

/* ---------- 5. busca ---------- */
let opcoesBusca = [];
function prepararBusca() {
  const entrada = document.getElementById('busca'), lista = document.getElementById('busca-lista');
  const itens = [];
  for (const nivel of ['municipio', 'imediata', 'intermediaria'])
    for (const f of geo[nivel].features) itens.push({ tipo: nivel, code: f.properties.code, nome: f.properties.nome, chave: semAcento(f.properties.nome) });
  for (const s of sitios) itens.push({ tipo: 'sitio', sitio: s, nome: s.nome, chave: semAcento(s.nome) });
  const nSitios = {};
  for (const s of sitios) nSitios[s.municipio] = (nSitios[s.municipio] || 0) + 1;

  const mostrar = () => {
    const q = semAcento(entrada.value.trim());
    if (q.length < 2) { lista.hidden = true; return; }
    const comeca = itens.filter((i) => i.chave.startsWith(q));
    const contem = itens.filter((i) => !i.chave.startsWith(q) && i.chave.includes(q));
    opcoesBusca = [...comeca, ...contem].slice(0, 10);
    lista.innerHTML = opcoesBusca.length ? opcoesBusca.map((i, k) => {
      let det;
      if (i.tipo === 'sitio') det = `sítio · ${escapar(indice.municipio[i.sitio.municipio].properties.nome)}`;
      else if (i.tipo === 'municipio') det = `município · ${fmt.format(nSitios[i.code] || 0)} sítios`;
      else det = NIVEIS[i.tipo].nome.toLowerCase();
      return `<li role="option" data-k="${k}"><b>${escapar(i.nome)}</b> <small>${det}</small></li>`;
    }).join('') : '<li class="nada">Nada encontrado</li>';
    lista.hidden = false;
  };
  const escolher = (i) => {
    lista.hidden = true;
    entrada.value = i.nome;
    if (i.tipo === 'sitio') escolherLugar('municipio', i.sitio.municipio, true, i.sitio);
    else escolherLugar(i.tipo, i.code, true);
  };
  entrada.addEventListener('input', mostrar);
  entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter' && opcoesBusca[0]) escolher(opcoesBusca[0]); if (e.key === 'Escape') lista.hidden = true; });
  lista.addEventListener('mousedown', (e) => { const li = e.target.closest('[data-k]'); if (li) escolher(opcoesBusca[+li.dataset.k]); });
  entrada.addEventListener('blur', () => setTimeout(() => (lista.hidden = true), 150));
}

/* ---------- 6. gráficos das leituras (SVG simples) ---------- */
// nomes compridos ficam abreviados no gráfico (Conceição do Mato Dentro -> C. do Mato Dentro)
const curto = (nome) => (nome.length > 18 ? nome.replace(/^(\S)\S*/, '$1.') : nome);
function barras(linhas, { max = 100, sufixo = '%', rotuloL = 140 } = {}) {
  const L = 165, alt = 22, W = rotuloL + L + 50;
  const h = linhas.length * alt + 6;
  const corpo = linhas.map((r, i) => {
    const y = i * alt + 4;
    const w = Math.max(1, (r.v / max) * L);
    return `<text x="${rotuloL - 8}" y="${y + 13}" text-anchor="end">${r.rotulo}</text>
      <rect x="${rotuloL}" y="${y + 2}" width="${w}" height="${alt - 8}" fill="${r.cor || css('--acento')}"></rect>
      <text class="valor" x="${rotuloL + w + 6}" y="${y + 13}">${fmt1.format(r.v)}${sufixo}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${h}" role="img">${corpo}
    <line class="eixo" x1="${rotuloL}" x2="${rotuloL}" y1="0" y2="${h}"></line></svg>`;
}

const GRAFICOS = {
  h3: () => barras([
    { rotulo: `Lote 2019 (${fmt.format(resultados.h3.n_lote)})`, v: resultados.h3.pct_lote, cor: css('--lote') },
    { rotulo: `Demais (${fmt.format(resultados.h3.n_fora)})`, v: resultados.h3.pct_fora },
  ]) + `<div class="legenda-g">% com registro formal · razão de chances ${fmtOR(resultados.h3.or)}</div>`,

  h1: () => resultados.h1.map((r) => {
    // um gráfico por variável: cada barra é a % COM REGISTRO dentro do grupo (não a % de sítios com a variável)
    const v = r.var.toLowerCase(), nao = resultados.h3.n_lote - r.n_sim;
    return `<p class="titulo-g">Com registro formal, conforme o ${v}</p>` + barras([
      { rotulo: `com ${v} (${fmt.format(r.n_sim)})`, v: r.sim },
      { rotulo: `sem ${v} (${fmt.format(nao)})`, v: r.nao, cor: css('--lote') },
    ]);
  }).join('') + `<div class="legenda-g">Cada barra: % dos sítios daquele grupo que têm registro formal. Só sítios do lote de 2019 (${fmt.format(resultados.h3.n_lote)}); entre parênteses, quantos sítios há no grupo.</div>`,

  h2faixas: () => barras(resultados.h2.faixas.map((r) => ({ rotulo: `${r.faixa} (${fmt.format(r.n)})`, v: r.pct })))
    + `<div class="legenda-g">% com registro, sítios fora do lote</div>`,

  h2mun: () => {
    // pontos numa escala logarítmica: 1 = sem diferença
    const ms = resultados.h2.municipios, rotuloL = 150, L = 160, alt = 20, W = rotuloL + L + 40;
    const lo = Math.log10(0.03), hi = Math.log10(30);
    const x = (v) => rotuloL + ((Math.log10(v) - lo) / (hi - lo)) * L;
    const h = ms.length * alt + 26;
    const pts = ms.map((r, i) => {
      const y = i * alt + 12;
      const c = r.or >= 1 ? css('--acento') : css('--lote');
      return `<text x="${rotuloL - 8}" y="${y + 4}" text-anchor="end">${curto(r.municipio)}</text>
        <line class="eixo" x1="${x(1)}" x2="${x(r.or)}" y1="${y}" y2="${y}" stroke="${c}" style="stroke:${c};stroke-width:2"></line>
        <circle cx="${x(r.or)}" cy="${y}" r="4.5" fill="${c}"></circle>
        <text class="valor" x="${x(r.or) + (r.or >= 1 ? 8 : -8)}" y="${y + 4}" text-anchor="${r.or >= 1 ? 'start' : 'end'}">${fmtOR(r.or)}</text>`;
    }).join('');
    const ticks = [0.1, 1, 10].map((t) => `<text x="${x(t)}" y="${h - 2}" text-anchor="middle">${fmt1.format(t)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${h}" role="img">
      <line class="ref" x1="${x(1)}" x2="${x(1)}" y1="0" y2="${h - 14}"></line>${pts}${ticks}</svg>
      <div class="legenda-g">razão de chances alto x baixo (escala log). À direita de 1: altos mais registrados.</div>`;
  },

  top: () => {
    const ms = resultados.top_municipios.filter((r) => r.n >= 40);
    return barras(ms.map((r) => ({ rotulo: `${curto(r.municipio)} (${r.n})`, v: r.pct })), { rotuloL: 185 })
      + `<div class="legenda-g">% com registro · municípios com 40 ou mais sítios</div>`;
  },

  anos: () => {
    // linha do tempo: barras = sítios cadastrados no ano; número em cima = % com registro hoje
    const por = {};
    for (const s of sitios) { const a = por[s.ano] || (por[s.ano] = { n: 0, reg: 0, lote: 0 }); a.n++; a.reg += s.registro; a.lote += s.lote2019; }
    const anos = Object.keys(por).sort();
    const max = Math.max(...anos.map((a) => por[a].n));
    const bw = 30, gap = 8, H = 130, W = anos.length * (bw + gap) + 10;
    const barrasSvg = anos.map((a, i) => {
      const x = 5 + i * (bw + gap), h = Math.max(1, (por[a].n / max) * H), y = 20 + H - h;
      const pct = Math.round((por[a].reg / por[a].n) * 100);
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="${por[a].lote ? css('--lote') : css('--acento')}"></rect>
        <text class="valor" x="${x + bw / 2}" y="${y - 5}" text-anchor="middle">${pct}%</text>
        <text x="${x + bw / 2}" y="${H + 34}" text-anchor="middle">${a}</text>
        <text x="${x + bw / 2}" y="${H + 48}" text-anchor="middle">${fmt.format(por[a].n)}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H + 54}" role="img">${barrasSvg}
      <line class="eixo" x1="0" x2="${W}" y1="${H + 20}" y2="${H + 20}"></line></svg>
      <div class="legenda-g">sítios cadastrados por ano; em cima, % com registro hoje. Ocre: ano do lote de 2019.</div>`;
  },
};

/* ---------- 7. leituras (abas) e controles ---------- */
const NOMES_FILTRO = {
  lote: { lote: 'só lote 2019', fora: 'fora do lote' },
  ficha: { completa: 'ficha completa', incompleta: 'ficha incompleta' },
  periodo: { pre: 'pré-colonial', hist: 'histórico', ambos: 'pré-colonial e histórico', sem: 'período sem classificação', outro: 'outros períodos' },
  altitude: { ...Object.fromEntries(FAIXAS_ALT.map((f) => [f.id, 'altitude ' + f.nome])), sem: 'sem altitude' },
};

function abrirLeitura(nome) {
  document.querySelectorAll('.abas [data-leitura]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.leitura === nome)));
  document.querySelectorAll('.leitura').forEach((el) => (el.hidden = el.id !== `leitura-${nome}`));
  const d = document.getElementById(`leitura-${nome}`).dataset;
  for (const k of ['lote', 'altitude', 'ficha', 'periodo', 'ano']) estado[k] = d[k] || 'todos';
  estado.metrica = d.metrica || estado.metrica;
  atualizar();
}

function atualizar() {
  document.querySelectorAll('.opcoes').forEach((grupo) => {
    grupo.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(estado[grupo.dataset.chave] === b.dataset.valor)));
  });
  document.getElementById('sel-ano').value = estado.ano;
  const filtros = ['lote', 'periodo', 'altitude', 'ficha'].map((k) => NOMES_FILTRO[k][estado[k]]).filter(Boolean);
  if (estado.ano !== 'todos') filtros.push('cadastrados em ' + estado.ano);
  document.getElementById('metrica-atual').textContent =
    METRICAS[estado.metrica].titulo + (filtros.length ? ' · ' + filtros.join(', ') : ' · todos os sítios');
  recalcular();
}

function voltarParaMinas() {
  marcar(false);
  selecao = []; comparando = false;
  document.getElementById('busca').value = '';
  mapa.fitBounds(LIMITES_MG, { padding: margem(), duration: 900 });
  abrirLeitura('geral');
}

function prepararTela() {
  // números do topo e dos textos vêm de resultados.json
  const r = resultados;
  const kpi = {
    total: fmt.format(r.total), registro: fmt.format(r.registro), lote2019: fmt.format(r.lote2019),
    municipios_com_sitios: fmt.format(r.municipios_com_sitios), casos_verificar: fmt.format(r.casos_verificar),
    pct_registro: Math.round((r.registro / r.total) * 100) + '%', mediana: fmt.format(r.altitude.mediana),
    or_mg: new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(r.h2.or_mg),
  };
  document.querySelectorAll('[data-kpi]').forEach((el) => { if (kpi[el.dataset.kpi]) el.textContent = kpi[el.dataset.kpi]; });

  // contagem ao lado de cada opção de período e de altitude
  const conta = (fn) => sitios.filter(fn).length;
  document.querySelectorAll('[data-chave="periodo"] button').forEach((b) => {
    if (b.dataset.valor !== 'todos') b.insertAdjacentHTML('beforeend', ` <small>${fmt.format(conta((s) => s.grupo === b.dataset.valor))}</small>`);
  });
  document.querySelectorAll('[data-chave="altitude"] button').forEach((b) => {
    const v = b.dataset.valor;
    if (v !== 'todos') b.insertAdjacentHTML('beforeend', ` <small>${fmt.format(conta((s) => (v === 'sem' ? s.altitude_m === null : s.faixa && s.faixa.id === v)))}</small>`);
  });
  // anos existentes nos dados
  const anos = [...new Set(sitios.map((s) => s.ano))].sort();
  document.getElementById('sel-ano').innerHTML = '<option value="todos">Todos os anos</option>' +
    anos.map((a) => `<option value="${a}">${a} (${fmt.format(conta((s) => s.ano === a))} sítios)</option>`).join('');
  document.getElementById('sel-ano').addEventListener('change', (e) => { estado.ano = e.target.value; atualizar(); });

  // gráficos de cada leitura (data-grafico pode ter mais de um nome)
  document.querySelectorAll('.leitura[data-grafico]').forEach((el) => {
    const alvo = el.querySelector('[data-grafico-alvo]');
    if (!alvo) return;
    alvo.innerHTML = el.dataset.grafico.split(/\s+/).filter((g) => GRAFICOS[g]).map((g) => `<div>${GRAFICOS[g]()}</div>`).join('');
  });

  document.querySelectorAll('.abas [data-leitura]').forEach((b) => b.addEventListener('click', () => abrirLeitura(b.dataset.leitura)));
  document.querySelectorAll('.opcoes').forEach((grupo) => {
    grupo.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      estado[grupo.dataset.chave] = b.dataset.valor;
      atualizar();
    });
  });
  document.getElementById('bt-casos').addEventListener('click', (e) => {
    estado.destaque = !estado.destaque;
    e.currentTarget.setAttribute('aria-pressed', String(estado.destaque));
    desenharCasos();
    desenharLegenda();
  });
  document.getElementById('bt-voltar').addEventListener('click', voltarParaMinas);
  // esconder/mostrar a coluna de filtros: o mapa ocupa a tela toda e a busca continua no canto
  document.getElementById('bt-filtros').addEventListener('click', (e) => {
    const aberta = document.querySelector('.app').classList.toggle('sem-lateral') === false;
    e.currentTarget.setAttribute('aria-expanded', String(aberta));
    e.currentTarget.textContent = aberta ? 'Esconder filtros' : 'Mostrar filtros';
    mapa.resize();
    desenharNomes();
  });
  prepararBusca();

  abrirLeitura('geral');
}

/* ---------- 8. capa: busca de sítios por nome, cidade e período ---------- */
let mapaPronto = false, aoFicarPronto = [];
const quandoPronto = (fn) => (mapaPronto ? fn() : aoFicarPronto.push(fn));
const NOME_PERIODO = { pre: 'Pré-colonial', hist: 'Histórico', ambos: 'Pré-colonial e Histórico', sem: 'Sem classificação', outro: 'Outros' };

function prepararCapa() {
  const nome = document.getElementById('capa-nome'), cidade = document.getElementById('capa-cidade');
  const periodo = document.getElementById('capa-periodo'), lista = document.getElementById('capa-lista');
  const conta = document.getElementById('capa-conta');
  // cidades com pelo menos um sítio, para a lista de sugestões
  const comSitio = [...new Set(sitios.map((s) => s.municipio))].map((c) => indice.municipio[c].properties)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  document.getElementById('lista-cidades').innerHTML = comSitio.map((p) => `<option value="${escapar(p.nome)}">`).join('');
  // contagem ao lado de cada período
  for (const o of periodo.options) if (o.value !== 'todos') o.textContent += ` (${fmt.format(sitios.filter((s) => s.grupo === o.value).length)})`;

  const acharCidade = () => {
    const q = semAcento(cidade.value.trim());
    if (!q) return null;
    const exata = comSitio.find((p) => semAcento(p.nome) === q);
    if (exata) return exata;
    const parecidas = comSitio.filter((p) => semAcento(p.nome).startsWith(q));
    return parecidas.length === 1 ? parecidas[0] : null;
  };
  let achados = [];
  const procurar = () => {
    const qn = semAcento(nome.value.trim()), qc = semAcento(cidade.value.trim()), per = periodo.value;
    if (!qn && !qc && per === 'todos') { achados = []; lista.innerHTML = ''; conta.textContent = ''; return; }
    const c = acharCidade();
    achados = sitios.filter((s) => (!qn || semAcento(s.nome).includes(qn))
      && (!qc || (c ? s.municipio === c.code : semAcento(indice.municipio[s.municipio].properties.nome).startsWith(qc)))
      && (per === 'todos' || s.grupo === per));
    const MAX = 60;
    conta.textContent = achados.length
      ? `${fmt.format(achados.length)} ${achados.length === 1 ? 'sítio encontrado' : 'sítios encontrados'}` + (achados.length > MAX ? ` · mostrando os ${MAX} primeiros. Clique num sítio para ver a ficha.` : '. Clique num sítio para ver a ficha.')
      : 'Nenhum sítio encontrado com essa combinação.';
    lista.innerHTML = achados.slice(0, MAX).map((s, k) => `<li><button type="button" data-k="${k}">
      <b>${escapar(s.nome)}</b>
      <small>${escapar(indice.municipio[s.municipio].properties.nome)} · ${escapar(s.periodo)} · <span class="${s.registro ? 'reg' : 'sem-reg'}">${s.registro ? 'com registro' : 'sem registro'}</span></small>
    </button></li>`).join('');
  };
  const irAoMapa = (acao) => {
    document.getElementById('painel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    quandoPronto(() => setTimeout(acao, 350));
  };
  const abrirSitio = (s) => irAoMapa(() => {
    estado.periodo = periodo.value; atualizar();
    document.getElementById('busca').value = s.nome;
    escolherLugar('municipio', s.municipio, true, s);
  });
  [nome, cidade].forEach((el) => el.addEventListener('input', procurar));
  periodo.addEventListener('change', procurar);
  lista.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) abrirSitio(achados[+b.dataset.k]); });
  document.getElementById('capa-form').addEventListener('submit', (e) => {
    e.preventDefault();
    procurar();
    if (achados.length === 1) return abrirSitio(achados[0]);
    const c = acharCidade();
    irAoMapa(() => {
      estado.periodo = periodo.value; atualizar();
      if (c) { document.getElementById('busca').value = c.nome; escolherLugar('municipio', c.code, true); }
    });
  });
}

/* ---------- início ---------- */
async function iniciar() {
  const ler = (nome) => fetch(`dados/${nome}`).then((r) => r.json());
  let tabela;
  [tabela, resultados, geo.intermediaria, geo.imediata, geo.municipio, geo.estados] = await Promise.all([
    ler('sitios.json'), ler('resultados.json'), ler('intermediarias.geojson'),
    ler('imediatas.geojson'), ler('municipios.geojson'), ler('estados.geojson'),
  ]);
  // transforma cada linha de sitios.json num objeto com nomes
  sitios = tabela.sitios.map((linha) => {
    const s = Object.fromEntries(tabela.campos.map((c, i) => [c, linha[i]]));
    s.grupo = grupoPeriodo(s.periodo);
    s.periodo_ok = s.periodo !== 'Sem classificação' && s.periodo !== 'Sítio';
    s.completa = s.periodo_ok && s.poligono ? 1 : 0;
    s.faixa = faixaAlt(s.altitude_m);
    return s;
  });
  for (const nivel of Object.keys(NIVEIS)) indice[nivel] = Object.fromEntries(geo[nivel].features.map((f) => [f.properties.code, f]));
  prepararCapa();

  mapa = new maplibregl.Map({
    container: 'mapa', style: estilo(), bounds: LIMITES_MG,
    fitBoundsOptions: { padding: window.innerWidth <= 820 ? { top: 16, bottom: 90, left: 16, right: 16 } : { top: 30, bottom: 30, left: 30, right: 280 } },
    minZoom: 4.5, maxZoom: 11, attributionControl: false,
  });
  mapa.addControl(new maplibregl.AttributionControl({
    compact: true,
    customAttribution: 'Sítios: IPHAN/SICG (vgeorge/iphan-sicg-br) · Limites: IBGE',
  }), 'bottom-left');
  mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

  mapa.on('load', () => {
    adicionarCamadas();
    prepararTela();
    mapaPronto = true;
    aoFicarPronto.forEach((fn) => fn());
  });
  mapa.on('zoomend', () => { desenharLegenda(); desenharCasos(); });
  mapa.on('moveend', desenharNomes);

  // se o tema do sistema mudar (claro/escuro), refaz as cores
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => location.reload());
}

iniciar();
