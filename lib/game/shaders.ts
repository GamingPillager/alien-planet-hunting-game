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
      uDitherStrength: { value: 0.008 }, // Subtle micro-dither (preserves crisp PBR gradients without banding)
      uColorSteps: { value: 96.0 },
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

      float luma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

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
        vec2 texel = 1.0 / max(uResolution, vec2(1.0));
        vec3 colC = texture2D(tDiffuse, vUv).rgb;

        // Lightweight single-pass FXAA-style edge smoothing for crisp faceted silhouettes
        vec3 colNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * texel).rgb;
        vec3 colNE = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * texel).rgb;
        vec3 colSW = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * texel).rgb;
        vec3 colSE = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * texel).rgb;

        float lC  = luma(colC);
        float lNW = luma(colNW);
        float lNE = luma(colNE);
        float lSW = luma(colSW);
        float lSE = luma(colSE);
        float lMin = min(lC, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lC, max(max(lNW, lNE), max(lSW, lSE)));
        float contrast = lMax - lMin;

        vec3 base = colC;
        if (contrast > 0.08) {
          vec3 avgDiag = (colNW + colNE + colSW + colSE) * 0.25;
          base = mix(colC, avgDiag, clamp((contrast - 0.08) * 1.4, 0.0, 0.42));
        }

        // Subtle single-tap emissive bloom halo on bright lights & bioluminescence
        vec2 bOff = texel * 2.75;
        vec3 b1 = max(texture2D(tDiffuse, vUv + vec2( bOff.x, 0.0)).rgb - vec3(0.76), vec3(0.0));
        vec3 b2 = max(texture2D(tDiffuse, vUv - vec2( bOff.x, 0.0)).rgb - vec3(0.76), vec3(0.0));
        vec3 b3 = max(texture2D(tDiffuse, vUv + vec2(0.0,  bOff.y)).rgb - vec3(0.76), vec3(0.0));
        vec3 b4 = max(texture2D(tDiffuse, vUv - vec2(0.0,  bOff.y)).rgb - vec3(0.76), vec3(0.0));
        vec3 bloom = (b1 + b2 + b3 + b4) * 0.22;

        // Subtle night visibility lift so dark facets stay readable
        vec3 color = base + bloom + vec3(0.015, 0.024, 0.036) * uNightLift;

        // Gentle filmic contrast & saturation pop matching stylized faceted PBR
        color = (color - 0.5) * 1.06 + 0.5;
        float finalL = luma(color);
        color = mix(vec3(finalL), color, 1.09);

        // Very subtle vignette framing
        vec2 q = vUv - 0.5;
        float vig = 1.0 - dot(q, q) * 0.16;
        color *= vig;

        // Subtle micro-dither to prevent dark gradient banding
        float bayer = bayer4x4(gl_FragCoord.xy) - 0.5;
        color += bayer * uDitherStrength;
        color = floor(color * uColorSteps + 0.5) / uColorSteps;
        gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

export interface WaterShaderUniforms {
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWindStrength: { value: number };
  uCameraPos: { value: THREE.Vector3 };
  uSunDir: { value: THREE.Vector3 };
  uMoonDir: { value: THREE.Vector3 };
  uDaylight: { value: number };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
}

/**
 * Animated Pandora-style bioluminescent liquid water shader:
 * - Multi-octave 3D vertex swells + high-frequency analytical fragment ripples
 * - Depth-based absorption (translucent aqua shallows -> rich abyssal teal-blue)
 * - Fresnel sky/aurora reflections & live Sun/Moon specular glints
 * - Animated underwater caustics and lapping shoreline foam
 */
