// The view east from the Santa Fe Plaza over a plaster wall, lit as the sky lights it at an instant: the sky with
// its sun, moon and stars, the range in three bands of distance, and in front of them the wall, with a word in
// plaster standing on its parapet. The wall and the letters are a height field, and one sun, or moon, lights
// everything. The screens hung on the wall light it too, after dark.
//
// A picture is made in three steps on the graphics card. The first shapes the plaster: the wall down from the
// parapet, and the word (cast by plaster.js), whose letters can sink into it one by one. It is taken again only
// when something in it has moved. The second lights the plaster and draws the view behind it. The third adds the
// stars, each where the catalogue puts it.

import { SANTA_FE, lightAt } from "./sky.js";
import { BANDS, rockAt } from "./skyline.js";
import { luminance, skyPalette } from "./palette.js";
import { drawWord, shapeWord } from "./plaster.js";
import { LAND_FRAME } from "./land.js";

const RAD = Math.PI / 180;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const MOST_LETTERS = 12;
const MOST_LAMPS = 4;
const ALBEDO = [0.8, 0.79, 0.76];
const WALL_LIP = 8; // how far the parapet's rounded edge falls away, in CSS pixels
const GRAIN = 1.3; // how high the plaster's own unevenness stands, in CSS pixels
/** How much of a letter's height stands above the parapet; the rest is on the face of the wall. */
export const ABOVE = 0.88;

/* ---------- The shaders ---------- */

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const NOISE = `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`;

// The plaster: height in canvas pixels, how open to the sky, and how much of the pixel it covers.
const RELIEF = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uWord;
uniform vec4 uWordBox; // left and top of the word's picture when it stands in place, and its size
uniform int uCount;
uniform float uCuts[${MOST_LETTERS + 1}];
uniform vec2 uLetters[${MOST_LETTERS}]; // how far each letter has sunk, and how much of its foot is on the wall
uniform float uParapet;
uniform float uWobble[12];
uniform float uRatio;
uniform vec2 uSize;
out vec4 relief;
${NOISE}
void main() {
  vec2 p = gl_FragCoord.xy; // kept with the top row first, as the other two steps read it
  // The top of the wall is laid by hand, never quite straight, and rounds away like plaster over a coping.
  float t = clamp(p.x / uSize.x, 0.0, 1.0) * 11.0;
  int i = int(min(floor(t), 10.0));
  float f = t - float(i);
  float within = p.y - uParapet - mix(uWobble[i], uWobble[i + 1], f * f * (3.0 - 2.0 * f)) * uRatio;
  float wall = clamp(within + 0.5, 0.0, 1.0);
  float height = -${WALL_LIP.toFixed(1)} * uRatio * (1.0 - sin(clamp(within / (18.0 * uRatio), 0.0, 1.0) * 1.5707963));
  float shade = 0.0;
  float cover = wall;
  vec2 q = p - uWordBox.xy;
  if (uCount > 0 && q.x > 0.0 && q.x < uWordBox.z) {
    int here = 0;
    for (int j = 1; j < uCount; j++) if (q.x >= uCuts[j]) here = j;
    // Between two letters the shade at their feet belongs a little to both.
    float foot = uLetters[here].y;
    float edge = uWordBox.w * 0.09;
    if (here > 0) foot = mix(mix(uLetters[here - 1].y, foot, 0.5), foot, smoothstep(0.0, edge, q.x - uCuts[here]));
    if (here < uCount - 1) foot = mix(foot, mix(uLetters[here + 1].y, foot, 0.5), smoothstep(edge, 0.0, uCuts[here + 1] - q.x));
    // The letter that stands here, and its neighbours, which may lean over into its place.
    for (int k = max(here - 1, 0); k <= min(here + 1, uCount - 1); k++) {
      float y = q.y - uLetters[k].x;
      if (y <= 0.0 || y >= uWordBox.w) continue;
      vec4 word = texture(uWord, vec2(q.x, y) / uWordBox.zw);
      if (abs(word.a - float(k)) > 0.5) continue;
      float keep = mix(1.0, uLetters[k].y, wall);
      height = mix(height, max(height, word.r * keep), smoothstep(0.0, uRatio, word.r * keep));
      shade = max(shade, word.g * (word.b > 0.5 ? keep : mix(1.0, foot, wall)));
      cover = max(cover, word.b);
    }
  }
  // Troweled unevenness, in four sizes.
  vec2 g = vec2(p.x, p.y - uParapet) / uRatio;
  height += uRatio * (1.6 * (vnoise(g / 110.0 + 3.1) - 0.5) + 0.55 * (vnoise(g / vec2(57.0, 22.0) + 11.7) - 0.5)
    + 0.22 * (vnoise(g / vec2(12.6, 7.0) + 5.2) - 0.5) + 0.1 * (vnoise(g / 2.2 + 8.3) - 0.5));
  relief = vec4(height, 1.0 - shade, cover, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uRelief;
uniform sampler2D uRidge;
uniform vec2 uSize;
uniform float uGrid; // canvas pixels to each pixel drawn: 1 at rest, more while the light is moving
uniform float uRatio;
uniform float uHorizon;
uniform float uScale;
uniform float uAz0; // the azimuth at the left edge
uniform float uRidgeFrom; // and at the left end of the skyline, which reaches as far as the view can turn
uniform float uViewAz;
uniform vec2 uFeet; // the letters' feet, down the canvas, and how far the letters stand out
uniform vec3 uAlbedo;
uniform vec3 uKeyENU;
uniform vec3 uKeyWall;
uniform vec3 uKeyColor;
uniform vec3 uPeakColor;
uniform vec3 uAmbient;
uniform float uExposure;
uniform float uAlpen;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyUpper;
uniform vec3 uGlowColor;
uniform vec3 uGlowShape;
uniform vec3 uShadowColor;
uniform vec2 uShadowShape;
uniform vec3 uBeltColor;
uniform vec2 uBeltShape;
uniform vec3 uSunENU;
uniform vec3 uSunDisc;
uniform float uSunVis;
uniform vec4 uMoonPos;
uniform vec2 uMoonPhase;
uniform float uNight;
uniform sampler2D uLand0;
uniform sampler2D uLand1;
uniform sampler2D uLand2;
uniform sampler2D uLand3;
uniform vec4 uLandMix;
uniform float uLandOn;
uniform vec4 uLandFrame; // azimuth at the left edge, degrees across, altitude at the top edge, degrees down
uniform int uLamps;
uniform vec4 uLampBox[${MOST_LAMPS}];
uniform vec3 uLampColor[${MOST_LAMPS}];
out vec4 outColor;

const float RAD = 0.017453292519943295;
vec2 texel;
${NOISE}
vec3 enu(float azDeg, float altDeg) {
  float az = azDeg * RAD;
  float al = altDeg * RAD;
  return vec3(cos(al) * sin(az), cos(al) * cos(az), sin(al));
}
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 display(vec3 radiance) {
  return pow(aces(radiance * uExposure), vec3(1.0 / 2.2));
}

vec3 skyAt(vec3 d, float alt, float az) {
  float t = pow(clamp(alt / 16.0, 0.0, 1.0), 0.7);
  vec3 c = mix(uSkyHorizon, uSkyUpper, t);
  // Twilight glows in a band along the horizon under the sun; by day the glare gathers round the sun itself.
  float g = acos(clamp(dot(d, uSunENU), -1.0, 1.0)) / RAD;
  float sunAz = atan(uSunENU.x, uSunENU.y) / RAD;
  float sunAlt = asin(clamp(uSunENU.z, -1.0, 1.0)) / RAD;
  float da = abs(mod(az - sunAz + 180.0, 360.0) - 180.0);
  float band = exp(-pow(da / uGlowShape.y, 2.0)) * exp(-max(alt - max(sunAlt, 0.0), 0.0) / uGlowShape.z);
  float glare = exp(-g / (uGlowShape.y * 0.35));
  float glow = uGlowShape.x * mix(band, glare, smoothstep(4.0, 15.0, sunAlt));
  c = mix(c, uGlowColor, clamp(glow, 0.0, 1.0));
  vec2 anti = -uSunENU.xy;
  float len = length(anti);
  if (len > 1e-4) {
    float cosA = dot(normalize(d.xy), anti / len);
    float side = exp(-pow(acos(clamp(cosA, -1.0, 1.0)) / RAD / 78.0, 2.0));
    float top = uShadowShape.y;
    float shade = (1.0 - smoothstep(top - 0.8, top + 0.8, alt)) * side * uShadowShape.x;
    c = mix(c, uShadowColor, shade);
    float y = (alt - top - uBeltShape.y) / uBeltShape.y;
    float belt = exp(-y * y) * side * uBeltShape.x * smoothstep(top - 0.4, top + 1.2, alt);
    c = mix(c, uBeltColor, clamp(belt, 0.0, 1.0));
  }
  return c;
}

/** The crest, the foothills and the near hills at an azimuth, and how much of the crest is bare rock. */
vec4 ridgeAt(float az) {
  float x = clamp((az - uRidgeFrom) * uScale - 0.5, 0.0, float(textureSize(uRidge, 0).x) - 1.001);
  int i = int(floor(x));
  return mix(texelFetch(uRidge, ivec2(i, 0), 0), texelFetch(uRidge, ivec2(i + 1, 0), 0), fract(x));
}

vec3 toViewer() { return -vec3(sin(uViewAz * RAD), cos(uViewAz * RAD), 0.0); }
vec3 screenRight() { return vec3(cos(uViewAz * RAD), -sin(uViewAz * RAD), 0.0); }

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amp * vnoise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    amp *= 0.5;
  }
  return sum;
}

