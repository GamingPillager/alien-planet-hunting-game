import * as THREE from 'three';

/**
 * PS2-to-PS3 Era Light Dithering Post-Process Material.
 * Applies a subtle 4x4 Bayer ordered dither and gentle color quantization
 * without crushing dark night visibility.
 */
export function createDitherPostMaterial(
  sceneTexture: THREE.Texture,
  width: number,
  height: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: sceneTexture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uDitherStrength: { value: 0.022 }, // Light dithering (PS2/PS3 feel without harsh noise)
      uColorSteps: { value: 38.0 }, // ~5.2-bit per channel retro warmth
      uNightLift: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uDitherStrength;
      uniform float uColorSteps;
      uniform float uNightLift;
      varying vec2 vUv;

      float bayer4x4(vec2 pos) {
        int x = int(mod(pos.x, 4.0));
        int y = int(mod(pos.y, 4.0));
        int idx = y * 4 + x;
        if (idx == 0) return 0.0 / 16.0;
        if (idx == 1) return 8.0 / 16.0;
        if (idx == 2) return 2.0 / 16.0;
        if (idx == 3) return 10.0 / 16.0;
        if (idx == 4) return 12.0 / 16.0;
        if (idx == 5) return 4.0 / 16.0;
        if (idx == 6) return 14.0 / 16.0;
        if (idx == 7) return 6.0 / 16.0;
        if (idx == 8) return 3.0 / 16.0;
        if (idx == 9) return 11.0 / 16.0;
        if (idx == 10) return 1.0 / 16.0;
        if (idx == 11) return 9.0 / 16.0;
        if (idx == 12) return 15.0 / 16.0;
        if (idx == 13) return 7.0 / 16.0;
        if (idx == 14) return 13.0 / 16.0;
        return 5.0 / 16.0;
      }

      void main() {
        vec4 col = texture2D(tDiffuse, vUv);
        // Slight pixel-grid snap feel on 4x4 dither matrix at 0.75x pixel scale
        vec2 ditherCoord = floor(gl_FragCoord.xy * 0.75);
        float bayer = bayer4x4(ditherCoord) - 0.5;

        // Subtle night visibility lift so dark slopes stay readable
        vec3 lifted = col.rgb + vec3(0.015, 0.025, 0.038) * uNightLift;

        vec3 dithered = lifted + bayer * uDitherStrength;
        vec3 quantized = floor(dithered * uColorSteps + 0.5) / uColorSteps;
        gl_FragColor = vec4(clamp(quantized, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

export interface FloraShaderUniforms {
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWindStrength: { value: number };
  uCameraPos: { value: THREE.Vector3 };
}

/**
 * Patches a MeshStandardMaterial or MeshLambertMaterial so foliage:
 * 1) Sways naturally with wind (stronger near crown/tips)
 * 2) When `fadeNearCamera` is true (for hiding bushes/brush), smoothly becomes
 *    screen-door / alpha-transparent near the camera so it NEVER obscures FPS FOV!
 */
export function applyFloraWindAndCameraFade(
  material: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial,
  sharedUniforms: FloraShaderUniforms,
  options: { swayAmount: number; fadeNearCamera: boolean }
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uCameraPos = sharedUniforms.uCameraPos;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        varying vec3 vFloraWorldPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 floraWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          floraWorld = instanceMatrix * floraWorld;
        #endif
        floraWorld = modelMatrix * floraWorld;
        float swayHeight = clamp(position.y * 0.55, 0.0, 4.0);
        float phase = floraWorld.x * 0.22 + floraWorld.z * 0.19 + uTime * (1.6 + uWindStrength * 0.4);
        float wave = sin(phase) + 0.4 * sin(phase * 2.3 + 1.1);
        transformed.x += uWindDir.x * wave * ${options.swayAmount.toFixed(3)} * swayHeight * uWindStrength;
        transformed.z += uWindDir.y * wave * ${options.swayAmount.toFixed(3)} * swayHeight * uWindStrength;
        vFloraWorldPos = floraWorld.xyz;
        `
      );

    if (options.fadeNearCamera) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uCameraPos;
          varying vec3 vFloraWorldPos;
          `
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          float camDist = distance(vFloraWorldPos, uCameraPos);
          // Smoothly open up view inside hiding bushes (< 2.8m) without blocking FPS sightline
          if (camDist < 2.85) {
            float fade = clamp((camDist - 0.85) / 2.0, 0.0, 1.0);
            vec2 px = floor(gl_FragCoord.xy * 0.5);
            float checker = mod(px.x + px.y * 2.0, 4.0) / 4.0;
            if (fade < checker + 0.08) discard;
          }
          `
        );
    }
  };
}
