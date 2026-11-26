// Tour virtual 360 da Alcaida. Um shader WebGL2 desenha o panorama equiretangular com uma projeção que vai do
// "modo mundo" (estereográfica, o planetinha) até a perspectiva normal. Na troca de cena as duas fotos ficam na tela
// ao mesmo tempo: a de saída gira e avança até o ponto clicado, a de chegada nasce aproximada e se abre, e as duas se
// fundem — nunca passa por uma tela preta.
import { CENAS, ORDEM, PRIMEIRA } from './cenas.js';

const tela = document.querySelector('canvas');
const gl = tela.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false });
const EDITAR = new URLSearchParams(location.search).has('editar');
const REDUZIDO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RAD = Math.PI / 180;

if (!gl) {
  document.body.classList.add('sem-webgl');
  throw new Error('sem WebGL2');
}

// ---- shader ----------------------------------------------------------------------------------------------------
const VS = `#version 300 es
in vec2 p; out vec2 v; void main() { v = p; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 cor;
uniform sampler2D uA, uB, uLogo;
uniform mat3 uRA, uRB;        // rotação da câmera em cada cena
uniform float uKA, uKB;       // zoom (tangente da metade do campo de visão vertical)
uniform float uD;             // 0 = perspectiva, 1 = estereográfica (modo mundo)
uniform float uMix, uAspecto, uLogoR;
const float PI = 3.14159265;

vec3 raio(vec2 s, float k, float d) {
  vec3 u = normalize(vec3(s.x * k * uAspecto, s.y * k, 1.0));
  // a projeção sai de um ponto a uma distância d atrás do centro da esfera: 0 é a perspectiva, 1 é o planetinha
  float t = d * u.z + sqrt(max(d * d * u.z * u.z - d * d + 1.0, 0.0));
  return normalize(vec3(0.0, 0.0, -d) + t * u);
}
vec4 amostra(sampler2D tex, vec3 dir) {
  float lon = atan(dir.x, dir.z), lat = asin(clamp(dir.y, -1.0, 1.0));
  vec2 uv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
  // derivadas sem o salto da emenda (lon passa de PI para -PI)
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
  vec4 c = textureGrad(tex, uv, dx, dy);
  // o selo da marca no chão, onde ficava o tripé
  float ang = acos(clamp(-dir.y, -1.0, 1.0));
  if (ang < uLogoR * 1.08) {
    vec2 lp = dir.xz / max(-dir.y, 1e-3) / tan(uLogoR);
    vec4 l = texture(uLogo, vec2(lp.x, -lp.y) * 0.5 + 0.5);
    float disco = smoothstep(uLogoR * 1.06, uLogoR * 0.98, ang);
    c.rgb = mix(c.rgb, vec3(0.03), disco * 0.92);
    c.rgb = mix(c.rgb, l.rgb, l.a * disco);
  }
  return c;
}
void main() {
  vec3 a = uRA * raio(v, uKA, uD);
  vec4 c = amostra(uA, a);
  if (uMix > 0.001) c = mix(c, amostra(uB, uRB * raio(v, uKB, uD)), uMix);
  cor = vec4(c.rgb, 1.0);
}`;

function compilar(tipo, src) {
  const s = gl.createShader(tipo);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VS));
gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
const U = {};
for (const n of ['uA', 'uB', 'uLogo', 'uRA', 'uRB', 'uKA', 'uKB', 'uD', 'uMix', 'uAspecto', 'uLogoR']) U[n] = gl.getUniformLocation(prog, n);
gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1); gl.uniform1i(U.uLogo, 2);
gl.uniform1f(U.uLogoR, 15 * RAD);
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const loc = gl.getAttribLocation(prog, 'p');
gl.enableVertexAttribArray(loc);
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

// ---- texturas: prévia leve de todas as cenas logo de cara; a foto inteira só das cenas por perto ----------------
const MAX_TEX = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
const tex = {};      // id -> { t: WebGLTexture, cheia: bool }
const carregando = {};
const recentes = [];  // as últimas cenas com a foto inteira na memória (as outras voltam para a prévia)

