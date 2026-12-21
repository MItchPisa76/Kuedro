// The three.js of /webTS: all of three.js as it is, but WebGLRenderer is the 2D canvas renderer.
// The build puts this module where the game imports three.js from (vendor/three.module.min.js), so
// app.js, material.js and view3d.js run unchanged and never ask the browser for WebGL.
export * from "three";
export { CanvasRenderer as WebGLRenderer } from "./canvas-renderer.js";