// A slope's normal: its mean faces the viewer and tilts up; the relief of ridges and gullies, from the gradient
// of a noise height field in (azimuth, altitude), turns it left, right, up and down.
vec3 terrainNormal(vec2 q, float strength, out float height) {
  float e = 0.12;
  height = fbm(q);
  float hx = fbm(q + vec2(e, 0.0)) - height;
  float hy = fbm(q + vec2(0.0, e)) - height;
  vec3 r = screenRight();
  vec3 base = normalize(toViewer() * 0.62 + vec3(0.0, 0.0, 0.78));
  vec3 up = normalize(cross(base, r));
  return normalize(base - (r * hx + up * hy) * (strength / e));
}

// Light on a slope: the key light where it reaches, the sky's light everywhere, then the air between.
vec3 lightSlope(vec3 albedo, vec3 n, float lit, vec3 light, vec3 haze, float hazeAmount) {
  float direct = max(dot(n, uKeyENU), 0.0);
  vec3 radiance = albedo * (light * direct * lit + uAmbient * (0.5 + 0.5 * n.z));
  float strength = clamp(dot(light, vec3(0.2126, 0.7152, 0.0722)) * direct * lit, 0.0, 1.0);
  return mix(display(radiance), haze, hazeAmount * (1.0 - 0.45 * strength));
}

// The high range: conifer forest, bare rock on the summits that clear the treeline, ridges and drainages.
vec3 rangeColor(float alt, float top, float rockiness, float az, vec3 haze) {
  float hf = clamp(alt / max(top, 0.3), 0.0, 1.0);
  float h;
  vec3 n = terrainNormal(vec2(az, alt * 1.15) / 0.55, 0.32, h);
  float rock = rockiness * smoothstep(0.78, 0.9, hf + 0.25 * (h - 0.5));
  float patchy = fbm(vec2(az, alt) / 0.18);
  vec3 forest = mix(vec3(0.05, 0.064, 0.052), vec3(0.085, 0.088, 0.07), patchy);
  vec3 albedo = mix(forest, vec3(0.2, 0.185, 0.165), rock);
  float lit = smoothstep(uAlpen - 0.035, uAlpen + 0.035, hf + 0.05 * (h - 0.5));
  // Haze thins where the light is strong: a sunlit range stands out, a shaded one sinks into the sky.
  return lightSlope(albedo, n, lit, uPeakColor, haze, 0.4);
}

// Pinon and juniper: dark, rounded, uneven crowns, scattered thick or thin over pale ground. Returns the cover
// and the crown's normal on screen (x right, y up, z toward the viewer), so each tree has a lit and a shaded side.
vec4 trees(vec2 q, float density, float radius, float aa) {
  vec2 i = floor(q);
  vec2 f = fract(q);
  vec4 best = vec4(0.0, 0.0, 0.0, 1.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(float(x), float(y));
      float k = hash12(c);
      if (k > density) continue;
      vec2 o = vec2(hash12(c + 17.1), hash12(c + 31.7)) * 0.8 + 0.1;
      float r = radius * (0.55 + 0.9 * hash12(c + 5.3) * hash12(c + 2.9));
      vec2 rel = (f - vec2(float(x), float(y)) - o) * vec2(1.0, 1.2);
      float lobes = 1.0 + 0.16 * sin(atan(rel.y, rel.x) * 3.0 + k * 40.0);
      float d = length(rel) * lobes;
      float cover = smoothstep(r + aa, r - aa, d);
      if (cover > best.x) {
        vec2 s = rel / max(r, 1e-3);
        best = vec4(cover, s, sqrt(max(1.0 - dot(s, s), 0.05)));
      }
    }
  }
  return best;
}

