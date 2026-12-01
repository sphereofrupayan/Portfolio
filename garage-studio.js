import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ==========================================================================
   Porsche-inspired automotive design studio — procedural architecture,
   PBR textures, materials, equipment and desk preparation.
   Everything here is generated procedurally (no extra downloads) and merged
   into a handful of meshes to keep draw calls and memory low.
   ========================================================================== */

export const HALL = {
    half: 21,          // interior half-size (m) -> 42 x 42 m hall
    height: 9.2,       // ceiling height (m)
    ringRadius: 13     // vehicle bays are arranged on this ring around the desk
};

// Anchor positions for the focused desk spotlights (lights are created in garage-3d.js)
export const SPOT_ANCHORS = {
    key: new THREE.Vector3(2.3, 6.8, 2.9),
    rim: new THREE.Vector3(-3.6, 3.4, -3.9),
    top: new THREE.Vector3(-1.6, 6.8, 0.6),
    target: new THREE.Vector3(0, 0.55, 0)
};

/* -------------------------------------------------------------------------
   Procedural texture helpers
   ------------------------------------------------------------------------- */
function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Tileable value noise on a size x size grid
function tileNoise(size, cells, rand) {
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = rand();
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        const fy = (y / size) * cells;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        const sy = ty * ty * (3 - 2 * ty);
        const ya = y0 % cells;
        const yb = (y0 + 1) % cells;
        for (let x = 0; x < size; x++) {
            const fx = (x / size) * cells;
            const x0 = Math.floor(fx);
            const tx = fx - x0;
            const sx = tx * tx * (3 - 2 * tx);
            const xa = x0 % cells;
            const xb = (x0 + 1) % cells;
            const a = lat[ya * cells + xa];
            const b = lat[ya * cells + xb];
            const c = lat[yb * cells + xa];
            const d = lat[yb * cells + xb];
            out[y * size + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
        }
    }
    return out;
}

function fbm(size, baseCells, octaves, seed) {
    const rand = mulberry32(seed);
    const out = new Float32Array(size * size);
    let amp = 1;
    let norm = 0;
    let cells = baseCells;
    for (let o = 0; o < octaves; o++) {
        const n = tileNoise(size, cells, rand);
        for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
        norm += amp;
        amp *= 0.5;
        cells *= 2;
    }
    for (let i = 0; i < out.length; i++) out[i] /= norm;
    return out;
}

function heightToNormal(h, size, strength) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        const ym = ((y - 1 + size) % size) * size;
        const yp = ((y + 1) % size) * size;
        const yc = y * size;
        for (let x = 0; x < size; x++) {
            const xm = (x - 1 + size) % size;
            const xp = (x + 1) % size;
            let nx = -(h[yc + xp] - h[yc + xm]) * strength;
            let ny = -(h[yp + x] - h[ym + x]) * strength;
            const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
            nx *= inv; ny *= inv;
            const nz = inv;
            const o = (yc + x) * 4;
            data[o] = Math.round((nx * 0.5 + 0.5) * 255);
            data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            data[o + 3] = 255;
        }
    }
    return data;
}

function grayToRGBA(values, size, mapFn) {
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < values.length; i++) {
        const v = Math.max(0, Math.min(1, mapFn ? mapFn(values[i], i) : values[i]));
        const b = Math.round(v * 255);
        data[i * 4] = b; data[i * 4 + 1] = b; data[i * 4 + 2] = b; data[i * 4 + 3] = 255;
    }
    return data;
}

function makeTex(data, size, { srgb = false, rx = 1, ry = 1, aniso = 8 } = {}) {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
}

function cloneTex(tex, rx, ry) {
    const t = tex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
}

