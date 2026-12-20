/**
 * Modern 2D pixel-art lighting & atmosphere compositor (WebGL2 with `gl.NEAREST`).
 * Zero 3D downsampling — operates strictly on authored logical pixel buffers.
 */
import { YawStep, clamp, rotateVecYaw, smoothstep } from './iso';
import { Mat, NORMAL_LUT } from './palette';
import { PixelSurface } from './pixelbuf';

export interface LightPoint { lx: number; ly: number; radius: number; strength: number; }

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_albedo;
uniform sampler2D u_meta;
uniform vec2 u_logicalSize;
uniform vec3 u_sunDir, u_sunColor, u_ambientColor;
uniform float u_nightFactor, u_goldenFactor, u_time, u_fogAmount;
uniform int u_lightCount;
uniform vec4 u_lights[48];
in vec2 v_uv;
out vec4 fragColor;

float bayer4(vec2 p) {
  int idx = int(mod(p.y, 4.0)) * 4 + int(mod(p.x, 4.0));
  const float m[16] = float[16](
    0.0,0.5,0.125,0.625, 0.75,0.25,0.875,0.375,
    0.1875,0.6875,0.0625,0.5625, 0.9375,0.4375,0.8125,0.3125
  );
  return m[idx];
}

vec3 nrmLut(int i) {
  if (i == 0) return vec3(0.0, 1.0, 0.0);
  if (i == 1) return vec3(1.0, 0.0, 0.0);
  if (i == 2) return vec3(0.0, 0.0, 1.0);
  if (i == 3) return vec3(-1.0, 0.0, 0.0);
  if (i == 4) return vec3(0.0, 0.0, -1.0);
  if (i == 5) return normalize(vec3(0.72, 0.69, 0.0));
  if (i == 6) return normalize(vec3(0.0, 0.69, 0.72));
  if (i == 7) return normalize(vec3(-0.72, 0.69, 0.0));
  if (i == 8) return normalize(vec3(0.0, 0.69, -0.72));
  if (i == 9) return normalize(vec3(-0.55, 0.68, -0.48));
  if (i == 10) return normalize(vec3(0.55, 0.68, -0.48));
  if (i == 11) return normalize(vec3(0.52, 0.56, 0.64));
  if (i == 12) return normalize(vec3(-0.52, 0.56, 0.64));
  if (i == 13) return normalize(vec3(0.08, 0.96, 0.25));
  return vec3(0.0, 1.0, 0.0);
}

