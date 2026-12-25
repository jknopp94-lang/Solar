'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { analyzePlane, clipLineToPolygon, planeToWorld, type Building, type PlaneFrame } from '@/lib/roof3d/geometry';
import type { PlacedModule } from '@/lib/roof3d/layout';

export interface SceneProps {
  building: Building;
  modules: Record<string, PlacedModule[]>;
  disabled: Set<string>;
  selectedPlane: string | null;
  tileGrid: { planeId: string; coverWidthCm: number; gaugeCm: number } | null;
  /** Luftbild: URL und halbe Kantenlänge in Metern um den Nullpunkt */
  aerial: { url: string; halfSizeM: number } | null;
  aerialOnRoof: boolean;
  onSelectPlane: (id: string | null) => void;
  onToggleModule: (planeId: string, key: string) => void;
}

const MODULE_OFFSET = 0.12; // Abstand Modul–Dachhaut (Montagesystem)

function v3(p: { x: number; y: number; z: number }) {
  return new THREE.Vector3(p.x, p.y, p.z);
}

function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose?.();
  });
  g.clear();
}

function textSprite(text: string, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(2.2, 2.2, 1);
  return s;
}

export default function Scene3D(props: SceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    content: THREE.Group;
    aerialTex: { url: string; tex: THREE.Texture } | null;
    framedFor: Building | null;
  } | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Einmalig: Renderer, Kamera, Licht, Steuerung
  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfe3f2');
    const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 2000);
    camera.up.set(0, 0, 1);
    camera.position.set(-18, -28, 22);

    scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f7a', 1.4));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-20, -40, 60);
    scene.add(sun);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 5;
    controls.maxDistance = 200;

    const content = new THREE.Group();
    scene.add(content);
    ctxRef.current = { renderer, scene, camera, controls, content, aerialTex: null, framedFor: null };

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Klick (ohne Ziehen): Modul umschalten oder Dachfläche wählen
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(content.children, true).filter((h) => h.object.userData.kind);
      const hit = hits[0]?.object.userData as { kind: string; planeId: string; key?: string } | undefined;
      if (hit?.kind === 'module' && hit.key) propsRef.current.onToggleModule(hit.planeId, hit.key);
      else if (hit?.kind === 'roof') propsRef.current.onSelectPlane(hit.planeId);
      else propsRef.current.onSelectPlane(null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      disposeGroup(content);
      ctxRef.current?.aerialTex?.tex.dispose();
      controls.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      ctxRef.current = null;
    };
  }, []);

  // Inhalt neu aufbauen, wenn sich Modell, Module oder Auswahl ändern
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const { building, modules, disabled, selectedPlane, tileGrid, aerial, aerialOnRoof } = props;
    disposeGroup(ctx.content);
    const g = ctx.content;
    const gz = building.groundZ;

    // Luftbild-Textur (wird zwischengespeichert)
    let tex: THREE.Texture | null = null;
    if (aerial) {
      if (ctx.aerialTex?.url !== aerial.url) {
        ctx.aerialTex?.tex.dispose();
        const t = new THREE.TextureLoader().load(aerial.url);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        ctx.aerialTex = { url: aerial.url, tex: t };
      }
      tex = ctx.aerialTex!.tex;
    }
    const S = aerial?.halfSizeM ?? 40;
    const uvOf = (x: number, y: number) => [(x + S) / (2 * S), (y + S) / (2 * S)];

    // Boden
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2 * S, 2 * S),
      new THREE.MeshStandardMaterial(tex ? { map: tex, roughness: 1 } : { color: '#b9c4a8', roughness: 1 }),
    );
    ground.position.z = gz - 0.02;
    g.add(ground);
    if (!tex) {
      const grid = new THREE.GridHelper(2 * S, 2 * S / 5, '#8d9880', '#a3ad95');
      grid.rotation.x = Math.PI / 2;
      grid.position.z = gz - 0.01;
      g.add(grid);
    }

    // Nordpfeil
    const north = textSprite('N');
    north.position.set(0, S * 0.85, gz + 1.5);
    g.add(north);

    // Wände
    const fp = building.footprint;
    if (fp.length >= 3) {
      const pos: number[] = [];
      for (let i = 0; i < fp.length; i++) {
        const a = fp[i];
        const b = fp[(i + 1) % fp.length];
        const z0 = gz;
        const z1 = gz + building.wallHeight;
        pos.push(a.x, a.y, z0, b.x, b.y, z0, b.x, b.y, z1, a.x, a.y, z0, b.x, b.y, z1, a.x, a.y, z1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#eae6dc', side: THREE.DoubleSide, roughness: 0.9 })));
    }

    // Dachflächen
    const frames: Record<string, PlaneFrame> = {};
    for (const plane of building.roofPlanes) {
      const f = analyzePlane(plane);
      frames[plane.id] = f;
      const contour = f.outline.map((p) => new THREE.Vector2(p.x, p.y));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const pos: number[] = [];
      const uv: number[] = [];
      for (const p of f.outline) {
        const w = planeToWorld(f, p.x, p.y, 0);
        pos.push(w.x, w.y, w.z);
        uv.push(...uvOf(w.x, w.y));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(tris.flat());
      geo.computeVertexNormals();
      const selected = plane.id === selectedPlane;
      const mat = new THREE.MeshStandardMaterial({
        color: tex && aerialOnRoof ? '#ffffff' : '#a5533f',
        map: tex && aerialOnRoof ? tex : null,
        roughness: 0.85,
        side: THREE.DoubleSide,
        emissive: selected ? new THREE.Color('#f2b234') : new THREE.Color('#000000'),
        emissiveIntensity: selected ? 0.35 : 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { kind: 'roof', planeId: plane.id };
      g.add(mesh);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: selected ? '#f2b234' : '#3b2a24' }));
      g.add(edges);
    }

    // Module
    const moduleGeo = new THREE.BoxGeometry(1, 1, 1);
    const activeMat = new THREE.MeshStandardMaterial({ color: '#16233f', metalness: 0.4, roughness: 0.35 });
    const frameMat = new THREE.LineBasicMaterial({ color: '#c9d1dc' });
    const ghostMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false });
    for (const [planeId, list] of Object.entries(modules)) {
      const f = frames[planeId];
      if (!f) continue;
      const basis = new THREE.Matrix4().makeBasis(v3(f.u), v3(f.v), v3(f.normal));
      for (const m of list) {
        const off = disabled.has(`${planeId}|${m.key}`);
        const c = planeToWorld(f, m.u + m.w / 2, m.v + m.h / 2, MODULE_OFFSET);
        const mesh = new THREE.Mesh(moduleGeo, off ? ghostMat : activeMat);
        mesh.quaternion.setFromRotationMatrix(basis);
        mesh.position.copy(v3(c));
        mesh.scale.set(m.w, m.h, 0.04);
        mesh.userData = { kind: 'module', planeId, key: m.key };
        g.add(mesh);
        if (!off) {
          const box = new THREE.LineSegments(new THREE.EdgesGeometry(moduleGeo), frameMat);
          box.quaternion.copy(mesh.quaternion);
          box.position.copy(mesh.position);
          box.scale.copy(mesh.scale);
          g.add(box);
        }
      }
    }

    // Ziegelraster zum Abgleich mit dem Luftbild / der Zählung
    if (tileGrid && frames[tileGrid.planeId]) {
      const f = frames[tileGrid.planeId];
      const pts: number[] = [];
      const add = (a: { x: number; y: number }, b: { x: number; y: number }) => {
        const p = planeToWorld(f, a.x, a.y, 0.03);
        const q = planeToWorld(f, b.x, b.y, 0.03);
        pts.push(p.x, p.y, p.z, q.x, q.y, q.z);
      };
      const gu = tileGrid.coverWidthCm / 100;
      const gv = tileGrid.gaugeCm / 100;
      if (gu > 0.05 && gv > 0.05) {
        for (let v = 0; v <= f.slopeLengthM + 1e-6; v += gv) for (const [a, b] of clipLineToPolygon(f.outline, 'v', v)) add(a, b);
        for (let u = 0; u <= f.widthM + 1e-6; u += gu) for (const [a, b] of clipLineToPolygon(f.outline, 'u', u)) add(a, b);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 })));
    }

    // Kamera beim ersten Mal (bzw. neuem Gebäude) auf das Dach ausrichten
    if (ctx.framedFor !== building && (!ctx.framedFor || ctx.framedFor.source !== building.source || building.source === 'lod2')) {
      const box = new THREE.Box3();
      building.roofPlanes.forEach((p) => p.polygon.forEach((q) => box.expandByPoint(v3(q))));
      if (!box.isEmpty()) {
        const c = box.getCenter(new THREE.Vector3());
        // Bei schmalen (Hochformat-)Ansichten weiter weg, damit das ganze Dach ins Bild passt
        const size = box.getSize(new THREE.Vector3()).length() / Math.min(1, Math.max(0.45, ctx.camera.aspect));
        ctx.controls.target.copy(c);
        ctx.camera.position.set(c.x - size * 0.6, c.y - size * 1.0, c.z + size * 0.8);
      }
    }
    ctx.framedFor = building;
  }, [props]);

  return <div ref={hostRef} className="scene3d" />;
}
