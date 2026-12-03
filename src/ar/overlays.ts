import * as THREE from 'three';

export interface Settings { y: number; z: number; scale: number; opacity: number }
export interface OverlayDef { id: string; name: string; category: 'Glasses' | 'Masks'; swatch: string; defaults: Settings; build: () => THREE.Group }

// Units are centimetres in MediaPipe's canonical face space (+y up, +z out of the face).
function rrect<T extends THREE.Path>(p: T, w: number, h: number, r: number): T {
  const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); return p;
}
const std = (color: number, metal = 0.1, rough = 0.5) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
const glass = (color: number, opacity: number) => new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });

interface GCfg { lw: number; lh: number; r: number; gap: number; frame: number; thick: number; color: number; metal: number; lens: number; lensOp: number }
function glasses(c: GCfg): THREE.Group {
  const g = new THREE.Group(), fm = std(c.color, c.metal, c.metal > 0.5 ? 0.25 : 0.5), lm = glass(c.lens, c.lensOp);
  for (const s of [-1, 1]) {
    const outer = rrect(new THREE.Shape(), c.lw, c.lh, c.r);
    outer.holes.push(rrect(new THREE.Path(), c.lw - 2 * c.frame, c.lh - 2 * c.frame, Math.max(c.r - c.frame, 0.2)));
    const cx = s * (c.lw / 2 + c.gap / 2);
    const f = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: c.thick, bevelEnabled: false, curveSegments: 20 }), fm);
    f.position.set(cx, 0, -c.thick / 2);
    const l = new THREE.Mesh(new THREE.ShapeGeometry(rrect(new THREE.Shape(), c.lw - c.frame, c.lh - c.frame, c.r), 20), lm);
    l.position.set(cx, 0, 0);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 7), fm);
    t.position.set(s * (c.lw + c.gap / 2), c.lh * 0.25, -3.5);
    g.add(f, l, t);
  }
  const b = new THREE.Mesh(new THREE.BoxGeometry(c.gap + 0.4, 0.3, 0.3), fm); b.position.set(0, c.lh * 0.25, 0); g.add(b);
  return g;
}

function bent(shape: THREE.Shape, depth: number, k: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 24 });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) ** 2); // wrap plate around the face
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}
function eyeMaskShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-6.5, 1.2); s.bezierCurveTo(-6.5, 3.4, -3.5, 4.2, 0, 3.2); s.bezierCurveTo(3.5, 4.2, 6.5, 3.4, 6.5, 1.2);
  s.bezierCurveTo(6.5, -1.8, 3.8, -2.4, 1.2, -1.4); s.quadraticCurveTo(0, -0.6, -1.2, -1.4);
  s.bezierCurveTo(-3.8, -2.4, -6.5, -1.8, -6.5, 1.2);
  for (const x of [-3.1, 3.1]) { const h = new THREE.Path(); h.absellipse(x, 0.5, 1.9, 1.1, 0, Math.PI * 2, true); s.holes.push(h); }
  return s;
}
function masquerade(): THREE.Group { const g = new THREE.Group(); g.add(bent(eyeMaskShape(), 0.3, 0.07, std(0xc9a227, 0.85, 0.3))); return g; }
function cat(): THREE.Group {
  const g = new THREE.Group(), m = std(0x161616, 0.2, 0.45);
  g.add(bent(eyeMaskShape(), 0.3, 0.07, m));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.4, 4), m); e.position.set(s * 4.6, 4.4, -0.8); e.rotation.z = -s * 0.35; g.add(e); }
  return g;
}
function visor(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x44e0ff, emissive: 0x0a5a78, transparent: true, opacity: 0.6, metalness: 0.4, roughness: 0.15 });
  g.add(bent(rrect(new THREE.Shape(), 13, 3.6, 1.6), 0.4, 0.07, mat)); return g;
}

const G = (o: Partial<GCfg>): GCfg => ({ lw: 5, lh: 4, r: 1, gap: 1.6, frame: 0.4, thick: 0.4, color: 0x111111, metal: 0.1, lens: 0x223344, lensOp: 0.3, ...o });
const gd: Settings = { y: 2.7, z: 4.2, scale: 1, opacity: 1 };
const md: Settings = { y: 2.6, z: 3.6, scale: 1, opacity: 1 };

export const OVERLAYS: OverlayDef[] = [
  { id: 'g-round', name: 'Round wire', category: 'Glasses', swatch: '#d4af37', defaults: gd, build: () => glasses(G({ lw: 4.6, lh: 4.6, r: 2.3, gap: 1.8, frame: 0.25, thick: 0.3, color: 0xd4af37, metal: 0.9, lens: 0x88aaff, lensOp: 0.15 })) },
  { id: 'g-wayfarer', name: 'Wayfarer', category: 'Glasses', swatch: '#111111', defaults: gd, build: () => glasses(G({ lw: 5.2, lh: 3.8, r: 1, frame: 0.7, thick: 0.5, lensOp: 0.35 })) },
  { id: 'g-aviator', name: 'Aviator', category: 'Glasses', swatch: '#c9ced6', defaults: gd, build: () => glasses(G({ lw: 5.4, lh: 4.8, r: 2.2, gap: 1.4, frame: 0.2, thick: 0.3, color: 0xc9ced6, metal: 0.9, lens: 0x4a6b3a, lensOp: 0.5 })) },
  { id: 'g-cyber', name: 'Neon shades', category: 'Glasses', swatch: '#ff3d81', defaults: gd, build: () => glasses(G({ lw: 5.6, lh: 2.6, r: 1.2, gap: 1.2, frame: 0.3, color: 0xff3d81, lens: 0x0a0a12, lensOp: 0.88 })) },
  { id: 'm-masq', name: 'Masquerade', category: 'Masks', swatch: '#c9a227', defaults: md, build: masquerade },
  { id: 'm-cat', name: 'Cat mask', category: 'Masks', swatch: '#161616', defaults: md, build: cat },
  { id: 'm-visor', name: 'Cyber visor', category: 'Masks', swatch: '#44e0ff', defaults: { ...md, y: 2.8 }, build: visor },
];
export const defaultsOf = (id: string): Settings => ({ ...OVERLAYS.find(o => o.id === id)!.defaults });