function textura(img) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3); // unidade de rascunho: não mexe na logo (2) nem nas cenas em uso (0 e 1)
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
function imagem(src) {
  return new Promise((ok, erro) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = erro; i.src = src; });
}
async function reduzir(img) {
  if (img.width <= MAX_TEX) return img;
  const c = document.createElement('canvas');
  c.width = MAX_TEX; c.height = MAX_TEX / 2;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function previa(id) {
  if (!carregando[id + 'p']) carregando[id + 'p'] = imagem(`img/${id}-p.jpg`).then((i) => { if (!tex[id]) tex[id] = { t: textura(i), cheia: false }; });
  return carregando[id + 'p'];
}
function cheia(id) {
  const i = recentes.indexOf(id);
  if (i >= 0) recentes.splice(i, 1);
  recentes.unshift(id);
  while (recentes.length > 4) {
    const velho = recentes.pop();
    if (velho !== atual && velho !== destino && tex[velho]?.cheia) {
      delete carregando[velho];
      gl.deleteTexture(tex[velho].t);
      delete tex[velho];
      delete carregando[velho + 'p'];
      previa(velho); // volta para a prévia leve
    }
  }
  if (!carregando[id]) {
    carregando[id] = imagem(`img/${id}.jpg`).then(reduzir).then((im) => {
      const antiga = tex[id];
      tex[id] = { t: textura(im), cheia: true };
      if (antiga) gl.deleteTexture(antiga.t);
      pedir();
    }).catch(() => { delete carregando[id]; });
  }
  return carregando[id];
}

// o selo do chão: a logo redonda num quadrado transparente
const logoTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE2);
gl.bindTexture(gl.TEXTURE_2D, logoTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
imagem('../logo.png').then((i) => {
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, logoTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  pedir();
});

// ---- câmera ----------------------------------------------------------------------------------------------------
function rotacao(yaw, pitch) {
  const cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD), cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD);
  // Ry(yaw) * Rx(pitch), em colunas (o GLSL lê assim)
  // colunas: direita, cima, frente (pitch positivo olha para cima)
  return new Float32Array([cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp]);
}
const kDe = (fov) => Math.tan((fov * RAD) / 2);
const FOV_PADRAO = () => (innerWidth < innerHeight ? 92 : 72);
const cam = { yaw: 0, pitch: 0, fov: 72, d: 0 };
const camB = { yaw: 0, pitch: 0, fov: 72 };
let mistura = 0;
let atual = null, destino = null;

// ---- desenho ---------------------------------------------------------------------------------------------------
let pedido = false;
function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } }
function redimensionar() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
  gl.viewport(0, 0, w, h);
}
function desenhar() {
  if (!tex[atual]) return;
  redimensionar();
  gl.uniform1f(U.uAspecto, tela.width / tela.height);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[atual].t);
  gl.uniformMatrix3fv(U.uRA, false, rotacao(cam.yaw, cam.pitch));
  gl.uniform1f(U.uKA, kDe(Math.min(cam.fov, 179)));
  gl.uniform1f(U.uD, cam.d);
  const m = destino && tex[destino] ? mistura : 0;
  gl.uniform1f(U.uMix, m);
  if (m > 0) {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[destino].t);
    gl.uniformMatrix3fv(U.uRB, false, rotacao(camB.yaw, camB.pitch));
    gl.uniform1f(U.uKB, kDe(camB.fov));
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---- pontos de passagem (hotspots) --------------------------------------------------------------------------------
const camadaPontos = document.querySelector('.pontos');
let pontos = [];
function montarPontos() {
  camadaPontos.innerHTML = '';
  pontos = CENAS[atual].links.map((l) => {
    const b = document.createElement('button');
    b.className = 'ponto';
    b.type = 'button';
    b.innerHTML = `<span class="ponto__anel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="ponto__rotulo">${l.rotulo}</span>`;
    b.setAttribute('aria-label', `Ir para: ${l.rotulo}`);
    b.addEventListener('click', (e) => { e.stopPropagation(); ir(l.alvo, l); });
    camadaPontos.append(b);
    return { el: b, l };
  });
}
function posicionarPontos() {
  const mostrar = !destino && cam.d < 0.02;
  camadaPontos.classList.toggle('is-oculta', !mostrar);
  if (!mostrar) return;
  const k = kDe(cam.fov), asp = innerWidth / innerHeight;
  const cy = Math.cos(cam.yaw * RAD), sy = Math.sin(cam.yaw * RAD), cp = Math.cos(cam.pitch * RAD), sp = Math.sin(cam.pitch * RAD);
  for (const { el, l } of pontos) {
    const ly = l.yaw * RAD, lp = l.pitch * RAD;
    const w = [Math.cos(lp) * Math.sin(ly), Math.sin(lp), Math.cos(lp) * Math.cos(ly)];
    // mundo -> câmera: transposta de Ry*Rx
    const x1 = cy * w[0] - sy * w[2], z1 = sy * w[0] + cy * w[2];
    const y2 = cp * w[1] - sp * z1, z2 = sp * w[1] + cp * z1;
    if (z2 <= 0.05) { el.style.visibility = 'hidden'; continue; }
    const sx = x1 / z2 / (k * asp), syy = y2 / z2 / k;
    el.style.visibility = Math.abs(sx) > 1.2 || Math.abs(syy) > 1.2 ? 'hidden' : 'visible';
    el.style.transform = `translate(${((sx + 1) / 2) * innerWidth}px, ${((1 - syy) / 2) * innerHeight}px)`;
  }
}