vec3 slopeColor(float alt, float top, float az, vec3 haze, float cell, float scale, float hazeAmount, float shadowLine, vec3 light) {
  float h;
  vec3 n = terrainNormal(vec2(az, alt * 1.2) / scale, 0.42, h);
  float clumps = fbm(vec2(az, alt) / (cell * 6.0));
  float density = mix(0.2, 0.92, smoothstep(0.28, 0.72, clumps));
  float aa = (1.0 / uScale) / cell;
  vec4 tree = trees(vec2(az, alt) / cell, density, 0.34, max(aa, 0.1));
  vec3 crown = normalize(screenRight() * tree.y + vec3(0.0, 0.0, 1.0) * tree.z + toViewer() * tree.w);
  n = normalize(mix(n, crown, tree.x * 0.85));
  vec3 ground = mix(vec3(0.11, 0.095, 0.078), vec3(0.15, 0.13, 0.102), fbm(vec2(az, alt) / (cell * 2.0)));
  vec3 albedo = mix(ground, vec3(0.04, 0.05, 0.036), tree.x * 0.88);
  float hf = clamp(alt / max(top, 0.3), 0.0, 1.0);
  float lit = smoothstep(shadowLine - 0.22, shadowLine + 0.22, hf + 0.2 * (h - 0.5));
  vec3 c = lightSlope(albedo, n, lit, light, haze, hazeAmount);
  // After dark, the lights of houses in the hills.
  if (uNight > 0.0) {
    vec2 q = vec2(az, alt) / (cell * 4.0);
    vec2 i = floor(q);
    float k = hash12(i + 91.7);
    if (k < 0.045 * (1.0 - hf)) {
      vec2 o = vec2(hash12(i + 3.1), hash12(i + 8.9)) * 0.8 + 0.1;
      float d = length((fract(q) - o) * cell * 4.0 * uScale);
      float glow = exp(-d * d / 1.2) + 0.25 * exp(-d / 3.0);
      c += vec3(1.0, 0.72, 0.42) * glow * uNight * (0.5 + 0.5 * hash12(i + 1.3));
    }
  }
  return c;
}

float heightAt(vec2 p) { return texture(uRelief, p * texel).r; }

float shadowAt(vec2 p, float h0) {
  float run = length(uKeyWall.xy);
  if (run < 1e-4 || uKeyWall.z <= 0.0) return 1.0;
  vec2 dir = uKeyWall.xy / run;
  // A light grazing the wall would lay shadows right across it; keep them to the length a camera would frame.
  float rise = max(uKeyWall.z, 0.22) / run;
  // Clear of the letters, only the plaster's own grain can stand in the light, and it stands low.
  float top = ${GRAIN.toFixed(1)} * uRatio;
  float under = p.y - uFeet.x;
  if (under <= 0.0 || (dir.y < 0.0 && h0 + (under / -dir.y) * rise < uFeet.y)) top = uFeet.y;
  float lit = 1.0;
  float t = 1.0 + fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743);
  for (int i = 0; i < 128; i++) {
    vec2 q = p + dir * t;
    if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) break;
    float ray = h0 + 0.35 + t * rise;
    if (ray > top) break;
    lit = min(lit, (ray - heightAt(q)) / (0.9 + t * 0.03));
    if (lit < 0.0) return 0.0;
    t += max(uGrid, t * 0.042);
  }
  return clamp(lit, 0.0, 1.0);
}

vec3 plasterColor(vec2 p, vec3 rel) {
  float h0 = rel.r;
  float hl = heightAt(p - vec2(1.0, 0.0));
  float hr = heightAt(p + vec2(1.0, 0.0));
  float hu = heightAt(p - vec2(0.0, 1.0));
  float hd = heightAt(p + vec2(0.0, 1.0));
  vec3 n = normalize(vec3((hl - hr) * 0.5, (hu - hd) * 0.5, 1.0));
  float direct = max(dot(n, uKeyWall), 0.0);
  float shadow = direct > 0.0 ? shadowAt(p, h0) : 0.0;
  // A wall takes the light of the half of the sky in front of it, more where its surface turns up, and light
  // thrown back up from the sunlit ground in front of it, more where it turns down.
  float sky = (0.8 - 0.3 * n.y) * rel.g;
  float bounce = 0.16 * max(uKeyENU.z, 0.0) * (0.6 + 0.4 * n.y) * rel.g;
  vec3 light = uKeyColor * (direct * shadow + bounce) + uAmbient * sky;
  // A lit screen a little way off the wall, throwing its colour along it.
  for (int i = 0; i < uLamps; i++) {
    vec2 to = clamp(p, uLampBox[i].xy, uLampBox[i].zw) - p;
    float d = length(to) / uRatio;
    vec3 way = normalize(vec3(to / uRatio, 40.0 + 0.6 * d));
    float falls = 0.4 * exp(-d / 34.0) + 0.42 * exp(-d / 120.0) + 0.18 * exp(-d / 330.0);
    light += uLampColor[i] * (max(dot(n, way), 0.0) * falls * rel.g);
  }
  return display(uAlbedo * light);
}