export function createTextures(maxAniso = 8) {
    const aniso = Math.min(8, maxAniso);
    const tex = {};

    // ----- Polished epoxy floor: orange-peel micro normal + worn roughness + expansion joints
    {
        const S = 512;
        const macro = fbm(S, 6, 4, 11);
        const hf = fbm(S, 96, 2, 12);
        const mf = fbm(S, 24, 3, 13);
        const h = new Float32Array(S * S);
        for (let i = 0; i < h.length; i++) h[i] = mf[i] * 0.55 + hf[i] * 0.45;
        tex.floorNormal = makeTex(heightToNormal(h, S, 2.2), S, { rx: 20, ry: 20, aniso });
    }
    {
        const S = 1024;
        const macro = fbm(S, 4, 4, 21);
        const mid = fbm(S, 28, 3, 22);
        const field = new Float32Array(S * S);
        for (let i = 0; i < field.length; i++) field[i] = 0.14 + macro[i] * 0.11 + mid[i] * 0.04;
        // swirl marks / micro scratches: long, gently curving strokes that locally roughen the clear coat
        const rand = mulberry32(23);
        for (let n = 0; n < 380; n++) {
            let x = rand() * S;
            let y = rand() * S;
            let a = rand() * Math.PI * 2;
            const len = 40 + rand() * 260;
            const amp = 0.025 + rand() * 0.09;
            const turn = (rand() - 0.5) * 0.012;
            for (let s = 0; s < len; s++) {
                x += Math.cos(a) * 0.9;
                y += Math.sin(a) * 0.9;
                a += turn;
                const xi = ((Math.round(x) % S) + S) % S;
                const yi = ((Math.round(y) % S) + S) % S;
                const fade = Math.sin((s / len) * Math.PI);
                field[yi * S + xi] += amp * fade;
            }
        }
        tex.floorRough = makeTex(grayToRGBA(field, S, v => v), S, { rx: 4, ry: 4, aniso });
    }
    {
        // Dark resin with faint 4 m expansion joints (hairline highlight + dark seam)
        const S = 1024;
        const n = fbm(S, 8, 4, 31);
        const data = new Uint8Array(S * S * 4);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const i = y * S + x;
                let v = 9 + n[i] * 8;
                const e = Math.min(x, y);
                if (e < 2) v = 3;
                else if (e < 4) v = 26;
                const o = i * 4;
                data[o] = v; data[o + 1] = v * 1.06; data[o + 2] = v * 1.18; data[o + 3] = 255;
            }
        }
        tex.floorColor = makeTex(data, S, { srgb: true, rx: 11, ry: 11, aniso });
    }

    // ----- Architectural concrete (walls / ceiling)
    {
        const S = 512;
        const a = fbm(S, 16, 5, 41);
        const r = fbm(S, 8, 4, 42);
        tex.concreteNormal = makeTex(heightToNormal(a, S, 3.5), S, { rx: 14, ry: 3, aniso });
        tex.concreteRough = makeTex(grayToRGBA(r, S, v => 0.62 + v * 0.3), S, { rx: 14, ry: 3, aniso });
    }

    // ----- Carbon fibre 2x2 twill
    {
        const S = 256;
        const cell = 8;
        const hgt = new Float32Array(S * S);
        const data = new Uint8Array(S * S * 4);
        const rand = mulberry32(51);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const ci = Math.floor(x / cell);
                const cj = Math.floor(y / cell);
                const u = (x % cell) / cell;
                const v = (y % cell) / cell;
                const horizontal = (((ci + cj) >> 1) & 1) === 0;
                const prof = horizontal ? Math.sin(Math.PI * v) : Math.sin(Math.PI * u);
                const cross = horizontal ? Math.sin(Math.PI * u) : Math.sin(Math.PI * v);
                const hh = prof * (0.82 + 0.18 * cross);
                hgt[y * S + x] = hh;
                const tone = (0.38 + 0.95 * hh) * (horizontal ? 1.18 : 0.78) * (0.97 + rand() * 0.06);
                const base = 34 * tone;
                const o = (y * S + x) * 4;
                data[o] = base; data[o + 1] = base * 1.02; data[o + 2] = base * 1.07; data[o + 3] = 255;
            }
        }
        tex.carbonColor = makeTex(data, S, { srgb: true, rx: 1, ry: 1, aniso });
        tex.carbonNormal = makeTex(heightToNormal(hgt, S, 3.2), S, { rx: 1, ry: 1, aniso });
    }

    // ----- Brushed metal roughness streaks
    {
        const S = 512;
        const rand = mulberry32(61);
        const rows = new Float32Array(S);
        for (let i = 0; i < S; i++) rows[i] = rand();
        const field = new Float32Array(S * S);
        const n = fbm(S, 64, 2, 62);
        for (let y = 0; y < S; y++) {
            const r = (rows[y] + rows[(y + 1) % S]) * 0.5;
            for (let x = 0; x < S; x++) field[y * S + x] = 0.27 + (r - 0.5) * 0.2 + (n[y * S + x] - 0.5) * 0.06;
        }
        tex.brushedRough = makeTex(grayToRGBA(field, S, v => v), S, { rx: 2, ry: 2, aniso });
    }

    // ----- Tyre tread normal map
    {
        const S = 256;
        const hgt = new Float32Array(S * S);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const u = x / S;
                const v = y / S;
                const lane = Math.floor(v * 6);
                const shifted = (u * 8 + lane * 0.37) % 1;
                const lug = shifted > 0.14 && shifted < 0.9 ? 1 : 0;
                const groove = Math.abs(((v * 6) % 1) - 0.5) < 0.43 ? 1 : 0;
                hgt[y * S + x] = 0.35 + lug * groove * 0.65;
            }
        }
        tex.treadNormal = makeTex(heightToNormal(hgt, S, 2.0), S, { rx: 44, ry: 1, aniso });
    }

    // ----- Diagnostic screen
    {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 288;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 0, 288);
        grad.addColorStop(0, '#07121f');
        grad.addColorStop(1, '#030911');
        g.fillStyle = grad; g.fillRect(0, 0, 512, 288);
        g.strokeStyle = 'rgba(120,200,255,0.18)';
        g.lineWidth = 1;
        for (let x = 0; x <= 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 288); g.stroke(); }
        for (let y = 0; y <= 288; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
        const rand = mulberry32(71);
        g.lineWidth = 3;
        ['#00e5ff', '#ffffff', '#ff007f'].forEach((col, k) => {
            g.strokeStyle = col; g.globalAlpha = k === 1 ? 0.6 : 0.92;
            g.beginPath();
            let y = 90 + k * 55;
            for (let x = 0; x <= 512; x += 8) {
                y += (rand() - 0.5) * 16;
                y = Math.max(30 + k * 40, Math.min(150 + k * 55, y));
                if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.stroke();
        });
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(0,229,255,0.92)';
        for (let i = 0; i < 8; i++) g.fillRect(24 + i * 58, 250 - rand() * 60, 34, 60);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        tex.screen = t;
    }

    return tex;
}

/* -------------------------------------------------------------------------
   Materials
   ------------------------------------------------------------------------- */