// ---- animação ----------------------------------------------------------------------------------------------------
const suave = (t) => t * t * (3 - 2 * t);
const saida = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const ang = (a, b) => ((((b - a) % 360) + 540) % 360) - 180; // menor caminho de a até b
let anim = null; // { t0, dur, passo(t), fim() }
function animar(dur, passo, fim) {
  anim = { t0: performance.now(), dur, passo, fim };
  pedir();
}

// giro automático quando ninguém mexe (como nos tours profissionais)
let girando = !REDUZIDO, parado = performance.now();
let vel = { yaw: 0, pitch: 0 };
let ultimo = performance.now();

function quadro(agora) {
  pedido = false;
  const dt = Math.min(0.05, (agora - ultimo) / 1000);
  ultimo = agora;
  let continuar = false;
  if (anim) {
    const t = Math.min(1, (agora - anim.t0) / anim.dur);
    anim.passo(t);
    if (t >= 1) { const f = anim.fim; anim = null; f && f(); }
    continuar = true;
  } else {
    // inércia do arraste
    if (!arrasto && (Math.abs(vel.yaw) > 0.01 || Math.abs(vel.pitch) > 0.01)) {
      cam.yaw += vel.yaw * dt * 60; cam.pitch = Math.max(-88, Math.min(88, cam.pitch + vel.pitch * dt * 60));
      vel.yaw *= Math.pow(0.9, dt * 60); vel.pitch *= Math.pow(0.9, dt * 60);
      continuar = true;
    } else if (girando && !arrasto && agora - parado > 2500) {
      cam.yaw += dt * 4; // 4 graus por segundo
      cam.pitch += (-2 - cam.pitch) * Math.min(1, dt * 0.6);
      continuar = true;
    }
  }
  desenhar();
  posicionarPontos();
  if (continuar) pedir();
}

