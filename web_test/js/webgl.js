// Whether the browser can draw with WebGL, for a page that also works without (webgl-check.ts is for the ones that do not).
/** True when a WebGL context can be made (WebGL 2, or WebGL 1 as three.js falls back to). */
export function hasWebGL() {
    if (new URLSearchParams(location.search).has("nowebgl"))
        return false;
    try {
        const c = document.createElement("canvas");
        return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    }
    catch {
        return false;
    }
}