export function createMaterials(tex) {
    const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
    const M = {};

    M.floor = new THREE.MeshPhysicalMaterial({
        color: 0x10141c,
        map: tex.floorColor,
        roughness: 1.0,                 // actual roughness comes from the (green channel) roughness map
        roughnessMap: tex.floorRough,
        metalness: 0.16,
        normalMap: tex.floorNormal,
        normalScale: new THREE.Vector2(0.14, 0.14),
        clearcoat: 0.68,
        clearcoatRoughness: 0.06,
        envMapIntensity: 0.20
    });

    M.wall = new THREE.MeshStandardMaterial({
        color: 0x0d0f13, metalness: 0.12, roughness: 1.0,
        roughnessMap: tex.concreteRough, normalMap: tex.concreteNormal,
        normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: 0.5
    });
    M.ceiling = new THREE.MeshStandardMaterial({
        color: 0x08090c, metalness: 0.1, roughness: 1.0,
        roughnessMap: cloneTex(tex.concreteRough, 14, 14),
        normalMap: cloneTex(tex.concreteNormal, 14, 14),
        normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 0.3
    });
    M.slat = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.55, roughness: 0.4, envMapIntensity: 0.9 });
    M.steel = new THREE.MeshStandardMaterial({
        color: 0xa4a9b2, metalness: 1.0, roughness: 1.0, roughnessMap: tex.brushedRough, envMapIntensity: 1.1
    });
    M.darkSteel = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.92, roughness: 0.38, envMapIntensity: 1.0 });
    M.blackMetal = new THREE.MeshStandardMaterial({ color: 0x0c0d10, metalness: 0.75, roughness: 0.34, envMapIntensity: 1.0 });
    M.carbonTop = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, map: cloneTex(tex.carbonColor, 3, 3), normalMap: cloneTex(tex.carbonNormal, 3, 3),
        normalScale: new THREE.Vector2(0.9, 0.9), metalness: 0.3, roughness: 0.42,
        clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.1
    });
    M.carbonFloor = new THREE.MeshPhysicalMaterial({
        color: 0xc2c8d2, map: cloneTex(tex.carbonColor, 16, 16), normalMap: cloneTex(tex.carbonNormal, 16, 16),
        normalScale: new THREE.Vector2(0.75, 0.75), metalness: 0.28, roughness: 0.45,
        clearcoat: 0.65, clearcoatRoughness: 0.14, envMapIntensity: 0.45,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    M.cabBody = new THREE.MeshStandardMaterial({ color: 0x15171b, metalness: 0.7, roughness: 0.4, envMapIntensity: 1.0 });
    M.cabFront = new THREE.MeshStandardMaterial({ color: 0x1d2025, metalness: 0.78, roughness: 0.3, envMapIntensity: 1.1 });
    M.redAccent = new THREE.MeshPhysicalMaterial({ color: 0xb30d1b, metalness: 0.35, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
    M.rubber = new THREE.MeshStandardMaterial({
        color: 0x0a0a0b, metalness: 0.0, roughness: 0.86, normalMap: tex.treadNormal,
        normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.45
    });
    M.rubberPlain = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0, roughness: 0.82, envMapIntensity: 0.4 });
    M.rim = new THREE.MeshStandardMaterial({ color: 0xc3c7cf, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.4 });
    M.rimDark = new THREE.MeshStandardMaterial({ color: 0x2a2d32, metalness: 1.0, roughness: 0.3, envMapIntensity: 1.3 });
    M.disc = new THREE.MeshStandardMaterial({ color: 0x777b83, metalness: 1.0, roughness: 0.48, envMapIntensity: 1.0 });
    M.caliper = new THREE.MeshPhysicalMaterial({ color: 0xc10f1d, metalness: 0.3, roughness: 0.3, clearcoat: 1 });
    M.binGrey = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.2, roughness: 0.6 });
    M.glassPanel = new THREE.MeshStandardMaterial({
        color: 0x9fc4e8, metalness: 0.0, roughness: 0.04, transparent: true, opacity: 0.1,
        depthWrite: false, envMapIntensity: 1.6
    });

    // Emissive light materials (HDR values feed the bloom + floor reflections)
    M.ledWhite = new THREE.MeshBasicMaterial({ color: hdr(0xf1f6ff, 5.5) });
    M.ledBlade = new THREE.MeshBasicMaterial({ color: hdr(0x00e5ff, 2.8) });
    M.ledWarm = new THREE.MeshBasicMaterial({ color: hdr(0xffd9a8, 3.2) });
    M.ledAccent = new THREE.MeshBasicMaterial({ color: hdr(0x00e5ff, 2.6) });
    M.neonCyan = new THREE.MeshBasicMaterial({ color: hdr(0x00e5ff, 3.6) });
    M.neonMagenta = new THREE.MeshBasicMaterial({ color: hdr(0xff007f, 3.4) });
    M.neonCyanDim = new THREE.MeshBasicMaterial({
        color: hdr(0x00e5ff, 1.85), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    M.neonMagentaDim = new THREE.MeshBasicMaterial({
        color: hdr(0xff007f, 1.75), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    M.ledWhiteDim = new THREE.MeshBasicMaterial({
        color: hdr(0xcbdcf4, 1.15), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    M.ledAccentDim = new THREE.MeshBasicMaterial({
        color: hdr(0x00e5ff, 1.6), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    M.panelGlow = new THREE.MeshBasicMaterial({ color: hdr(0xa9c4e6, 0.9) });
    M.screen = new THREE.MeshBasicMaterial({ map: tex.screen, color: hdr(0xffffff, 1.5) });

    return M;
}

/* -------------------------------------------------------------------------
   Studio HDR environment for image-based lighting (PMREM source scene)
   Asphalt Legends style: overhead racing LEDs + electric cyan & neon magenta side softboxes.
   ------------------------------------------------------------------------- */
export function buildStudioEnvironmentScene() {
    const s = new THREE.Scene();
    const room = new THREE.Mesh(
        new THREE.BoxGeometry(34, 14, 34),
        new THREE.MeshBasicMaterial({ color: 0x050814, side: THREE.BackSide })
    );
    room.position.y = 5;
    s.add(room);

    const mat = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
    // overhead LED strips (running front/back like the real ceiling)
    [-9, -3, 3, 9].forEach(x => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 26), mat(0xeaf6ff, 20));
        m.position.set(x, 11.5, 0);
        s.add(m);
    });
    // front/back soft boxes
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), mat(0xfff1e0, 4.8));
    sb.position.set(0, 6, -16.5);
    s.add(sb);
    const sb2 = sb.clone();
    sb2.position.set(0, 6, 16.5);
    sb2.rotation.y = Math.PI;
    sb2.material = mat(0xd0eaff, 3.6);
    s.add(sb2);
    // Asphalt Legends dual-neon accent walls (electric cyan left, hot magenta right)
    [-16.5, 16.5].forEach((x, i) => {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(22, 4.4), mat(i === 0 ? 0x00d9ff : 0xff1a75, i === 0 ? 5.2 : 4.8));
        p.position.set(x, 3.2, 0);
        p.rotation.y = i === 0 ? Math.PI / 2 : -Math.PI / 2;
        s.add(p);
    });
    // faint bounce from the dark floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ color: 0x0b0d12 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2;
    s.add(floor);
    return s;
}

/* -------------------------------------------------------------------------
   Geometry batching: collect many primitives per material key, merge once.
   ------------------------------------------------------------------------- */
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

class GeoBatch {
    constructor() {
        this.items = new Map();
        this.stack = [new THREE.Matrix4()];
    }
    push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
        const m = new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
            new THREE.Vector3(s, s, s)
        );
        this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
        return this;
    }
    pop() { this.stack.pop(); return this; }
    addM(key, geo, matrix) {
        const m = this.stack[this.stack.length - 1].clone();
        if (matrix) m.multiply(matrix);
        geo.applyMatrix4(m);
        if (!this.items.has(key)) this.items.set(key, []);
        this.items.get(key).push(geo);
        return this;
    }
    add(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        _p.set(x, y, z);
        _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
        _s.set(1, 1, 1);
        return this.addM(key, geo, new THREE.Matrix4().compose(_p, _q, _s));
    }
    box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
        return this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    }
    build(M, { cast = false, receive = false } = {}) {
        const group = new THREE.Group();
        this.items.forEach((list, key) => {
            if (!M[key]) throw new Error('Missing material ' + key);
            const merged = mergeGeometries(list, false);
            list.forEach(g => g.dispose());
            if (!merged) return;
            const mesh = new THREE.Mesh(merged, M[key]);
            mesh.castShadow = cast;
            mesh.receiveShadow = receive;
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            mesh.name = 'studio-' + key;
            group.add(mesh);
        });
        this.items.clear();
        return group;
    }
}

