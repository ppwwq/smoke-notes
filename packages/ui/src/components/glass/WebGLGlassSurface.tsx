import { useEffect, useId, useRef, useState } from "react";
import { useGlass } from "./GlassContext";
import type { GlassSurfaceKind } from "./GlassSurface";
import {
  buildLensMaps,
  CONVEX,
  LensFilter,
  supportsRefraction,
  type LensMaps,
} from "./lens";

interface ClearGlassPreset {
  defaultRadius: number;
  bezel: number;
  intensity: number;
  refract: boolean;
  refractScale: number;
}

const PRESETS: Record<GlassSurfaceKind, ClearGlassPreset> = {
  dock: { defaultRadius: 40, bezel: 16, intensity: 1.0, refract: true, refractScale: 15 },
  pill: { defaultRadius: 24, bezel: 15, intensity: 1.0, refract: true, refractScale: 14 },
  toolbar: { defaultRadius: 16, bezel: 12, intensity: 0.9, refract: true, refractScale: 10 },
  search: { defaultRadius: 24, bezel: 12, intensity: 0.92, refract: true, refractScale: 10 },
  nav: { defaultRadius: 29, bezel: 14, intensity: 0.95, refract: true, refractScale: 11 },
  dialog: { defaultRadius: 24, bezel: 18, intensity: 0.78, refract: false, refractScale: 0 },
  window: { defaultRadius: 16, bezel: 18, intensity: 0.82, refract: false, refractScale: 0 },
};

const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

