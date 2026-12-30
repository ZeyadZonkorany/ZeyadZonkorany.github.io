import vertex from './ribbon.vert?raw';

const fragment = `
  precision mediump float;
  varying lowp vec4 tint;
  void main() {
    vec2 d = gl_PointCoord - .5;
    float alpha = 1. - smoothstep(.015, .25, dot(d,d));
    gl_FragColor = vec4(tint.rgb, alpha * tint.a);
  }
`;

// A single draw call per frame. The seed buffer is stable across resizes.
export function createRibbon(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, alpha: false });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Ribbon unavailable', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);

  const particlesPerPixel = .27;
  // Leave headroom for rotation, but avoid allocating a desktop buffer on phones.
  const capacity = Math.min(380000, Math.ceil(innerWidth * innerHeight * particlesPerPixel * 1.4));
  const data = new Float32Array(capacity * 4);
  let seed = 9483;
  for (let i = 0; i < data.length; i++) {
    seed = seed * 16807 % 2147483647;
    data[i] = i % 4 === 1 ? Math.floor(seed / 2147483647 * 154) / 153 : seed / 2147483647;
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const index = gl.getAttribLocation(program, 'grain');
  gl.enableVertexAttribArray(index);
  gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const time = uniform('time'), drift = uniform('drift'), cursor = uniform('cursor');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  let count = 0;
  return {
    resize(width: number, height: number, scale: number, portrait: boolean, light: boolean) {
      const desired = Math.round(width * height * particlesPerPixel);
      count = Math.min(capacity, desired);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniform('size'), width, height);
      gl.uniform1f(uniform('density'), scale * Math.max(1, Math.sqrt(desired / capacity)));
      gl.uniform1f(uniform('portrait'), Number(portrait));
      gl.uniform1f(uniform('light'), Number(light));
      canvas.style.mixBlendMode = light ? 'multiply' : 'screen';
      const base = Number(light);
      gl.clearColor(base, base, base, 1);
      gl.blendEquation(light ? gl.FUNC_REVERSE_SUBTRACT : gl.FUNC_ADD);
    },
    draw(seconds: number, x: number, y: number, strength: number, dx: number, dy: number) {
      gl.uniform1f(time, seconds);
      gl.uniform3f(cursor, x, y, strength);
      gl.uniform2f(drift, dx, dy);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}