function aimMatrix(from, to) {
    const o = new THREE.Object3D();
    o.position.copy(from);
    o.lookAt(to);
    o.updateMatrix();
    return o.matrix.clone();
}

/* -------------------------------------------------------------------------
   Wheel / tyre / accessories
   ------------------------------------------------------------------------- */
const WHEEL = { R: 0.335, rimR: 0.243, w: 0.245 };

function tireGeometry(seg = 72) {
    const { R, rimR, w } = WHEEL;
    const pts = [
        [rimR - 0.012, -w * 0.46], [rimR + 0.02, -w * 0.5], [rimR + 0.07, -w * 0.53], [R - 0.07, -w * 0.55],
        [R - 0.03, -w * 0.5], [R - 0.008, -w * 0.38], [R, -w * 0.2], [R, w * 0.2], [R - 0.008, w * 0.38],
        [R - 0.03, w * 0.5], [R - 0.07, w * 0.55], [rimR + 0.07, w * 0.53], [rimR + 0.02, w * 0.5], [rimR - 0.012, w * 0.46]
    ].map(p => new THREE.Vector2(p[0], p[1]));
    return new THREE.LatheGeometry(pts, seg);
}

function rimBarrelGeometry(seg = 72) {
    const pts = [
        [0.243, -0.112], [0.245, 0.0], [0.243, 0.112], [0.226, 0.112], [0.19, 0.078],
        [0.184, -0.03], [0.226, -0.112], [0.243, -0.112]
    ].map(p => new THREE.Vector2(p[0], p[1]));
    return new THREE.LatheGeometry(pts, seg);
}

// Alloy wheel with brake disc + caliper; local axis = +Z (face toward +Z)
function addWheel(B, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tire = true, rim = true, scale = 1 } = {}) {
    B.push(x, y, z, rx, ry, rz, scale);
    const RX = Math.PI / 2;
    if (tire) B.add('rubber', tireGeometry(), 0, 0, 0, RX, 0, 0);
    if (rim) {
        B.add('rim', rimBarrelGeometry(), 0, 0, 0, RX, 0, 0);
        for (let g = 0; g < 5; g++) {
            const base = (g / 5) * Math.PI * 2;
            [-0.1, 0.1].forEach(off => {
                const a = base + off;
                B.add('rim', new THREE.BoxGeometry(0.17, 0.03, 0.03), Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.032, 0, 0, a);
            });
        }
        B.add('rimDark', new THREE.CylinderGeometry(0.092, 0.092, 0.05, 28), 0, 0, 0.035, RX, 0, 0);
        B.add('rim', new THREE.CylinderGeometry(0.052, 0.052, 0.014, 24), 0, 0, 0.064, RX, 0, 0);
        for (let n = 0; n < 5; n++) {
            const a = (n / 5) * Math.PI * 2 + 0.3;
            B.add('steel', new THREE.CylinderGeometry(0.011, 0.011, 0.014, 6), Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.062, RX, 0, 0);
        }
        B.add('disc', new THREE.CylinderGeometry(0.172, 0.172, 0.026, 40), 0, 0, -0.05, RX, 0, 0);
        B.box('caliper', 0.09, 0.115, 0.07, 0.07, 0.135, -0.05, 0, 0, 0.5);
    }
    B.pop();
}

function addSteeringWheel(B, x, y, z) {
    B.push(x, y, z, 0, 0, 0);
    B.add('rubberPlain', new THREE.TorusGeometry(0.17, 0.021, 14, 44), 0, 0, 0, 0, 0, 0);
    B.add('blackMetal', new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), 0, 0, 0, Math.PI / 2, 0, 0);
    [0, Math.PI * 0.66, Math.PI * 1.34].forEach(a => {
        B.add('darkSteel', new THREE.BoxGeometry(0.15, 0.03, 0.014), Math.cos(a - Math.PI / 2) * 0.09, Math.sin(a - Math.PI / 2) * 0.09, 0, 0, 0, a - Math.PI / 2);
    });
    B.box('redAccent', 0.016, 0.02, 0.026, 0, 0.17, 0.0);
    B.pop();
}

