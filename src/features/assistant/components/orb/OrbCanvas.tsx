import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { fragmentShader, vertexShader } from "@/features/assistant/components/orb/shaders";

/**
 * The WebGL half of the assistant orb, adapted from the ElevenLabs UI `Orb`
 * (https://ui.elevenlabs.io/docs/components/orb, MIT).
 *
 * Differences from the original: the noise texture is generated here instead of
 * being downloaded from a CDN (no network, no `@react-three/drei`), and the orb
 * can be held still for people who ask for reduced motion.
 */

export type AgentState = null | "thinking" | "listening" | "talking";

export type OrbCanvasProps = {
  colors: [string, string];
  agentState: AgentState;
  /** When given, the orb follows these 0–1 levels instead of its own animation. */
  getInputVolume?: () => number;
  getOutputVolume?: () => number;
  /** Draw one still frame and stop. */
  still?: boolean;
};

export default function OrbCanvas(props: OrbCanvasProps) {
  return (
    <Canvas
      frameloop={props.still ? "demand" : "always"}
      resize={{ debounce: 100 }}
      gl={{ alpha: true, antialias: true, premultipliedAlpha: true }}
    >
      <Scene {...props} />
    </Canvas>
  );
}

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

function splitmix32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^= t >>> 15) >>> 0) / 4294967296;
  };
}

/** A small tileable smooth-noise texture; stands in for the original Perlin image. */
function createNoiseTexture() {
  const size = 256;
  const random = splitmix32(7);
  const octaves = [8, 16, 32].map((period) => ({
    period,
    lattice: Float32Array.from({ length: period * period }, () => random()),
  }));
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const values = new Float32Array(size * size);
  let min = 1;
  let max = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let value = 0;
      let weight = 0;
      octaves.forEach(({ period, lattice }, index) => {
        const fx = (x / size) * period;
        const fy = (y / size) * period;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = (x0 + 1) % period;
        const y1 = (y0 + 1) % period;
        const tx = smooth(fx - x0);
        const ty = smooth(fy - y0);
        const top = lattice[y0 * period + x0] * (1 - tx) + lattice[y0 * period + x1] * tx;
        const bottom = lattice[y1 * period + x0] * (1 - tx) + lattice[y1 * period + x1] * tx;
        const amplitude = 1 / 2 ** index;
        value += (top * (1 - ty) + bottom * ty) * amplitude;
        weight += amplitude;
      });
      const normal = value / weight;
      values[y * size + x] = normal;
      min = Math.min(min, normal);
      max = Math.max(max, normal);
    }
  }
  // Stretched to the full range and lifted: the shader sizes the orb's lobes from these
  // values, and a darker texture leaves the orb mostly empty.
  const data = new Uint8Array(size * size * 4);
  values.forEach((value, index) => {
    const byte = Math.round((0.35 + 0.65 * ((value - min) / (max - min))) * 255);
    data.set([byte, byte, byte, 255], index * 4);
  });
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const isDark = () => document.documentElement.classList.contains("dark");

function createUniforms(colors: [string, string], still: boolean) {
  // A fixed seed whose lobes stay evenly spread, so the orb never opens a wide empty wedge.
  const random = splitmix32(1388);
  return {
    uColor1: new THREE.Uniform(new THREE.Color(colors[0])),
    uColor2: new THREE.Uniform(new THREE.Color(colors[1])),
    uOffsets: { value: Float32Array.from({ length: 7 }, () => random() * Math.PI * 2) },
    uPerlinTexture: new THREE.Uniform(createNoiseTexture()),
    uTime: new THREE.Uniform(0),
    uAnimation: new THREE.Uniform(0.1),
    uInverted: new THREE.Uniform(isDark() ? 1 : 0),
    uInputVolume: new THREE.Uniform(0),
    uOutputVolume: new THREE.Uniform(still ? 0.3 : 0),
    // A still orb never gets the frames to fade in, so it starts opaque.
    uOpacity: new THREE.Uniform(still ? 1 : 0),
  };
}

function Scene({ colors, agentState, getInputVolume, getOutputVolume, still = false }: OrbCanvasProps) {
  const { gl, invalidate } = useThree();
  const [uniforms] = useState(() => createUniforms(colors, still));
  // Always written through the material: the renderer owns its own copy of the uniforms.
  const material = useRef<THREE.ShaderMaterial>(null);
  const latest = useRef({ colors, agentState, getInputVolume, getOutputVolume });
  const target1 = useRef(new THREE.Color(colors[0]));
  const target2 = useRef(new THREE.Color(colors[1]));
  const input = useRef(0);
  const output = useRef(0);
  const speed = useRef(0.1);

  useEffect(() => {
    latest.current = { colors, agentState, getInputVolume, getOutputVolume };
    target1.current.set(colors[0]);
    target2.current.set(colors[1]);
  }, [colors, agentState, getInputVolume, getOutputVolume]);

  useEffect(() => () => uniforms.uPerlinTexture.value.dispose(), [uniforms]);

  useEffect(() => {
    const apply = () => {
      if (material.current) material.current.uniforms.uInverted.value = isDark() ? 1 : 0;
      invalidate();
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setTimeout(() => gl.forceContextRestore(), 1);
    };
    canvas.addEventListener("webglcontextlost", onContextLost, false);
    return () => canvas.removeEventListener("webglcontextlost", onContextLost, false);
  }, [gl]);

  useFrame((_, delta) => {
    const u = material.current?.uniforms;
    if (still || !u) return;
    const now = latest.current;
    u.uTime.value += delta * 0.5;
    if (u.uOpacity.value < 1) u.uOpacity.value = Math.min(1, u.uOpacity.value + delta * 2);

    let targetIn = 0;
    let targetOut = 0.3;
    if (now.getInputVolume || now.getOutputVolume) {
      targetIn = clamp01(now.getInputVolume?.() ?? 0);
      targetOut = clamp01(now.getOutputVolume?.() ?? 0);
    } else {
      const t = u.uTime.value * 2;
      if (now.agentState === "listening") {
        targetIn = clamp01(0.55 + Math.sin(t * 3.2) * 0.35);
        targetOut = 0.45;
      } else if (now.agentState === "talking") {
        targetIn = clamp01(0.65 + Math.sin(t * 4.8) * 0.22);
        targetOut = clamp01(0.75 + Math.sin(t * 3.6) * 0.22);
      } else if (now.agentState === "thinking") {
        const base = 0.38 + 0.07 * Math.sin(t * 0.7);
        const wander = 0.05 * Math.sin(t * 2.1) * Math.sin(t * 0.37 + 1.2);
        targetIn = clamp01(base + wander);
        targetOut = clamp01(0.48 + 0.12 * Math.sin(t * 1.05 + 0.6));
      }
    }

    input.current += (targetIn - input.current) * 0.2;
    output.current += (targetOut - output.current) * 0.2;
    const targetSpeed = 0.1 + (1 - (output.current - 1) ** 2) * 0.9;
    speed.current += (targetSpeed - speed.current) * 0.12;

    u.uAnimation.value += delta * speed.current;
    u.uInputVolume.value = input.current;
    u.uOutputVolume.value = output.current;
    u.uColor1.value.lerp(target1.current, 0.08);
    u.uColor2.value.lerp(target2.current, 0.08);
  });

  return (
    <mesh>
      <circleGeometry args={[3.5, 64]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        fragmentShader={fragmentShader}
        vertexShader={vertexShader}
        transparent
      />
    </mesh>
  );
}
