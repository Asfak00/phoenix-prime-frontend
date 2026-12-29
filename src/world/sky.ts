import * as THREE from "three";
import { LIGHT, OUT_CLEAR, useEnv } from "./env";

/** Clouds are drawn once into a small picture, then only moved, so the sky costs almost nothing per frame. */
function cloudMap(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLRenderTarget(size, size / 2, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv;
    float h(vec2 p, float per){ p.x = mod(p.x, per); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h(i,per),h(i+vec2(1,0),per),f.x),mix(h(i+vec2(0,1),per),h(i+vec2(1,1),per),f.x),f.y); }
    float fbm(vec2 p, float per){ float a = 0.5, s = 0.0; for(int i=0;i<7;i++){ s += a*n(p,per); p *= 2.0; per *= 2.0; a *= 0.52; } return s; }
    void main(){
      vec2 p = vec2(vUv.x * 6.0, vUv.y * 7.0);
      vec2 w = vec2(fbm(p + 3.7, 6.0), fbm(p + 9.2, 6.0));
      float a = fbm(p + w * 1.3, 6.0);
      float wisps = fbm(vec2(vUv.x * 5.0, vUv.y * 26.0) + w * 2.2, 5.0);
      float up = fbm(p + w * 1.3 + vec2(0.0, 0.22), 6.0);
      float puff = smoothstep(0.46, 0.72, a);
      gl_FragColor = vec4(puff, smoothstep(0.44, 0.76, wisps), clamp((a - up) * 3.2 + 0.5, 0.0, 1.0), 1.0);
    }` });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  q.frustumCulled = false; s.add(q);
  renderer.setRenderTarget(target); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null);
  q.geometry.dispose(); m.dispose();
  return target;
}
export function makeSky(renderer: THREE.WebGLRenderer, small: boolean) {
  const clouds = cloudMap(renderer, small ? 1024 : 2048);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true,
    uniforms: { ...useEnv(), uClouds: { value: clouds.texture }, uDrift: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform sampler2D uClouds; uniform float uDrift; uniform vec3 uCloudLit, uCloudDark;
    ${LIGHT}
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main(){
      vec3 d = normalize(vDir); vec3 c = skyColor(d);
      float sun = dot(d, uSunDir);
      float disc = smoothstep(0.99968, 0.99985, sun);
      float moon = smoothstep(0.99955, 0.99968, sun);
      c += mix(uSunCol * disc * 9.0, vec3(0.95, 0.93, 1.0) * moon * 2.4, step(0.5, uNight));
      if (uNight > 0.05 && d.y > 0.0) {
        vec3 g = d * 170.0, id = floor(g); float s = hash(id);
        float star = step(0.9915, s) * smoothstep(0.45, 0.0, length(fract(g) - 0.5));
        c += vec3(1.0, 0.94, 0.86) * star * uNight * smoothstep(0.02, 0.25, d.y) * (0.6 + 0.4 * sin(uTime * 1.6 + s * 900.0)) * 3.4;
      }
      if (d.y > 0.0) {
        float el = asin(clamp(d.y, 0.0, 1.0));
        vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + uDrift, pow(el / 1.5708, 0.62));
        vec4 k = textureGrad(uClouds, vec2(uv.x * 2.0, uv.y), vec2(0.0008), vec2(0.0008));
        float cover = max(k.r * smoothstep(0.2, 0.42, uv.y) * 0.95, k.g * smoothstep(0.1, 0.2, uv.y) * smoothstep(0.8, 0.42, uv.y) * 0.85);
        float near = pow(max(sun, 0.0), 5.0);
        vec3 lit = mix(uCloudDark, uCloudLit, clamp(k.b * 0.75 + near * 0.5, 0.0, 1.0)) + uGlow * near * 0.35;
        c = mix(c, lit, cover * 0.9);
      }
      gl_FragColor = vec4(c, 0.0); ${OUT_CLEAR}
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 10;
  return { mesh, tick: (t: number) => { mat.uniforms.uDrift.value = 0.02 + t * 0.00045; }, dispose: () => { clouds.dispose(); mat.dispose(); mesh.geometry.dispose(); } };
}