/* -------------------------------------------------------------------------
   Workshop equipment
   ------------------------------------------------------------------------- */
function addToolCabinet(B, x, z, ry, { w = 1.1, d = 0.72, h = 1.95, drawers = 8, carbon = true } = {}) {
    B.push(x, 0, z, 0, ry, 0);
    B.box('blackMetal', w - 0.06, 0.1, d - 0.08, 0, 0.05, 0);
    B.box('cabBody', w, h - 0.14, d, 0, 0.1 + (h - 0.14) / 2, 0);
    B.box(carbon ? 'carbonTop' : 'steel', w + 0.02, 0.04, d + 0.02, 0, h - 0.02, 0);
    const usable = h - 0.26;
    const dh = usable / drawers;
    for (let i = 0; i < drawers; i++) {
        const cy = 0.14 + dh * (i + 0.5);
        B.box('cabFront', w - 0.07, dh - 0.016, 0.02, 0, cy, d / 2 + 0.004);
        B.box('steel', w * 0.55, 0.014, 0.024, 0, cy + dh * 0.28, d / 2 + 0.03);
    }
    B.box('redAccent', w - 0.07, 0.007, 0.024, 0, 0.12 + dh * drawers, d / 2 + 0.006);
    B.pop();
}

function addWorkbench(B, M, group, x, z, ry, w = 2.6) {
    B.push(x, 0, z, 0, ry, 0);
    const d = 0.85;
    B.box('steel', w, 0.05, d, 0, 0.92, 0);
    B.box('blackMetal', w - 0.1, 0.04, d - 0.1, 0, 0.18, 0);
    [-1, 1].forEach(sx => [-1, 1].forEach(sz => B.box('darkSteel', 0.06, 0.92, 0.06, sx * (w / 2 - 0.08), 0.46, sz * (d / 2 - 0.08))));
    // parts bins on the lower shelf
    for (let i = 0; i < 6; i++) B.box('binGrey', 0.3, 0.14, 0.28, -w / 2 + 0.35 + i * 0.4, 0.27, 0.0);
    // monitor arm + screens
    B.box('blackMetal', 0.05, 0.5, 0.05, 0, 1.2, -d / 2 + 0.1);
    B.pop();
    const up = new THREE.Vector3(0, 1, 0);
    [-0.55, 0.45].forEach((sx, i) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.46, 0.03), M.blackMetal);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.405), M.screen);
        scr.position.z = 0.017;
        frame.add(scr);
        const holder = new THREE.Group();
        holder.add(frame);
        holder.position.set(sx, 1.62, -d / 2 + 0.12).applyAxisAngle(up, ry).add(new THREE.Vector3(x, 0, z));
        holder.rotation.y = ry + (i === 0 ? 0.1 : -0.1);
        holder.updateMatrix();
        holder.matrixAutoUpdate = false;
        group.add(holder);
    });
}
function addTwoPostLift(B, x, z, ry) {
    B.push(x, 0, z, 0, ry, 0);
    const span = 3.5;
    [-1, 1].forEach(s => {
        B.box('blackMetal', 0.34, 3.5, 0.44, s * span / 2, 1.75, 0);
        B.box('redAccent', 0.36, 0.1, 0.46, s * span / 2, 3.5, 0);
        B.box('darkSteel', 0.4, 0.45, 0.5, s * span / 2, 0.62, 0);
        B.box('darkSteel', 0.9, 0.08, 0.5, s * span / 2, 0.02, 0);
        // swing arms
        [-1, 1].forEach(side => {
            B.box('darkSteel', 1.15, 0.09, 0.15, s * span / 2 - s * 0.05, 0.62, side * 0.62, -s * side * 0.28);
            B.add('rubber', new THREE.CylinderGeometry(0.075, 0.075, 0.07, 18), s * span / 2 - s * 0.55 * 1.0, 0.7, side * 0.86);
        });
    });
    B.box('blackMetal', span + 0.36, 0.2, 0.3, 0, 3.55, 0);
    B.box('ledWarm', span - 0.4, 0.02, 0.04, 0, 3.43, 0.0);
    B.pop();
}

function addTireStack(B, x, z, count = 4) {
    const w = WHEEL.w * 0.92;
    for (let i = 0; i < count; i++) {
        B.add('rubber', tireGeometry(56), x, w * (i + 0.5) + 0.01, z, 0, i * 0.6, 0);
    }
}

/* -------------------------------------------------------------------------
   Showroom hall
   ------------------------------------------------------------------------- */
