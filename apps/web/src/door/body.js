// The live body on the door. It draws the same figure as the stills, from the same camera
// position, so it can take over from a still on the same pixels. All it knows is how to
// draw one frame: which piece of the scene to show, how far the figure is turned, and how
// lit the bone is. landing.js decides those and when to draw. It is a chunk of its own,
// with three.js, loaded after the first still is on screen.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

// ---------- the packed model (see tools/paraeus/pack.py) ----------

function steps(bytes, count) {
  // Undo "steps from the one before, zigzagged, low bytes then high bytes".
  const out = new Uint16Array(count);
  let last = 0;
  for (let i = 0; i < count; i += 1) {
    const zig = bytes[i] | (bytes[count + i] << 8);
    const step = zig & 1 ? -((zig + 1) >> 1) : zig >> 1;
    last = (last + step) & 65535;
    out[i] = last;
  }
  return out;
}

async function unpack(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`body: ${response.status}`);
  // The file is gzip. If the server already said so, the browser has unpacked it.
  let buffer = await response.arrayBuffer();
  const head = new Uint8Array(buffer, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    buffer = await new Response(stream).arrayBuffer();
  }
  const headerLength = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
  const base = 4 + headerLength;
  const meshes = {};
  for (const entry of header.meshes) {
    const count = entry.vertices;
    const positions = new Float32Array(count * 3);
    for (let axis = 0; axis < 3; axis += 1) {
      const values = steps(new Uint8Array(buffer, base + entry.position[axis], count * 2), count);
      const low = entry.min[axis];
      const span = (entry.max[axis] - low) / 65535;
      for (let i = 0; i < count; i += 1) positions[i * 3 + axis] = low + values[i] * span;
    }
    const packedNormals = new Int8Array(buffer, base + entry.normal, count * 3);
    const normals = new Int8Array(count * 3);
    for (let axis = 0; axis < 3; axis += 1) {
      for (let i = 0; i < count; i += 1) normals[i * 3 + axis] = packedNormals[axis * count + i];
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3, true));
    if (entry.shade !== undefined) {
      geometry.setAttribute("shade", new BufferAttribute(new Uint8Array(buffer, base + entry.shade, count), 1, true));
    }
    if (entry.uv !== undefined) {
      geometry.setAttribute("uv", new BufferAttribute(new Uint16Array(buffer, base + entry.uv, count * 2), 2, true));
    }
    geometry.setIndex(new BufferAttribute(steps(new Uint8Array(buffer, base + entry.index, entry.indices * 2), entry.indices), 1));
    meshes[entry.name] = geometry;
  }
  return { meshes, anchors: header.anchors };
}

function texture(url, wrapped = false) {
  return new Promise((resolve, reject) => {
    new TextureLoader().load(
      url,
      (loaded) => {
        if (wrapped) {
          // The vein picture is laid out the way glTF counts: from the top.
          loaded.flipY = false;
          loaded.anisotropy = 4;
        } else {
          loaded.minFilter = LinearFilter;
          loaded.generateMipmaps = false;
        }
        resolve(loaded);
      },
      undefined,
      reject,
    );
  });
}

// ---------- marble ----------

const SKIN_VERTEX = /* glsl */ `
attribute float shade;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vShade;
varying vec2 vUv;
void main() {
  vUv = uv;
  vLocal = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  // The camera never turns, so the world's normal is the camera's normal.
  vNormal = mat3(modelMatrix) * normal;
  vShade = shade;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SKIN_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uShade;   // a ball of the same stone in the niche's shade
uniform sampler2D uKey;     // the ball in the window's light alone
uniform sampler2D uVeins;   // the stone's own colour, veins and all, painted on the figure
uniform vec3 uStone;        // the stone without veins, which is what the ball is made of
uniform vec2 uJamb;         // the niche edge that shades the back, in x and z
uniform vec2 uWindow;       // the middle of the window, in x and z
uniform vec3 uGlowAt;
uniform vec3 uReach;
uniform float uCore;
uniform float uTight;
uniform vec3 uGlowColor;
uniform float uGlow;        // how lit the bone is, 0 to a little over 1
uniform float uSpread;      // how far the light has grown, 0 to 1
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vShade;

vec3 toLight(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  vec3 normal = normalize(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  vec2 at = normal.xy * 0.488 + 0.5;
  vec3 shade = toLight(texture2D(uShade, at).rgb);
  vec3 key = toLight(texture2D(uKey, at).rgb);

  // The niche's edge stands between the window and part of the figure. Where exactly
  // depends on where a point is, not on which way it faces, and it does not move.
  vec2 along = normalize(uJamb - uWindow);
  vec2 across = vec2(-along.y, along.x);
  vec2 from = vWorld.xz - uJamb;
  // The window is wide, so the edge is soft: about a hand's width on the back.
  float soft = 0.16;
  float lit = smoothstep(-soft, soft, dot(from, across));

  float open = mix(0.55, 1.0, vShade);
  vec3 color = shade * open + key * lit * mix(0.8, 1.0, vShade);
  // The ball has no veins. The figure's are laid over its light.
  color *= toLight(texture2D(uVeins, vUv).rgb) / uStone;

  // The bone's light on the skin: the same bell as in the stills, on the back only.
  vec3 away = (vLocal - uGlowAt) / (uReach * mix(0.35, 1.0, uSpread));
  float far = dot(away, away);
  float bell = exp(-far) + uCore * exp(-far * uTight * uTight);
  float back = 1.0 - smoothstep(-0.01, 0.07, vLocal.z - uGlowAt.z);
  color += uGlowColor * (uGlow * bell * back);

  gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
}`;

