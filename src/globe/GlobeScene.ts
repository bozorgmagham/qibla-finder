import {
  BackSide, BufferGeometry, Color, ConeGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments,
  MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Topology } from 'topojson-specification';
import { mesh } from 'topojson-client';
import bordersUrl from 'world-atlas/countries-50m.json?url';
import earthUrl from '../assets/earth-blue-marble.jpg';
import { type Coordinates, EARTH_RADIUS_KM, toRadians } from '../lib/geo';
import { calculateQibla, centralAngle, destination, KAABA } from '../lib/qibla';
import { greatCircle, toVector } from './projection';

export const COLORS = { route: '#ff5a43', north: '#ffffff', kaaba: '#ffffff', atmosphere: '#8fe3e6' };

/** Heights above the surface, in Earth radii, that keep the overlays from flickering. */
const BORDER_LIFT = 1.0008;
const ROUTE_LIFT = 1.002;
const MARKER_LIFT = 1.0025;
const FIELD_OF_VIEW = 35;

/** HTML elements the scene keeps attached to points on the globe. */
export interface GlobeLabels {
  place: HTMLElement;
  kaaba: HTMLElement;
  north: HTMLElement;
}

interface Pinned {
  object: Group;
  /** Size in screen pixels, whatever the zoom. */
  pixels: number;
}

interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Everything drawn in WebGL. Knows nothing about React. */
export class GlobeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 20);
  private readonly controls: OrbitControls;
  private readonly route = new Group();
  private readonly kaabaMarker = marker(COLORS.kaaba, true);
  private readonly traveller = arrowHead(COLORS.kaaba);
  private readonly resizeObserver: ResizeObserver;
  private readonly calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private pinned: Pinned[] = [];
  private start: Coordinates = KAABA;
  private northEnd: Coordinates | null = null;
  /** Points on the drawn lines, which the labels should not cover. */
  private sketch: Coordinates[] = [];
  private frame = 0;
  private disposed = false;
  private flight: { from: Vector3; to: Vector3; began: number } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly labels: GlobeLabels,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const canvas = this.renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    container.prepend(canvas);

    this.camera.position.set(0, 0, 3.6);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.calmMotion;
    this.controls.minDistance = 1.06;
    this.controls.maxDistance = 6;
    this.controls.addEventListener('change', this.invalidate);
    this.controls.addEventListener('start', this.stopFlight);

    this.scene.add(earth(this.invalidate), atmosphere(), this.route, this.kaabaMarker, this.traveller);
    place(this.kaabaMarker, KAABA);
    this.traveller.visible = false;
    void this.loadBorders();

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();
  }

  /** Draws the route from a new place and turns the globe to show it. */
  setStart(start: Coordinates): void {
    this.start = start;
    this.traveller.visible = false;
    this.drawRoute();
    this.showRoute();
  }

  /** Turns and zooms so that the place, and the way to Makkah, face the viewer. */
  showRoute = (): void => {
    const angle = centralAngle(this.start, KAABA);
    const { bearing } = calculateQibla(this.start);
    // The midpoint, but no more than 40° away, which would push the starting place
    // to the rim. Longer routes lean as far as it takes to keep Makkah in sight.
    const halfView = Math.min(angle / 2, toRadians(MathUtils.clamp(MathUtils.radToDeg(angle) - 70, 40, 55)));
    const lookAt = bearing === null ? this.start : destination(this.start, bearing, halfView);
    const narrow = Math.min(1, this.camera.aspect);
    const reach = Math.sin(halfView) / Math.tan(toRadians(FIELD_OF_VIEW / 2)) / narrow;
    const whole = 3.75 / Math.max(0.5, narrow);
    const distance = MathUtils.clamp(Math.cos(halfView) + reach * 1.7, 1.12, whole);
    // Looking straight down on a pole would make "up" meaningless.
    this.flyTo(toVector({ lat: MathUtils.clamp(lookAt.lat, -65, 65), lon: lookAt.lon }, distance));
  };

  /** Shows the direction of travel at a point of the route, or hides it. */
  setTraveller(fraction: number): void {
    const { bearing } = calculateQibla(this.start);
    const wasVisible = this.traveller.visible;
    this.traveller.visible = bearing !== null && fraction > 0;
    if (bearing !== null && (fraction > 0 || wasVisible)) {
      const angle = centralAngle(this.start, KAABA) * Math.min(fraction, 0.9999);
      const here = destination(this.start, bearing, angle);
      const ahead = destination(this.start, bearing, angle + 1e-4);
      point(this.traveller, here, ahead);
      this.stopFlight();
      // Follow it once it nears the edge of the visible half.
      const facing = this.camera.position.clone().normalize().dot(toVector(here));
      if (facing < 0.7) {
        const target = this.camera.position.clone().normalize().lerp(toVector(here), 0.25).normalize();
        this.camera.position.copy(target.multiplyScalar(this.camera.position.length()));
      }
    }
    this.invalidate();
  }

  zoom(factor: number): void {
    const distance = this.camera.position.length();
    const next = MathUtils.clamp(1 + (distance - 1) * factor, this.controls.minDistance, this.controls.maxDistance);
    this.flyTo(this.camera.position.clone().setLength(next));
  }

  /** Turns the globe by whole degrees, for the keyboard. */
  turn(eastward: number, northward: number): void {
    this.stopFlight();
    const p = this.camera.position;
    const distance = p.length();
    const lat = MathUtils.radToDeg(Math.asin(p.y / distance));
    const lon = MathUtils.radToDeg(Math.atan2(-p.z, p.x));
    const scale = MathUtils.clamp(distance - 1, 0.1, 1);
    p.copy(toVector({ lat: MathUtils.clamp(lat + northward * scale, -85, 85), lon: lon + eastward * scale }, distance));
    this.invalidate();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    release(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------------ drawing

  private drawRoute(): void {
    release(this.route);
    this.route.clear();
    this.pinned = [
      { object: this.kaabaMarker, pixels: 11 },
      { object: this.traveller, pixels: 15 },
    ];
    this.northEnd = null;
    this.sketch = [];

    const { bearing, kind } = calculateQibla(this.start);
    const startMarker = marker(COLORS.route, false);
    place(startMarker, this.start);
    this.route.add(startMarker);
    this.pinned.push({ object: startMarker, pixels: 9 });
    if (bearing === null) return;

    const angle = centralAngle(this.start, KAABA);
    this.route.add(line(greatCircle(this.start, KAABA), COLORS.route, 4));
    this.sketch.push(...greatCircle(this.start, KAABA, 48));

    // Arrowheads all point the way of travel. The first and largest is the Qibla.
    const reach = Math.min(0.3, angle * 0.4);
    for (const [at, pixels] of [[reach, 17], [angle * 0.6, 10], [angle * 0.8, 10]]) {
      const head = arrowHead(COLORS.route);
      point(head, destination(this.start, bearing, at), destination(this.start, bearing, at + angle * 1e-3));
      this.route.add(head);
      this.pinned.push({ object: head, pixels });
    }

    // True north at the starting place, and the angle turned clockwise from it.
    const toPole = toRadians(90 - this.start.lat);
    if (kind !== 'pole') {
      const north = Math.min(reach, toPole);
      const spoke = (θ: number, length: number, n = 32) =>
        Array.from({ length: n + 1 }, (_, i) => destination(this.start, θ, (length * i) / n));
      this.route.add(line(spoke(0, north), COLORS.north, 2));
      const steps = Math.max(2, Math.ceil(bearing / 3));
      const arc = Array.from({ length: steps + 1 }, (_, i) =>
        destination(this.start, (bearing * i) / steps, north * 0.5));
      this.route.add(line(arc, COLORS.north, 2));
      this.sketch.push(...spoke(0, north, 6), ...arc.filter((_, i) => i % 4 === 0));
      this.northEnd = destination(this.start, 0, north);
    }
  }

  private async loadBorders(): Promise<void> {
    try {
      const topology = (await (await fetch(bordersUrl)).json()) as Topology;
      if (this.disposed) return;
      this.scene.add(borders(topology));
      this.invalidate();
    } catch {
      // The satellite picture still shows the continents without the outlines.
    }
  }

  private flyTo(target: Vector3): void {
    if (this.calmMotion) {
      this.camera.position.copy(target);
    } else {
      this.flight = { from: this.camera.position.clone(), to: target, began: performance.now() };
    }
    this.invalidate();
  }

  private stopFlight = (): void => {
    this.flight = null;
  };

  private advanceFlight(): void {
    if (!this.flight) return;
    const { from, to, began } = this.flight;
    const t = Math.min(1, (performance.now() - began) / 1400);
    const eased = MathUtils.smootherstep(t, 0, 1);
    const turn = new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
    const direction = from.clone().normalize().applyQuaternion(new Quaternion().slerp(turn, eased));
    this.camera.position.copy(direction.multiplyScalar(MathUtils.lerp(from.length(), to.length(), eased)));
    if (t === 1) {
      this.camera.position.copy(to);
      this.flight = null;
    } else {
      this.invalidate();
    }
  }

  private resize = (): void => {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  };

  /** Asks for one frame. Nothing is drawn while the globe is at rest. */
  private invalidate = (): void => {
    if (!this.frame && !this.disposed) this.frame = requestAnimationFrame(this.render);
  };

  private render = (): void => {
    this.frame = 0;
    this.advanceFlight();
    // Slower turning close to the surface, so a drag follows the finger.
    this.controls.rotateSpeed = MathUtils.clamp((this.camera.position.length() - 1) * 0.45, 0.03, 1);
    this.controls.update();
    this.camera.updateMatrixWorld();

    const pixel = (2 * Math.tan(toRadians(FIELD_OF_VIEW / 2))) / this.container.clientHeight;
    for (const { object, pixels } of this.pinned) {
      object.scale.setScalar(this.camera.position.distanceTo(object.position) * pixel * pixels);
    }
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private placeLabels(): void {
    const start = this.toScreen(this.start);
    const kaaba = this.toScreen(KAABA);
    const north = this.northEnd ? this.toScreen(this.northEnd) : { x: 0, y: 0, visible: false };
    const atKaaba = centralAngle(this.start, KAABA) * EARTH_RADIUS_KM < 0.02;
    const northShown = north.visible && Math.hypot(north.x - start.x, north.y - start.y) >= 18;

    const obstacles = [...this.sketch.map((p) => this.toScreen(p)).filter((p) => p.visible), start, kaaba];
    if (northShown) obstacles.push({ ...north, y: north.y - 12 });
    this.moveLabel(this.labels.north, { ...north, visible: northShown }, []);
    const taken = this.moveLabel(this.labels.place, start, obstacles);
    this.moveLabel(this.labels.kaaba, { ...kaaba, visible: kaaba.visible && !atKaaba }, obstacles, taken);
  }

  private toScreen(c: Coordinates): ScreenPoint {
    const at = toVector(c);
    const visible = this.camera.position.dot(at) > 1; // in front of the horizon
    at.project(this.camera);
    return {
      x: ((at.x + 1) / 2) * this.container.clientWidth,
      y: ((1 - at.y) / 2) * this.container.clientHeight,
      visible,
    };
  }

  /** Puts a label on the side of its point where it hides the least. */
  private moveLabel(label: HTMLElement, at: ScreenPoint, obstacles: ScreenPoint[], taken?: Box): Box | undefined {
    label.style.visibility = at.visible ? 'visible' : 'hidden';
    if (!at.visible) return undefined;
    const { offsetWidth: w, offsetHeight: h } = label;
    const { clientWidth: width, clientHeight: height } = this.container;
    const gap = obstacles.length ? 14 : 4;
    const above = { x: at.x - w / 2, y: at.y - h - gap };
    const sides = [
      above,
      { x: at.x - w / 2, y: at.y + gap },
      { x: at.x - w - gap, y: at.y - h / 2 },
      { x: at.x + gap, y: at.y - h / 2 },
    ];
    let best = { x: above.x, y: above.y, cost: Infinity };
    for (const side of obstacles.length ? sides : [above]) {
      const x = MathUtils.clamp(side.x, 8, Math.max(8, width - w - 8));
      const y = MathUtils.clamp(side.y, 8, Math.max(8, height - h - 8));
      const covered = obstacles.filter((p) => p.x > x - 6 && p.x < x + w + 6 && p.y > y - 6 && p.y < y + h + 6).length;
      const overlaps = taken && x < taken.x + taken.w + 4 && x + w + 4 > taken.x && y < taken.y + taken.h + 4 && y + h + 4 > taken.y;
      const cost = covered + (overlaps ? 1000 : 0);
      if (cost < best.cost) best = { x, y, cost };
    }
    label.style.transform = `translate(${best.x}px, ${best.y}px)`;
    return { x: best.x, y: best.y, w, h };
  }
}

// ------------------------------------------------------------ building blocks

function earth(onLoad: () => void): Mesh {
  const texture: Texture = new TextureLoader().load(earthUrl, onLoad);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return new Mesh(new SphereGeometry(1, 192, 96), new MeshBasicMaterial({ map: texture, color: new Color(1.5, 1.5, 1.5) }));
}

function atmosphere(): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { glow: { value: new Color(COLORS.atmosphere) } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal); vView = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 glow; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float rim = clamp(-dot(vNormal, vView), 0.0, 1.0);
        gl_FragColor = vec4(glow, pow(rim * 1.9, 2.5) * 0.55);
      }`,
  });
  return new Mesh(new SphereGeometry(1.09, 96, 48), material);
}

/** Coastlines and country borders. Long edges are split so they follow the sphere. */
function borders(topology: Topology): LineSegments {
  const lines = mesh(topology, topology.objects.countries as Parameters<typeof mesh>[1]);
  const positions: number[] = [];
  const onMapEdge = (p: number[]) => Math.abs(p[0]) > 179.99 || p[1] < -89.9;
  for (const path of lines.coordinates) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      // Skip the cut of the flat map along the date line. It is not a coast.
      if ((onMapEdge(a) && onMapEdge(b)) || Math.abs(b[0] - a[0]) > 180) continue;
      const steps = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])));
      for (let s = 0; s < steps; s++) {
        for (const t of [s / steps, (s + 1) / steps]) {
          const at = { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t };
          positions.push(...toVector(at, BORDER_LIFT).toArray());
        }
      }
    }
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new LineSegments(geometry, new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38 }));
}

function line(points: Coordinates[], color: string, width: number): Line2 {
  const geometry = new LineGeometry();
  geometry.setPositions(points.flatMap((p) => toVector(p, ROUTE_LIFT).toArray()));
  return new Line2(geometry, new LineMaterial({ color, linewidth: width }));
}

/** A dot with a ring, or for the Ka'bah a square with a ring. Lies flat, unit size. */
function marker(color: string, square: boolean): Group {
  const group = new Group();
  const flat = (inner: number, outer: number, segments: number, fill: string, order: number) => {
    const material = new MeshBasicMaterial({ color: fill, depthWrite: false, transparent: true });
    const ring = new Mesh(new RingGeometry(inner, outer, segments, 1, Math.PI / 4), material);
    ring.renderOrder = order;
    group.add(ring);
  };
  flat(0, 1, 48, square ? color : '#ffffff', 3);
  flat(0, 0.72, square ? 4 : 48, square ? '#11181a' : color, 4);
  return group;
}

function arrowHead(color: string): Group {
  const group = new Group();
  const cone = new Mesh(new ConeGeometry(0.62, 1.5, 24), new MeshBasicMaterial({ color }));
  cone.renderOrder = 2;
  group.add(cone);
  return group;
}

function place(object: Group, at: Coordinates): void {
  object.position.copy(toVector(at, MARKER_LIFT));
  object.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), toVector(at));
}

/** Aims an arrowhead, whose tip is along its own +Y, from one point to another. */
function point(object: Group, from: Coordinates, to: Coordinates): void {
  object.position.copy(toVector(from, ROUTE_LIFT));
  object.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), toVector(to).sub(toVector(from)).normalize());
}

function release(root: Group | Scene): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh || node instanceof LineSegments)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      if (material instanceof MeshBasicMaterial) material.map?.dispose();
      material.dispose();
    }
  });
}
