// Gemeinsame Shader-Bausteine der Bühne.

export const COMMON = /* glsl */ `
#define PI 3.141592653589793
#define TAU 6.283185307179586

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
vec3 hash31(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 57.0 + i.z * 113.0;
  return mix(mix(mix(hash11(n), hash11(n + 1.0), u.x),
                 mix(hash11(n + 57.0), hash11(n + 58.0), u.x), u.y),
             mix(mix(hash11(n + 113.0), hash11(n + 114.0), u.x),
                 mix(hash11(n + 170.0), hash11(n + 171.0), u.x), u.y), u.z);
}
float fbm2(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return s;
}
float sat(float x) { return clamp(x, 0.0, 1.0); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

/** Dunst: Je weiter weg, desto mehr verschwindet alles im Nachthimmel. */
export const FOG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
float fogAmount(float dist) {
  return 1.0 - exp(-dist * uFogDensity);
}
vec3 applyFog(vec3 col, float dist) {
  return mix(col, uFogColor, fogAmount(dist));
}
`;

/** Stern aus dem Logo als Abstandsfunktion (für Projektionen). Koordinaten etwa -1..1. */
export const STAR_SDF = /* glsl */ `
float sdStar(vec2 p) {
  // Zehn Eckpunkte des Logo-Sterns, auf Mitte und Einheitsgrösse gebracht (y nach oben).
  const int N = 10;
  vec2 v[10];
  v[0] = vec2( 0.238,  1.000);
  v[1] = vec2( 0.155,  0.199);
  v[2] = vec2( 0.722, -0.025);
  v[3] = vec2( 0.132, -0.189);
  v[4] = vec2( 0.120, -1.000);
  v[5] = vec2(-0.153, -0.299);
  v[6] = vec2(-0.722, -0.570);
  v[7] = vec2(-0.307,  0.030);
  v[8] = vec2(-0.646,  0.667);
  v[9] = vec2(-0.119,  0.338);
  float d = dot(p - v[0], p - v[0]);
  float s = 1.0;
  for (int i = 0, j = N - 1; i < N; j = i, i++) {
    vec2 e = v[j] - v[i];
    vec2 w = p - v[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  return s * sqrt(d);
}
`;