export function createAlienWaterMaterial(
  uniforms: WaterShaderUniforms
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;

      varying float vDepth;
      varying float vWaveH;
      varying vec3 vWorldPos;
      varying vec3 vVertexNormal;

      float waveHeight(vec2 p, float t, vec2 wDir, float wStr) {
        vec2 d1 = normalize(wDir + vec2(0.25, 0.15));
        vec2 d2 = vec2(-d1.y, d1.x);
        float s1 = sin(dot(p, d1) * 0.42 + t * 1.65) * 0.042;
        float s2 = sin(dot(p, d2) * 0.68 - t * 1.25) * 0.028;
        float s3 = sin((p.x * 0.95 - p.y * 0.72) + t * 2.1) * 0.018;
        return (s1 + s2 + s3) * clamp(0.75 + wStr * 0.3, 0.75, 1.5);
      }

      void main() {
        vec4 worldBase = modelMatrix * vec4(position, 1.0);
        float shoreMask = smoothstep(-0.05, 0.85, aDepth);
        float h = waveHeight(worldBase.xz, uTime, uWindDir, uWindStrength) * shoreMask;

        // Analytical finite-difference normal for vertex swell tilt
        float eps = 0.45;
        float hx = waveHeight(worldBase.xz + vec2(eps, 0.0), uTime, uWindDir, uWindStrength) * shoreMask;
        float hz = waveHeight(worldBase.xz + vec2(0.0, eps), uTime, uWindDir, uWindStrength) * shoreMask;
        vVertexNormal = normalize(vec3(h - hx, eps, h - hz));

        vec3 displaced = position;
        displaced.y += h;
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);

        vDepth = aDepth;
        vWaveH = h;
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      uniform vec3 uCameraPos;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uDaylight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vDepth;
      varying float vWaveH;
      varying vec3 vWorldPos;
      varying vec3 vVertexNormal;

      float rippleSurface(vec2 p, float t, vec2 flow) {
        vec2 p1 = p + flow * (t * 0.72);
        vec2 p2 = p - vec2(-flow.y, flow.x) * (t * 0.48);
        float r = 0.0;
        r += sin(p1.x * 1.45 + p1.y * 0.85 + t * 1.9) * 0.42;
        r += cos(p2.x * 2.15 - p2.y * 1.75 - t * 2.3) * 0.30;
        r += sin(p1.x * 3.70 - p1.y * 2.95 + t * 3.1) * 0.16;
        r += cos(p2.x * 5.60 + p2.y * 4.85 - t * 3.8) * 0.09;
        return r;
      }

      float causticPattern(vec2 p, float t) {
        vec2 uv1 = p * 0.46 + vec2(t * 0.18, -t * 0.14);
        vec2 uv2 = p * 0.58 + vec2(-t * 0.15, t * 0.21);
        float a = sin(uv1.x * 2.4 + sin(uv1.y * 2.1 + t)) * cos(uv1.y * 2.5 - t * 0.8);
        float b = sin(uv2.x * 2.9 - cos(uv2.y * 2.2 - t)) * cos(uv2.y * 2.6 + t * 0.9);
        float web = 1.0 - abs(a + b) * 0.55;
        return pow(clamp(web, 0.0, 1.0), 4.2);
      }

      void main() {
        // Strictly discard dry-hill fragments buried below ground mesh
        if (vDepth < -0.18) discard;

        vec2 flow = normalize(uWindDir + vec2(0.35, 0.2));
        float eps = 0.12;
        float r0 = rippleSurface(vWorldPos.xz, uTime, flow);
        float rx = rippleSurface(vWorldPos.xz + vec2(eps, 0.0), uTime, flow);
        float rz = rippleSurface(vWorldPos.xz + vec2(0.0, eps), uTime, flow);

        float rippleAmp = 0.19 * smoothstep(-0.02, 0.55, vDepth);
        vec3 rippleN = normalize(vec3((r0 - rx) * rippleAmp, eps, (r0 - rz) * rippleAmp));
        vec3 N = normalize(mix(vVertexNormal, rippleN, 0.78));
        if (!gl_FrontFacing) N = -N;

        vec3 V = normalize(uCameraPos - vWorldPos);
        float NdotV = clamp(dot(N, V), 0.02, 1.0);
        float fresnel = pow(1.0 - NdotV, 3.1);

        // Depth-based liquid color absorption (aqua shallows -> deep sapphire/cobalt)
        float depthClean = max(0.0, vDepth);
        float deepFactor = 1.0 - exp(-depthClean * 0.78);
        vec3 shallowColor = mix(vec3(0.06, 0.34, 0.44), vec3(0.11, 0.52, 0.64), uDaylight);
        vec3 deepColor = mix(vec3(0.015, 0.09, 0.18), vec3(0.03, 0.18, 0.30), uDaylight);
        vec3 bodyColor = mix(shallowColor, deepColor, deepFactor);

        // Animated underwater caustics shimmering in shallow & mid-depth water
        float causticMask = smoothstep(0.03, 0.35, depthClean) * exp(-depthClean * 0.26);
        float caustics = causticPattern(vWorldPos.xz, uTime);
        bodyColor += vec3(0.10, 0.48, 0.58) * caustics * causticMask * 0.55;

        // Sky & bioluminescent aurora reflection on Fresnel grazing angles
        vec3 R = reflect(-V, N);
        float skyPitch = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 horizonReflect = mix(vec3(0.07, 0.18, 0.28), vec3(0.18, 0.34, 0.48), uDaylight);
        vec3 zenithReflect = mix(vec3(0.03, 0.10, 0.22), vec3(0.09, 0.22, 0.38), uDaylight);
        float auroraBand = 0.5 + 0.5 * sin(R.x * 5.0 + R.z * 3.5 + uTime * 0.25);
        vec3 auroraTint = vec3(0.08, 0.36, 0.42) * auroraBand * (1.0 - uDaylight * 0.45);
        vec3 skyColor = mix(horizonReflect, zenithReflect, skyPitch) + auroraTint;

        vec3 waterCol = mix(bodyColor, skyColor, clamp(0.14 + fresnel * 0.78, 0.0, 0.92));

        // Crisp Sun & Moon specular glints across moving wave ripples
        vec3 sunDir = normalize(uSunDir);
        vec3 moonDir = normalize(uMoonDir);
        float sunSpec = pow(max(dot(R, sunDir), 0.0), 96.0) * step(-0.08, sunDir.y);
        float moonSpec = pow(max(dot(R, moonDir), 0.0), 68.0) * step(-0.08, moonDir.y);
        waterCol += vec3(1.0, 0.92, 0.78) * sunSpec * (0.55 + uDaylight * 0.85);
        waterCol += vec3(0.55, 0.86, 1.0) * moonSpec * (0.85 - uDaylight * 0.35);

        // Animated lapping shoreline foam right along banks & islands
        float shoreZone = (1.0 - smoothstep(0.02, 0.52, depthClean)) * smoothstep(-0.03, 0.05, vDepth);
        float lapWave = sin(depthClean * 24.0 - uTime * 2.5 + r0 * 3.2);
        float foamEdge = smoothstep(0.28, 0.85, shoreZone + lapWave * 0.24 * shoreZone);
        float bankLine = smoothstep(0.14, 0.01, abs(depthClean - 0.06)) * (0.65 + 0.35 * sin(vWorldPos.x * 1.4 + vWorldPos.z * 1.2 + uTime * 2.2));
        float foam = clamp(foamEdge * 0.75 + bankLine * 0.55, 0.0, 1.0) * smoothstep(-0.02, 0.03, vDepth);
        vec3 foamColor = mix(vec3(0.52, 0.85, 0.96), vec3(0.84, 0.96, 1.0), 0.5 + 0.5 * uDaylight);
        waterCol = mix(waterCol, foamColor, foam * 0.88);

        // Gentle specular sparkle on taller wave crests
        float crestSparkle = smoothstep(0.035, 0.085, vWaveH) * (0.35 + 0.65 * max(0.0, r0));
        waterCol += vec3(0.32, 0.72, 0.84) * crestSparkle * 0.25;

        // Smooth shoreline alpha feathering -> rich translucent deep water
        float edgeAlpha = smoothstep(-0.02, 0.07, vDepth);
        float bodyAlpha = mix(0.56, 0.93, clamp(deepFactor * 0.75 + fresnel * 0.55, 0.0, 1.0));
        float finalAlpha = clamp(max(bodyAlpha, foam * 0.92) * edgeAlpha, 0.0, 0.97);

        // Apply scene exponential distance fog
        float dist = length(uCameraPos - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(waterCol, finalAlpha);
      }
    `,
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