/** The sky, the sun and moon in it, and the land. */
vec3 viewAt(vec2 p) {
  float px = uGrid / uScale;
  float alt = (uHorizon - p.y) / uScale;
  float az = uAz0 + p.x / uScale;
  vec4 ridge = ridgeAt(az);
  float ground = smoothstep(ridge.x + 0.5 * px, ridge.x - 0.5 * px, alt);
  vec3 col = vec3(0.0);
  if (ground < 1.0) {
    vec3 d = enu(az, alt);
    col = skyAt(d, alt, az);
    float g = acos(clamp(dot(d, uSunENU), -1.0, 1.0)) / RAD;
    float disc = smoothstep(0.267 + 0.7 * px, 0.267 - 0.7 * px, g) * uSunVis;
    float halo = (exp(-g / 0.7) * 0.6 + exp(-g / 3.0) * 0.2) * uSunVis;
    col = mix(col, uSunDisc, disc);
    col += uSunDisc * halo * (1.0 - disc);
    if (uMoonPos.w > 0.0) {
      float rm = 0.259;
      float dAz = mod(az - uMoonPos.x + 180.0, 360.0) - 180.0;
      vec2 q = vec2(dAz * cos(uMoonPos.y * RAD), alt - uMoonPos.y) / rm;
      float rr = length(q);
      if (rr < 14.0) {
        vec2 limb = vec2(sin(uMoonPos.z), cos(uMoonPos.z));
        vec2 u = vec2(dot(q, limb), dot(q, vec2(-limb.y, limb.x)));
        float edge = 0.9 * px / rm;
        float inside = smoothstep(1.0 + edge, 1.0 - edge, rr);
        float term = (1.0 - 2.0 * uMoonPhase.x) * sqrt(max(1.0 - u.y * u.y, 0.0));
        float lit = smoothstep(term - 0.07, term + 0.07, u.x);
        vec3 face = mix(col + vec3(0.012, 0.014, 0.02), vec3(0.94, 0.93, 0.88), lit * uMoonPhase.y);
        col = mix(col, face, inside * uMoonPos.w);
        col += vec3(0.7, 0.76, 0.88) * exp(-max(rr - 1.0, 0.0) * 0.7) * 0.07 * uMoonPhase.x * uMoonPhase.y * uMoonPos.w * (1.0 - inside);
      }
      // After dark it lights the air a long way round itself.
      col += vec3(0.42, 0.5, 0.72) * (0.2 * exp(-rr / 9.0) + 0.13 * exp(-rr / 30.0)) * uMoonPhase.x * uNight * uMoonPos.w;
    }
  }
  if (ground <= 0.0) return col;

  // The photographs of the moment, or until they are here the land as drawn.
  vec3 land = vec3(0.0);
  float photo = 0.0;
  if (uLandOn > 0.0) {
    // Sample from just under the skyline, so the photograph's own sky never shows along the ridge.
    float sampleAlt = min(alt, ridge.x - max(1.5 * px, 0.05));
    vec2 uv = vec2((az - uLandFrame.x) / uLandFrame.y, (uLandFrame.z - sampleAlt) / uLandFrame.w);
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      photo = uLandOn;
      if (uLandMix.x > 0.0) land += uLandMix.x * texture(uLand0, uv).rgb;
      if (uLandMix.y > 0.0) land += uLandMix.y * texture(uLand1, uv).rgb;
      if (uLandMix.z > 0.0) land += uLandMix.z * texture(uLand2, uv).rgb;
      if (uLandMix.w > 0.0) land += uLandMix.w * texture(uLand3, uv).rgb;
    }
  }
  if (photo < 1.0) {
    vec3 haze = skyAt(enu(az, 0.4), 0.4, az);
    vec3 drawn = rangeColor(alt, ridge.x, ridge.w, az, haze);
    float c2 = smoothstep(ridge.y + 0.5 * px, ridge.y - 0.5 * px, alt);
    if (c2 > 0.0) drawn = mix(drawn, slopeColor(alt, ridge.y, az, haze, 0.1, 0.45, 0.26, uAlpen * 1.7, uPeakColor), c2);
    float c3 = smoothstep(ridge.z + 0.5 * px, ridge.z - 0.5 * px, alt);
    if (c3 > 0.0) drawn = mix(drawn, slopeColor(alt, ridge.z, az, haze, 0.26, 0.8, 0.1, uAlpen * 2.6, uKeyColor), c3);
    land = mix(drawn, land, photo);
  }
  return mix(col, land, ground);
}

void main() {
  texel = 1.0 / uSize;
  vec2 p = vec2(gl_FragCoord.x, floor(uSize.y / uGrid) - gl_FragCoord.y) * uGrid;
  vec4 rel = texture(uRelief, p * texel);
  float cover = clamp(rel.b, 0.0, 1.0);
  vec3 col = cover < 0.998 ? viewAt(p) : vec3(0.0);
  if (cover > 0.002) col = mix(col, plasterColor(p, rel.rgb), cover);
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  outColor = vec4(col + dither / 255.0, 1.0);
}`;

// The stars: turned from the catalogue's sky to the one over Santa Fe, raised by refraction, dimmed by the air.
const STAR_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 aStar;
in vec4 aLook; // magnitude, and a tint
uniform mat3 uTurn;
uniform vec2 uSize;
uniform float uHorizon;
uniform float uScale;
uniform float uAz0;
uniform float uGrid;
uniform float uRatio;
uniform float uLimit;
out vec3 vTint;
out float vAlpha;
out vec2 vAt;
const float RAD = 0.017453292519943295;
void main() {
  vec3 v = uTurn * aStar;
  float alt = asin(clamp(v.z, -1.0, 1.0)) / RAD;
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  if (alt < 0.0) return;
  alt += 1.02 / tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60.0;
  // The clear, thin air at 7,000 feet takes about a tenth of a magnitude for each thickness of it looked through.
  float up = sin(max(alt, 0.5) * RAD);
  float mag = aLook.x + 0.1 * (1.0 / (up + 0.025 * exp(-11.0 * up)) - 1.0);
  float over = uLimit - mag;
  if (over < 0.0) return;
  vec2 p = vec2(mod(atan(v.x, v.y) / RAD - uAz0, 360.0) * uScale, uHorizon - alt * uScale);
  if (p.x > uSize.x + 8.0 || p.y < -8.0) return;
  float bright = clamp(1.0 - (mag + 0.5) / 8.5, 0.0, 1.0);
  vAlpha = (0.3 + 0.7 * bright) * smoothstep(0.0, 1.8, over);
  vTint = mix(vec3(1.0), aLook.yzw, 0.4 + 0.4 * bright);
  vAt = p;
  gl_Position = vec4(p / uSize * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  gl_PointSize = max(uRatio * (3.0 + 9.0 * bright * bright) / uGrid, 2.0);
}`;

const STAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uRelief;
uniform sampler2D uRidge;
uniform vec2 uSize;
uniform float uHorizon;
uniform float uScale;
uniform float uAz0;
uniform float uRidgeFrom;
uniform float uStars;
uniform vec2 uClear; // down to here nothing shows, and from here on everything does: the links are up there
in vec3 vTint;
in float vAlpha;
in vec2 vAt;
out vec4 outColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float glow = exp(-r * r * 6.0) + 0.1 * max(1.0 - r, 0.0);
  float alt = (uHorizon - vAt.y) / uScale;
  int column = int((uAz0 - uRidgeFrom) * uScale + vAt.x);
  if (alt < texelFetch(uRidge, ivec2(clamp(column, 0, textureSize(uRidge, 0).x - 1), 0), 0).x) discard;
  float free = (1.0 - clamp(texture(uRelief, vAt / uSize).b, 0.0, 1.0)) * smoothstep(uClear.x, uClear.y, vAt.y);
  outColor = vec4(vTint * (glow * vAlpha * uStars * free), 0.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log || "shader did not compile");
  }
  return shader;
}

/** A linked program with its uniforms by name; arrays are under their plain names. */
function build(gl, vertex, fragment) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "program did not link");
  const u = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    u[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, name);
  }
  return { program, u };
}

/* ---------- The light at an instant ---------- */

// The Jemez Mountains stand about a degree above the western horizon; the sun leaves the city behind them.
const WEST_RIDGE = 0.9;
// The high peaks stand 1,700 m above the city and see the sun about 1.3 degrees longer.
const PEAK_DIP = 1.3;

const SUN = [[0, [1.0, 0.46, 0.24]], [3, [1.0, 0.6, 0.36]], [10, [1.0, 0.8, 0.6]], [25, [1.0, 0.93, 0.84]], [45, [1.0, 0.97, 0.92]]];
function sunlight(elevation) {
  let c = SUN[SUN.length - 1][1];
  if (elevation <= SUN[0][0]) c = SUN[0][1];
  else {
    for (let i = 1; i < SUN.length; i++) {
      if (elevation <= SUN[i][0]) {
        const [x0, c0] = SUN[i - 1];
        const [x1, c1] = SUN[i];
        const t = smoothstep(0, 1, (elevation - x0) / (x1 - x0));
        c = c0.map((v, k) => v + (c1[k] - v) * t);
        break;
      }
    }
  }
  return c;
}

