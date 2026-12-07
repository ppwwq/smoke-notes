import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { GlassContext } from "../src/components/glass/GlassContext";
import { WebGLGlassSurface } from "../src/components/glass/WebGLGlassSurface";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function createMockWebGL2() {
  const shaderSources: string[] = [];
  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    COLOR_BUFFER_BIT: 0x4000,
    TRIANGLES: 0x0004,
    createShader: vi.fn((type: number) => ({ type })),
    shaderSource: vi.fn((_shader: unknown, source: string) => {
      shaderSources.push(source);
    }),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({ id: "program" })),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    deleteProgram: vi.fn(),
    createVertexArray: vi.fn(() => ({ id: "vao" })),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(),
    useProgram: vi.fn(),
    getUniformLocation: vi.fn((_program: unknown, name: string) => ({ name })),
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    uniform2f: vi.fn(),
    uniform1f: vi.fn(),
    drawArrays: vi.fn(),
  };
  return { gl, shaderSources };
}

describe("WebGLGlassSurface", () => {
  it("renders nothing unless clearGlass is active and unreduced", () => {
    const first = render(
      <GlassContext.Provider
        value={{ enabled: false, clearGlass: false, reduced: false }}
      >
        <WebGLGlassSurface kind="dock" />
      </GlassContext.Provider>,
    );
    expect(first.container.querySelector("canvas")).toBeNull();
    first.unmount();

    const second = render(
      <GlassContext.Provider
        value={{ enabled: false, clearGlass: true, reduced: true }}
      >
        <WebGLGlassSurface kind="dock" />
      </GlassContext.Provider>,
    );
    expect(second.container.querySelector("canvas")).toBeNull();
  });

  it("compiles #version 300 es shaders, draws, and cleans up GL resources on unmount", async () => {
    const { gl, shaderSources } = createMockWebGL2();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      (contextId: string) =>
        contextId === "webgl2"
          ? (gl as unknown as WebGL2RenderingContext)
          : null,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 280, 60),
    );
    const removeListenerSpy = vi.spyOn(window, "removeEventListener");

    const { container, unmount } = render(
      <GlassContext.Provider
        value={{ enabled: false, clearGlass: true, reduced: false }}
      >
        <WebGLGlassSurface kind="dock" />
      </GlassContext.Provider>,
    );

    const canvas = container.querySelector(
      'canvas[data-webgl-glass="dock"]',
    ) as HTMLCanvasElement | null;
    expect(canvas).not.toBeNull();
    expect(shaderSources).toHaveLength(2);
    expect(shaderSources[0]).toContain("#version 300 es");
    expect(shaderSources[1]).toContain("#version 300 es");
    expect(shaderSources[1]).toContain("sdRoundedBox");
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLES, 0, 3);

    unmount();
    expect(gl.deleteVertexArray).toHaveBeenCalledTimes(1);
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1);
    expect(removeListenerSpy).toHaveBeenCalledWith(
      "pointermove",
      expect.any(Function),
    );
  });

  it("falls back silently when WebGL2 context is unavailable", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

    const { container } = render(
      <GlassContext.Provider
        value={{ enabled: false, clearGlass: true, reduced: false }}
      >
        <WebGLGlassSurface kind="pill" />
      </GlassContext.Provider>,
    );

    await waitFor(() => {
      expect(container.querySelector("canvas")).toBeNull();
    });
  });
});