void main() {
  vec2 px = floor(v_uv * u_logicalSize);
  vec2 uv = (px + 0.5) / u_logicalSize;
  vec4 alb = texture(u_albedo, uv);
  if (alb.a < 0.01) { fragColor = vec4(0.10, 0.13, 0.15, 1.0); return; }
  float mb = floor(texture(u_meta, uv).r * 255.0 + 0.5);
  int matId = int(mod(mb, 16.0));
  vec3 col = alb.rgb;

  if (matId == 14) { fragColor = vec4(col * mix(vec3(1.0), vec3(0.45, 0.50, 0.62), u_nightFactor * 0.8), 1.0); return; }
  if (matId == 15) { fragColor = vec4(col, 1.0); return; }

  float em = (matId == 11) ? mix(0.24, 1.0, smoothstep(0.18, 0.62, u_nightFactor))
           : (matId == 12) ? mix(0.12, 1.0, smoothstep(0.14, 0.55, u_nightFactor)) : 0.0;
  float ndl = max(0.0, dot(nrmLut(int(floor(mb / 16.0))), normalize(u_sunDir)));
  float qNdl = clamp(floor(ndl * 3.0 + 0.35 + (bayer4(px) - 0.5) * 0.32) / 3.0, 0.0, 1.0);
  vec3 lit = col * (u_ambientColor + u_sunColor * (0.28 + qNdl * 0.72));

  if (u_goldenFactor > 0.05 && (matId == 6 || matId == 9)) lit += vec3(0.10, 0.06, 0.02) * u_goldenFactor * qNdl;
  if (matId == 4) lit = mix(lit, lit * vec3(0.68, 0.82, 1.06), u_nightFactor * 0.55);

  float flicker = 0.96 + 0.04 * sin(u_time * 5.2 + px.x * 0.07);
  vec3 warm = vec3(0.0);
  if (u_nightFactor > 0.08) {
    float nStr = smoothstep(0.08, 0.65, u_nightFactor) * flicker;
    // Ground/road/water strongly catch lamp pools; elevated tree crowns attenuate softly
    float recv = (matId == 4) ? 1.6 : (matId == 2 || matId == 3) ? 1.2 : (matId == 9) ? 0.38 : 0.92;
    for (int i = 0; i < 48; i++) {
      if (i >= u_lightCount) break;
      vec4 L = u_lights[i];
      vec2 d = px - L.xy;
      float dist = length(vec2(d.x, d.y * 1.38));
      if (dist < L.z) {
        float t = 1.0 - dist / L.z;
        warm += vec3(1.0, 0.68, 0.28) * t * t * (0.76 + 0.24 * step(bayer4(px), t * 1.6)) * L.w * nStr * recv;
      }
    }
  }
  lit += col * warm * 0.82 + warm * 0.20;
  if (em > 0.01) lit = mix(lit, ((matId == 11) ? vec3(1.0, 0.82, 0.42) : vec3(1.0, 0.92, 0.66)) * (1.05 + 0.05 * flicker), em);

  vec3 haze = mix(vec3(0.82, 0.66, 0.54), vec3(0.09, 0.13, 0.22), u_nightFactor);
  lit = mix(lit, haze, clamp(smoothstep(0.55, 0.0, v_uv.y) * u_fogAmount + (bayer4(px) - 0.5) * 0.02, 0.0, 0.26));
  lit *= mix(0.86, 1.0, smoothstep(0.88, 0.34, length((v_uv - 0.5) * vec2(1.0, 1.15))));
  fragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
}`;

export interface TimeLightingParams {
  sunDir: [number, number, number]; sunColor: [number, number, number];
  ambientColor: [number, number, number]; nightFactor: number; goldenFactor: number; fogAmount: number;
}

export function computeTimeLighting(timeOfDay: number, yaw: YawStep): TimeLightingParams {
  const t = ((timeOfDay % 1) + 1) % 1;
  const day = smoothstep(0.18, 0.34, t) * (1 - smoothstep(0.68, 0.84, t));
  const night = 1 - day;
  const golden = clamp(Math.exp(-Math.pow((t - 0.26) / 0.065, 2)) * 0.72 + Math.exp(-Math.pow((t - 0.72) / 0.075, 2)), 0, 1);
  const az = (t - 0.25) * Math.PI * 2;
  const [sx, sy, sz] = rotateVecYaw(-Math.cos(az) * 0.65 - 0.28, 0.30 + Math.max(0, Math.sin(clamp((t - 0.16) / 0.68, 0, 1) * Math.PI)) * 0.80, Math.sin(az) * 0.24 - 0.42, yaw);
  return {
    sunDir: [sx, sy, sz],
    // Balanced peak exposure so bright meadow greens stay rich sage instead of clipping!
    sunColor: [clamp(0.18 + day * 0.56 + golden * 0.26, 0.1, 0.98), clamp(0.22 + day * 0.52 - golden * 0.10, 0.1, 0.92), clamp(0.34 + day * 0.38 - golden * 0.26, 0.1, 0.86)],
    ambientColor: [clamp(0.17 + day * 0.21 + golden * 0.05, 0.12, 0.46), clamp(0.20 + day * 0.21 - golden * 0.02, 0.14, 0.46), clamp(0.32 + day * 0.17 - golden * 0.03, 0.22, 0.54)],
    nightFactor: night, goldenFactor: golden, fogAmount: 0.04 + golden * 0.14 + night * 0.07,
  };
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader error');
  return sh;
}

export class PixelLightingCompositor {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext | null;
  private readonly fbCtx: CanvasRenderingContext2D | null;
  private fbCanvas: HTMLCanvasElement | null = null;
  private fbImg: ImageData | null = null;
  private program: WebGLProgram | null = null;
  private albedoTex: WebGLTexture | null = null;
  private metaTex: WebGLTexture | null = null;
  private texW = 0; private texH = 0;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private lightBuf = new Float32Array(48 * 4);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.fbCtx = this.gl ? null : canvas.getContext('2d');
    if (this.gl) this.initGL(this.gl); else this.fbCanvas = document.createElement('canvas');
  }

  private initGL(gl: WebGL2RenderingContext): void {
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link error');
    this.program = prog; gl.useProgram(prog);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const mkTex = () => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.albedoTex = mkTex(); this.metaTex = mkTex();
    for (const k of ['u_albedo', 'u_meta', 'u_logicalSize', 'u_sunDir', 'u_sunColor', 'u_ambientColor', 'u_nightFactor', 'u_goldenFactor', 'u_time', 'u_fogAmount', 'u_lightCount', 'u_lights']) {
      this.u[k] = gl.getUniformLocation(prog, k);
    }
    gl.uniform1i(this.u.u_albedo, 0); gl.uniform1i(this.u.u_meta, 1);
  }

  present(surf: PixelSurface, pixelScale: number, timeOfDay: number, yaw: YawStep, elapsed: number, lights: ReadonlyArray<LightPoint>): void {
    const outW = surf.w * pixelScale, outH = surf.h * pixelScale;
    if (this.canvas.width !== outW || this.canvas.height !== outH) { this.canvas.width = outW; this.canvas.height = outH; }
    const p = computeTimeLighting(timeOfDay, yaw);
    if (!this.gl) { this.fallback(surf, p, pixelScale); return; }
    const gl = this.gl;
    gl.viewport(0, 0, outW, outH);
    const rgbaView = new Uint8Array(surf.rgba.buffer, surf.rgba.byteOffset, surf.rgba.byteLength);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.albedoTex);
    if (this.texW !== surf.w || this.texH !== surf.h) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, surf.w, surf.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgbaView);
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, surf.w, surf.h, gl.RGBA, gl.UNSIGNED_BYTE, rgbaView);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.metaTex);
    if (this.texW !== surf.w || this.texH !== surf.h) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, surf.w, surf.h, 0, gl.RED, gl.UNSIGNED_BYTE, surf.meta);
      this.texW = surf.w; this.texH = surf.h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, surf.w, surf.h, gl.RED, gl.UNSIGNED_BYTE, surf.meta);
    }
    const n = Math.min(48, lights.length);
    for (let i = 0; i < n; i++) {
      const L = lights[i], o = i * 4;
      this.lightBuf[o] = L.lx; this.lightBuf[o + 1] = L.ly; this.lightBuf[o + 2] = L.radius; this.lightBuf[o + 3] = L.strength;
    }
    gl.useProgram(this.program);
    gl.uniform2f(this.u.u_logicalSize, surf.w, surf.h);
    gl.uniform3f(this.u.u_sunDir, p.sunDir[0], p.sunDir[1], p.sunDir[2]);
    gl.uniform3f(this.u.u_sunColor, p.sunColor[0], p.sunColor[1], p.sunColor[2]);
    gl.uniform3f(this.u.u_ambientColor, p.ambientColor[0], p.ambientColor[1], p.ambientColor[2]);
    gl.uniform1f(this.u.u_nightFactor, p.nightFactor); gl.uniform1f(this.u.u_goldenFactor, p.goldenFactor);
    gl.uniform1f(this.u.u_time, elapsed); gl.uniform1f(this.u.u_fogAmount, p.fogAmount);
    gl.uniform1i(this.u.u_lightCount, n); gl.uniform4fv(this.u.u_lights, this.lightBuf);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private fallback(surf: PixelSurface, p: TimeLightingParams, pixelScale: number): void {
    if (!this.fbCtx || !this.fbCanvas) return;
    if (this.fbCanvas.width !== surf.w || this.fbCanvas.height !== surf.h) {
      this.fbCanvas.width = surf.w; this.fbCanvas.height = surf.h; this.fbImg = new ImageData(surf.w, surf.h);
    }
    const out = new Uint32Array(this.fbImg!.data.buffer), nLen = Math.hypot(...p.sunDir) || 1;
    for (let i = 0; i < surf.rgba.length; i++) {
      const c = surf.rgba[i], mat = surf.meta[i] & 15;
      if (mat === Mat.LitWindow || mat === Mat.LampGlow || mat === Mat.Highlight) { out[i] = c; continue; }
      const n = NORMAL_LUT[surf.meta[i] >> 4] ?? NORMAL_LUT[0];
      const ndl = Math.max(0, (n[0] * p.sunDir[0] + n[1] * p.sunDir[1] + n[2] * p.sunDir[2]) / nLen);
      const r = clamp((c & 255) * (p.ambientColor[0] + p.sunColor[0] * (0.3 + ndl * 0.7)), 0, 255) | 0;
      const g = clamp(((c >> 8) & 255) * (p.ambientColor[1] + p.sunColor[1] * (0.3 + ndl * 0.7)), 0, 255) | 0;
      const b = clamp(((c >> 16) & 255) * (p.ambientColor[2] + p.sunColor[2] * (0.3 + ndl * 0.7)), 0, 255) | 0;
      out[i] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
    this.fbCanvas.getContext('2d')!.putImageData(this.fbImg!, 0, 0);
    this.fbCtx.imageSmoothingEnabled = false;
    this.fbCtx.drawImage(this.fbCanvas, 0, 0, surf.w * pixelScale, surf.h * pixelScale);
  }
}