// ---- troca de cena ------------------------------------------------------------------------------------------------
const titulo = document.querySelector('.cena__nome');
function marcarBarra() {
  document.querySelectorAll('.miniatura').forEach((m) => m.setAttribute('aria-current', m.dataset.id === (destino || atual) ? 'true' : 'false'));
}
async function ir(id, link) {
  if (id === atual || destino) return;
  destino = id;
  marcarBarra();
  titulo.textContent = CENAS[id].nome;
  await previa(id);
  cheia(id);
  // vizinhas da próxima cena já vão chegando em segundo plano
  CENAS[id].links.forEach((l) => previa(l.alvo));
  const [oy, op] = link?.olhar || CENAS[id].inicio;
  const y0 = cam.yaw, p0 = cam.pitch, f0 = cam.fov;
  const alvoYaw = link ? y0 + ang(y0, link.yaw) : y0;
  const alvoPitch = link ? Math.max(-30, link.pitch) : p0;
  const fovFim = FOV_PADRAO();
  vel = { yaw: 0, pitch: 0 };
  // sem link (barra de cenas), só funde parado, com um leve avanço
  const giro = link ? Math.min(0.42, Math.abs(ang(y0, link.yaw)) / 300 + 0.12) : 0;
  const dur = REDUZIDO ? 700 : link ? 1900 : 1300;
  animar(dur, (t) => {
    const g = giro ? suave(Math.min(1, t / giro)) : 1;
    const resto = giro ? Math.max(0, (t - giro * 0.6) / (1 - giro * 0.6)) : t;
    // a cena que sai: vira para o ponto e avança (o campo de visão fecha)
    cam.yaw = lerp(y0, alvoYaw, g);
    cam.pitch = lerp(p0, alvoPitch, g);
    cam.fov = lerp(f0, f0 * 0.5, suave(resto));
    // a cena que chega: nasce aproximada e se abre até o campo normal
    camB.yaw = oy; camB.pitch = op;
    camB.fov = lerp(fovFim * 0.62, fovFim, saida(resto));
    mistura = suave(Math.min(1, Math.max(0, (resto - 0.18) / 0.62)));
  }, () => {
    atual = id; destino = null; mistura = 0;
    cam.yaw = camB.yaw; cam.pitch = camB.pitch; cam.fov = camB.fov;
    parado = performance.now();
    history.replaceState(null, '', `#${id}`);
    montarPontos();
    marcarBarra();
  });
}

// abertura em modo mundo: do planetinha visto de cima até a perspectiva de quem está na calçada
function modoMundo() {
  if (destino) return;
  const [iy, ip] = CENAS[atual].inicio;
  const fovFim = FOV_PADRAO();
  if (REDUZIDO) { Object.assign(cam, { yaw: iy, pitch: ip, fov: fovFim, d: 0 }); pedir(); return; }
  Object.assign(cam, { yaw: iy - 160, pitch: -90, fov: 150, d: 1 });
  parado = performance.now() + 4000;
  animar(4200, (t) => {
    const a = suave(t);
    const b = suave(Math.min(1, Math.max(0, (t - 0.25) / 0.75)));
    cam.yaw = lerp(iy - 160, iy, saida(t));
    cam.pitch = lerp(-90, ip, b);
    cam.fov = lerp(150, fovFim, b);
    cam.d = 1 - a;
  }, () => { cam.d = 0; parado = performance.now(); });
}

// ---- interação ---------------------------------------------------------------------------------------------------
let arrasto = null;
const toques = new Map();
tela.addEventListener('pointerdown', (e) => {
  if (anim && cam.d > 0) return; // deixa a abertura terminar
  tela.setPointerCapture(e.pointerId);
  toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
  arrasto = { x: e.clientX, y: e.clientY, t: performance.now(), moveu: false };
  vel = { yaw: 0, pitch: 0 };
  parado = performance.now();
});
tela.addEventListener('pointermove', (e) => {
  if (!toques.has(e.pointerId)) {
    if (EDITAR) mostrarMira(e);
    return;
  }
  const antes = toques.get(e.pointerId);
  toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (toques.size === 2) { // pinça
    const [a, b] = [...toques.values()];
    const outro = [...toques.entries()].find(([k]) => k !== e.pointerId)[1];
    const d0 = Math.hypot(antes.x - outro.x, antes.y - outro.y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
    if (d0 > 0 && !destino) cam.fov = Math.max(30, Math.min(110, cam.fov * (d0 / d1)));
    pedir();
    return;
  }
  if (!arrasto || destino) return;
  const graus = cam.fov / innerHeight;
  const dx = (e.clientX - arrasto.x) * graus, dy = (e.clientY - arrasto.y) * graus;
  if (Math.abs(e.clientX - arrasto.x) + Math.abs(e.clientY - arrasto.y) > 3) arrasto.moveu = true;
  cam.yaw -= dx; cam.pitch = Math.max(-88, Math.min(88, cam.pitch + dy));
  vel = { yaw: -dx, pitch: dy };
  arrasto.x = e.clientX; arrasto.y = e.clientY;
  parado = performance.now();
  pedir();
});
function soltar(e) {
  toques.delete(e.pointerId);
  if (EDITAR && arrasto && !arrasto.moveu) marcarMira(e);
  if (toques.size === 0) arrasto = null;
  parado = performance.now();
  pedir();
}
tela.addEventListener('pointerup', soltar);
tela.addEventListener('pointercancel', soltar);
tela.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (destino || cam.d > 0) return;
  cam.fov = Math.max(30, Math.min(110, cam.fov * Math.exp(e.deltaY * 0.0012)));
  parado = performance.now();
  pedir();
}, { passive: false });
addEventListener('keydown', (e) => {
  if (destino) return;
  const passo = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
  if (passo && e.target === document.body) {
    e.preventDefault();
    vel = { yaw: passo[0] * 0.25, pitch: passo[1] * 0.25 };
    parado = performance.now();
    pedir();
  }
  if (e.key === '+' || e.key === '=') { cam.fov = Math.max(30, cam.fov - 6); pedir(); }
  if (e.key === '-') { cam.fov = Math.min(110, cam.fov + 6); pedir(); }
});
addEventListener('resize', pedir);