const toENU = ({ azimuth, elevation }) => [
  Math.cos(elevation * RAD) * Math.sin(azimuth * RAD),
  Math.cos(elevation * RAD) * Math.cos(azimuth * RAD),
  Math.sin(elevation * RAD),
];

/** The wall faces a viewer who looks toward this azimuth: the high peaks, east-northeast of the Plaza. */
export const WALL_AZ = 60;

/** Everything the shaders need at an instant. */
export function lightingAt(date) {
  const light = lightAt(date);
  const { sun, moon } = light;
  const palette = skyPalette(sun.elevation);

  // Is the sun, or else the moon, the light? The site's model decides; the ridges decide whether it reaches.
  const keyIsSun = light.key === "sun";
  const key = keyIsSun ? sun : moon;
  const keyENU = toENU({ azimuth: key.azimuth, elevation: Math.max(key.elevation, 0.5) });
  const facingWest = Math.cos((key.azimuth - 260) * RAD) > 0;
  const reaches = keyIsSun ? smoothstep(WEST_RIDGE - 0.6, WEST_RIDGE + 0.9, sun.elevation) : 1;
  const local = facingWest ? reaches : 1;
  const peakSun = sun.elevation + PEAK_DIP;
  const afterglow = keyIsSun && facingWest ? smoothstep(3.5, 1.0, sun.elevation) : 0;
  const peakColor = keyIsSun
    ? sunlight(peakSun)
      .map((v, i) => v * [1, 0.66, 0.92][i] ** afterglow)
      .map((v) => v * smoothstep(-1.2, 2.2, peakSun) * 1.05 * (1 + 2.2 * afterglow))
    : light.color;

  // The wall faces the viewer: x to the right, y down the screen, z out of the wall.
  const view = WALL_AZ * RAD;
  const right = [Math.cos(view), -Math.sin(view), 0];
  const out = [-Math.sin(view), -Math.cos(view), 0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const facing = dot(keyENU, out);
  // Expose like a camera would: only a night without moonlight is lifted, enough to read the plaster by. A moon
  // still behind the mountains does nothing for the wall.
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const reach = luma(light.ambient) + luma(light.color) * smoothstep(-0.25, 0.05, facing);
  const exposure = 1.1 * clamp(0.06 / Math.max(reach, 1e-3), 1, 1.6);

  // The moon's bright limb faces the sun.
  const dAz = (sun.azimuth - moon.azimuth) * RAD;
  const limb = Math.atan2(
    Math.sin(dAz) * Math.cos(sun.elevation * RAD),
    Math.cos(moon.elevation * RAD) * Math.sin(sun.elevation * RAD) - Math.sin(moon.elevation * RAD) * Math.cos(sun.elevation * RAD) * Math.cos(dAz),
  );
  const moonVisible = smoothstep(-0.6, 0.4, moon.elevation);

  return {
    date,
    sun,
    moon,
    keyENU,
    keyWall: [dot(keyENU, right), -keyENU[2], facing],
    keyColor: light.color.map((v) => v * local),
    peakColor,
    ambient: light.ambient,
    exposure,
    // The shadow line on the far range: 0 when the foot is lit, 1 when the summits are in shade.
    alpen: keyIsSun && facingWest ? clamp((1.8 - sun.elevation) / 3.3, 0, 1.05) : 0,
    skyHorizon: palette.horizon,
    skyUpper: palette.upper,
    glow: palette.glow,
    glowShape: palette.glowShape,
    shadow: palette.shadow,
    shadowShape: palette.shadowShape,
    belt: palette.belt,
    beltShape: palette.beltShape,
    disc: palette.disc,
    sunENU: toENU(sun),
    sunVisible: smoothstep(-1.0, -0.2, sun.elevation),
    moonAt: [moon.azimuth, moon.elevation, limb],
    moonVisible,
    moonPhase: [moon.illumination, 0.42 + 0.58 * smoothstep(2, -6, sun.elevation)],
    stars: palette.stars,
    // As a long exposure would show them; a high, full moon still hides the faintest.
    starLimit: 8.4 - 1.1 * moon.illumination * smoothstep(0, 45, moon.elevation),
    night: smoothstep(-1.5, -7, sun.elevation),
  };
}

const BLENDED = [
  "keyENU", "keyWall", "keyColor", "peakColor", "ambient", "skyHorizon", "skyUpper", "glow", "glowShape", "shadow", "shadowShape",
  "belt", "beltShape", "disc", "sunENU",
];

/**
 * One light turning into another without the hours between: for a jump across the page, and for the step from
 * tonight to the night the page's day starts in. The moon and the stars go out and come back where they stand.
 */
export function mixLighting(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const lerp = (x, y) => x + (y - x) * t;
  const from = t < 0.5 ? a : b;
  const seen = Math.abs(1 - 2 * t);
  const mixed = { ...from };
  for (const name of BLENDED) mixed[name] = a[name].map((v, i) => lerp(v, b[name][i]));
  for (const name of ["exposure", "alpen", "night", "sunVisible"]) mixed[name] = lerp(a[name], b[name]);
  mixed.moonVisible = from.moonVisible * seen;
  mixed.stars = from.stars * seen;
  return mixed;
}

/** What the wall's flat face and the sky behind the links look like on screen, to choose the text's colour. */
export function surfaces(lit) {
  const aces = (x) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);
  const length = Math.hypot(...lit.keyWall) || 1;
  const direct = Math.max(lit.keyWall[2] / length, 0);
  const bounce = 0.16 * Math.max(lit.keyENU[2], 0) * 0.6;
  const wall = ALBEDO.map((a, i) => aces(a * (lit.keyColor[i] * (direct + bounce) + lit.ambient[i] * 0.8) * lit.exposure) ** (1 / 2.2));
  const sky = lit.skyUpper.map((u, i) => lit.skyHorizon[i] * 0.45 + u * 0.55);
  return { wall, sky, wallLight: luminance(wall), skyLight: luminance(sky) };
}

