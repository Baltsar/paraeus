import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactElement } from "react";
import { Box3, Color, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { isBackPlace, placesOf, type Place } from "./places";
import { placeNear, type Projected } from "./threads";

// A neutral adult: a MakeHuman base mesh (CC0) with BodyParts3D bones
// (CC BY-SA 2.1 Japan) for the lumbar spine, pelvis and femurs fitted inside.
// Credits in public/models/ATTRIBUTION.md. Metres, feet at y = 0, facing +Z,
// the person's left is +X.
const MODEL_URL = "/models/body.glb";

type BoneName = "spine" | "L1" | "pelvis" | "femur_L" | "femur_R";

/** Auto turns to the back when the chosen place sits there. */
export type Facing = "auto" | "front" | "back";

type Anchor = {
  at: [number, number, number] | { node: string; mirror?: boolean };
  bones: BoneName[];
};

const anchors: Record<Place, Anchor> = {
  head: { at: [0, 1.59, 0.143], bones: [] },
  // A first estimate: the middle of the throat, on the skin of body.glb. From
  // 1.44 and up the front of the body is the chin, which is 5 cm further out.
  neck: { at: [0, 1.42, 0.086], bones: [] },
  chest: { at: [0, 1.27, 0.12], bones: [] },
  abdomen: { at: [0, 1.04, 0.13], bones: [] },
  // A first estimate as well: the lower belly, two REACH below the abdomen so
  // that neither takes the other's press.
  pelvis: { at: [0, 0.92, 0.13], bones: [] },
  "arm-left": { at: [0.22, 1.18, 0.03], bones: [] },
  "arm-right": { at: [-0.22, 1.18, 0.03], bones: [] },
  "hip-left": { at: { node: "anchor_hip_left" }, bones: ["femur_L", "pelvis"] },
  "hip-right": { at: { node: "anchor_hip_left", mirror: true }, bones: ["femur_R", "pelvis"] },
  "leg-left": { at: [0.138, 0.48, 0.092], bones: [] },
  "leg-right": { at: [-0.138, 0.48, 0.092], bones: [] },
  "spine-thoracic": { at: [0, 1.3, -0.08], bones: [] },
  "spine-lumbar": { at: { node: "anchor_L1" }, bones: ["spine", "L1", "pelvis"] },
};

const BODY_GREY = new Color("#c9cdbf");
const BONE = new Color("#efece5");
const VERDIGRIS = new Color("#3f6f5f");
const SKIN_SEEN_THROUGH = 0.22;
// What can be pressed around a place. A marker is too small for a finger, and
// any larger two places on the trunk would answer for each other.
const REACH = 0.06;
// The upright line the body turns around, through the middle of its head. The
// middle of its box is 7 cm in front of that, because the arms reach forward,
// and the body would swing around it and come closer from behind.
const AXIS_Z = 0.05;
// The smallest movement worth telling about, as a part of the canvas. The
// threads are drawn again for each one that is told.
const MOVED = 0.002;
// The smallest rest of a turn or a fade worth drawing. As an angle it is a
// quarter of a pixel at the hands, as a shade half a step of 255.
const UNSEEN = 0.002;
// How long one frame takes, in seconds.
const FRAME = 1 / 60;

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const hasMoved = (before: Projected, after: Projected): boolean =>
  (Object.keys(after) as Place[]).some((place) => {
    const from = before[place];
    const to = after[place];
    if (from === undefined || to === undefined) return from !== to;
    return Math.abs(from.x - to.x) > MOVED || Math.abs(from.y - to.y) > MOVED || from.away !== to.away;
  });

// A part of the way there. On its own that never arrives, and the body could
// never rest, so what nobody can see is the last step.
const eased = (from: number, to: number, part: number): number => {
  const next = from + (to - from) * part;
  return Math.abs(to - next) < UNSEEN ? to : next;
};

// The halo is light and no part of the place. A chosen one reaches further than
// REACH, and would take the press of the place beside it.
const isNotPressed = (): void => undefined;

type Tone = "chosen" | "clear" | "faint";

// How dense a marker and its halo are drawn. Faint ones let the skin show
// through, which is enough beside a chosen one but hard to see on its own.
const DENSITY: Record<Tone, { core: number; halo: number }> = {
  chosen: { core: 0.95, halo: 0.22 },
  clear: { core: 0.9, halo: 0.2 },
  faint: { core: 0.5, halo: 0.1 },
};

type MarkerProps = { position: Vector3; tone: Tone; still: boolean };

// A marker only shows where a place is and that it can be pressed. The press
// itself is read on the screen, in BodyModel, where a finger's reach is known.
const Marker = memo(function Marker({ position, tone, still }: MarkerProps): ReactElement {
  const strong = tone === "chosen";
  const halo = useRef<Mesh | null>(null);
  const canvas = useThree((three) => three.gl.domElement);
  const [pointed, setPointed] = useState(false);

  // As an effect, so that a marker that goes away under the pointer also puts
  // the cursor back.
  useEffect(() => {
    if (!pointed) return;
    canvas.style.cursor = "pointer";
    return () => {
      canvas.style.cursor = "";
    };
  }, [canvas, pointed]);

  useFrame(({ clock }) => {
    if (halo.current === null || still) return;
    // A slow breath on the chosen place; still otherwise.
    halo.current.scale.setScalar(strong ? 1 + Math.sin(clock.elapsedTime * 2.2) * 0.12 : 1);
  });
  const onPointerOver = (event: ThreeEvent<PointerEvent>): void => {
    event.stopPropagation();
    setPointed(true);
  };

  return (
    <group position={position} onPointerOver={onPointerOver} onPointerOut={() => setPointed(false)}>
      <mesh visible={false}>
        <sphereGeometry args={[REACH, 8, 8]} />
      </mesh>
      <mesh renderOrder={3}>
        <sphereGeometry args={[strong ? 0.03 : 0.022, 24, 24]} />
        <meshBasicMaterial color={VERDIGRIS} transparent opacity={DENSITY[tone].core} depthTest={false} />
      </mesh>
      <mesh ref={halo} renderOrder={2} raycast={isNotPressed}>
        <sphereGeometry args={[strong ? 0.07 : 0.042, 24, 24]} />
        <meshBasicMaterial color={VERDIGRIS} transparent opacity={DENSITY[tone].halo} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
});

type Loaded = {
  root: Group;
  skin: Mesh;
  bones: Map<BoneName, Mesh>;
  positions: Map<Place, Vector3>;
  center: Vector3;
  height: number;
  width: number;
};

type FigureProps = {
  gltf: GLTF;
  mentioned: Place[];
  lit: Place[];
  still: boolean;
  inView: boolean;
  facing: Facing;
  onProject: (points: Projected) => void;
};

function Figure({ gltf, mentioned, lit, still, inView, facing, onProject }: FigureProps): ReactElement {
  const turn = useRef<Group | null>(null);
  const stand = useRef<Group | null>(null);

  const loaded: Loaded = useMemo(() => {
    // A clone per canvas: three.js keeps an object in one scene only.
    const root: Group = gltf.scene.clone(true);
    root.updateMatrixWorld(true);
    const bones = new Map<BoneName, Mesh>();
    root.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      if (child.name === "body") {
        child.material = new MeshStandardMaterial({ color: BODY_GREY, roughness: 0.85, metalness: 0, transparent: true, opacity: 1 });
        return;
      }
      child.material = new MeshStandardMaterial({ color: BONE.clone(), roughness: 0.6, metalness: 0 });
      child.visible = false;
      bones.set(child.name as BoneName, child);
    });
    const skin = root.getObjectByName("body");
    if (!(skin instanceof Mesh)) throw new Error(`${MODEL_URL} has no mesh named "body".`);
    const box = new Box3().setFromObject(skin);
    const positions = new Map<Place, Vector3>();
    for (const [place, anchor] of Object.entries(anchors) as [Place, Anchor][]) {
      if (Array.isArray(anchor.at)) {
        positions.set(place, new Vector3(...anchor.at));
        continue;
      }
      const node = root.getObjectByName(anchor.at.node);
      if (node === undefined) continue;
      const point = node.getWorldPosition(new Vector3());
      if (anchor.at.mirror === true) point.x = -point.x;
      positions.set(place, point);
    }
    const size = box.getSize(new Vector3());
    return { root, skin, bones, positions, center: box.getCenter(new Vector3()), height: size.y, width: size.x };
  }, [gltf]);

  const getState = useThree((three) => three.get);
  const invalidate = useThree((three) => three.invalidate);
  const width = useThree((three) => three.size.width);
  const height = useThree((three) => three.size.height);
  // Before the next frame: a point seen by a camera that has not been moved yet
  // is a point in the wrong place.
  useLayoutEffect(() => {
    const camera = getState().camera;
    if (!(camera instanceof PerspectiveCamera)) return;
    const tangent = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max((loaded.height * 1.08) / tangent, (loaded.width * 1.2) / (tangent * camera.aspect));
    camera.position.set(0, 0, distance);
    camera.near = distance / 50;
    camera.far = distance * 10;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [getState, loaded.height, loaded.width, width, height]);

  // The bones of the chosen place show through the skin, in the source colour.
  const shown = new Set<BoneName>();
  for (const place of lit) for (const bone of anchors[place].bones) shown.add(bone);
  const seeThrough = shown.size > 0;
  const wantsBack = facing === "auto" ? lit.length > 0 && lit.every(isBackPlace) : facing === "back";

  // A frame is only drawn when someone asks for it, so everything that moves a
  // point, or wants to know where they are, asks.
  const litPlaces = lit.join();
  useEffect(() => {
    invalidate();
  }, [invalidate, litPlaces, facing, still, width, height, loaded, onProject]);
  useEffect(() => {
    if (inView) invalidate();
  }, [invalidate, inView]);

  const live = useRef<Loaded | null>(null);
  useEffect(() => {
    live.current = loaded;
  }, [loaded]);

  const told = useRef<{ by: FigureProps["onProject"]; points: Projected } | null>(null);
  const resting = useRef(true);
  useFrame(({ camera }, delta) => {
    const current = live.current;
    if (current === null || turn.current === null || stand.current === null) return;
    // Reduced motion, or a body that nobody sees: jump to the end state instead
    // of easing there. The points are then right at once, and so is the side
    // that the buttons say.
    const jump = still || !inView;
    // The clock has run on during a rest, and the turn that ends it would be over
    // in its first frame. What has passed is one frame.
    const passed = resting.current ? FRAME : delta;
    const ease = jump ? 1 : Math.min(1, passed * 5);

    const { rotation } = turn.current;
    const side = wantsBack ? Math.PI : 0;
    rotation.y = eased(rotation.y, side, jump ? 1 : Math.min(1, passed * 4));
    const skin = current.skin.material as MeshStandardMaterial;
    const opacity = seeThrough ? SKIN_SEEN_THROUGH : 1;
    skin.opacity = eased(skin.opacity, opacity, ease);
    skin.depthWrite = skin.opacity > 0.98;
    current.bones.forEach((bone, name) => {
      const on = shown.has(name);
      bone.visible = on && skin.opacity < 0.9;
      if (on) (bone.material as MeshStandardMaterial).color.lerp(name === "L1" || name.startsWith("femur") ? VERDIGRIS : BONE, ease);
    });
    // A chosen place breathes for as long as it is seen, which also lets its
    // bones take their colour. Everything else comes to an end, and then no more
    // frames are asked for.
    const breathing = !jump && lit.length > 0;
    resting.current = !breathing && rotation.y === side && skin.opacity === opacity;
    if (!resting.current) invalidate();

    // three updates these when it draws, which is after this. Without them the
    // points would be those of the frame before, and there may be no next one.
    turn.current.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const showsFront = Math.cos(turn.current.rotation.y) >= 0;
    const points: Projected = {};
    for (const [place, position] of current.positions) {
      const { x, y } = position.clone().applyMatrix4(stand.current.matrixWorld).project(camera);
      points[place] = { x: (1 + x) / 2, y: (1 - y) / 2, away: isBackPlace(place) === showsFront };
    }
    // Against what was told, not the frame before: a slow turn would otherwise
    // end without its last steps ever being told.
    if (told.current !== null && told.current.by === onProject && !hasMoved(told.current.points, points)) return;
    told.current = { by: onProject, points };
    onProject(points);
  });

  const { center } = loaded;
  return (
    <group ref={turn}>
      <group ref={stand} position={[-center.x, -center.y, -AXIS_Z]}>
        <primitive object={loaded.root} />
        {/* Only depth, before the skin: the nearest skin then hides the skin
            behind it. Without it the inside of the mouth shows as a face of its
            own when the skin is see-through, which a large body cannot hide.
            The bones are opaque and drawn before both. */}
        <mesh geometry={loaded.skin.geometry} renderOrder={-1}>
          <meshBasicMaterial colorWrite={false} transparent />
        </mesh>
        {[...loaded.positions.entries()].map(([place, position]) => {
          const isLit = lit.includes(place);
          if (!isLit && !mentioned.includes(place)) return null;
          const tone: Tone = isLit ? "chosen" : lit.length === 0 ? "clear" : "faint";
          return <Marker key={place} position={position} tone={tone} still={still} />;
        })}
      </group>
    </group>
  );
}

type BodyModelProps = {
  regions: string[];
  selected: string | null;
  facing: Facing;
  onProject: (points: Projected) => void;
  onPick: (place: Place) => void;
};

function Scene({ regions, selected, inView, facing, onProject }: Omit<BodyModelProps, "onPick"> & { inView: boolean }): ReactElement {
  // Loaded out here and not inside the canvas, which is a React tree of its own
  // that reports an error to the window even when a boundary takes care of it.
  const gltf = useLoader(GLTFLoader, MODEL_URL);
  const [still, setStill] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (): void => setStill(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const mentioned = regions.flatMap(placesOf);
  const lit = selected === null ? [] : placesOf(selected);

  // fiber would measure the canvas and draw again after every scroll, but a press
  // is told where it is on the canvas, wherever that is on the screen.
  return (
    <Canvas camera={{ position: [0, 0, 4], fov: 28 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }} frameloop="demand" resize={{ scroll: false }}>
      <hemisphereLight args={["#ffffff", "#8a8680", 1.6]} />
      <directionalLight position={[-2, 3.5, 3]} intensity={2.2} />
      <directionalLight position={[3, 2, -3]} intensity={0.9} />
      <Figure gltf={gltf} mentioned={mentioned} lit={lit} still={still} inView={inView} facing={facing} onProject={onProject} />
    </Canvas>
  );
}

/**
 * The body in 3D, as an illustration of the list of places beside it. The list
 * carries the content; this canvas is decoration. It tells where the places are
 * on it, and which one was pressed.
 */
export function BodyModel(props: BodyModelProps): ReactElement {
  const box = useRef<HTMLDivElement>(null);
  // Seen until the browser says otherwise: out of view the body does not turn
  // on arrival, it has turned.
  const [inView, setInView] = useState(true);
  useEffect(() => {
    if (box.current === null) return;
    const observer = new IntersectionObserver((changes) => setInView(changes.at(-1)?.isIntersecting ?? true));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // Where the places were in the last frame that was told, for a press to be read against.
  const { regions, selected, facing, onProject, onPick } = props;
  const shown = useRef<Projected>({});
  const project = useCallback(
    (points: Projected): void => {
      shown.current = points;
      onProject(points);
    },
    [onProject],
  );
  const press = (event: MouseEvent<HTMLDivElement>): void => {
    // Only the places that carry a marker: the body knows where the others are too.
    const marked = new Set<Place>([...regions.flatMap(placesOf), ...(selected === null ? [] : placesOf(selected))]);
    const points: Projected = {};
    for (const place of marked) {
      const point = shown.current[place];
      if (point !== undefined) points[place] = point;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const place = placeNear(points, { x: event.clientX - bounds.left, y: event.clientY - bounds.top }, bounds);
    if (place !== null) onPick(place);
  };

  return (
    <div ref={box} className="body-canvas" onClick={press}>
      <Suspense fallback={null}>
        <Scene regions={regions} selected={selected} facing={facing} onProject={project} inView={inView} />
      </Suspense>
    </div>
  );
}
