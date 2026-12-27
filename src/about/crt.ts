const TOP_FADE = 72;
const TUNING: readonly (readonly [fromMs: number, power: number, snow: number, tear: number])[] = [
  [0, 0, 0, 0],
  [430, 0.7, 1, 7],
  [520, 0.2, 0.4, 3],
  [590, 0.9, 0.8, 9],
  [700, 0.8, 0.35, 0],
  [780, 0.35, 0.5, 4],
  [840, 1, 0.5, 6],
  [920, 0.9, 0.2, 0],
  [1040, 1, 0.35, 4],
  [1100, 1, 0.08, 0],
  [1180, 1, 0, 0],
];
const SHARPEST = 2;

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = corner * .5 + .5;
  gl_Position = vec4(corner, 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D ink;
uniform vec2 size;
uniform float time, power, snow, tear, dotSize;

const float BEND = .05;

float random(float n) { return fract(sin(n) * 43758.5453); }

vec3 glow(vec2 at) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float angle = float(i) * .7854;
    vec2 toward = vec2(cos(angle), sin(angle)) / size;
    sum += textureLod(ink, at + toward * 4., 2.5).rgb * .07 + textureLod(ink, at + toward * 13., 4.5).rgb * .06;
  }
  return sum;
}

void main() {
  vec2 c = uv * 2. - 1.;
  float r2 = dot(c, c);
  vec2 at = c * (1. + BEND * r2) / (1. + BEND) * .5 + .5;

  float strip = floor(at.y * size.y / 14.);
  float jolt = floor(time * 14.);
  at.x += tear * (random(strip + jolt) - .5) * step(.6, random(strip * 3.1 + jolt)) * 26. / size.x;

  vec2 fringe = vec2(min(r2, 1.4) * .45 / size.x, 0.);
  vec3 text = vec3(texture(ink, at + fringe).r, texture(ink, at).g, texture(ink, at - fringe).b);
  vec3 light = vec3(.019, .022, .016);
  light += vec3(.049, .066, .041) * exp(-1.1 * r2);
  light += text + glow(at) * .24;

  float grain = random(dot(floor(at * size / vec2(5., 2.)), vec2(12.9898, 78.233)) + mod(floor(time * 24.), 61.));
  float band = at.y * size.y / 34. + jolt * 5.3;
  float burst = mix(random(floor(band)), random(floor(band) + 1.), smoothstep(0., 1., fract(band)));
  light += snow * grain * (.06 + .42 * smoothstep(.5, 1., burst)) * vec3(.72, 1., .66);

  // a smooth wave, because a hard-edged line shows as rings where it falls between two pixels
  float row = .5 - .5 * cos(6.2832 * ((1. - at.y) * size.y / dotSize - .25));
  float resolved = clamp(1.6 - fwidth(at.y) * size.y * 2. / dotSize, 0., 1.);
  light *= 1. - resolved * .24 * row;
  light *= 1. + .05 * (1. - smoothstep(0., .12, abs(fract(at.y + time * .09) - .5)));
  light *= 1. - .012 * sin(time * 73.) - .008 * sin(time * 31.);
  light *= 1.06 - .06 * r2;
  light += vec3(.070, .080, .062) * (1. - smoothstep(0., .7, length((uv - vec2(.26, .95)) * vec2(1., 1.8))));
  light *= power;
  // half a step of noise, or the few dark greens show as bands
  light += (random(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) - .5) / 255.;
  color = vec4(light, 1.);
}`;

type Run = { text: string; x: number; y: number; color: string; alpha: number };
type Picture = { width: number; height: number; bottom: number; runs: Run[]; cursor: { x: number; y: number; width: number; height: number; color: string; alpha: number } };
type Look = Record<'time' | 'power' | 'snow' | 'tear' | 'dotSize', number>;

export function curve(screen: HTMLElement) {
  // Firefox before 116 can't tell where a font's baseline is.
  if (!('fontBoundingBoxAscent' in TextMetrics.prototype)) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'tube';
  const tube = openTube(canvas);
  if (!tube) return;
  screen.before(canvas);
  const { classList } = document.documentElement;
  classList.add('curved');

  const { fontFamily } = getComputedStyle(screen);
  const paper = document.createElement('canvas').getContext('2d')!;
  let drawn = '';
  let began: number | undefined;
  let flat = false;
  const goFlat = () => {
    flat = true;
    classList.remove('curved');
  };
  canvas.addEventListener('webglcontextlost', goFlat);
  document.fonts.addEventListener('loadingdone', () => (drawn = ''));

  const show = (now: number) => {
    const dotSize = parseFloat(getComputedStyle(screen).fontSize) / 10;
    paper.font = `${dotSize * 10}px ${fontFamily}`;
    const picture = read(screen, canvas, paper.measureText('0').width);
    const key = JSON.stringify([picture, dotSize]);
    if (key !== drawn) tube.load(paint(paper, picture, dotSize, fontFamily, tube.largestPicture));
    drawn = key;

    began ??= now;
    const [, power, snow, tear] = TUNING.filter(([fromMs]) => now - began! >= fromMs).at(-1)!;
    tube.draw({ time: now / 1000, power, snow, tear: tear || Number('noise' in screen.dataset), dotSize });
  };
  const step = (now: number) => {
    if (flat) return;
    try {
      show(now);
    } catch (error) {
      // The words are hidden behind the tube, so an old browser that fails to draw it would show none.
      goFlat();
      throw error;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function read(screen: HTMLElement, canvas: HTMLCanvasElement, advance: number): Picture {
  const runs: Run[] = [];
  const range = document.createRange();
  for (const piece of screen.querySelectorAll('span')) {
    const { color, opacity } = getComputedStyle(piece);
    const alpha = Number(opacity) * Number(getComputedStyle(piece.closest('div')!).opacity);
    range.selectNodeContents(piece);
    let rest = piece.textContent!;
    // one box for each line that the piece wraps onto, without the space it broke at
    for (const { x, y, width } of range.getClientRects()) {
      const length = Math.round(width / advance);
      runs.push({ text: rest.slice(0, length), x, y, color, alpha });
      rest = rest.slice(length).trimStart();
    }
  }
  const cursor = screen.querySelector('.cursor')!;
  const { backgroundColor, opacity, visibility } = getComputedStyle(cursor);
  const { x, y, width, height } = cursor.getBoundingClientRect();
  return {
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    bottom: screen.getBoundingClientRect().bottom,
    runs,
    cursor: { x, y, width, height, color: backgroundColor, alpha: visibility === 'hidden' ? 0 : Number(opacity) },
  };
}

export const pictureScale = (width: number, height: number, largest: number) => Math.min(SHARPEST, largest / Math.max(width, height));

function paint(paper: CanvasRenderingContext2D, { width, height, bottom, runs, cursor }: Picture, dotSize: number, fontFamily: string, largest: number) {
  const onScanLine = (y: number) => Math.round(y / dotSize) * dotSize;
  const { canvas } = paper;
  const scale = pictureScale(width, height, largest);
  canvas.width = width * scale;
  canvas.height = height * scale;
  paper.scale(scale, scale);
  paper.fillRect(0, 0, width, height);
  paper.font = `${dotSize * 10}px ${fontFamily}`;
  const { fontBoundingBoxAscent } = paper.measureText('0');
  for (const { text, x, y, color, alpha } of runs) {
    paper.globalAlpha = alpha;
    paper.fillStyle = color;
    paper.fillText(text, x, onScanLine(y + fontBoundingBoxAscent));
  }
  paper.globalAlpha = cursor.alpha;
  paper.fillStyle = cursor.color;
  paper.fillRect(cursor.x, onScanLine(cursor.y), cursor.width, cursor.height);
  paper.globalAlpha = 1;

  const edges = paper.createLinearGradient(0, 0, 0, height);
  edges.addColorStop(0, '#000');
  edges.addColorStop(Math.min(TOP_FADE, bottom) / height, '#0000');
  edges.addColorStop(bottom / height, '#0000');
  edges.addColorStop(bottom / height, '#000');
  paper.fillStyle = edges;
  paper.fillRect(0, 0, width, height);
  return canvas;
}

// Chrome calls no WebGL slow when it draws everything in software, so go by the renderer's name too.
export const drawnInSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|basic render|software/i.test(renderer);

function rendererOf(gl: WebGL2RenderingContext): string {
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
}

function openTube(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });
  if (!gl || drawnInSoftware(rendererOf(gl))) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const size = at('size');
  const looks = { time: at('time'), power: at('power'), snow: at('snow'), tear: at('tear'), dotSize: at('dotSize') };
  return {
    largestPicture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    load(paper: HTMLCanvasElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    draw(look: Look) {
      const { clientWidth, clientHeight } = canvas;
      const scale = Math.min(devicePixelRatio, SHARPEST);
      const [width, height] = [Math.round(clientWidth * scale), Math.round(clientHeight * scale)];
      if (canvas.width !== width || canvas.height !== height) {
        [canvas.width, canvas.height] = [width, height];
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(size, clientWidth, clientHeight);
      for (const name of Object.keys(looks) as (keyof Look)[]) gl.uniform1f(looks[name], look[name]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