// ---- modo de edição: mostra o yaw e o pitch de onde o mouse está, para posicionar os pontos ----------------------
const mira = document.querySelector('.mira');
function direcao(e) {
  const k = kDe(cam.fov), asp = innerWidth / innerHeight;
  const sx = (e.clientX / innerWidth) * 2 - 1, syy = 1 - (e.clientY / innerHeight) * 2;
  const u = [sx * k * asp, syy * k, 1];
  const r = rotacao(cam.yaw, cam.pitch);
  const w = [r[0] * u[0] + r[3] * u[1] + r[6] * u[2], r[1] * u[0] + r[4] * u[1] + r[7] * u[2], r[2] * u[0] + r[5] * u[1] + r[8] * u[2]];
  const n = Math.hypot(...w);
  return [Math.atan2(w[0], w[2]) / RAD, Math.asin(w[1] / n) / RAD].map((x) => Math.round(x));
}
function mostrarMira(e) { const [y, p] = direcao(e); mira.textContent = `${CENAS[atual].nome}: yaw ${y}, pitch ${p}`; }
function marcarMira(e) {
  const [y, p] = direcao(e);
  const t = `{ alvo: '?', yaw: ${y}, pitch: ${p}, rotulo: '?' }  // cena ${atual}`;
  mira.textContent = `copiado: ${t}`;
  navigator.clipboard?.writeText(t).catch(() => {});
}
if (EDITAR) mira.hidden = false;

// ---- interface: barra de cenas e botões ---------------------------------------------------------------------------
const barra = document.querySelector('.cenas');
for (const id of ORDEM) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'miniatura';
  b.dataset.id = id;
  b.innerHTML = `<span class="miniatura__img" style="background-image:url(img/${id}-p.jpg)"></span><span class="miniatura__nome">${CENAS[id].nome}</span>`;
  b.addEventListener('click', () => ir(id));
  barra.append(b);
}
document.querySelector('[data-acao="girar"]').addEventListener('click', (e) => {
  girando = !girando;
  e.currentTarget.setAttribute('aria-pressed', girando);
  parado = 0;
  pedir();
});
document.querySelector('[data-acao="girar"]').setAttribute('aria-pressed', girando);
document.querySelector('[data-acao="mundo"]').addEventListener('click', () => { if (atual !== PRIMEIRA) return ir(PRIMEIRA).then(() => {}); modoMundo(); });
const telaCheia = document.querySelector('[data-acao="tela-cheia"]');
if (!document.documentElement.requestFullscreen) telaCheia.hidden = true;
telaCheia.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
});

// ---- início ------------------------------------------------------------------------------------------------------
(async function comecar() {
  const pedida = location.hash.slice(1);
  atual = CENAS[pedida] ? pedida : PRIMEIRA;
  titulo.textContent = CENAS[atual].nome;
  await previa(atual);
  document.body.classList.add('pronto');
  montarPontos();
  marcarBarra();
  cheia(atual);
  if (atual === PRIMEIRA) modoMundo();
  else { const [y, p] = CENAS[atual].inicio; Object.assign(cam, { yaw: y, pitch: p, fov: FOV_PADRAO(), d: 0 }); }
  pedir();
  // as prévias das outras cenas chegam aos poucos, para a troca nunca esperar
  for (const id of ORDEM) await previa(id).catch(() => {});
  CENAS[atual].links.forEach((l) => cheia(l.alvo));
})();