const BONE_VERTEX = /* glsl */ `
varying vec3 vNormal;
void main() {
  vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

const BONE_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uShow;
varying vec3 vNormal;
void main() {
  // Brighter where it faces us, so it has a shape and not only an outline.
  float facing = 0.35 + 0.65 * abs(normalize(vNormal).z);
  gl_FragColor = vec4(uColor * facing * uShow, 1.0);
}`;

/**
 * @param {{ canvas: HTMLCanvasElement, scene: object, body: string, shade: string, key: string, veins: string }} options
 */
export async function start({ canvas, scene: shots, body: bodyUrl, shade: shadeUrl, key: keyUrl, veins: veinsUrl }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  const [model, shadeMap, keyMap, veinMap] = await Promise.all([unpack(bodyUrl), texture(shadeUrl), texture(keyUrl), texture(veinsUrl, true)]);

  const camera = new PerspectiveCamera();
  camera.position.set(shots.camera.x, shots.camera.y, shots.camera.z);
  camera.updateMatrixWorld();
  const near = 1.5;
  const far = 12;

  const scene = new Scene();
  // The figure turns around the app's own line, and starts with its back to us.
  const stand = new Group();
  stand.position.set(0, 0, shots.axisZ);
  const figure = new Group();
  figure.position.set(0, 0, -shots.axisZ);
  stand.add(figure);
  scene.add(stand);

  const l1 = model.anchors.anchor_L1;
  const glowAt = new Vector3(l1[0], l1[1], l1[2]);
  const skin = new ShaderMaterial({
    vertexShader: SKIN_VERTEX,
    fragmentShader: SKIN_FRAGMENT,
    uniforms: {
      uShade: { value: shadeMap },
      uKey: { value: keyMap },
      uJamb: { value: new Vector2(shots.jamb.x, shots.jamb.z) },
      uWindow: { value: new Vector2(shots.window.x, shots.window.z) },
      uGlowAt: { value: glowAt.clone() },
      uReach: { value: new Vector3(...shots.glow.reach) },
      uCore: { value: shots.glow.core },
      uTight: { value: shots.glow.coreTight },
      uGlowColor: { value: new Color(0.03, 0.25, 0.15) },
      uGlow: { value: 1 },
      uSpread: { value: 1 },
      uVeins: { value: veinMap },
      uStone: { value: new Vector3(...shots.stone) },
    },
  });
  figure.add(new Mesh(model.meshes.body, skin));

  const bone = (geometry, color) => {
    const material = new ShaderMaterial({
      vertexShader: BONE_VERTEX,
      fragmentShader: BONE_FRAGMENT,
      uniforms: { uColor: { value: new Color(...color) }, uShow: { value: 0 } },
      transparent: true,
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(geometry, material);
    // Two centimetres further in than in the app, as in the stills.
    mesh.position.z = 0.02;
    mesh.renderOrder = 2;
    figure.add(mesh);
    return material;
  };
  const vertebra = bone(model.meshes.L1, [0.05, 0.16, 0.11]);
  const column = bone(model.meshes.spine, [0.05, 0.06, 0.055]);

  let width = 0;
  let height = 0;
  const point = new Vector3();

  return {
    anchors: model.anchors,
    resize(cssWidth, cssHeight, ratio) {
      width = cssWidth;
      height = cssHeight;
      renderer.setPixelRatio(ratio);
      renderer.setSize(cssWidth, cssHeight, false);
    },
    /**
     * Draw one frame.
     * @param {{ left: number, right: number, top: number, bottom: number }} view the piece of the focus plane to show, in metres
     * @param {number} angle how far the figure is turned from back-to-us, in radians
     * @param {{ glow: number, spread: number, vertebra: number, column: number }} light
     */
    draw(view, angle, light) {
      const k = near / shots.distance;
      camera.projectionMatrix.makePerspective(
        (view.left - camera.position.x) * k,
        (view.right - camera.position.x) * k,
        (view.top - camera.position.y) * k,
        (view.bottom - camera.position.y) * k,
        near,
        far,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      stand.rotation.y = Math.PI + angle;
      stand.updateMatrixWorld(true);
      // How much of the back faces us: the bone does not show through the belly.
      const facing = Math.max(0, -Math.cos(Math.PI + angle));
      const through = facing * facing;
      skin.uniforms.uGlow.value = light.glow;
      skin.uniforms.uSpread.value = light.spread;
      vertebra.uniforms.uShow.value = light.vertebra * through;
      column.uniforms.uShow.value = light.column * through;
      renderer.render(scene, camera);
    },
    /** Where a point of the figure is on the canvas, in CSS pixels, and whether its side of the body faces us. */
    place(local, view, angle) {
      stand.rotation.y = Math.PI + angle;
      stand.updateMatrixWorld(true);
      point.set(local[0], local[1], local[2]).applyMatrix4(figure.matrixWorld);
      const scale = shots.distance / (camera.position.z - point.z);
      const x = camera.position.x + (point.x - camera.position.x) * scale;
      const y = camera.position.y + (point.y - camera.position.y) * scale;
      return {
        x: ((x - view.left) / (view.right - view.left)) * width,
        y: ((view.top - y) / (view.top - view.bottom)) * height,
        facing: -Math.cos(Math.PI + angle),
      };
    },
    lost(handler) {
      canvas.addEventListener("webglcontextlost", handler, { once: true });
    },
    /** Gives the graphics memory back when the door leaves the page. */
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