void main() {
  vec2 pos = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_size;
uniform float u_radius;
uniform float u_bezel;
uniform float u_intensity;
uniform vec2 u_light;

out vec4 fragColor;

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 daylightEnv(vec3 dir, vec2 lightXY) {
  float skyT = clamp(-dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 upperSky = vec3(0.965, 0.985, 1.000);
  vec3 horizonCyan = vec3(0.760, 0.900, 0.985);
  vec3 lowerWarm = vec3(1.000, 0.960, 0.910);

  vec3 env = mix(horizonCyan, upperSky, smoothstep(0.42, 0.92, skyT));
  env = mix(lowerWarm, env, smoothstep(0.08, 0.50, skyT));

  vec3 softboxDir = normalize(vec3(lightXY.x * 0.85, lightXY.y * 0.85 - 0.25, -0.75));
  float softbox = pow(max(dot(normalize(dir), softboxDir), 0.0), 10.0);
  env += vec3(0.28, 0.34, 0.40) * softbox;
  return clamp(env, 0.0, 1.15);
}

void main() {
  vec2 res = max(u_resolution, vec2(1.0));
  vec2 uv = gl_FragCoord.xy / res;
  vec2 size = max(u_size, vec2(2.0));
  vec2 p = vec2(uv.x - 0.5, 0.5 - uv.y) * size;
  vec2 halfSize = size * 0.5;
  float r = clamp(u_radius, 0.0, min(halfSize.x, halfSize.y));

  float d = sdRoundedBox(p, halfSize, r);
  if (d > 1.0) discard;

  float aa = 1.0 - smoothstep(-0.75, 0.75, d);
  float depth = max(0.0, -d);

  float effBezel = max(min(u_bezel, min(halfSize.x, halfSize.y) * 0.48), 1.0);
  float t = clamp(depth / effBezel, 0.0, 1.0);

  // Smooth C2 taper across bevel so rim refraction & Fresnel fade out with zero inner seam.
  float rimFalloff = smoothstep(1.0, 0.0, t);
  float bevelCurve = rimFalloff * rimFalloff;
  float slope = 1.9 * bevelCurve;

  float eps = 0.6;
  vec2 grad = vec2(
    sdRoundedBox(p + vec2(eps, 0.0), halfSize, r) - sdRoundedBox(p - vec2(eps, 0.0), halfSize, r),
    sdRoundedBox(p + vec2(0.0, eps), halfSize, r) - sdRoundedBox(p - vec2(0.0, eps), halfSize, r)
  );
  float gradLen = length(grad);
  grad = gradLen > 1e-4 ? grad / gradLen : vec2(0.0);

  vec3 N = normalize(vec3(grad * slope * 1.15, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Snell's-law refraction with subtle Cauchy RGB chromatic dispersion along bevel.
  vec3 refrR = refract(-V, N, 1.0 / 1.46);
  vec3 refrG = refract(-V, N, 1.0 / 1.50);
  vec3 refrB = refract(-V, N, 1.0 / 1.55);

  vec3 refracted = vec3(
    daylightEnv(refrR, u_light).r,
    daylightEnv(refrG, u_light).g,
    daylightEnv(refrB, u_light).b
  );

  float fresnel = 0.045 + 0.955 * pow(1.0 - max(dot(N, V), 0.0), 4.0);

  vec3 L = normalize(vec3(u_light.x, u_light.y, 1.15));
  vec3 H = normalize(L + V);
  float ndoth = max(dot(N, H), 0.0);
  float specSharp = pow(ndoth, 42.0) * bevelCurve;
  float specBroad = pow(ndoth, 7.0) * bevelCurve;

  // Hairline rim highlight and opposite-rim internal bounce.
  vec2 lightDir2 = normalize(vec2(u_light.x, u_light.y) + vec2(1e-4));
  float rimDirectional = clamp(dot(grad, lightDir2), 0.0, 1.0);
  float oppositeRim = clamp(dot(grad, -lightDir2), 0.0, 1.0);
  float hairline = exp(-depth * 1.45) * (0.42 + 0.58 * rimDirectional);
  float internalBounce = exp(-max(depth - 1.5, 0.0) * 0.42) * pow(oppositeRim, 1.6) * bevelCurve;

  vec3 glassColor = refracted * (0.64 + 0.34 * fresnel * bevelCurve);
  glassColor += vec3(1.0) * (specSharp * 0.96 + specBroad * 0.30);
  glassColor += vec3(1.0) * (hairline * 0.78);
  glassColor += vec3(0.84, 0.95, 1.0) * (internalBounce * 0.40);
  glassColor = clamp(glassColor, 0.0, 1.0);

  float bezelAlpha = clamp(
    (fresnel * 0.34 + specSharp * 0.58 + specBroad * 0.16 + internalBounce * 0.24) * bevelCurve +
      hairline * 0.52,
    0.0,
    0.88
  );
  float centerAlpha = 0.0;
  float alpha = clamp(mix(centerAlpha, bezelAlpha, bevelCurve) * u_intensity, 0.0, 0.88) * aa;

  fragColor = vec4(glassColor * alpha, alpha);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function isMediaReduced(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return (
    window.matchMedia("(prefers-reduced-transparency: reduce)").matches ||
    window.matchMedia("(forced-colors: active)").matches
  );
}

export function WebGLGlassSurface({
  kind = "toolbar",
}: {
  kind?: GlassSurfaceKind;
}) {
  const { clearGlass, reduced } = useGlass();
  const preset = PRESETS[kind];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const filterId = `clear-lens-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [glFailed, setGlFailed] = useState(false);
  const [mediaReduced, setMediaReduced] = useState(() => isMediaReduced());
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0, radius: preset.defaultRadius });
  const [lensData, setLensData] = useState<{
    maps: LensMaps;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const transparencyQuery = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const forcedQuery = window.matchMedia("(forced-colors: active)");
    const sync = () => setMediaReduced(transparencyQuery.matches || forcedQuery.matches);
    sync();
    transparencyQuery.addEventListener("change", sync);
    forcedQuery.addEventListener("change", sync);
    return () => {
      transparencyQuery.removeEventListener("change", sync);
      forcedQuery.removeEventListener("change", sync);
    };
  }, []);

  const active = clearGlass && !reduced && !mediaReduced;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: "default",
      });
    } catch {
      gl = null;
    }

    if (!gl) {
      setGlFailed(true);
      return;
    }

    const program = linkProgram(gl, VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE);
    if (!program) {
      setGlFailed(true);
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.useProgram(program);

    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uSize = gl.getUniformLocation(program, "u_size");
    const uRadius = gl.getUniformLocation(program, "u_radius");
    const uBezel = gl.getUniformLocation(program, "u_bezel");
    const uIntensity = gl.getUniformLocation(program, "u_intensity");
    const uLight = gl.getUniformLocation(program, "u_light");

    let cssWidth = 0;
    let cssHeight = 0;
    let cssRadius = preset.defaultRadius;
    let lx = -0.32;
    let ly = -0.45;
    let tx = -0.32;
    let ty = -0.45;
    let raf = 0;
    let measureRaf = 0;
    let lastTime = 0;
    let disposed = false;

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = motionQuery?.matches ?? false;

    const draw = () => {
      if (disposed || !gl || cssWidth <= 0 || cssHeight <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(cssWidth * dpr));
      const targetH = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, targetW, targetH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uResolution, targetW, targetH);
      gl.uniform2f(uSize, cssWidth, cssHeight);
      gl.uniform1f(uRadius, Math.min(cssRadius, Math.min(cssWidth, cssHeight) * 0.5));
      gl.uniform1f(uBezel, preset.bezel);
      gl.uniform1f(uIntensity, preset.intensity);
      gl.uniform2f(uLight, lx, ly);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const wake = () => {
      if (disposed || raf) return;
      lastTime = performance.now();
      const tick = (now: number) => {
        if (disposed) {
          raf = 0;
          return;
        }
        const dt = Math.min((now - lastTime) / 1000, 1 / 15);
        lastTime = now;
        const k = 1 - Math.exp(-dt * 11);
        lx += (tx - lx) * k;
        ly += (ty - ly) * k;
        draw();
        if (Math.hypot(tx - lx, ty - ly) < 0.002) {
          lx = tx;
          ly = ty;
          draw();
          raf = 0;
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const measure = () => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || canvas.clientWidth || canvas.parentElement?.clientWidth || 0;
      const height = rect.height || canvas.clientHeight || canvas.parentElement?.clientHeight || 0;
      const computedRadius = Number.parseFloat(getComputedStyle(canvas).borderTopLeftRadius);
      const radius =
        Number.isFinite(computedRadius) && computedRadius > 0
          ? computedRadius
          : preset.defaultRadius;
      if (
        Math.abs(width - cssWidth) < 0.5 &&
        Math.abs(height - cssHeight) < 0.5 &&
        Math.abs(radius - cssRadius) < 0.5
      ) {
        return;
      }
      cssWidth = width;
      cssHeight = height;
      cssRadius = radius;
      if (preset.refract) {
        const qw = Math.round(width / 2) * 2;
        const qh = Math.round(height / 2) * 2;
        setBoxSize((prev) =>
          prev.width === qw && prev.height === qh && prev.radius === radius
            ? prev
            : { width: qw, height: qh, radius },
        );
      }
      draw();
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion || disposed) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      tx = Math.max(-1.2, Math.min(1.2, nx * 0.72));
      ty = Math.max(-1.2, Math.min(1.2, ny * 0.72));
      wake();
    };

    const handleMotionChange = () => {
      reducedMotion = motionQuery?.matches ?? false;
      if (reducedMotion) {
        cancelAnimationFrame(raf);
        raf = 0;
        lx = -0.32;
        ly = -0.45;
        tx = -0.32;
        ty = -0.45;
        draw();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
      setGlFailed(true);
    };

    measure();
    const host = canvas.parentElement ?? canvas;
    const scheduleMeasure = () => {
      if (disposed || measureRaf) return;
      measureRaf = requestAnimationFrame(() => {
        measureRaf = 0;
        measure();
      });
    };
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    observer?.observe(host);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    motionQuery?.addEventListener("change", handleMotionChange);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(measureRaf);
      observer?.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      window.removeEventListener("pointermove", handlePointerMove);
      motionQuery?.removeEventListener("change", handleMotionChange);
      try {
        if (vao) gl?.deleteVertexArray(vao);
        gl?.deleteProgram(program);
      } catch {
        // Ignore teardown errors if the context was already lost.
      }
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [active, preset.bezel, preset.defaultRadius, preset.intensity, preset.refract]);

  useEffect(() => {
    if (!active || !preset.refract || boxSize.width < 24 || boxSize.height < 24) {
      setLensData(null);
      return;
    }
    let canRefract: boolean;
    try {
      canRefract = supportsRefraction();
    } catch {
      canRefract = false;
    }
    if (!canRefract) {
      setLensData(null);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const minSide = Math.min(boxSize.width, boxSize.height);
        const maps = buildLensMaps({
          width: boxSize.width,
          height: boxSize.height,
          radius: Math.min(boxSize.radius, minSide * 0.5),
          bezel: Math.min(preset.bezel, minSide * 0.42),
          surface: CONVEX,
          dpr: Math.min(window.devicePixelRatio || 1, 2),
        });
        setLensData({ maps, width: boxSize.width, height: boxSize.height });
      } catch {
        setLensData(null);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [active, boxSize.height, boxSize.radius, boxSize.width, preset.bezel, preset.refract]);

  if (!active || glFailed) return null;

  return (
    <>
      {lensData && (
        <>
          <LensFilter
            id={filterId}
            maps={lensData.maps}
            width={lensData.width}
            height={lensData.height}
            scale={preset.refractScale}
            blur={0}
            specularOpacity={0.22}
            specularSaturation={3.0}
          />
          <span
            className="webgl-clear-glass-refract"
            aria-hidden="true"
            style={{
              backdropFilter: `url(#${filterId})`,
              WebkitBackdropFilter: `url(#${filterId})`,
            }}
          />
        </>
      )}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="webgl-clear-glass"
        data-webgl-glass={kind}
      />
    </>
  );
}

export default WebGLGlassSurface;