export function buildHall(M, bays) {
    const H = HALL.half;
    const HT = HALL.height;
    const B = new GeoBatch();   // static architecture & equipment
    const D = new GeoBatch();   // flat floor inlays (hidden in the planar reflection pass)
    const root = new THREE.Group();
    const dynamic = { spinWheel: null, accentMats: [M.ledAccent, M.ledAccentDim] };

    // ---------------- walls ----------------
    const T = 0.4;
    B.box('wall', H * 2 + 1.2, HT, T, 0, HT / 2, -H - T / 2);
    B.box('wall', H * 2 + 1.2, HT, T, 0, HT / 2, H + T / 2);
    B.box('wall', T, HT, H * 2 + 1.2, -H - T / 2, HT / 2, 0);
    B.box('wall', T, HT, H * 2 + 1.2, H + T / 2, HT / 2, 0);

    // acoustic fins on every wall
    const walls = [
        { ry: 0, nx: 0, nz: -1 }, { ry: Math.PI, nx: 0, nz: 1 },
        { ry: Math.PI / 2, nx: -1, nz: 0 }, { ry: -Math.PI / 2, nx: 1, nz: 0 }
    ];
    walls.forEach(wall => {
        B.push(wall.nx * H, 0, wall.nz * H, 0, wall.ry, 0);
        // local frame: +z points into the hall, +x along the wall
        for (let x = -H + 0.5; x <= H - 0.5; x += 0.42) {
            B.box('slat', 0.17, 5.8, 0.1, x, 4.05, 0.05);
        }
        // skirting + Asphalt dual-neon cove light + upper brushed-steel soffit & architectural light line
        B.box('blackMetal', H * 2, 0.3, 0.14, 0, 0.15, 0.07);
        B.box(wall.nx < 0 ? 'neonCyan' : (wall.nx > 0 ? 'neonMagenta' : 'ledAccent'), H * 2, 0.026, 0.045, 0, 0.33, 0.12);
        B.box('steel', H * 2, 0.14, 0.16, 0, 6.42, 0.08);
        B.box('blackMetal', H * 2, 0.07, 0.09, 0, 7.12, 0.1);
        B.box('ledWhite', H * 2, 0.026, 0.05, 0, 7.1, 0.13);
        // structural columns with vertical neon blades + angled racing chevrons
        for (let c = -17.5; c <= 17.5; c += 7) {
            B.box('steel', 0.46, HT, 0.32, c, HT / 2, 0.16);
            B.box(wall.nx > 0 ? 'neonMagenta' : 'ledBlade', 0.032, 6.2, 0.032, c, 3.9, 0.34);
            if (Math.abs(c) < 16) {
                B.box(wall.nx < 0 ? 'neonCyan' : 'neonMagenta', 0.028, 0.95, 0.025, c + 1.4, 2.75, 0.14, 0, 0, 0.52);
                B.box(wall.nx < 0 ? 'neonCyan' : 'neonMagenta', 0.028, 0.95, 0.025, c + 1.4, 2.0, 0.14, 0, 0, -0.52);
            }
        }
        B.pop();
    });

    // ---------------- ceiling ----------------
    B.box('ceiling', H * 2 + 1.2, 0.3, H * 2 + 1.2, 0, HT + 0.15, 0);
    // industrial I-beams across the hall
    for (let z = -17.5; z <= 17.5; z += 7) {
        B.box('darkSteel', H * 2, 0.06, 0.32, 0, HT - 0.72, z);
        B.box('darkSteel', H * 2, 0.06, 0.32, 0, HT - 0.2, z);
        B.box('darkSteel', H * 2, 0.5, 0.07, 0, HT - 0.46, z);
    }
    // long overhead LED strips (white core + Asphalt cyan/magenta outer racing rails)
    [-15, -9, -3, 3, 9, 15].forEach(x => {
        B.box('blackMetal', 0.42, 0.12, 38, x, 6.25, 0);
        const railMat = x === -15 ? 'neonCyan' : (x === 15 ? 'neonMagenta' : 'ledWhite');
        B.box(railMat, 0.34, 0.03, 37.8, x, 6.17, 0);
        for (let z = -18; z <= 18; z += 6) B.box('darkSteel', 0.025, 2.8, 0.025, x, 7.7, z);
    });
    // architectural transverse light bars across the ceiling bays
    [-10.5, 10.5].forEach(z => {
        B.box('blackMetal', 28, 0.09, 0.24, 0, 6.32, z);
        B.box('ledWhite', 27.6, 0.025, 0.16, 0, 6.26, z);
    });
    // recessed architectural downlights
    const dl = new THREE.CircleGeometry(0.11, 18);
    for (let x = -18; x <= 18; x += 6) {
        for (let z = -18; z <= 18; z += 6) {
            B.add('ledWarm', dl.clone(), x, HT - 0.003, z, Math.PI / 2, 0, 0);
        }
    }
    dl.dispose();

    // halo ring above the desk (Asphalt dual-neon cyan/white canopy) and the spotlight track
    B.add('ledWhite', new THREE.TorusGeometry(4.5, 0.045, 10, 160), 0, 5.75, 0, Math.PI / 2, 0, 0);
    B.add('neonCyan', new THREE.TorusGeometry(3.85, 0.024, 8, 128), 0, 5.74, 0, Math.PI / 2, 0, 0);
    B.add('darkSteel', new THREE.TorusGeometry(4.5, 0.08, 8, 96), 0, 5.82, 0, Math.PI / 2, 0, 0);
    [0.785, 2.356, 3.927, 5.498].forEach((a, idx) => {
        B.box(idx % 2 === 0 ? 'neonCyan' : 'neonMagenta', 0.28, 0.05, 0.22, Math.sin(a) * 4.5, 5.74, Math.cos(a) * 4.5, a);
    });
    B.add('darkSteel', new THREE.TorusGeometry(3.4, 0.03, 8, 96), 0, 5.95, 0, Math.PI / 2, 0, 0);
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.785;
        B.box('darkSteel', 0.02, 3.1, 0.02, Math.sin(a) * 3.4, 7.5, Math.cos(a) * 3.4);
    }
    [SPOT_ANCHORS.key, SPOT_ANCHORS.top].forEach(pos => {
        const m = aimMatrix(pos, SPOT_ANCHORS.target);
        B.addM('blackMetal', new THREE.CylinderGeometry(0.1, 0.1, 0.3, 24).rotateX(Math.PI / 2).translate(0, 0, 0.0), m);
        B.addM('ledWarm', new THREE.CircleGeometry(0.085, 24).translate(0, 0, 0.152), m);
    });

    // ---------------- floor inlays ----------------
    const RX = -Math.PI / 2;
    // desk dais: outer carbon ring with Asphalt dual-neon telemetry rings so glossy epoxy sits right beneath the desk
    D.add('carbonFloor', new THREE.RingGeometry(1.75, 2.38, 128), 0, 0.003, 0, RX, 0, 0);
    D.add('neonCyanDim', new THREE.RingGeometry(1.742, 1.762, 128), 0, 0.004, 0, RX, 0, 0);
    D.add('neonMagentaDim', new THREE.RingGeometry(2.38, 2.406, 160), 0, 0.004, 0, RX, 0, 0);
    D.add('ledAccentDim', new THREE.RingGeometry(3.285, 3.304, 160), 0, 0.004, 0, RX, 0, 0);
    for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const long = i % 6 === 0;
        D.add('ledWhiteDim', new THREE.PlaneGeometry(0.014, long ? 0.2 : 0.09), Math.sin(a) * 2.95, 0.004, Math.cos(a) * 2.95, RX, a, 0);
    }
    // ring connecting all bays
    D.add('ledAccentDim', new THREE.RingGeometry(HALL.ringRadius - 0.014, HALL.ringRadius + 0.014, 256), 0, 0.004, 0, RX, 0, 0);
    // radial light lines from the dais to every bay
    bays.forEach(b => {
        const r0 = 3.55;
        const r1 = HALL.ringRadius - b.plinthRadius - 0.2;
        const len = r1 - r0;
        const mid = (r0 + r1) / 2;
        const ry = b.phi - Math.PI / 2;
        D.add('ledWhiteDim', new THREE.PlaneGeometry(len, 0.026), Math.sin(b.phi) * mid, 0.004, Math.cos(b.phi) * mid, RX, ry, 0);
    });

    // ---------------- equipment ----------------
    const eqGroup = new THREE.Group();

    // North wall: dark architectural wheel gallery + tool-cabinet banks + workbenches
    B.box('blackMetal', 10.8, 2.75, 0.08, 0, 1.95, -H + 0.18);
    B.box('cabBody', 10.2, 2.35, 0.04, 0, 1.95, -H + 0.22);
    B.box('ledWhite', 10.2, 0.028, 0.04, 0, 3.24, -H + 0.25);
    B.box('ledWhite', 10.2, 0.028, 0.04, 0, 0.66, -H + 0.25);
    for (let i = 0; i < 6; i++) {
        const wx = -3.9 + i * 1.56;
        B.add('ledWhiteDim', new THREE.RingGeometry(0.39, 0.425, 48), wx, 1.95, -H + 0.246, 0, 0, 0);
        addWheel(B, { x: wx, y: 1.95, z: -H + 0.44, ry: 0 });
    }
    B.box('carbonTop', 10.8, 0.06, 0.42, 0, 0.55, -H + 0.36);
    [-1, 1].forEach(side => {
        const x0 = 7.2 * side;
        for (let i = 0; i < 4; i++) addToolCabinet(B, x0 + side * (i * 1.14 + 0.6), -H + 0.5, 0, { h: 1.95, drawers: 8 });
        for (let i = 0; i < 2; i++) addToolCabinet(B, x0 + side * (4 * 1.14 + 1.3 + i * 1.3), -H + 0.5, 0, { w: 1.22, h: 1.0, drawers: 4 });
    });
    addWorkbench(B, M, eqGroup, -18.0, -H + 0.6, 0, 2.6);
    addWorkbench(B, M, eqGroup, 18.0, -H + 0.6, 0, 2.6);

    // West: paint-to-sample colour library + steering wheel / accessories wall
    const swatches = [
        0xb10f1c, 0xe5e8ed, 0x0a0b0d, 0x9aa1ab, 0x0b6ea8, 0x103e8c, 0x1d5a3a, 0xc9d400,
        0xe05a12, 0x4a5058, 0x7a1f2a, 0x1c2230, 0xd9b36a, 0x6e8aa3
    ];
    {
        B.push(-H + 0.12, 0, -5, 0, Math.PI / 2, 0);
        B.box('blackMetal', 8.4, 2.9, 0.05, 0, 1.9, 0);
        B.box('ledWarm', 8.4, 0.03, 0.04, 0, 3.4, 0.05);
        B.box('ledWarm', 8.4, 0.03, 0.04, 0, 0.45, 0.05);
        B.pop();
        const swGroup = new THREE.Group();
        swatches.forEach((hex, i) => {
            const mat = new THREE.MeshPhysicalMaterial({ color: hex, metalness: i % 3 === 0 ? 0.55 : 0.2, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.15, 0.04), mat);
            const col = i % 7;
            const row = Math.floor(i / 7);
            const zLocal = -3.3 + col * 1.1;
            m.position.set(-H + 0.2, 1.1 + row * 1.35 + 0.35, -5 + zLocal);
            m.rotation.y = Math.PI / 2;
            swGroup.add(m);
        });
        eqGroup.add(swGroup);
    }
    // steering wheels + carbon pegboard
    {
        B.box('blackMetal', 0.04, 1.5, 3.0, -H + 0.12, 1.95, 14.5);
        for (let i = 0; i < 3; i++) {
            B.push(-H + 0.22, 1.95, 13.4 + i * 1.1, 0, Math.PI / 2, 0);
            addSteeringWheel(B, 0, 0, 0);
            B.pop();
        }
        B.box('ledWarm', 0.03, 0.03, 3.0, -H + 0.16, 2.8, 14.5);
    }

    // East: tyre stacks, carbon wing display, aero panels
    for (let i = 0; i < 3; i++) addTireStack(B, H - 1.0, -9 + i * 1.5, 4);
    addTireStack(B, H - 1.0, -2.5, 3);
    {
        B.push(H - 0.4, 0, 6, 0, -Math.PI / 2, 0);
        B.box('blackMetal', 3.2, 0.9, 0.04, 0, 2.7, 0.0);
        B.box('carbonTop', 2.2, 0.035, 0.4, 0, 2.8, 0.28, 0, 0.18, 0);
        B.box('carbonTop', 0.03, 0.34, 0.5, -1.1, 2.82, 0.28);
        B.box('carbonTop', 0.03, 0.34, 0.5, 1.1, 2.82, 0.28);
        B.box('carbonTop', 1.2, 0.5, 0.025, -0.8, 1.5, 0.0);
        B.box('carbonTop', 1.2, 0.5, 0.025, 0.8, 1.5, 0.0);
        B.box('ledWhite', 3.2, 0.025, 0.04, 0, 3.2, 0.03);
        B.pop();
    }

    // Corner: two-post lift service station (SW) + glass partition
    addTwoPostLift(B, -17.5, -17.0, 0);
    addToolCabinet(B, -14.2, -19.5, 0, { w: 1.2, h: 1.0, drawers: 4 });
    addToolCabinet(B, -12.9, -19.5, 0, { w: 1.2, h: 1.0, drawers: 4 });

    // South: service stations behind the viewer
    [-1, 1].forEach(side => {
        const x0 = 11 * side;
        for (let i = 0; i < 4; i++) addToolCabinet(B, x0 + side * i * 1.14, H - 0.5, Math.PI, { h: 1.95, drawers: 8 });
    });
    B.box('blackMetal', 14, 0.05, 0.06, 0, 3.2, H - 0.2);
    B.box('ledWhite', 14, 0.03, 0.04, 0, 3.2, H - 0.24);
    [-0.6, -0.2, 0.2, 0.6].forEach(dx => B.box('ledWhite', 0.22, 0.22, 0.04, dx * 1.2 + 0, 4.2, H - 0.24));

    // Spinning showcase wheel on a lit pedestal (left of the desk)
    {
        const P = new GeoBatch();
        P.add('blackMetal', new THREE.CylinderGeometry(0.62, 0.66, 0.08, 56), 0, 0.04, 0);
        P.add('ledWhite', new THREE.RingGeometry(0.58, 0.6, 72), 0, 0.083, 0, -Math.PI / 2, 0, 0);
        P.add('steel', new THREE.CylinderGeometry(0.035, 0.035, 0.3, 14), 0, 0.23, 0);
        const pedestal = P.build(M, { cast: false, receive: false });
        const showPos = new THREE.Vector3(-6.2, 0, -1.6);
        pedestal.position.copy(showPos);
        pedestal.matrixAutoUpdate = true;
        root.add(pedestal);

        const W = new GeoBatch();
        addWheel(W, { x: 0, y: 0, z: 0 });
        const spin = W.build(M, { cast: false, receive: false });
        const pivot = new THREE.Group();
        pivot.position.set(showPos.x, 0.5, showPos.z);
        spin.traverse(o => { if (o.isMesh) { o.matrixAutoUpdate = false; } });
        pivot.add(spin);
        pivot.rotation.y = 0.6;
        root.add(pivot);
        dynamic.spinWheel = pivot;
    }

    const arch = B.build(M, { cast: false, receive: true });
    const inlays = D.build(M, { cast: false, receive: true });
    root.add(arch);
    root.add(eqGroup);
    root.add(inlays);
    return { root, floorInlays: inlays, dynamic };
}

