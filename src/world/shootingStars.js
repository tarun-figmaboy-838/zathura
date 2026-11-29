import * as THREE from 'three';
import { PIXEL_RATIO } from '../core/renderer.js';

// Shooting stars: now and then a thin bright streak slides across the far sky and burns out, like a
// meteor seen on a dark night. They sit far out on the star sphere (they follow the camera, so they
// never come closer), behind every planet and gate, and are only scenery: nothing to hit or dodge.
// Each one is a quad drawn between its tail and head at a fixed width in pixels: bright at the head,
// thinning and fading along the tail.
const DIST = 15000;               // just inside the star sphere (18 km); planets are within ~6.5 km
const POOL = 3;
const TINTS = [                    // white, blue-white, pale gold, a faint green (as real meteors)
  new THREE.Color(1, 1, 1), new THREE.Color(0.82, 0.9, 1), new THREE.Color(1, 0.9, 0.72), new THREE.Color(0.84, 1, 0.88),
];

const VERT = /* glsl */ `
  attribute float aT; attribute float aSide;
  uniform vec3 uHead, uTail; uniform vec2 uRes; uniform float uWidth;
  varying float vT; varying float vSide;
  void main() {
    vec4 h = projectionMatrix * modelViewMatrix * vec4(uHead, 1.0);
    vec4 t = projectionMatrix * modelViewMatrix * vec4(uTail, 1.0);
    if (h.w <= 0.0 || t.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vT = 0.0; vSide = 1.0; return; }   // behind the view
    vec2 d = (h.xy / h.w - t.xy / t.w) * uRes;
    vec2 n = normalize(vec2(-d.y, d.x) + vec2(1e-5, 0.0));
    vec4 p = mix(t, h, aT);
    float w = uWidth * mix(0.3, 1.0, aT);                 // the tail thins out
    p.xy += n * aSide * w / uRes * p.w;
    vT = aT; vSide = aSide;
    gl_Position = p;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uColor; uniform float uAlpha;
  varying float vT; varying float vSide;
  void main() {
    // clamped: interpolation can dip a hair below 0, and pow() of a negative is NaN (bloom would
    // spread it into a black block)
    float t = clamp(vT, 0.0, 1.0);
    float across = clamp(1.0 - vSide * vSide, 0.0, 1.0);  // soft edges
    float along = pow(t, 2.4);                            // fades toward the tail
    float head = smoothstep(0.86, 1.0, t) * 1.6;          // the burning head is brightest
    gl_FragColor = vec4(max(uColor * (along + head) * across * uAlpha, 0.0), 1.0);
  }`;

export class ShootingStars {
  constructor(scene) {
    this.items = [];
    this.next = 2.5;
    this.res = new THREE.Vector2(1, 1);
    for (let i = 0; i < POOL; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));   // unused: the shader places it
      geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 1]), 1));
      geo.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array([-1, 1, -1, 1]), 1));
      geo.setIndex([0, 2, 1, 1, 2, 3]);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uHead: { value: new THREE.Vector3() }, uTail: { value: new THREE.Vector3() }, uRes: { value: this.res },
          uWidth: { value: 2 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 },
        },
        vertexShader: VERT, fragmentShader: FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = -9;
      mesh.visible = false;
      scene.add(mesh);
      // dir: where it starts in the sky (unit); vel: its path across the sky (per second, at DIST)
      this.items.push({ mesh, mat, on: false, t: 0, life: 1, dir: new THREE.Vector3(), vel: new THREE.Vector3(), tail: 1 });
    }
  }

  // a new streak somewhere in the upper part of the view, falling at a slant to one side (near: a
  // second one beside it on a parallel path, as in a meteor shower)
  launch(camera, near = null) {
    const s = this.items.find((x) => !x.on);
    if (!s) return null;
    const R = THREE.MathUtils.randFloat;
    const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);   // view height per unit of distance
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    if (near) {
      s.dir.copy(near.dir).addScaledVector(_right, R(-0.12, 0.12) * viewH).addScaledVector(_up, R(0.02, 0.1) * viewH).normalize();
      s.vel.copy(near.vel).multiplyScalar(R(0.85, 1.15));
    } else {
      s.dir.set(R(-0.75, 0.75), R(0.05, 0.8), 0.5).unproject(camera).sub(camera.position).normalize();
      const side = Math.random() < 0.5 ? -1 : 1;
      const ang = THREE.MathUtils.degToRad(R(18, 55));
      s.vel.copy(_right).multiplyScalar(side * Math.cos(ang)).addScaledVector(_up, -Math.sin(ang))
        .multiplyScalar(viewH * R(0.32, 0.55));                       // crosses about a third of the view a second
    }
    s.life = R(0.45, 0.95);
    s.tail = viewH * R(0.07, 0.14);
    s.t = 0;
    s.on = true;
    s.mat.uniforms.uColor.value.copy(TINTS[Math.floor(Math.random() * TINTS.length)]).multiplyScalar(R(1.6, 2.4));
    s.mat.uniforms.uWidth.value = R(1.6, 2.4) * PIXEL_RATIO;
    s.mesh.visible = true;
    return s;
  }

  // allowed: false keeps new ones from starting (battles, the black hole); ones in flight finish
  update(dt, camera, allowed = true) {
    this.res.set(window.innerWidth * PIXEL_RATIO, window.innerHeight * PIXEL_RATIO);
    if (allowed && (this.next -= dt) <= 0) {
      this.next = THREE.MathUtils.randFloat(4, 9);
      const s = this.launch(camera);
      if (s && Math.random() < 0.2) this.pair = { s, at: THREE.MathUtils.randFloat(0.15, 0.5) };   // now and then two together
    }
    if (this.pair && (this.pair.at -= dt) <= 0) { this.launch(camera, this.pair.s); this.pair = null; }
    for (const s of this.items) {
      if (!s.on) continue;
      s.t += dt;
      const k = s.t / s.life;
      if (k >= 1) { s.on = false; s.mesh.visible = false; continue; }
      // flares up fast, burns, then fades out over the last third
      s.mat.uniforms.uAlpha.value = Math.min(1, s.t / 0.08) * (k > 0.66 ? 1 - (k - 0.66) / 0.34 : 1);
      const head = s.mat.uniforms.uHead.value.copy(s.dir).addScaledVector(s.vel, s.t).normalize();
      const len = Math.min(s.tail, s.vel.length() * s.t);                     // the tail grows as it falls
      s.mat.uniforms.uTail.value.copy(s.vel).normalize().multiplyScalar(-len).add(head).normalize();
      head.multiplyScalar(DIST).add(camera.position);
      s.mat.uniforms.uTail.value.multiplyScalar(DIST).add(camera.position);
    }
  }
}

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
