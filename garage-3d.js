import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

(function initRealistic3DGarage() {
    const canvas = document.getElementById('garage-3d-canvas');
    if (!canvas) return;

    // Expose diagnostics for verification
    const status = {
        ready: false,
        cars: [],
        errors: []
    };
    window.__GARAGE_STATUS__ = status;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            powerPreference: 'high-performance',
            alpha: false
        });
    } catch (err) {
        status.errors.push('WebGLRenderer init failed: ' + err.message);
        return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const initialBg = new THREE.Color(0x0b0c10);
    scene.background = initialBg.clone();
    scene.fog = new THREE.FogExp2(0x0b0c10, 0.018);

    // Realistic PBR studio IBL reflections from RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
        40,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.1,
        160
    );

    // Three-point Automotive Photography Studio Lighting Rig
    const ambientLight = new THREE.AmbientLight(0xf4f7ff, 0.32);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x0c0e14, 0.58);
    hemiLight.position.set(0, 18, 0);
    scene.add(hemiLight);

    // Primary Studio Softbox Key Light (soft shadows)
    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.5);
    keyLight.position.set(6, 12, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 45;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    // Cool Studio Fill Light (sculpts body lines & wheel arches)
    const fillLight = new THREE.DirectionalLight(0xd8e8ff, 0.95);
    fillLight.position.set(-8, 5.5, 6);
    scene.add(fillLight);

    // Diffused Overhead Studio Softbox Spot (tracks active car)
    const accentSpot = new THREE.SpotLight(0xffffff, 28, 36, Math.PI * 0.32, 0.88, 1.35);
    accentSpot.position.set(0, 9.0, 1.5);
    scene.add(accentSpot);
    scene.add(accentSpot.target);

    // Studio Rim / Edge Highlight Light (traces roofline & fenders)
    const rimLight = new THREE.PointLight(0xdbeafe, 16, 26, 1.5);
    rimLight.position.set(-4.5, 3.8, -5.5);
    scene.add(rimLight);

    // Procedural wet-epoxy concrete floor texture (subtle grid + micro-roughness)
    function createShowroomFloorTextures() {
        const colorCanvas = document.createElement('canvas');
        colorCanvas.width = 1024;
        colorCanvas.height = 1024;
        const cctx = colorCanvas.getContext('2d');

        cctx.fillStyle = '#12151c';
        cctx.fillRect(0, 0, 1024, 1024);

        cctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        cctx.lineWidth = 2;
        for (let i = 0; i <= 1024; i += 128) {
            cctx.beginPath();
            cctx.moveTo(i, 0);
            cctx.lineTo(i, 1024);
            cctx.stroke();
            cctx.beginPath();
            cctx.moveTo(0, i);
            cctx.lineTo(1024, i);
            cctx.stroke();
        }

        for (let i = 0; i < 3000; i++) {
            const x = Math.random() * 1024;
            const y = Math.random() * 1024;
            const a = Math.random() * 0.035;
            cctx.fillStyle = `rgba(210, 225, 255, ${a})`;
            cctx.fillRect(x, y, 2, 2);
        }

        const colorTex = new THREE.CanvasTexture(colorCanvas);
        colorTex.wrapS = THREE.RepeatWrapping;
        colorTex.wrapT = THREE.RepeatWrapping;
        colorTex.repeat.set(14, 14);
        colorTex.colorSpace = THREE.SRGBColorSpace;
        return colorTex;
    }

    const floorMat = new THREE.MeshPhysicalMaterial({
        map: createShowroomFloorTextures(),
        color: 0x161a24,
        metalness: 0.32,
        roughness: 0.16,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.45
    });

    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Subtle radial shadow + glow decal helper for each car bay
    function createFloorGlowTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(128, 128, 10, 128, 128, 126);
        grad.addColorStop(0, 'rgba(255,255,255,0.65)');
        grad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 256);
        return new THREE.CanvasTexture(c);
    }
    const glowTex = createFloorGlowTexture();

    // Actual 3D car & motorcycle assets in C:\Users\rupay\OneDrive\Desktop\Projects\Portfolio\cars
    const CAR_BAYS = [
        {
            name: '1962 Ferrari 250 GTO',
            url: 'cars/1962_ferrari_250_gto.glb',
            pos: new THREE.Vector3(0, 0, 0),
            bayYaw: 0.48,
            targetLength: 4.55,
            plinthRadius: 3.05,
            camRadius: 6.6,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0xc81c24
        },
        {
            name: '2026 Zenvo Aurora Tur',
            url: 'cars/2026_zenvo_aurora_tur.glb',
            pos: new THREE.Vector3(9.5, 0, -9.5),
            bayYaw: -0.52,
            targetLength: 4.85,
            plinthRadius: 3.05,
            camRadius: 6.6,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0x1a78d8
        },
        {
            name: 'SHC MC Concept',
            url: 'cars/shc_mc_free_promotion_car.glb',
            pos: new THREE.Vector3(-8.5, 0, -19.5),
            bayYaw: 0.56,
            targetLength: 4.75,
            plinthRadius: 3.05,
            camRadius: 6.6,
            paintHints: ['grey_car_paint', 'paint', 'body'],
            fallbackHex: 0x62748a
        },
        {
            name: 'Sports Bike',
            url: 'cars/sports_bike.glb',
            pos: new THREE.Vector3(8.5, 0, -29.5),
            bayYaw: -0.58,
            targetLength: 2.35,
            plinthRadius: 2.05,
            camRadius: 4.15,
            paintHints: ['carpaint_red', 'paintred', 'paintgoldsemi'],
            fallbackHex: 0xc81c24
        },
        {
            name: 'Royal Enfield',
            url: 'cars/bike_-_royal_enfield.glb',
            pos: new THREE.Vector3(-8.5, 0, -39.5),
            bayYaw: 0.54,
            targetLength: 2.45,
            plinthRadius: 2.05,
            camRadius: 4.25,
            paintHints: ['material_0'],
            fallbackHex: 0x3b4d3e
        },
        {
            name: 'Lightning McQueen',
            url: 'cars/pixar_cars_series_lightning_mcqueen.glb',
            pos: new THREE.Vector3(8.5, 0, -49.5),
            bayYaw: -0.45,
            targetLength: 4.65,
            plinthRadius: 3.05,
            camRadius: 6.6,
            paintHints: ['body', 'paint'],
            fallbackHex: 0xe62429
        },
        {
            name: '2026 Red Bull RB22',
            url: 'cars/2026_redbull_rb22.glb',
            pos: new THREE.Vector3(0, 0, -60.5),
            bayYaw: 0.36,
            targetLength: 5.35,
            plinthRadius: 3.25,
            camRadius: 7.0,
            paintHints: ['redbull_paint', 'redbull_color', 'paint'],
            fallbackHex: 0x162b5c
        }
    ];

    // Build sleek automotive photography studio turntables & overhead diffused softboxes
    const plinthMat = new THREE.MeshStandardMaterial({
        color: 0x151820,
        metalness: 0.72,
        roughness: 0.26
    });
    const softboxDiffuserMat = new THREE.MeshBasicMaterial({ color: 0xf6f9ff });

    const bayDecor = CAR_BAYS.map((bay) => {
        const group = new THREE.Group();
        group.position.copy(bay.pos);

        const pRad = bay.plinthRadius || 3.05;
        // Sleek brushed-graphite studio turntable plinth
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad + 0.07, 0.04, 72), plinthMat);
        plinth.position.y = 0.02;
        plinth.receiveShadow = true;
        group.add(plinth);

        // Delicate hairline accent ring around the turntable
        const ringGeo = new THREE.RingGeometry(pRad + 0.02, pRad + 0.06, 72);
        const ringMat = new THREE.MeshBasicMaterial({
            color: bay.fallbackHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.042;
        group.add(ring);

        // Soft studio floor bounce pool
        const poolMat = new THREE.MeshBasicMaterial({
            map: glowTex,
            color: bay.fallbackHex,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(pRad * 2.7, pRad * 2.7), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.006;
        group.add(pool);

        // Suspended Overhead Studio Diffused Lightbox Panel (reflects cleanly on vehicle body & tank)
        const sbW = pRad < 2.5 ? 2.9 : 4.4;
        const sbL = pRad < 2.5 ? 4.0 : 6.2;
        const softboxHousing = new THREE.Mesh(new THREE.BoxGeometry(sbW, 0.12, sbL), plinthMat);
        softboxHousing.position.set(0, 5.45, 0);
        group.add(softboxHousing);

        const softboxPanel = new THREE.Mesh(new THREE.PlaneGeometry(sbW - 0.3, sbL - 0.3), softboxDiffuserMat);
        softboxPanel.rotation.x = Math.PI / 2;
        softboxPanel.position.set(0, 5.38, 0);
        group.add(softboxPanel);

        // Subtle vertical studio rim light strip behind the bay
        const portalMat = new THREE.MeshBasicMaterial({ color: bay.fallbackHex, transparent: true, opacity: 0.72 });
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(sbW + 1.2, 0.045, 0.045), portalMat);
        topBar.position.set(0, 4.1, -3.5);
        group.add(topBar);

        // Car/bike holder wrapper (rotates smoothly on top of plinth)
        const carHolder = new THREE.Group();
        carHolder.position.y = 0.04;
        carHolder.rotation.y = bay.bayYaw;
        group.add(carHolder);

        scene.add(group);
        return { group, carHolder, ringMat, poolMat, portalMat };
    });

    // Architectural Garage House Interior (Walls, Steel Columns, Roof Trusses & Overhead Light Strips)
    const garageHouse = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
        color: 0x0d1118,
        metalness: 0.45,
        roughness: 0.65
    });
    const steelMat = new THREE.MeshStandardMaterial({
        color: 0x1a202c,
        metalness: 0.78,
        roughness: 0.34
    });
    const ceilingLightMat = new THREE.MeshBasicMaterial({ color: 0xeaf4ff });

    // Left & Right Interior Garage Walls + Back Wall
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 88), wallMat);
    leftWall.position.set(-16.5, 5.5, -31);
    garageHouse.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 88), wallMat);
    rightWall.position.set(16.5, 5.5, -31);
    garageHouse.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(33.4, 11, 0.4), wallMat);
    backWall.position.set(0, 5.5, -75);
    garageHouse.add(backWall);

    // Steel Columns, Roof Trusses & Overhead Light Bars along the studio house
    for (let z = 6; z >= -70; z -= 8) {
        [-16.1, 16.1].forEach(x => {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, 10.6, 0.48), steelMat);
            col.position.set(x, 5.3, z);
            garageHouse.add(col);
        });
        const truss = new THREE.Mesh(new THREE.BoxGeometry(33, 0.35, 0.35), steelMat);
        truss.position.set(0, 10.4, z);
        garageHouse.add(truss);

        const lightBarL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.22), ceilingLightMat);
        lightBarL.position.set(-6.5, 10.16, z);
        garageHouse.add(lightBarL);

        const lightBarR = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.22), ceilingLightMat);
        lightBarR.position.set(6.5, 10.16, z);
        garageHouse.add(lightBarR);
    }
    scene.add(garageHouse);

    // Mounted & Moving 3D Car Photo Frames inside the Garage House (using all car photos from cars/)
    const CAR_PHOTO_FILES = [
        'cars/download.jpeg',
        'cars/images.jpeg',
        'cars/images (1).jpeg',
        'cars/images (2).jpeg',
        'cars/images (3).jpeg',
        'cars/images (4).jpeg',
        'cars/images (5).jpeg',
        'cars/images (6).jpeg',
        'cars/images (7).jpeg',
        'cars/images (8).jpeg',
        'cars/images (9).jpeg',
        'cars/images12.jpeg'
    ];
    const texLoader = new THREE.TextureLoader();
    const frameBorderMat = new THREE.MeshBasicMaterial({ color: 0x38a8ff });
    const frameBackingMat = new THREE.MeshStandardMaterial({ color: 0x070a10, metalness: 0.6, roughness: 0.4 });
    const wallPhotoFrames = [];

    CAR_PHOTO_FILES.forEach((url, idx) => {
        const isLeft = idx % 2 === 0;
        const sideSign = isLeft ? -1 : 1;
        const frameGroup = new THREE.Group();

        // Backing & Glowing Neon Border Frame (no text)
        const backing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.35, 0.12), frameBackingMat);
        frameGroup.add(backing);

        const border = new THREE.Mesh(new THREE.BoxGeometry(3.96, 2.50, 0.06), frameBorderMat);
        border.position.z = -0.02;
        frameGroup.add(border);

        const photoMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        texLoader.load(url, tex => {
            tex.colorSpace = THREE.SRGBColorSpace;
            photoMat.map = tex;
            photoMat.needsUpdate = true;
        });
        const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.64, 2.18), photoMat);
        photoPlane.position.z = 0.07;
        frameGroup.add(photoPlane);

        // Angle slightly inward along the left & right garage walls
        const baseZ = 4 - idx * 4.5;
        frameGroup.position.set(sideSign * 14.8, 3.35, baseZ);
        frameGroup.rotation.y = isLeft ? Math.PI * 0.42 : -Math.PI * 0.42;

        scene.add(frameGroup);
        wallPhotoFrames.push({ frameGroup, baseZ, idx, sideSign });
    });

    // Subtle floating atmospheric dust motes
    const dustCount = 220;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * 34;
        dustPositions[i * 3 + 1] = Math.random() * 6.5 + 0.3;
        dustPositions[i * 3 + 2] = -Math.random() * 52 + 8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
        color: 0xd8ecff,
        size: 0.055,
        transparent: true,
        opacity: 0.36
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Extract the car's actual dominant paint color from its loaded GLB materials/textures
    function extractCarPaintColor(root, hints, fallbackHex) {
        const candidates = [];
        root.traverse(obj => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(mat => {
                if (!mat) return;
                const name = (mat.name || '').toLowerCase();
                let score = 0;
                hints.forEach((h, i) => {
                    if (name.includes(h)) score += 10 - i;
                });
                if (score > 0 || candidates.length === 0) {
                    candidates.push({ mat, score });
                }
            });
        });
        candidates.sort((a, b) => b.score - a.score);

        for (const { mat } of candidates) {
            if (mat.map && mat.map.image) {
                try {
                    const img = mat.map.image;
                    const c = document.createElement('canvas');
                    c.width = 32;
                    c.height = 32;
                    const ctx = c.getContext('2d');
                    ctx.drawImage(img, 0, 0, 32, 32);
                    const data = ctx.getImageData(0, 0, 32, 32).data;
                    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
                        if (a < 128) continue;
                        const maxC = Math.max(r, g, b);
                        const minC = Math.min(r, g, b);
                        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
                        // Prefer chromatic paint pixels over dark/grey trim
                        const weight = 0.25 + sat * 4.0;
                        rSum += r * weight;
                        gSum += g * weight;
                        bSum += b * weight;
                        wSum += weight;
                    }
                    if (wSum > 0) {
                        const col = new THREE.Color(
                            (rSum / wSum) / 255,
                            (gSum / wSum) / 255,
                            (bSum / wSum) / 255
                        );
                        if (mat.color) col.multiply(mat.color);
                        return col;
                    }
                } catch (e) {
                    // Fallback below if canvas read fails
                }
            }
            if (mat.color && (mat.color.r + mat.color.g + mat.color.b) > 0.08) {
                return mat.color.clone();
            }
        }
        return new THREE.Color(fallbackHex);
    }

    // Build refined automotive photography studio palette from each car's actual paint color
    function buildEnvironmentPalette(paintColor) {
        const hsl = { h: 0, s: 0, l: 0 };
        paintColor.getHSL(hsl);

        // If the paint is nearly achromatic (silver/grey/black), use a cool titanium-slate studio tone
        const isNeutral = hsl.s < 0.14;
        const accentHue = isNeutral ? 0.59 : hsl.h;
        const accentSat = isNeutral ? 0.34 : Math.min(0.72, Math.max(0.42, hsl.s * 0.88));
        const accentLit = isNeutral ? 0.62 : Math.min(0.60, Math.max(0.48, hsl.l));

        const accent = new THREE.Color().setHSL(accentHue, accentSat, accentLit);
        const bg = new THREE.Color().setHSL(accentHue, Math.min(0.26, accentSat * 0.38), 0.045);
        const hemiSky = new THREE.Color().setHSL(accentHue, Math.min(0.28, accentSat * 0.36), 0.84);
        const floorTint = new THREE.Color().setHSL(accentHue, Math.min(0.24, accentSat * 0.35), 0.105);

        // Soft studio rim light (clean cool-white or subtle complementary tint)
        const rimHue = (accentHue + 0.5) % 1.0;
        const rim = new THREE.Color().setHSL(rimHue, 0.28, 0.76);

        return { paintColor, accent, bg, hemiSky, floorTint, rim };
    }

    const bayPalettes = CAR_BAYS.map(bay => buildEnvironmentPalette(new THREE.Color(bay.fallbackHex)));

    // Load all 5 actual GLB models using GLTFLoader
    const loader = new GLTFLoader();

    function loadCarIntoBay(bayIndex) {
        const bay = CAR_BAYS[bayIndex];
        const decor = bayDecor[bayIndex];
        const entry = {
            name: bay.name,
            url: bay.url,
            loaded: false,
            triangles: 0,
            paintHex: '#' + new THREE.Color(bay.fallbackHex).getHexString(),
            error: null
        };
        status.cars[bayIndex] = entry;

        return new Promise(resolve => {
            loader.load(
                bay.url,
                gltf => {
                    const model = gltf.scene;

                    // Compute initial bounds to normalize scale & orientation
                    let box = new THREE.Box3().setFromObject(model);
                    let size = box.getSize(new THREE.Vector3());

                    // If car's length is along X (e.g. shc_mc_free_promotion_car.glb), rotate 90deg so all cars align along Z
                    if (size.x > size.z * 1.15) {
                        model.rotation.y = Math.PI / 2;
                        model.updateMatrixWorld(true);
                        box = new THREE.Box3().setFromObject(model);
                        size = box.getSize(new THREE.Vector3());
                    }

                    const maxHoriz = Math.max(size.x, size.z, 0.0001);
                    const scaleFactor = bay.targetLength / maxHoriz;
                    model.scale.multiplyScalar(scaleFactor);
                    model.updateMatrixWorld(true);

                    // Ground tires flush at y = 0 and center X/Z at (0, 0)
                    box = new THREE.Box3().setFromObject(model);
                    const center = box.getCenter(new THREE.Vector3());
                    model.position.x -= center.x;
                    model.position.z -= center.z;
                    model.position.y -= box.min.y;
                    model.updateMatrixWorld(true);

                    let tris = 0;
                    model.traverse(child => {
                        if (!child.isMesh) return;
                        child.castShadow = true;
                        child.receiveShadow = true;
                        if (child.geometry) {
                            const pos = child.geometry.attributes.position;
                            if (pos) {
                                tris += child.geometry.index
                                    ? child.geometry.index.count / 3
                                    : pos.count / 3;
                            }
                        }
                        // Enhance PBR environment reflections without altering original paint color
                        const mats = Array.isArray(child.material) ? child.material : [child.material];
                        mats.forEach(m => {
                            if (m && 'envMapIntensity' in m) {
                                m.envMapIntensity = 1.35;
                            }
                        });
                    });

                    // Extract actual paint color from the GLB's materials/textures
                    const extractedColor = extractCarPaintColor(model, bay.paintHints, bay.fallbackHex);
                    const palette = buildEnvironmentPalette(extractedColor);
                    bayPalettes[bayIndex] = palette;

                    // Update bay ring, floor glow & light portal to match this car's paint
                    decor.ringMat.color.copy(palette.accent);
                    decor.poolMat.color.copy(palette.accent);
                    decor.portalMat.color.copy(palette.accent);

                    decor.carHolder.add(model);

                    entry.loaded = true;
                    entry.triangles = Math.round(tris);
                    entry.paintHex = '#' + extractedColor.getHexString();
                    resolve();
                },
                undefined,
                err => {
                    const msg = err?.message || String(err);
                    entry.error = msg;
                    status.errors.push(`${bay.url}: ${msg}`);
                    resolve();
                }
            );
        });
    }

    // Load the 4 lighter models in parallel, and load the 30MB RB22 concurrently
    Promise.all(CAR_BAYS.map((_, idx) => loadCarIntoBay(idx))).then(() => {
        status.ready = true;
    });

    // Smooth camera state (scroll-driven showroom tour + mouse 360° inspection)
    let pointerX = 0;
    let pointerY = 0;
    let smoothPX = 0;
    let smoothPY = 0;
    let targetScroll = 0;
    let smoothScroll = 0;

    window.addEventListener('pointermove', e => {
        pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('scroll', () => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    }, { passive: true });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Live interpolated environment colors
    const curBg = new THREE.Color();
    const curAccent = new THREE.Color();
    const curHemiSky = new THREE.Color();
    const curFloorTint = new THREE.Color();
    const curRim = new THREE.Color();
    const lookTarget = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const camPosSmooth = new THREE.Vector3(4.5, 2.3, 7.2);
    const lookSmooth = new THREE.Vector3(0, 0.85, 0);

    const clock = new THREE.Clock();
    let lastTime = performance.now();

    function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;
        const elapsed = clock.getElapsedTime();

        const damp = 1 - Math.exp(-dt * 4.2);
        smoothPX += (pointerX - smoothPX) * damp;
        smoothPY += (pointerY - smoothPY) * damp;
        smoothScroll += (targetScroll - smoothScroll) * damp;

        // Map scroll progress across the 5 car bays
        const maxIdx = CAR_BAYS.length - 1;
        const fIdx = smoothScroll * maxIdx;
        const i0 = Math.min(maxIdx, Math.max(0, Math.floor(fIdx)));
        const i1 = Math.min(maxIdx, i0 + 1);
        const alpha = fIdx - i0;

        // Interpolate camera target position between current & next car bay
        lookTarget.lerpVectors(CAR_BAYS[i0].pos, CAR_BAYS[i1].pos, alpha);
        lookTarget.y += 0.78 - smoothPY * 0.25;

        // Smooth 360° showroom orbit + mouse parallax around the active vehicle (closer framing for motorcycles)
        const orbitAngle = elapsed * 0.22 + smoothPX * 1.15 + smoothScroll * 1.6;
        const r0 = CAR_BAYS[i0].camRadius || 6.6;
        const r1 = CAR_BAYS[i1].camRadius || 6.6;
        const radius = r0 + (r1 - r0) * alpha;
        desiredCamPos.set(
            lookTarget.x + Math.sin(orbitAngle) * radius,
            (radius < 5.0 ? 1.65 : 2.15) + Math.sin(elapsed * 0.38) * 0.12 - smoothPY * 0.42,
            lookTarget.z + Math.cos(orbitAngle) * radius
        );

        camPosSmooth.lerp(desiredCamPos, damp);
        lookSmooth.lerp(lookTarget, damp);
        camera.position.copy(camPosSmooth);
        camera.lookAt(lookSmooth);

        // Smoothly transition showroom colors to match the active car's paint color
        const p0 = bayPalettes[i0];
        const p1 = bayPalettes[i1];
        curBg.lerpColors(p0.bg, p1.bg, alpha);
        curAccent.lerpColors(p0.accent, p1.accent, alpha);
        curHemiSky.lerpColors(p0.hemiSky, p1.hemiSky, alpha);
        curFloorTint.lerpColors(p0.floorTint, p1.floorTint, alpha);
        curRim.lerpColors(p0.rim, p1.rim, alpha);

        scene.background.copy(curBg);
        scene.fog.color.copy(curBg);
        hemiLight.color.copy(curHemiSky);
        floorMat.color.copy(curFloorTint);

        accentSpot.color.copy(curAccent).lerp(new THREE.Color(0xffffff), 0.45);
        accentSpot.position.set(lookSmooth.x, 9.0, lookSmooth.z + 1.5);
        accentSpot.target.position.copy(lookSmooth);

        rimLight.color.copy(curRim);
        rimLight.position.set(lookSmooth.x - 4.5, 3.8, lookSmooth.z - 5.5);

        keyLight.position.set(lookSmooth.x + 6, 12, lookSmooth.z + 9);
        fillLight.position.set(lookSmooth.x - 8, 5.5, lookSmooth.z + 6);

        // Gently rotate each car on its turntable pedestal for 360° inspection
        bayDecor.forEach((decor, idx) => {
            decor.carHolder.rotation.y = CAR_BAYS[idx].bayYaw + elapsed * 0.12;
        });

        // Animate mounted car photo frames inside the studio house & match active vehicle color
        frameBorderMat.color.copy(curAccent);
        const frameSpan = 74;
        wallPhotoFrames.forEach(({ frameGroup, baseZ, idx }) => {
            const shiftedZ = ((baseZ + elapsed * 1.1 + 68) % frameSpan + frameSpan) % frameSpan - 68;
            frameGroup.position.z = shiftedZ;
            frameGroup.position.y = 3.35 + Math.sin(elapsed * 1.1 + idx * 0.85) * 0.18;
        });

        // Sync CSS ambient accent & backdrop gradient variables with the active car
        const accentHex = '#' + curAccent.getHexString();
        const bgHex = '#' + curBg.getHexString();
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--garage-accent', accentHex);
        rootStyle.setProperty('--garage-bg-tint', bgHex);
        rootStyle.setProperty(
            '--garage-accent-rgb',
            `${Math.round(curAccent.r * 255)}, ${Math.round(curAccent.g * 255)}, ${Math.round(curAccent.b * 255)}`
        );

        dustPoints.rotation.y = elapsed * 0.015;
        renderer.render(scene, camera);
    }

    requestAnimationFrame(animate);
})();
