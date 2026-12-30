precision highp float;
attribute vec4 grain;
uniform vec2 size;
uniform float density;
uniform float time;
uniform float portrait;
uniform float light;
uniform vec3 cursor;
uniform vec2 drift;
varying lowp vec4 tint;

vec2 bezier(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float s = 1. - t;
  return a*s*s*s + 3.*b*s*s*t + 3.*c*s*t*t + d*t*t*t;
}

void main() {
  float t = (time + 4.) * .42;
  float seed = grain.z;
  float spread = grain.w;
  // Each thread has its own phase, but the two folds hold the sheaf together.
  float p = grain.y * 2. - 1.;
  float u = fract(grain.x + time * .027 + .015 * sin(2. * p + t));
  float a = sin(t + p * 1.3);
  float b = cos(t * .81 - p * 1.7);
  float v = p + .1 * sin(4. * p + t) + .05 * sin(9. * p - t);
  vec2 top = vec2(.46 + .21 * v + .055 * b, -.42 + .124 * v + .055 * a);
  vec2 foot = vec2(-.48 + .19 * v - .07 * a, .43 + .16 * v + .045 * b);
  vec2 pos;
  if (u < .33) {
    pos = bezier(
      vec2(-1.24, -.41 + .25 * v + .16 * a),
      vec2(-.6, -.22 - .18 * v - .23 * b),
      top - vec2(.22 + .03 * v, .52 - .20 * v),
      top, u / .33);
  } else if (u < .66) {
    pos = bezier(
      top, top + vec2(.16 + .025 * v, .34 - .14 * v + .11 * b),
      foot - vec2(-.14 + .08 * v, .42 + .18 * v - .14 * a),
      foot, (u - .33) / .33);
  } else {
    pos = bezier(
      foot, foot + vec2(-.15 + .10 * v, .62 - .18 * v),
      vec2(.48 + .35 * a, .044 + .38 * v + .12 * b),
      vec2(1.41, .55 - .37 * v - .14 * a),
      (u - .66) / .34);
  }

  float dust = pow(spread, 7.);
  float twist = u * 15. + t + 2. * p;
  pos += .034 * vec2(cos(twist), sin(twist * 1.19 + t));
  pos += .015 * sin(3. * t + p * 13. + 27. * u) * vec2(sin(u * 19.), cos(u * 17.));
  pos += dust * (.1 + .45 * seed) * vec2(cos(seed * 228. + t), sin(210. * seed - t));
  float radius = mix(min(size.x * .268, size.y * .421), min(size.x * .45, size.y * .298), portrait);
  vec2 center = size * mix(vec2(.706, .504), vec2(.5, .61), portrait);
  vec2 point = center + radius * pos + drift * (1. + .5 * v);

  vec2 delta = point - cursor.xy;
  float reach = clamp(radius * .47, 92., 224.);
  float push = cursor.z * exp(-dot(delta, delta) * 1.65 / (reach * reach));
  point += push * (delta * (.61 + .22 * p) + vec2(-delta.y, delta.x) * .35);
  point.y -= push * (14. + 32. * spread);

  float lit = .5 + .5 * cos(15. * u - 2.1 * p - t);
  float warmth = .5 + .5 * sin(u * 8. + 1.2 * v + t * .35);
  vec3 cool = mix(vec3(.64,.77,.66), vec3(.67,.56,.64), light);
  vec3 copper = mix(vec3(1., .52, .30), vec3(.36, .74, .94), light);
  vec3 color = mix(cool, copper, warmth);
  color += .14 * (lit + push);
  float alpha = (.056 + .144 * lit + .125 * push) * (.45 + .55 * seed);
  alpha *= smoothstep(0., .21, u) * (1. - smoothstep(.8, 1., u));
  alpha *= 1. - .57 * dust;
  tint = vec4(color, alpha);
  gl_Position = vec4((point / size - .5) * vec2(2., -2.), 0., 1.);
  gl_PointSize = max(1., density * (1.28 + .54 * seed + .39 * dust));
}