/** The sky's colour at a height and a bearing, worked out as the shader's skyAt does, for what borders on it. */
export function skyAt(lit, alt, az) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const d = toENU({ azimuth: az, elevation: alt });
  const sun = lit.sunENU;
  const sunAz = Math.atan2(sun[0], sun[1]) / RAD;
  const sunAlt = Math.asin(clamp(sun[2], -1, 1)) / RAD;
  const away = Math.acos(clamp(d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], -1, 1)) / RAD;
  const da = Math.abs(((((az - sunAz + 180) % 360) + 360) % 360) - 180);
  const [strength, spread, fall] = lit.glowShape;
  const band = Math.exp(-((da / spread) ** 2)) * Math.exp(-Math.max(alt - Math.max(sunAlt, 0), 0) / fall);
  const glare = Math.exp(-away / (spread * 0.35));
  const near = smoothstep(4, 15, sunAlt);
  let color = mix(lit.skyHorizon, lit.skyUpper, clamp(alt / 16, 0, 1) ** 0.7);
  color = mix(color, lit.glow, clamp(strength * (band + (glare - band) * near), 0, 1));

  const across = Math.hypot(sun[0], sun[1]);
  if (across < 1e-4) return color;
  const cos = -(d[0] * sun[0] + d[1] * sun[1]) / (Math.hypot(d[0], d[1]) * across);
  const side = Math.exp(-((Math.acos(clamp(cos, -1, 1)) / RAD / 78) ** 2));
  const [dark, top] = lit.shadowShape;
  color = mix(color, lit.shadow, (1 - smoothstep(top - 0.8, top + 0.8, alt)) * side * dark);
  const [pink, width] = lit.beltShape;
  const belt = Math.exp(-(((alt - top - width) / width) ** 2)) * side * pink * smoothstep(top - 0.4, top + 1.2, alt);
  return mix(color, lit.belt, clamp(belt, 0, 1));
}

/* ---------- The renderer ---------- */

/** Whether the browser says that there is no graphics card behind a context, only the computer itself. */
function drawnInSoftware(gl) {
  let name = gl.getParameter(gl.RENDERER);
  const more = /^WebKit/.test(name) && gl.getExtension("WEBGL_debug_renderer_info");
  if (more) name = gl.getParameter(more.UNMASKED_RENDERER_WEBGL);
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}

