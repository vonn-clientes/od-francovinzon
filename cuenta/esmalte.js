// La muela de Mi Consultorio: una escultura en WebGL sin librerías, el alambre que marca cuánto falta para volver
// y el cepillado guiado de 2 minutos. En reposo no hay ningún bucle: dibuja un cuadro y se queda quieta.
(() => {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, raiz = document.documentElement;
  const horaDe = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const cieloDe = (h) => (h < 5 || h >= 20 ? 'noche' : h < 10 ? 'amanecer' : h < 17 ? 'dia' : 'atardecer');
  const saludo = (h = horaDe()) => (h < 5 || h >= 20 ? 'Buenas noches' : h < 13 ? 'Buen día' : 'Buenas tardes');
  const esNoche = (h = horaDe()) => h < 5 || h >= 17; // qué cepillado toca
  const ico = (n) => window.Icono(n);
  // ---------- La muela ----------
  const LUZ = {
    amanecer: { S: [1, .86, .62], C: [.70, .85, .97], H: [1, .93, .80], D: [-.75, .45, .55], O: [.46, .60, .78] },
    dia: { S: [1, .97, .90], C: [.62, .82, .97], H: [.93, .97, 1], D: [-.35, .9, .5], O: [.44, .62, .82] },
    atardecer: { S: [1, .80, .50], C: [.55, .71, .89], H: [1, .88, .70], D: [.8, .35, .5], O: [.38, .51, .72] },
    noche: { S: [.80, .91, 1], C: [.10, .22, .38], H: [.33, .55, .78], D: [-.6, .7, .5], O: [.13, .27, .46] },
  };
  // P: brillo (0 opaca, 1 lustrada). M: manchas para los chicos, que se van a medida que se cepillan.
  const FS = `precision highp float;uniform vec2 R;uniform vec2 G;uniform float P;uniform float M;uniform float K;uniform vec3 S,C,H,D,O,T;
float mn(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float mx(float a,float b,float k){return -mn(-a,-b,k);}
mat2 r(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float map(vec3 p){
 p.y-=.24;float w=mix(.86,1.04,smoothstep(-.7,.35,p.y));vec3 b=vec3(p.x/w,p.y+.10,p.z/w);
 vec3 e=abs(b)-vec3(.54,.36,.40);float d=length(max(e,0.))+min(max(e.x,max(e.y,e.z)),0.)-.38;
 vec3 c=vec3(abs(p.x)-.49,p.y-.46,abs(p.z)-.36);d=mn(d,length(c*vec3(1.,.88,1.))-.39,.24);
 float g=length(vec2(p.x,p.y-.98))-.16;d=mx(d,-g,.42);
 float s=length(vec2(p.z,p.y-.95))-.10;d=mx(d,-s,.32);
 float f=length(vec2(p.x,abs(p.z)-1.04))-.13+.08*p.y;d=mx(d,-f,.28);
 return d*.84;}
vec3 nor(vec3 p){vec2 e=vec2(.0025,-.0025);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
vec3 env(vec3 d){vec3 c=mix(H,C,smoothstep(-.25,.8,d.y));c+=S*.6*smoothstep(.82,.95,dot(d,normalize(D)));c+=vec3(1.)*.4*smoothstep(.12,.02,abs(d.x-.45))*smoothstep(-.1,.5,d.y);return c;}
void main(){vec2 u=(gl_FragCoord.xy*2.-R)/R.y;vec3 ro=vec3(0.,1.15,4.6),rd=normalize(vec3(u*.335,-1.));
 rd.yz=r(.245)*rd.yz;mat2 a=r(G.x),b=r(G.y);
 ro.yz=b*ro.yz;rd.yz=b*rd.yz;ro.xz=a*ro.xz;rd.xz=a*rd.xz;
 vec3 L=normalize(D);L.yz=b*L.yz;L.xz=a*L.xz;
 float t=2.9,d=1.,m=9.;for(int i=0;i<44;i++){d=map(ro+rd*t);m=min(m,d/t);if(d<.0015||t>6.8)break;t+=d;}
 float al=1.-smoothstep(.0,.0045,m);if(al<.003){gl_FragColor=vec4(0.);return;}
 vec3 p=ro+rd*t,n=nor(p),q=reflect(rd,n);float f=pow(1.-max(dot(n,-rd),0.),3.);
 float ao=clamp(map(p+n*.22)/.19,0.,1.);ao=mix(.55,1.,ao);
 float fino=clamp(.5+map(p-L*.42)*1.7,0.,1.);
 float w=clamp(dot(n,L)*.5+.5,0.,1.);
 vec3 base=mix(O,vec3(.975,.955,.935),smoothstep(.10,.95,w));base+=S*fino*.07;
 base=mix(base,base*(.55+.62*C),smoothstep(.45,1.05,p.y)*.55);
 float k=.5+.5*sin(p.x*5.3+1.)*sin(p.y*4.7+.6)*sin(p.z*5.9+2.);k+=.16*sin(p.x*13.)*sin(p.y*11.)*sin(p.z*12.);
 float man=M*smoothstep(P*.46+.50,P*.46+.55,k);base=mix(base,mix(vec3(.62,.78,.36),vec3(.90,.72,.30),smoothstep(-.4,.4,p.x))*(.45+.6*w),man*.85);
 vec3 qq=q;qq.xz=mat2(a[0][0],a[1][0],a[0][1],a[1][1])*qq.xz;
 float z=.5+.5*sin(6.283*dot(n,-rd)*1.15+p.x*2.2);vec3 nacar=mix(vec3(.90,.97,1.05),vec3(1.05,.97,.94),z);
 vec3 arco=.5+.5*cos(6.283*(dot(n,-rd)*.9+p.y*.35+vec3(0.,.33,.67)));vec3 piel=mix(T,T*(.55+.9*arco),step(1.5,K));base*=mix(vec3(1.),piel,min(K,1.)*P*(1.-man));
 vec3 col=base*ao*mix(.90,1.,P);col*=mix(vec3(1.),nacar,P);col*=mix(vec3(1.),vec3(1.0,.945,.87),smoothstep(.05,-.75,p.y)*.8);
 col=mix(col,env(qq),(.05+.55*f)*mix(.3,1.,P)*(1.-man*.7));
 float h=pow(max(dot(n,normalize(L-rd)),0.),mix(14.,190.,P));col+=S*h*mix(.08,.85,P);
 col=mix(col,C*1.05,f*.15);gl_FragColor=vec4(min(col,1.)*al,al);}`;
  // Terminaciones de la muela: se ganan con la racha de cepillados (cuenta/cuidarme.js).
  const PIELES = { perla: { k: 0, t: [1, 1, 1] }, menta: { k: .9, t: [.68, 1, .88] }, rosa: { k: .95, t: [1, .74, .80] }, oro: { k: 1, t: [1, .80, .44] }, galaxia: { k: 2, t: [.80, .74, 1.05] }, rubi: { k: 1, t: [1, .42, .46] } }; let piel = PIELES.perla;
  const vestir = (n) => { piel = PIELES[n] || PIELES.perla; cuadro(); };
  let lienzo = null, gl = null, U = {}, giro = .42, cabeceo = 0, brillo = 1, manchas = 0, anim = 0, intento = false;
  const plena = () => Math.min(devicePixelRatio || 1, 2); let densidad = plena();
  // Se arma una sola vez, la primera vez que se muestra. Si el celular no puede, queda el logo del consultorio.
  function preparar() {
    if (intento) return; intento = true; lienzo = document.createElement('canvas');
    try { gl = lienzo.getContext('webgl', { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); } catch { gl = null; }
    if (!gl) return;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl = null; return; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of 'RGPMKTSCHDO') U[n] = gl.getUniformLocation(p, n);
    // El celular puede quitarle la placa gráfica a la app en segundo plano: al volver se arma de nuevo.
    lienzo.addEventListener('webglcontextlost', () => { const donde = lienzo.parentNode; gl = null; intento = false; lienzo.remove(); if (donde) setTimeout(() => { if (donde.isConnected) poner(donde); }, 300); }, { once: true });
  }
  function luz() { const c = cieloDe(horaDe()); raiz.dataset.cielo = c; if (gl) for (const k in LUZ[c]) gl.uniform3fv(U[k], LUZ[c][k]); return c; }
  function cuadro() {
    if (!gl || !lienzo.isConnected) return; const n = Math.round((lienzo.clientWidth || 300) * densidad); if (lienzo.width !== n) { lienzo.width = lienzo.height = n; }
    gl.viewport(0, 0, n, n); gl.uniform2f(U.R, n, n); gl.uniform2f(U.G, giro, cabeceo); gl.uniform1f(U.P, brillo); gl.uniform1f(U.M, manchas); gl.uniform1f(U.K, piel.k); gl.uniform3fv(U.T, piel.t); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function poner(donde) { preparar(); luz(); if (gl) { donde.replaceChildren(lienzo); cuadro(); } else { const x = document.createElement('div'); x.className = 'sin-gl'; donde.replaceChildren(x); } }
  // Mueve y frena sola.
  function llevar(a, b, ms) {
    cancelAnimationFrame(anim); if (quieto || !gl) { giro = a; cabeceo = b; cuadro(); return; }
    const g0 = giro, c0 = cabeceo, t0 = performance.now(), paso = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4; giro = g0 + (a - g0) * e; cabeceo = c0 + (b - c0) * e; cuadro(); if (k < 1 && lienzo.isConnected) anim = requestAnimationFrame(paso); }; anim = requestAnimationFrame(paso);
  }
  // La muela con la piel de ahora, como imagen fija: para compartir. Sin WebGL no hay (se usa el ícono).
  function imagen(n = 900) {
    preparar(); if (!gl) return null; const antes = [lienzo.width, lienzo.height, giro, cabeceo, brillo, manchas]; giro = .42; cabeceo = .05; brillo = 1; manchas = 0; lienzo.width = lienzo.height = n; luz();
    gl.viewport(0, 0, n, n); gl.uniform2f(U.R, n, n); gl.uniform2f(U.G, giro, cabeceo); gl.uniform1f(U.P, brillo); gl.uniform1f(U.M, 0); gl.uniform1f(U.K, piel.k); gl.uniform3fv(U.T, piel.t); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(lienzo, 0, 0); [lienzo.width, lienzo.height, giro, cabeceo, brillo, manchas] = antes; cuadro(); return c;
  }
  let saludada = false;
  function mostrar(donde, gira) { brillo = 1; manchas = 0; if (!lienzo?.isConnected) { giro = .42; cabeceo = 0; } poner(donde); if (gl && (gira || !saludada)) { giro -= gira ? 1.57 : .9; llevar(.42, 0, 1000); saludada = true; } arrastre(donde); }
  // Se puede dar vuelta con el dedo.
  function arrastre(donde) {
    if (donde.dataset.gira) return; donde.dataset.gira = '1';
    donde.addEventListener('pointerdown', (e) => {
      if (!gl) return; const x0 = e.clientX, y0 = e.clientY, g = giro, c = cabeceo; cancelAnimationFrame(anim); donde.setPointerCapture(e.pointerId); let pide = 0;
      donde.onpointermove = (m) => { giro = g + (m.clientX - x0) / 90; cabeceo = Math.max(-.35, Math.min(.5, c + (m.clientY - y0) / 220)); if (!pide) pide = requestAnimationFrame(() => { pide = 0; cuadro(); }); };
      donde.onpointerup = donde.onpointercancel = () => { donde.onpointermove = null; llevar(.42, 0, 1100); };
    });
  }
  // ---------- El alambre: de la última visita a la próxima. El bracket es hoy. ----------
  const AL = (x) => { const t = x / 390; return 30 + 46 * 4 * t * (1 - t) * .82 - 16 * t; };
  function alambre(p, ancho = 390) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'alambre'); s.setAttribute('viewBox', '0 0 390 96'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
    const tira = (a, b) => { const i1 = [], v = []; for (let i = 0; i <= 40; i++) { const x = a + (b - a) * i / 40, g = 1.2 + 2.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, x / 390))); i1.push(`${x.toFixed(1)} ${(AL(x) - g).toFixed(2)}`); v.unshift(`${x.toFixed(1)} ${(AL(x) + g).toFixed(2)}`); } return `M${i1.join('L')}L${v.join('L')}Z`; };
    const x = 20 + 350 * Math.min(1, Math.max(0, p)), borde = []; for (let i = 0; i <= 40; i++) borde.push(`${(i * 9.75).toFixed(1)} ${AL(i * 9.75).toFixed(2)}`);
    const sx = ancho / 390, sy = 74 / 96, ang = Math.atan((AL(x + 1) - AL(x - 1)) / 2 * sy / sx) * 180 / Math.PI; // el dibujo se estira a lo ancho: el bracket se compensa para no deformarse
    // solo números propios: no entra ningún texto
    s.innerHTML = `<path class="al-hoja" d="M${borde.join('L')}L390 97L0 97Z"/><path class="al-resta" d="${tira(x, 390)}"/><path class="al-ido" d="${tira(0, x)}"/><g transform="translate(${x} ${AL(x)}) scale(${1 / sx} ${1 / sy}) rotate(${ang}) scale(.84)"><path class="al-hoy" d="M-12-18h8v36h-8zM4-18h8v36h-8zM-5-3h10v6h-10z"/></g>`; return s;
  }
  // ---------- Cepillado: 4 lados de 30 segundos (por afuera, por adentro y donde se mastica) y la lengua al final ----------
  // Técnica de la ADA (mouthhealthy.org): cepillo a 45° de la encía, movimientos cortos, las tres caras, los de adelante por adentro
  // con el cepillo parado. Los lados se nombran como en el espejo.
  const DIENTES = 120000, LENGUA = 20000, CARA = 10000, TOTAL = DIENTES + LENGUA, VEL = Math.max(1, Number(window.__rapido) || 1);
  const LADOS = [['Arriba,', 'a tu derecha', .85], ['Arriba,', 'a tu izquierda', -.75], ['Abajo,', 'a tu izquierda', -.85], ['Abajo,', 'a tu derecha', .95]];
  const COMO = [['El frente, inclinado hacia la encía.', 'La parte de atrás, hasta la última muela.', 'La superficie de las muelas.'], ['El frente, sin apretar.', 'La parte de atrás. En los de adelante, con el cepillo parado.', 'La superficie de las muelas.'], ['El frente, llegando a la encía.', 'La parte de atrás, hasta la última muela.', 'La superficie de las muelas.'], ['El frente, con movimientos cortos.', 'La parte de atrás. En los de adelante, con el cepillo parado.', 'La superficie de las muelas. Falta poquito.']];
  const CHICO = ['El frente. ¡A sacar las manchas!', 'Ahora, la parte de atrás.', 'Y la superficie de las muelas.'];
  // La voz de Lucía: un archivo por indicación en /cuenta/voz/01.mp3… Si uno no carga, queda la campanita.
  // Orden: 01 bienvenida (la primera vez) · 02 a 13 las doce partes · 14 lengua · 15 final · 16 buenas noches · 17 buen día.
  const VOZ = 1, SALUDO = 5900; const voces = new Map(); let hablando = null;
  let pedida = 0; const traerVoz = (k) => { if (!voces.has(k)) voces.set(k, fetch(`/cuenta/voz/${k}.mp3`).then((r) => { if (!r.ok) throw new Error('voz'); return r.arrayBuffer(); }).then((x) => audio.decodeAudioData(x))); return voces.get(k); };
  async function decirVoz(n, sigue) {
    if (!VOZ || !sonido) return; const k = String(n).padStart(2, '0'); pedida = n;
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); const b = await traerVoz(k); if (n !== pedida) return; callar(); if (!sonido) return; hablando = audio.createBufferSource(); hablando.buffer = b; hablando.connect(audio.destination); if (sigue) hablando.onended = () => decirVoz(sigue); hablando.start(); } catch { voces.delete(k); }
  }
  const callar = () => { pedida = 0; if (hablando) { hablando.onended = null; try { hablando.stop(); } catch { /* ya terminó */ } hablando = null; } };
  const ARC = [[6, 88], [92, 174], [186, 268], [272, 354]];
  const punto = (g) => { const a = g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), n = 2 / 2.45; return [175 + 160 * Math.sign(c) * Math.abs(c) ** n, 165 - 150 * Math.sign(s) * Math.abs(s) ** n]; };
  const curva = ([a, b]) => { const l = []; for (let i = 0; i <= 48; i++) l.push(punto(a + (b - a) * i / 48).map((v) => v.toFixed(1)).join(' ')); return `M${l.join('L')}`; };
  let sonido = true, audio = null;
  function nota(...f) { if (!sonido) return; try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); f.forEach((hz, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .13; o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .015); g.gain.exponentialRampToValueAtTime(.0008, t + .75); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .8); }); } catch { /* sin audio */ } }
  function cepillar({ primera = false, chico = false, nombre = '', alTerminar, alCerrar }) {
    const d = document.createElement('dialog'); d.className = 'crono'; d.setAttribute('aria-label', 'Cepillado guiado');
    d.innerHTML = `<div class="cr-arriba"><button type="button" class="cr-salir"></button><button type="button" class="cr-son"></button></div><div class="cr-arco"><div class="cr-lugar" aria-hidden="true"></div><svg viewBox="0 0 350 330" aria-hidden="true">${ARC.map((a) => `<path class="tramo" d="${curva(a)}"/><path class="lleno" d="${curva(a)}"/>`).join('')}<g class="cr-marca"><path d="M-13-19h9v38h-9zM4-19h9v38H4zM-5-4.500h10v9H-5z"/></g></svg></div><h2 class="cr-lado" tabindex="-1" aria-live="polite"></h2><p class="cr-como"></p><p class="cr-reloj" role="timer" aria-live="off"></p><button type="button" class="btn cr-pausa"></button>`;
    const q = (s) => d.querySelector(s), llenos = [...d.querySelectorAll('.lleno')]; let largos = [];
    let ido = 0, desde = 0, corre = false, lado = -1, latido = 0, ultimo = 0, candado = null, lentos = 0, fin = false, segAnt = -1;
    const ahora = () => Math.min(TOTAL, ido + (corre ? (performance.now() - desde) * VEL : 0));
    const despierta = async (si) => { try { if (si) candado = await navigator.wakeLock?.request('screen'); else { await candado?.release(); candado = null; } } catch { /* sin permiso */ } };
    const dosLineas = (a, b, de) => { const x = document.createElement('div'); x.className = 'cr-entra'; x.style.setProperty('--de', `${de}px`); for (const t of [a, b]) { const s = document.createElement('span'); s.textContent = t; x.append(s); } q('.cr-lado').replaceChildren(x); };
    const decir = (n) => {
      if (n === 12) { dosLineas('Ahora,', 'la lengua', 0); q('.cr-como').textContent = 'Tres pasadas, de atrás hacia adelante.'; decirVoz(14); return; }
      const i = Math.floor(n / 3), c = n % 3; if (!c) dosLineas(LADOS[i][0], LADOS[i][1], i === 0 || i === 3 ? 14 : -14); q('.cr-como').textContent = chico ? CHICO[c] : COMO[i][c]; if (n) decirVoz(n + 2);
    };
    function medir() {
      const t = ahora(), i = Math.min(3, Math.floor(t / 30000)), k = Math.min(1, (t - i * 30000) / 30000), paso = t >= DIENTES ? 12 : Math.floor(t / CARA);
      llenos.forEach((p, n) => { const v = n < i ? 1 : n > i ? 0 : k; p.style.strokeDasharray = `${largos[n] * v} 9999`; p.style.opacity = v ? 1 : 0; });
      const g = ARC[i][0] + (ARC[i][1] - ARC[i][0]) * k, [x, y] = punto(g), [x1, y1] = punto(g + .6), [x0, y0] = punto(g - .6);
      q('.cr-marca').setAttribute('transform', `translate(${x} ${y}) rotate(${Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI})`); q('.cr-marca').style.display = paso === 12 ? 'none' : '';
      const s = Math.ceil((TOTAL - t) / 1000); if (s !== segAnt) { segAnt = s; q('.cr-reloj').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
      if (paso !== lado && t < TOTAL) { if (lado >= 0) { if (paso % 3 === 0) { nota(659, 880); navigator.vibrate?.([30, 60, 30]); } else { nota(784); navigator.vibrate?.(20); } } lado = paso; decir(paso); }
      brillo = .12 + .88 * Math.min(1, t / DIENTES); return t;
    }
    function bucle(t) {
      if (!corre) return; latido = requestAnimationFrame(bucle); if (t - ultimo < 32) return; const dt = t - ultimo; ultimo = t;
      // Si el celular no llega, baja la resolución y después deja la muela quieta. El reloj no depende del dibujo.
      if (dt > 70) lentos += 1; if (lentos === 12) densidad = 1; if (lentos === 40) densidad = .6;
      const r = medir(); if (!quieto && lentos < 90) { const L = Math.min(3, Math.floor(Math.max(0, lado) / 3)), adentro = lado < 12 && lado % 3 === 1 ? 2.6 : 0, arriba = lado < 12 && lado % 3 === 2, meta = lado === 12 ? .42 + Math.sin(t / 900) * .5 : LADOS[L][2] + adentro + Math.sin(t / 420) * .07; giro += (meta - giro) * .06; cabeceo += ((arriba ? .42 : L < 2 ? .16 : -.12) - cabeceo) * .06; cuadro(); }
      if (r >= TOTAL) terminar();
    }
    const arrancar = () => { corre = true; if (!ido) decirVoz(2); desde = performance.now(); ultimo = 0; q('.cr-pausa').textContent = 'Pausar'; despierta(true); latido = requestAnimationFrame(bucle); };
    const pausar = () => { ido = ahora(); corre = false; cancelAnimationFrame(latido); q('.cr-pausa').textContent = 'Seguir'; despierta(false); callar(); };
    function terminar() {
      ido = TOTAL; corre = false; fin = true; cancelAnimationFrame(latido); medir(); despierta(false); q('.cr-marca').style.display = 'none'; q('.cr-reloj').textContent = '¡Listo!'; callar(); decirVoz(15, esNoche() ? 16 : 17);
      if (chico) dosLineas('¡Quedó brillante!', nombre ? `Muy bien, ${nombre}` : 'Muy bien', 0); else dosLineas('Dientes y lengua,', 'impecables', 0);
      q('.cr-como').textContent = 'Escupí la pasta y no te enjuagues.'; q('.cr-pausa').textContent = 'Volver'; nota(523, 659, 784, 1047); navigator.vibrate?.([40, 70, 40, 70, 90]); brillo = 1; giro -= 1.2; llevar(.42, .05, 1400); alTerminar?.(esNoche());
    }
    const verSon = () => { const b = q('.cr-son'); b.replaceChildren(ico(sonido ? 'sonido' : 'mudo'), sonido ? 'Con sonido' : 'Sin sonido'); b.setAttribute('aria-pressed', String(sonido)); };
    const oculta = () => { if (document.hidden && corre) pausar(); };
    q('.cr-salir').append(ico('cerrar'), 'Salir'); q('.cr-salir').onclick = () => d.close(); verSon(); q('.cr-son').onclick = () => { sonido = !sonido; if (!sonido) callar(); verSon(); };
    q('.cr-pausa').onclick = () => (fin ? d.close() : corre ? pausar() : arrancar()); document.addEventListener('visibilitychange', oculta);
    d.addEventListener('close', () => { corre = false; callar(); cancelAnimationFrame(latido); cancelAnimationFrame(anim); despierta(false); document.removeEventListener('visibilitychange', oculta); densidad = plena(); brillo = 1; manchas = 0; giro = .42; cabeceo = 0; d.remove(); document.body.style.overflow = ''; alCerrar?.(fin); });
    document.body.append(d); document.body.style.overflow = 'hidden'; d.showModal(); largos = llenos.map((p) => p.getTotalLength()); cancelAnimationFrame(anim); manchas = chico ? 1 : 0; brillo = .12; poner(q('.cr-lugar')); medir(); cuadro(); nota(659); q('.cr-lado').focus({ preventScroll: true });
    // La primera vez, Lucía se presenta y recién ahí arranca el reloj. El resto de las frases se va trayendo mientras tanto.
    if (primera && VOZ && sonido) { decirVoz(1); q('.cr-pausa').textContent = 'Empezar ya'; setTimeout(() => { if (d.open && !corre && !ido) arrancar(); }, SALUDO); } else arrancar();
    if (VOZ && audio) for (let i = 1; i <= 17; i += 1) traerVoz(String(i).padStart(2, '0')).catch(() => voces.delete(String(i).padStart(2, '0')));
  }
  window.Esmalte = { imagen, mostrar, vestir, alambre, cepillar, luz, saludo, esNoche };
})();