/* -------------------------------------------------------------------------
   Volumetric-style light shafts (cheap additive cones)
   ------------------------------------------------------------------------- */
export function createLightShafts(anchors, target) {
    const group = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
            uColor: { value: new THREE.Color(0xdbe9ff) },
            uOpacity: { value: 0.06 }
        },
        vertexShader: /* glsl */`
            varying vec3 vN; varying vec3 vV; varying float vH;
            void main() {
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vN = normalize(mat3(modelMatrix) * normal);
                vV = normalize(cameraPosition - wp.xyz);
                vH = uv.y;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }`,
        fragmentShader: /* glsl */`
            uniform vec3 uColor; uniform float uOpacity;
            varying vec3 vN; varying vec3 vV; varying float vH;
            void main() {
                float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
                float a = uOpacity * edge * pow(clamp(vH, 0.0, 1.0), 1.3);
                gl_FragColor = vec4(uColor, a);
            }`
    });
    anchors.forEach(pos => {
        const len = pos.distanceTo(target);
        const radius = len * Math.tan(0.3);
        const geo = new THREE.ConeGeometry(radius, len, 40, 1, true);
        geo.translate(0, -len / 2, 0);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(pos);
        m.lookAt(target);
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        m.renderOrder = 5;
        group.add(m);
    });
    return { group, material: mat };
}