/** The scene on a canvas, or null where the browser can't draw it: at all or, but for `software`, without a graphics card. */
export function createScene(canvas, { software = false } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: !software });
  if (gl && !software && drawnInSoftware(gl)) return null;
  // The plaster is kept in half floats, which every current graphics card can draw into.
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;
  let shape;
  let paint;
  let sky;
  try {
    shape = build(gl, VERTEX, RELIEF);
    paint = build(gl, VERTEX, FRAGMENT);
    sky = build(gl, STAR_VERTEX, STAR_FRAGMENT);
  } catch (error) {
    console.error(error);
    return null;
  }

  const sheet = gl.createVertexArray();
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  for (const { program } of [shape, paint]) {
    const at = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  }

  // Seven numbers a star: where it is on the sky of the date, how bright, and its tint.
  const field = gl.createVertexArray();
  const starBuffer = gl.createBuffer();
  let starYear = null;
  let starCount = 0;
  gl.bindVertexArray(field);
  gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
  for (const [name, size, offset] of [["aStar", 3, 0], ["aLook", 4, 12]]) {
    const at = gl.getAttribLocation(sky.program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset);
  }
  let catalogue = null;
  function chart(date) {
    // The earth's axis turns too slowly to see within a year, so one chart lasts the year.
    const year = date.getUTCFullYear();
    if (year === starYear) return;
    starYear = year;
    const stars = catalogue.precessed(date);
    const values = new Float32Array(stars.length * 7);
    stars.forEach((star, i) => values.set([star.x, star.y, star.z, star.mag, ...catalogue.starColor(star.bv)], i * 7));
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
    starCount = stars.length;
  }

  const makeTexture = (filter = gl.LINEAR) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  };
  const use = (unit, texture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };
  const ridgeTexture = makeTexture(gl.NEAREST);
  const reliefFrame = gl.createFramebuffer();
  const softFrame = gl.createFramebuffer();
  let reliefTexture = null;
  let softTexture = null;
  // A pixel, so the samplers are complete before any photograph has arrived.
  const blank = makeTexture(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

  gl.useProgram(shape.program);
  gl.uniform1i(shape.u.uWord, 2);
  // The parapet's unevenness, the same on every visit.
  const wobble = new Float32Array(12);
  let state = 7919;
  for (let i = 0; i < 12; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    wobble[i] = (state / 4294967296 - 0.5) * 5;
  }
  gl.uniform1fv(shape.u.uWobble, wobble);
  gl.useProgram(paint.program);
  for (const [name, unit] of [["uRelief", 0], ["uRidge", 1], ["uLand0", 3], ["uLand1", 4], ["uLand2", 5], ["uLand3", 6]]) gl.uniform1i(paint.u[name], unit);
  gl.uniform3f(paint.u.uAlbedo, ...ALBEDO);
  gl.useProgram(sky.program);
  gl.uniform1i(sky.u.uRelief, 0);
  gl.uniform1i(sky.u.uRidge, 1);

  let camera = null; // the canvas's size and where it looks
  let shaped = ""; // what the plaster was last shaped for
  let laid = null; // the parapet the whole wall was last laid under
  let reach = 0; // how far above and below the parapet any word cast so far goes
  let last = null; // the last picture asked for
  const words = new Map(); // words already cast at this size
  const photos = new Map(); // photographs of the land on the card, by name, with how wide each is

  /**
   * The canvas has a size, `ratio` canvas pixels to a CSS pixel, and `scale` canvas pixels to a degree of the view,
   * which can turn between the azimuths `from` and `to`.
   */
  function resize({ width, height, ratio, scale, from, to }) {
    canvas.width = width;
    canvas.height = height;
    camera = { width, height, ratio, scale, from, to };
    for (const word of words.values()) gl.deleteTexture(word.texture);
    words.clear();
    shaped = "";
    laid = null;
    reach = 0;

    for (const texture of [reliefTexture, softTexture]) if (texture) gl.deleteTexture(texture);
    softTexture = null;
    reliefTexture = makeTexture();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reliefFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reliefTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const columns = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), Math.ceil((to - from) * scale) + 2);
    const ridge = new Float32Array(columns * 4);
    for (let x = 0; x < columns; x++) {
      const az = from + (x + 0.5) / scale;
      ridge.set([BANDS.crest(az), BANDS.foothills(az), BANDS.near(az), rockAt(az)], x * 4);
    }
    use(1, ridgeTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, columns, 1, 0, gl.RGBA, gl.FLOAT, ridge);
  }

  /** Somewhere to draw coarsely while things move; most graphics cards never need it. */
  function softly() {
    if (!softTexture) {
      softTexture = makeTexture();
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, camera.width, camera.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, softFrame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, softTexture, 0);
    }
    return softFrame;
  }

  function keep({ data, ...rest }) {
    const word = { ...rest, texture: makeTexture() };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, word.w, word.h, 0, gl.RGBA, gl.FLOAT, data);
    words.set(word.text, word);
    reach = Math.max(reach, word.h);
    return word;
  }

  /** The word in plaster at this size of canvas: cast once, and kept. `options` as for drawWord. */
  const cast = (text, options) => words.get(text) ?? keep(shapeWord(drawWord(text, options)));

  // A worker shapes words ahead of their need; if the browser will not have one, they are cast when they are needed.
  const orders = new Map();
  let caster = null;
  try {
    caster = new Worker(new URL("./plaster-worker.js", import.meta.url), { type: "module" });
    caster.addEventListener("message", ({ data: { id, word } }) => orders.get(id)(word));
    caster.addEventListener("error", () => {
      caster = null;
      for (const settle of orders.values()) settle(null);
    });
  } catch {
    // cast() does it all then.
  }

  /** Has a word cast without holding the page up. Resolves when it is ready, or when it is not going to be. */
  function castAhead(text, options) {
    if (!caster || words.has(text)) return Promise.resolve();
    const size = camera;
    const drawn = drawWord(text, options);
    return new Promise((done) => {
      const id = orders.size;
      orders.set(id, (word) => {
        if (word && size === camera && !words.has(text)) keep(word);
        done();
      });
      caster.postMessage({ id, drawn }, [drawn.alpha.buffer, drawn.owner.buffer]);
    });
  }

  /** Puts a photograph of the land on the card, in place of a smaller copy; false if the browser won't have it read. */
  function addPhoto(name, image) {
    const before = photos.get(name);
    if (before && before.width >= image.width) return true;
    const texture = makeTexture();
    try {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    } catch (error) {
      console.warn("the photographs of the land cannot be used here; showing the drawn land", error);
      gl.deleteTexture(texture);
      return false;
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    photos.set(name, { texture, width: image.width });
    if (before) gl.deleteTexture(before.texture);
    return true;
  }

  function shapePlaster({ parapet, word, letters }) {
    const { width, height, ratio } = camera;
    const key = `${parapet.toFixed(2)}|${word?.text}|${letters.map((l) => `${l[0].toFixed(2)},${l[1].toFixed(3)}`).join(";")}`;
    if (key === shaped) return;
    shaped = key;
    const { u } = shape;
    gl.useProgram(shape.program);
    gl.bindVertexArray(sheet);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reliefFrame);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(u.uSize, width, height);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform1f(u.uParapet, parapet);
    use(2, word?.texture ?? blank);
    gl.uniform1i(u.uCount, word ? word.text.length : 0);
    if (word) {
      gl.uniform4f(u.uWordBox, (width - word.width) / 2 - word.margin, parapet - ABOVE * word.cap - word.margin, word.w, word.h);
      const cuts = new Float32Array(MOST_LETTERS + 1).fill(1e6);
      cuts.set(word.cuts);
      gl.uniform1fv(u.uCuts, cuts);
      const sunk = new Float32Array(MOST_LETTERS * 2);
      letters.forEach((letter, i) => sunk.set(letter, i * 2));
      gl.uniform2fv(u.uLetters, sunk);
    }
    // Once the wall is laid, only the band the words stand in ever changes.
    if (laid === parapet) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, Math.floor(parapet - reach), width, Math.ceil(reach * 1.5));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    laid = parapet;
  }

  /**
   * Draws a picture. `lit`: the light (lightingAt). `az`: the azimuth at the middle of the canvas. `parapet` and
   * `horizon`: how far down the canvas each is. `rows`: the first and last row that can be seen.
   * `word` and `letters`: the word standing on the wall, and for each letter how far it has sunk and how much of
   * its foot shows. `land`: photographs by name with how much of each, and `landOn` how far they have faded in.
   * `lamps`: lit screens on the wall, their boxes and colours. `grid`: canvas pixels to each pixel drawn.
   * `clear`: where, down the canvas, stars start to show. `bare` leaves the wall out.
   */
  function draw(picture) {
    if (!camera || gl.isContextLost()) return;
    last = picture;
    const { lit, az = WALL_AZ, horizon, word = null, land = [], landOn = 1, lamps = [], grid = 1, clear = [0, 1], bare = false } = picture;
    const { width, height, ratio, scale, from } = camera;
    const az0 = az - width / scale / 2;
    const [first, end] = picture.rows ?? [0, height];
    const parapet = bare ? height * 4 : picture.parapet;
    shapePlaster({ parapet, word: bare ? null : word, letters: picture.letters ?? [] });

    const w = Math.floor(width / grid);
    const h = Math.floor(height / grid);
    gl.bindFramebuffer(gl.FRAMEBUFFER, grid > 1 ? softly() : null);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, Math.floor((height - end) / grid), w, Math.ceil((end - first) / grid) + 1);
    const { u } = paint;
    gl.useProgram(paint.program);
    gl.bindVertexArray(sheet);
    use(0, reliefTexture);
    use(1, ridgeTexture);
    gl.uniform2f(u.uSize, width, height);
    gl.uniform1f(u.uGrid, grid);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform1f(u.uHorizon, horizon);
    gl.uniform1f(u.uScale, scale);
    gl.uniform1f(u.uAz0, az0);
    gl.uniform1f(u.uRidgeFrom, from);
    gl.uniform1f(u.uViewAz, WALL_AZ);
    gl.uniform2f(u.uFeet, word ? parapet + (1 - ABOVE) * word.cap + 2 : -1e6, (word?.relief ?? 0) + GRAIN * ratio);

    const here = land.filter(([name, amount]) => amount > 0.001 && photos.has(name)).slice(0, 4);
    const sum = here.reduce((total, [, amount]) => total + amount, 0);
    const amounts = [0, 0, 0, 0];
    here.forEach(([name, amount], i) => {
      use(3 + i, photos.get(name).texture);
      amounts[i] = amount / sum;
    });
    for (let i = here.length; i < 4; i++) use(3 + i, blank);
    gl.uniform4f(u.uLandMix, ...amounts);
    gl.uniform1f(u.uLandOn, here.length ? landOn : 0);
    gl.uniform4f(u.uLandFrame, LAND_FRAME.azFrom, LAND_FRAME.azTo - LAND_FRAME.azFrom, LAND_FRAME.altTop, LAND_FRAME.altTop - LAND_FRAME.altBottom);

    const shining = lamps.filter((lamp) => lamp.color.some((v) => v > 0.001)).slice(0, MOST_LAMPS);
    gl.uniform1i(u.uLamps, shining.length);
    if (shining.length) {
      gl.uniform4fv(u.uLampBox, shining.flatMap((lamp) => lamp.box));
      gl.uniform3fv(u.uLampColor, shining.flatMap((lamp) => lamp.color));
    }

    const kw = lit.keyWall;
    const length = Math.hypot(...kw) || 1;
    gl.uniform3f(u.uKeyENU, ...lit.keyENU);
    gl.uniform3f(u.uKeyWall, kw[0] / length, kw[1] / length, kw[2] / length);
    gl.uniform3f(u.uKeyColor, ...lit.keyColor);
    gl.uniform3f(u.uPeakColor, ...lit.peakColor);
    gl.uniform3f(u.uAmbient, ...lit.ambient);
    gl.uniform1f(u.uExposure, lit.exposure);
    gl.uniform1f(u.uAlpen, lit.alpen);
    gl.uniform3f(u.uSkyHorizon, ...lit.skyHorizon);
    gl.uniform3f(u.uSkyUpper, ...lit.skyUpper);
    gl.uniform3f(u.uGlowColor, ...lit.glow);
    gl.uniform3f(u.uGlowShape, ...lit.glowShape);
    gl.uniform3f(u.uShadowColor, ...lit.shadow);
    gl.uniform2f(u.uShadowShape, ...lit.shadowShape);
    gl.uniform3f(u.uBeltColor, ...lit.belt);
    gl.uniform2f(u.uBeltShape, ...lit.beltShape);
    gl.uniform3f(u.uSunENU, ...lit.sunENU);
    gl.uniform3f(u.uSunDisc, ...lit.disc);
    gl.uniform1f(u.uSunVis, bare ? 0 : lit.sunVisible);
    gl.uniform4f(u.uMoonPos, ...lit.moonAt, bare ? 0 : lit.moonVisible);
    gl.uniform2f(u.uMoonPhase, ...lit.moonPhase);
    gl.uniform1f(u.uNight, lit.night);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!bare && catalogue && lit.stars > 0.01) {
      const turn = turnAt(lit.date);
      chart(lit.date);
      gl.useProgram(sky.program);
      gl.bindVertexArray(field);
      gl.uniformMatrix3fv(sky.u.uTurn, false, turn);
      gl.uniform2f(sky.u.uSize, width, height);
      gl.uniform1f(sky.u.uHorizon, horizon);
      gl.uniform1f(sky.u.uScale, scale);
      gl.uniform1f(sky.u.uAz0, az0);
      gl.uniform1f(sky.u.uRidgeFrom, from);
      gl.uniform1f(sky.u.uGrid, grid);
      gl.uniform1f(sky.u.uRatio, ratio);
      gl.uniform1f(sky.u.uLimit, lit.starLimit);
      gl.uniform1f(sky.u.uStars, lit.stars);
      gl.uniform2f(sky.u.uClear, ...clear);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.SCISSOR_TEST);
    if (grid > 1) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, softFrame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  /** Where the plaster stands in front of the view in the last picture, a cell for every third canvas pixel. */
  function cover() {
    const { width, height, ratio } = camera;
    const { parapet, word } = last;
    const step = 3;
    const w = Math.ceil(width / step);
    const h = Math.ceil(height / step);
    const alpha = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) {
      const t = clamp((x * step) / width, 0, 1) * 11;
      const i = Math.min(Math.floor(t), 10);
      const edge = parapet + (wobble[i] + (wobble[i + 1] - wobble[i]) * smoothstep(0, 1, t - i)) * ratio;
      for (let y = Math.max(0, Math.ceil(edge / step)); y < h; y++) alpha[y * w + x] = 255;
    }
    if (word) {
      const { mask } = word;
      const left = Math.round(((width - word.width) / 2 - word.margin) / step);
      const top = Math.round((parapet - ABOVE * word.cap - word.margin) / step);
      for (let y = 0; y < mask.h; y++) {
        for (let x = 0; x < mask.w; x++) if (mask.cells[y * mask.w + x] && y + top >= 0 && y + top < h) alpha[(y + top) * w + x + left] = 255;
      }
    }
    return { w, h, step, alpha };
  }

  // A small copy of the picture, `target` pixels wide, for whatever wants to look at what was drawn (track.js).
  // The graphics card halves the canvas, averaging as it goes, then takes the last step to the width asked
  // for, and the copy is read back when the card has finished with it, so reading never holds the page up.
  let shrink = null;
  let reading = false;
  function snapshot(target = 300) {
    if (!last || reading || gl.isContextLost()) return Promise.resolve(null);
    const { width, height } = camera;
    draw(last); // the canvas keeps nothing once it has been shown
    const key = `${width}x${height}:${target}`;
    if (!shrink || shrink.key !== key) {
      if (shrink) {
        for (const level of shrink.levels) {
          gl.deleteFramebuffer(level.fbo);
          gl.deleteTexture(level.texture);
        }
      }
      const levels = [];
      let w = width;
      let h = height;
      // A texture unit of their own, so the scene's textures stay where the shader expects them.
      gl.activeTexture(gl.TEXTURE7);
      do {
        const halve = w / 2 >= target;
        h = Math.max(1, Math.round(halve ? h / 2 : (h * target) / w));
        w = Math.max(1, halve ? Math.round(w / 2) : target);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        levels.push({ fbo, texture, w, h });
      } while (w > target && levels.length < 6);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      shrink = { key, levels };
    }
    const { levels } = shrink;
    let from = null;
    let fw = width;
    let fh = height;
    for (const level of levels) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, level.fbo);
      gl.blitFramebuffer(0, 0, fw, fh, 0, 0, level.w, level.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      from = level.fbo;
      fw = level.w;
      fh = level.h;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    // A buffer of its own for each copy: the browser readies a buffer it has been asked to read pixels into,
    // and reading into the same one again throws that work away.
    const pack = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, fw * fh * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, fw, fh, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    reading = true;
    return new Promise((resolve) => {
      const started = performance.now();
      const poll = () => {
        const status = gl.isContextLost() ? gl.WAIT_FAILED : gl.clientWaitSync(sync, 0, 0);
        const waited = performance.now() - started;
        // Most cards are done within a frame or two. One that draws in software can take seconds: ask it less
        // often, and give up on it after ten.
        if (status === gl.TIMEOUT_EXPIRED && waited < 10000) {
          setTimeout(poll, waited < 250 ? 8 : 60);
          return;
        }
        reading = false;
        let data = null;
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          data = new Uint8Array(fw * fh * 4);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        }
        gl.deleteBuffer(pack);
        gl.deleteSync(sync);
        // Rows run from the bottom of the picture up, as the graphics card keeps them.
        resolve(data && { data, width: fw, height: fh });
      };
      setTimeout(poll, 0);
    });
  }

  return {
    resize,
    cast,
    castAhead,
    draw,
    addPhoto,
    hasPhoto: (name) => photos.has(name),
    /** The stars come as a file of their own, once the page has everything it opens with. */
    addStars(module) {
      catalogue = module;
    },
    snapshot,
    cover,
    /** Waits for the card to finish what it was given. */
    finish() {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    },
    camera: () => camera,
  };
}

/** How the catalogue's sky is turned over Santa Fe at an instant: to east, north and up, in columns. */
function turnAt(date) {
  const days = date.getTime() / 864e5 + 2440587.5 - 2451545;
  const T = days / 36525;
  const turn = (280.46061837 + 360.98564736629 * days + 0.000387933 * T * T + SANTA_FE.lon) * RAD;
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  const sl = Math.sin(SANTA_FE.lat * RAD);
  const cl = Math.cos(SANTA_FE.lat * RAD);
  return [-s, -sl * c, cl * c, c, -sl * s, cl * s, 0, cl, sl];
}
