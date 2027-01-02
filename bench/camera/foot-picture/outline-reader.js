// Reads the pose model's person outline on the graphics chip (copying the float outline out directly gives zeros on some computers, and is slower).
// Give the landmarker its own canvas: PoseLandmarker.createFromOptions(files, { canvas, outputSegmentationMasks: true, ... }), then call read(mask, canvas) inside the result callback.
// Returns only the lowest `share` of the picture: { d: bytes 0-255 per pixel (4 per pixel), w, h: rows kept, H: full height }, top row first.
export function outlineReader() {
  let gl, prog, fbo, tex, vao, key = "", tLoc, sLoc, oLoc;
  return function read(mask, canvas, share = 0.25) {
    const w = mask.width, H = mask.height, h = Math.round(H * share); gl ??= canvas.getContext("webgl2");
    const was = { p: gl.getParameter(gl.CURRENT_PROGRAM), f: gl.getParameter(gl.FRAMEBUFFER_BINDING), v: gl.getParameter(gl.VIEWPORT), a: gl.getParameter(gl.VERTEX_ARRAY_BINDING), u: gl.getParameter(gl.ACTIVE_TEXTURE), b: gl.isEnabled(gl.BLEND) };
    gl.activeTexture(gl.TEXTURE0); const bound = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (!prog) {
      const sh = (t, x) => { const s = gl.createShader(t); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 q = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(q * 2. - 1., 0., 1.); }"));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; uniform highp sampler2D t; uniform vec2 s; uniform float o; out vec4 c; void main(){ float m = texture(t, (gl_FragCoord.xy + vec2(0., o)) / s).r; c = vec4(m, m, m, 1.); }")); gl.linkProgram(prog);
      tLoc = gl.getUniformLocation(prog, "t"); sLoc = gl.getUniformLocation(prog, "s"); oLoc = gl.getUniformLocation(prog, "o"); fbo = gl.createFramebuffer(); vao = gl.createVertexArray();
    }
    if (key !== `${w}x${h}`) { key = `${w}x${h}`; if (tex) gl.deleteTexture(tex); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); }
    const src = mask.getAsWebGLTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(prog); gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, src);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    gl.uniform1i(tLoc, 0); gl.uniform2f(sLoc, w, H); gl.uniform1f(oLoc, H - h); gl.drawArrays(gl.TRIANGLES, 0, 3); const d = new Uint8Array(4 * w * h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.bindTexture(gl.TEXTURE_2D, bound); gl.bindVertexArray(was.a); gl.useProgram(was.p); gl.bindFramebuffer(gl.FRAMEBUFFER, was.f); gl.viewport(...was.v); gl.activeTexture(was.u); if (was.b) gl.enable(gl.BLEND);
    return { d, w, h, H };
  };
}
/** The outline's width per row beside each foot, bottom row first: the input of rule.ts. `L` = the 33 picture points. */
export function footRows({ d, w, h, H }, L) {
  return [[25, 27, 29, 31], [26, 28, 30, 32]].map((k) => {
    const [kn, an, he, to] = k.map((i) => ({ x: L[i].x * w, y: L[i].y * H })), shin = Math.hypot(kn.x - an.x, kn.y - an.y), x0 = Math.max(0, Math.floor(Math.min(an.x, he.x, to.x) - 0.15 * shin)), x1 = Math.min(w - 1, Math.ceil(Math.max(an.x, he.x, to.x) + 0.15 * shin)), rows = [];
    for (let y = h - 1; y >= Math.max(0, h - Math.round(0.2 * H)); y--) { let n = 0; for (let x = x0; x <= x1; x++) if (d[4 * (y * w + x)] > 127) n++; rows.push(n / shin); }
    return { rows, shin: shin / H };
  });
}