/* -------------------------------------------------------------------------
   desk_set.glb preparation: unit fit, centring, floor contact, material polish
   ------------------------------------------------------------------------- */
export function prepareDeskModel(gltf, maxAniso = 8) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);

    // The asset is authored in millimetres (desk body ≈ 1500 units wide). Fit the desk body to a real 1.5 m.
    let deskBody = null;
    root.traverse(o => { if (o.isMesh && /^Desk_Desk/i.test(o.name)) deskBody = o; });
    let scale = 0.001;
    if (deskBody) {
        const bb = new THREE.Box3().setFromObject(deskBody);
        const w = bb.max.x - bb.min.x;
        if (w > 0) scale = 1.5 / w;
    }
    root.scale.multiplyScalar(scale);
    root.updateMatrixWorld(true);

    // Centre the full desk set (desk + chair + accessories) on X/Z and sit it exactly on the floor
    let box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);

    let bulbCenter = null;
    root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
            if (!m) return;
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach(k => {
                if (m[k]) m[k].anisotropy = Math.min(8, maxAniso);
            });
            if ('envMapIntensity' in m) m.envMapIntensity = 0.78;
            if ('roughness' in m && /book|desk/i.test(m.name || '')) {
                m.roughness = Math.max(m.roughness || 0.5, 0.52);
            }
            if (m.transmission && m.transmission > 0) {
                // KHR transmission would force an extra full-scene opaque pass; use a cheap glass instead
                m.transmission = 0;
                m.transparent = true;
                m.opacity = 0.3;
                m.depthWrite = false;
                m.emissiveIntensity = 1.9;
                o.castShadow = false;
                bulbCenter = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
            }
        });
    });

    const group = new THREE.Group();
    group.name = 'desk-set';
    group.add(root);
    group.updateMatrixWorld(true);
    return {
        group,
        bounds: box,
        size: box.getSize(new THREE.Vector3()),
        scale,
        bulbCenter
    };
}
