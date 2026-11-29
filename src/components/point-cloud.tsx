"use client";
/* eslint-disable @next/next/no-img-element -- the still photo is the fallback and the first thing painted */

import { useEffect, useRef, useState } from "react";

type Props = {
  /** The photo, and its depth map (16-bit depth packed into red+green; blue marks points to drop). */
  color: string;
  depth: string;
  /** Shown first, and kept if 3D cannot start. */
  fallback: string;
  alt: string;
};

const VERTEX = /* glsl */ `
  attribute vec3 color;
  attribute vec3 seed;
  uniform float uSize;
  uniform float uProgress;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    // Arrival: every point starts scattered behind the picture and settles into place, each at its own moment.
    float t = clamp((uProgress - seed.x * 0.5) / 0.5, 0.0, 1.0);
    t = 1.0 - pow(1.0 - t, 3.0);
    vec3 from = position + vec3((seed.y - 0.5) * 0.7, (seed.z - 0.5) * 0.7, -1.4 - seed.x);
    vec4 view = modelViewMatrix * vec4(mix(from, position, t), 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = uSize / -view.z;
    vSize = gl_PointSize;
    vColor = color;
    vAlpha = t;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    // Large points are drawn round. Small ones stay square so that neighbours leave no gaps.
    vec2 c = gl_PointCoord - 0.5;
    if (vSize > 6.0 && dot(c, c) > 0.25) discard;
    gl_FragColor = vec4(vColor, vAlpha);
  }
`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

/**
 * A photo shown as a 3D point cloud. Every pixel becomes a point, pushed towards the viewer
 * by its estimated depth. Moving the pointer (or dragging sideways on a touch screen) turns it.
 *
 * The two images come from one photo: `color` is the photo itself, `depth` is made by a depth
 * model (scripts/make-portrait-cloud.mjs; see README, "The portrait").
 */
export function PointCloud({ color, depth, fallback, alt }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let dispose = () => {};

    (async () => {
      const [THREE, colorImage, depthImage] = await Promise.all([import("three"), loadImage(color), loadImage(depth)]);
      if (cancelled) return;

      // ---- read the two images into arrays ----
      const w = depthImage.naturalWidth;
      const h = depthImage.naturalHeight;
      const canvas2d = document.createElement("canvas");
      canvas2d.width = w;
      canvas2d.height = h;
      const ctx = canvas2d.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(depthImage, 0, 0);
      const depthPx = ctx.getImageData(0, 0, w, h).data;
      ctx.drawImage(colorImage, 0, 0, w, h);
      const colorPx = ctx.getImageData(0, 0, w, h).data;

      // ---- one point per pixel (every second pixel on small or touch screens) ----
      const light = window.matchMedia("(pointer: coarse)").matches || el.clientWidth < 300;
      const step = light ? 2 : 1;
      const planeH = 2;
      const planeW = (2 * w) / h;
      const relief = 0.95; // how far the nearest point stands out from the farthest
      const positions: number[] = [];
      const colors: number[] = [];
      const seeds: number[] = [];
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const i = (y * w + x) * 4;
          if (depthPx[i + 2] > 127) continue; // a point smeared across a depth edge
          const near = (depthPx[i] * 256 + depthPx[i + 1]) / 65535; // 1 = nearest
          positions.push((x / (w - 1) - 0.5) * planeW, (0.5 - y / (h - 1)) * planeH, (near - 0.6) * relief);
          colors.push(colorPx[i] / 255, colorPx[i + 1] / 255, colorPx[i + 2] / 255);
          seeds.push(Math.random(), Math.random(), Math.random());
        }
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 3));

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uSize: { value: 1 }, uProgress: { value: reduceMotion ? 1 : 0 } },
        transparent: true,
      });

      const cloud = new THREE.Points(geometry, material);
      const scene = new THREE.Scene();
      scene.add(cloud);

      const fov = 28;
      const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 50);
      const distance = planeH / 2 / Math.tan((fov * Math.PI) / 360);
      camera.position.z = distance * 1.12;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return; // no WebGL: the still photo stays
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      const view = renderer.domElement;
      view.setAttribute("aria-hidden", "true");
      el.appendChild(view);

      const resize = () => {
        const width = el.clientWidth;
        const height = el.clientHeight;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        // point size that closes the gaps between neighbours when seen from the front
        const spacing = (planeW / (w - 1)) * step;
        const pixelsPerUnit = renderer.domElement.height / (2 * Math.tan((fov * Math.PI) / 360));
        material.uniforms.uSize.value = spacing * pixelsPerUnit * 1.8;
      };
      resize();
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(el);

      // ---- turning: follow the pointer, or sway gently when left alone ----
      const target = { x: 0, y: 0 };
      const current = { x: 0, y: 0 };
      let engaged = false;
      const aim = (event: PointerEvent) => {
        const box = el.getBoundingClientRect();
        target.y = ((event.clientX - box.left) / box.width - 0.5) * 0.9;
        target.x = ((event.clientY - box.top) / box.height - 0.5) * 0.35;
        engaged = true;
      };
      const release = () => {
        engaged = false;
      };
      el.addEventListener("pointermove", aim);
      el.addEventListener("pointerdown", aim);
      el.addEventListener("pointerleave", release);
      el.addEventListener("pointercancel", release);

      // ---- draw only while the picture is on screen and the tab is visible ----
      let onScreen = true;
      const visibility = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
      });
      visibility.observe(el);

      const started = performance.now();
      let frame = 0;
      const draw = (now: number) => {
        frame = requestAnimationFrame(draw);
        if (!onScreen || document.hidden) return;
        const seconds = (now - started) / 1000;
        if (!reduceMotion) material.uniforms.uProgress.value = Math.min(1, seconds / 1.8);
        if (!engaged) {
          target.y = reduceMotion ? 0 : Math.sin(seconds * 0.45) * 0.16;
          target.x = 0;
        }
        current.x += (target.x - current.x) * 0.07;
        current.y += (target.y - current.y) * 0.07;
        cloud.rotation.set(current.x, current.y, 0);
        renderer.render(scene, camera);
      };
      frame = requestAnimationFrame(draw);
      setReady(true);

      dispose = () => {
        cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        visibility.disconnect();
        el.removeEventListener("pointermove", aim);
        el.removeEventListener("pointerdown", aim);
        el.removeEventListener("pointerleave", release);
        el.removeEventListener("pointercancel", release);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        view.remove();
      };
      if (cancelled) dispose();
    })().catch(() => {
      // any failure (blocked image, no WebGL …) simply leaves the still photo in place
    });

    return () => {
      cancelled = true;
      dispose();
    };
  }, [color, depth]);

  return (
    <div ref={host} className="cloud" data-ready={ready}>
      <img src={fallback} alt={alt} width={800} height={1200} fetchPriority="high" />
    </div>
  );
}
