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
        errors: [],
        audio: {
            unlocked: false,
            activeBay: -1,
            activeSrc: null,
            lastPlayedBay: -1,
            errors: []
        }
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.36;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    const initialBg = new THREE.Color(0x10131a);
    scene.background = initialBg.clone();
    scene.fog = new THREE.FogExp2(0x10131a, 0.0028);

    // Realistic PBR studio IBL reflections from RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
        42,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.1,
        160
    );

    // Streamlined 5-light Automotive Studio Gallery Rig + RoomEnvironment IBL (high FPS)
    const ambientLight = new THREE.AmbientLight(0xf4f7ff, 1.28);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0x141822, 1.75);
    hemiLight.position.set(0, 18, 0);
    scene.add(hemiLight);

    // Primary Studio Softbox Key Light (tracks active vehicle; soft contact shadows used on plinths)
    const keyLight = new THREE.DirectionalLight(0xfffaf2, 3.6);
    keyLight.position.set(6, 12, 9);
    keyLight.castShadow = false;
    scene.add(keyLight);
    scene.add(keyLight.target);

    // Cool Studio Fill Light (sculpts body lines & wheel arches)
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 2.0);
    fillLight.position.set(-8, 5.5, 6);
    scene.add(fillLight);
    scene.add(fillLight.target);

    // Static Overhead Gallery Light (illuminates the entire down-gallery vehicle lineup)
    const galleryLight = new THREE.DirectionalLight(0xf0f6ff, 1.45);
    galleryLight.position.set(0, 14, -15);
    galleryLight.target.position.set(0, 0, -22);
    scene.add(galleryLight);
    scene.add(galleryLight.target);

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

    // Real-time glossy planar floor reflection buffer (5-tap satin blur + Fresnel grazing curve)
    const getReflectDims = () => ({
        w: Math.min(640, Math.max(320, Math.round(window.innerWidth * 0.45))),
        h: Math.min(360, Math.max(180, Math.round(window.innerHeight * 0.45)))
    });
    const initReflectDims = getReflectDims();
    const reflectRT = new THREE.WebGLRenderTarget(initReflectDims.w, initReflectDims.h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat
    });
    const reflectCam = camera.clone();
    const reflectDrawSize = new THREE.Vector2();
    const reflectUniforms = {
        uReflectMap: { value: reflectRT.texture },
        uReflectRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uReflectTexel: { value: new THREE.Vector2(1 / initReflectDims.w, 1 / initReflectDims.h) }
    };

    function applyGlossyFloorReflection(mat, strength, customProgramKey) {
        mat.onBeforeCompile = shader => {
            shader.uniforms.uReflectMap = reflectUniforms.uReflectMap;
            shader.uniforms.uReflectRes = reflectUniforms.uReflectRes;
            shader.uniforms.uReflectTexel = reflectUniforms.uReflectTexel;
            shader.fragmentShader =
                'uniform sampler2D uReflectMap;\nuniform vec2 uReflectRes;\nuniform vec2 uReflectTexel;\n' +
                shader.fragmentShader.replace(
                    '#include <opaque_fragment>',
                    `vec2 refScreenUV = gl_FragCoord.xy / max(uReflectRes, vec2(1.0));
                    vec2 refUV = vec2(refScreenUV.x, 1.0 - refScreenUV.y);
                    vec2 texelStep = uReflectTexel * 1.4;
                    vec3 reflSample = texture2D(uReflectMap, clamp(refUV, 0.002, 0.998)).rgb * 0.40;
                    reflSample += texture2D(uReflectMap, clamp(refUV + vec2(texelStep.x, 0.0), 0.002, 0.998)).rgb * 0.15;
                    reflSample += texture2D(uReflectMap, clamp(refUV - vec2(texelStep.x, 0.0), 0.002, 0.998)).rgb * 0.15;
                    reflSample += texture2D(uReflectMap, clamp(refUV + vec2(0.0, texelStep.y), 0.002, 0.998)).rgb * 0.15;
                    reflSample += texture2D(uReflectMap, clamp(refUV - vec2(0.0, texelStep.y), 0.002, 0.998)).rgb * 0.15;
                    float ndv = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
                    float fresnelMix = ${strength.toFixed(2)} + 0.30 * pow(1.0 - ndv, 2.6);
                    outgoingLight += reflSample * fresnelMix;
                    #include <opaque_fragment>`
                );
        };
        mat.customProgramCacheKey = () => customProgramKey;
    }

    const floorMat = new THREE.MeshStandardMaterial({
        map: createShowroomFloorTextures(),
        color: 0x141822,
        metalness: 0.38,
        roughness: 0.18,
        envMapIntensity: 1.35
    });
    applyGlossyFloorReflection(floorMat, 0.28, 'floor-reflect-v1');

    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.matrixAutoUpdate = false;
    floorMesh.updateMatrix();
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

    function createContactShadowTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(128, 128, 12, 128, 128, 126);
        grad.addColorStop(0, 'rgba(0,0,0,0.82)');
        grad.addColorStop(0.5, 'rgba(0,0,0,0.48)');
        grad.addColorStop(0.82, 'rgba(0,0,0,0.14)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 256);
        return new THREE.CanvasTexture(c);
    }
    const contactShadowMat = new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
    });

    // Actual 3D car & motorcycle assets in C:\Users\rupay\OneDrive\Desktop\Projects\Portfolio\cars
    // Plus dedicated non-overlapping audio tracks in C:\Users\rupay\OneDrive\Desktop\Projects\Portfolio\audios
    const CAR_BAYS = [
        {
            name: '1962 Ferrari 250 GTO',
            url: 'cars/1962_ferrari_250_gto.glb',
            pos: new THREE.Vector3(-0.3, 0, 0.6),
            bayYaw: 0.48,
            targetLength: 4.55,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0xc81c24,
            audioSrc: 'audios/freesound_community-lambo-start-up-sound-26364.mp3',
            audioRate: 1.0
        },
        {
            name: '2026 Zenvo Aurora Tur',
            url: 'cars/2026_zenvo_aurora_tur.glb',
            pos: new THREE.Vector3(-4.8, 0, -4.5),
            bayYaw: 0.52,
            targetLength: 4.85,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0x1a78d8,
            audioSrc: 'audios/dragon-studio-car-engine-roaring-376881.mp3',
            audioRate: 1.0
        },
        {
            name: 'SHC MC Concept',
            url: 'cars/shc_mc_free_promotion_car.glb',
            pos: new THREE.Vector3(-0.8, 0, -9.0),
            bayYaw: -0.48,
            targetLength: 4.75,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['grey_car_paint', 'paint', 'body'],
            fallbackHex: 0x62748a,
            audioSrc: 'audios/dragon-studio-car-engine-372477.mp3',
            audioRate: 1.0
        },
        {
            name: 'Sports Bike',
            url: 'cars/sports_bike.glb',
            pos: new THREE.Vector3(-6.0, 0, -13.0),
            bayYaw: 0.60,
            targetLength: 2.55,
            plinthRadius: 1.90,
            camRadius: 4.3,
            paintHints: ['carpaint_red', 'paintred', 'paintgoldsemi'],
            fallbackHex: 0xc81c24,
            audioSrc: 'audios/tanweraman-motorcycle-engine-rev-2-337870.mp3',
            audioRate: 1.0
        },
        {
            name: 'Royal Enfield',
            url: 'cars/bike_-_royal_enfield.glb',
            pos: new THREE.Vector3(-2.1, 0, -16.8),
            bayYaw: -0.52,
            targetLength: 2.65,
            plinthRadius: 1.90,
            camRadius: 4.35,
            paintHints: ['material_0'],
            fallbackHex: 0x3b4d3e,
            audioSrc: 'audios/royal-enfield-cruiser-thump.mp3',
            audioRate: 1.0
        },
        {
            name: 'Lightning McQueen',
            url: 'cars/pixar_cars_series_lightning_mcqueen.glb',
            pos: new THREE.Vector3(-7.4, 0, -21.8),
            bayYaw: 0.48,
            targetLength: 4.65,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['body', 'paint'],
            fallbackHex: 0xe62429,
            audioSrc: 'audios/dragon-studio-car-honk-386166.mp3',
            audioRate: 1.0
        },
        {
            name: '2026 Red Bull RB22',
            url: 'cars/2026_redbull_rb22.glb',
            pos: new THREE.Vector3(-3.6, 0, -27.5),
            bayYaw: 0.38,
            targetLength: 5.45,
            plinthRadius: 2.95,
            camRadius: 6.8,
            paintHints: ['redbull_paint', 'redbull_color', 'paint'],
            fallbackHex: 0x162b5c,
            audioSrc: 'audios/dragon-studio-car-engine-roaring-376881.mp3',
            audioRate: 1.18
        }
    ];

    // Build sleek automotive photography studio turntables & overhead diffused softboxes
    const plinthMat = new THREE.MeshStandardMaterial({
        color: 0x151820,
        metalness: 0.72,
        roughness: 0.26
    });
    const turntableMat = new THREE.MeshStandardMaterial({
        color: 0x0f131b,
        metalness: 0.78,
        roughness: 0.14,
        envMapIntensity: 1.45
    });
    applyGlossyFloorReflection(turntableMat, 0.34, 'turntable-reflect-v1');
    const softboxDiffuserMat = new THREE.MeshBasicMaterial({ color: 0xf6f9ff });

    const bayDecor = CAR_BAYS.map((bay) => {
        const group = new THREE.Group();
        group.position.copy(bay.pos);

        const pRad = bay.plinthRadius || 3.05;
        // Sleek smoked-obsidian reflective studio turntable plinth
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad + 0.07, 0.04, 72), turntableMat);
        plinth.position.y = 0.02;
        plinth.matrixAutoUpdate = false;
        plinth.updateMatrix();
        group.add(plinth);

        // Delicate hairline accent ring around the turntable
        const ringGeo = new THREE.RingGeometry(pRad + 0.02, pRad + 0.06, 72);
        const ringMat = new THREE.MeshBasicMaterial({
            color: bay.fallbackHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.82
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.042;
        ring.matrixAutoUpdate = false;
        ring.updateMatrix();
        group.add(ring);

        // Soft studio floor bounce pool
        const poolMat = new THREE.MeshBasicMaterial({
            map: glowTex,
            color: bay.fallbackHex,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(pRad * 2.7, pRad * 2.7), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.006;
        pool.matrixAutoUpdate = false;
        pool.updateMatrix();
        group.add(pool);

        // Suspended Overhead Studio Diffused Lightbox Panel (reflects cleanly on vehicle body & tank)
        const sbW = pRad < 2.5 ? 2.9 : 4.4;
        const sbL = pRad < 2.5 ? 4.0 : 6.2;
        const softboxHousing = new THREE.Mesh(new THREE.BoxGeometry(sbW, 0.12, sbL), plinthMat);
        softboxHousing.position.set(0, 5.45, 0);
        softboxHousing.matrixAutoUpdate = false;
        softboxHousing.updateMatrix();
        group.add(softboxHousing);

        const softboxPanel = new THREE.Mesh(new THREE.PlaneGeometry(sbW - 0.3, sbL - 0.3), softboxDiffuserMat);
        softboxPanel.rotation.x = Math.PI / 2;
        softboxPanel.position.set(0, 5.38, 0);
        softboxPanel.matrixAutoUpdate = false;
        softboxPanel.updateMatrix();
        group.add(softboxPanel);

        // Subtle vertical studio rim light strip behind the bay
        const portalMat = new THREE.MeshBasicMaterial({ color: bay.fallbackHex, transparent: true, opacity: 0.72 });
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(sbW + 1.2, 0.045, 0.045), portalMat);
        topBar.position.set(0, 4.1, -3.5);
        topBar.matrixAutoUpdate = false;
        topBar.updateMatrix();
        group.add(topBar);

        // Car/bike holder wrapper (rotates smoothly on top of plinth)
        const carHolder = new THREE.Group();
        carHolder.position.y = 0.04;
        carHolder.rotation.y = bay.bayYaw;

        // Soft studio oval contact shadow beneath the vehicle (zero runtime shadow-map cost)
        const shadowW = pRad < 2.5 ? 1.25 : 2.65;
        const shadowL = (bay.targetLength || 4.6) * 1.12;
        const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(shadowW, shadowL), contactShadowMat);
        contactShadow.rotation.x = -Math.PI / 2;
        contactShadow.position.y = 0.005;
        contactShadow.matrixAutoUpdate = false;
        contactShadow.updateMatrix();
        carHolder.add(contactShadow);

        group.add(carHolder);

        scene.add(group);
        return { group, plinth, pool, contactShadow, carHolder, ringMat, poolMat, portalMat, lodMeshes: [], currentLod: -1 };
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
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 64), wallMat);
    leftWall.position.set(-16.5, 5.5, -20);
    garageHouse.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 64), wallMat);
    rightWall.position.set(16.5, 5.5, -20);
    garageHouse.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(33.4, 11, 0.4), wallMat);
    backWall.position.set(0, 5.5, -52);
    garageHouse.add(backWall);

    // Steel Columns, Roof Trusses & Overhead Light Bars along the studio house
    for (let z = 6; z >= -50; z -= 8) {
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
    garageHouse.traverse(obj => {
        obj.matrixAutoUpdate = false;
        obj.updateMatrix();
    });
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
        const bg = new THREE.Color().setHSL(accentHue, Math.min(0.26, accentSat * 0.38), 0.075);
        const hemiSky = new THREE.Color().setHSL(accentHue, Math.min(0.28, accentSat * 0.36), 0.88);
        const floorTint = new THREE.Color().setHSL(accentHue, Math.min(0.24, accentSat * 0.35), 0.16);

        // Soft studio rim light (clean cool-white or subtle complementary tint)
        const rimHue = (accentHue + 0.5) % 1.0;
        const rim = new THREE.Color().setHSL(rimHue, 0.28, 0.78);

        return { paintColor, accent, bg, hemiSky, floorTint, rim };
    }

    const bayPalettes = CAR_BAYS.map(bay => buildEnvironmentPalette(new THREE.Color(bay.fallbackHex)));
    let lastAppliedThemeBay = -1;

    // Load all 7 actual GLB models using GLTFLoader
    const loader = new GLTFLoader();

    // Normal-aware index-buffer LOD builder (preserves original vertex attributes, materials & paint colors)
    function buildLodIndexBuffer(geometry, gridRes) {
        const posAttr = geometry.attributes.position;
        const normAttr = geometry.attributes.normal;
        const idxAttr = geometry.index;
        if (!posAttr || !idxAttr) return null;
        const nVerts = posAttr.count;
        const indices = idxAttr.array;
        if (indices.length / 3 < 3500) return null;

        geometry.computeBoundingBox();
        const bb = geometry.boundingBox;
        const sx = gridRes / Math.max(1e-5, bb.max.x - bb.min.x);
        const sy = gridRes / Math.max(1e-5, bb.max.y - bb.min.y);
        const sz = gridRes / Math.max(1e-5, bb.max.z - bb.min.z);
        const strideY = gridRes + 1;
        const strideZ = strideY * strideY;
        const cellCount = strideZ * strideY * 8;
        const cellToRep = new Int32Array(cellCount).fill(-1);
        const vertToRep = new Int32Array(nVerts);

        for (let v = 0; v < nVerts; v++) {
            const cx = Math.min(gridRes, Math.max(0, ((posAttr.getX(v) - bb.min.x) * sx) | 0));
            const cy = Math.min(gridRes, Math.max(0, ((posAttr.getY(v) - bb.min.y) * sy) | 0));
            const cz = Math.min(gridRes, Math.max(0, ((posAttr.getZ(v) - bb.min.z) * sz) | 0));
            let oct = 0;
            if (normAttr) {
                if (normAttr.getX(v) >= 0) oct |= 4;
                if (normAttr.getY(v) >= 0) oct |= 2;
                if (normAttr.getZ(v) >= 0) oct |= 1;
            }
            const cid = (cx + cy * strideY + cz * strideZ) * 8 + oct;
            let rep = cellToRep[cid];
            if (rep === -1) {
                rep = v;
                cellToRep[cid] = v;
            }
            vertToRep[v] = rep;
        }

        const temp = new Uint32Array(indices.length);
        let ptr = 0;
        for (let i = 0; i < indices.length; i += 3) {
            const a = vertToRep[indices[i]];
            const b = vertToRep[indices[i + 1]];
            const c = vertToRep[indices[i + 2]];
            if (a !== b && b !== c && c !== a) {
                temp[ptr++] = a;
                temp[ptr++] = b;
                temp[ptr++] = c;
            }
        }
        if (ptr === 0 || ptr >= indices.length * 0.9) return null;
        return new THREE.BufferAttribute(temp.slice(0, ptr), 1);
    }

    function setBayLod(bayIndex, useNear) {
        const decor = bayDecor[bayIndex];
        const target = useNear ? 1 : 0;
        if (!decor || decor.currentLod === target) return;
        decor.currentLod = target;
        const list = decor.lodMeshes;
        for (let i = 0; i < list.length; i++) {
            list[i].mesh.geometry.setIndex(useNear ? list[i].nearIndex : list[i].farIndex);
        }
    }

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
                async gltf => {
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
                    const upgradedMats = new Map();
                    const upgradeMat = m => {
                        if (!m) return m;
                        if (upgradedMats.has(m)) return upgradedMats.get(m);
                        let res = m;
                        if (m.isMeshBasicMaterial) {
                            res = new THREE.MeshStandardMaterial({
                                name: m.name,
                                map: m.map || null,
                                color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
                                transparent: Boolean(m.transparent),
                                opacity: m.opacity !== undefined ? m.opacity : 1,
                                alphaTest: m.alphaTest || 0,
                                side: m.side !== undefined ? m.side : THREE.FrontSide,
                                roughness: 0.34,
                                metalness: 0.38,
                                envMapIntensity: 1.45
                            });
                        } else if ('envMapIntensity' in m) {
                            m.envMapIntensity = 1.45;
                        }
                        upgradedMats.set(m, res);
                        return res;
                    };

                    decor.lodMeshes.length = 0;
                    const meshes = [];
                    model.traverse(child => {
                        if (child.isMesh) meshes.push(child);
                    });

                    for (let mi = 0; mi < meshes.length; mi++) {
                        const child = meshes[mi];
                        let denseMesh = false;

                        if (child.geometry) {
                            if (!child.geometry.boundingSphere) {
                                child.geometry.computeBoundingSphere();
                            }
                            const pos = child.geometry.attributes.position;
                            if (pos) {
                                tris += child.geometry.index
                                    ? child.geometry.index.count / 3
                                    : pos.count / 3;
                            }
                            if (child.geometry.index) {
                                const meshTris = child.geometry.index.count / 3;
                                denseMesh = meshTris > 15000;
                                const nearIndex = meshTris > 25000
                                    ? (buildLodIndexBuffer(child.geometry, 56) || child.geometry.index)
                                    : child.geometry.index;
                                const farIndex = meshTris > 3500
                                    ? (buildLodIndexBuffer(child.geometry, 24) || nearIndex)
                                    : nearIndex;
                                if (farIndex !== nearIndex) {
                                    child.geometry.setIndex(bayIndex === 0 ? nearIndex : farIndex);
                                    decor.lodMeshes.push({ mesh: child, nearIndex, farIndex });
                                } else if (nearIndex !== child.geometry.index) {
                                    child.geometry.setIndex(nearIndex);
                                }
                            }
                        }

                        if (Array.isArray(child.material)) {
                            child.material = child.material.map(upgradeMat);
                        } else if (child.material) {
                            child.material = upgradeMat(child.material);
                        }

                        // Yield between heavy LOD meshes while the intro video is playing so frames never drop
                        if (denseMesh && isIntroActive()) {
                            await new Promise(r => setTimeout(r, 0));
                        }
                    }
                    decor.currentLod = bayIndex === 0 ? 1 : 0;

                    // Extract actual paint color from the GLB's materials/textures
                    const extractedColor = extractCarPaintColor(model, bay.paintHints, bay.fallbackHex);
                    const palette = buildEnvironmentPalette(extractedColor);
                    bayPalettes[bayIndex] = palette;
                    if (bayIndex === lastAppliedThemeBay) {
                        lastAppliedThemeBay = -1;
                    }

                    // Update bay ring, floor glow & light portal to match this car's paint
                    decor.ringMat.color.copy(palette.accent);
                    decor.poolMat.color.copy(palette.accent);
                    decor.portalMat.color.copy(palette.accent);

                    decor.carHolder.add(model);

                    // Freeze static internal GLB node transforms so rotating carHolder skips per-node matrix compose
                    model.traverse(node => {
                        node.updateMatrix();
                        node.matrixAutoUpdate = false;
                    });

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

    // Defer heavy GLB downloads until the intro video finishes buffering (so video gets 100% bandwidth)
    function waitForIntroVideoBuffered() {
        if (!document.documentElement.classList.contains('intro-active') || window.__INTRO_VIDEO_STATS__?.ready) {
            return Promise.resolve();
        }
        return new Promise(resolve => {
            const onReady = () => {
                window.removeEventListener('intro-video-ready', onReady);
                window.removeEventListener('intro-finished', onReady);
                resolve();
            };
            window.addEventListener('intro-video-ready', onReady, { once: true });
            window.addEventListener('intro-finished', onReady, { once: true });
        });
    }

    // Load Bay 0 first so the hero appears right away, then stagger remaining bays gently
    (async function loadBaysSequentially() {
        await waitForIntroVideoBuffered();
        for (let idx = 0; idx < CAR_BAYS.length; idx++) {
            await loadCarIntoBay(idx);
            if (idx < CAR_BAYS.length - 1) {
                await new Promise(r => setTimeout(r, isIntroActive() ? 140 : 40));
            }
        }
        try {
            renderer.compile(scene, camera);
        } catch (e) {}
        status.ready = true;
    })();

    // =========================================================================
    // Scroll-Triggered Non-Overlapping Vehicle Audio Controller (audios/)
    // =========================================================================
    const bayAudioTracks = CAR_BAYS.map((bay, idx) => {
        const audio = new Audio(bay.audioSrc);
        audio.preload = document.documentElement.classList.contains('intro-active') ? 'none' : 'auto';
        audio.loop = false;
        audio.volume = 0;
        audio.playbackRate = bay.audioRate || 1.0;
        audio.preservesPitch = false;
        audio.mozPreservesPitch = false;
        audio.webkitPreservesPitch = false;
        audio.addEventListener('error', () => {
            status.audio.errors.push(`${bay.audioSrc}: audio failed to load`);
        });
        audio.addEventListener('ended', () => {
            if (currentAudioBay === idx) {
                status.audio.activeBay = -1;
                status.audio.activeSrc = null;
            }
        });
        return audio;
    });

    const TARGET_AUDIO_VOLUME = 0.55;
    let audioUnlocked = false;
    let currentAudioBay = -1;
    let scrollAudioTimer = null;
    let switchToken = 0;
    let fadeTimerId = null;

    function isIntroActive() {
        return document.documentElement.classList.contains('intro-active');
    }

    function stopAndResetAllTracks(exceptIdx) {
        bayAudioTracks.forEach((audio, idx) => {
            if (idx === exceptIdx) return;
            try {
                audio.pause();
                audio.currentTime = 0;
                audio.volume = 0;
            } catch (e) {}
        });
    }

    function fadeVolume(audio, fromVol, toVol, durationMs, token, onDone) {
        if (fadeTimerId !== null) {
            clearInterval(fadeTimerId);
            fadeTimerId = null;
        }
        const start = performance.now();
        fadeTimerId = setInterval(() => {
            if (token !== switchToken) {
                clearInterval(fadeTimerId);
                fadeTimerId = null;
                return;
            }
            const t = Math.min(1, (performance.now() - start) / Math.max(1, durationMs));
            audio.volume = Math.max(0, Math.min(1, fromVol + (toVol - fromVol) * t));
            if (t >= 1) {
                clearInterval(fadeTimerId);
                fadeTimerId = null;
                if (onDone) onDone();
            }
        }, 20);
    }

    function playBayAudio(bayIdx) {
        if (!audioUnlocked || isIntroActive()) return;
        if (bayIdx < 0 || bayIdx >= bayAudioTracks.length) return;
        if (bayIdx === currentAudioBay) return;

        const token = ++switchToken;
        const prevIdx = currentAudioBay;
        currentAudioBay = bayIdx;

        const startNextTrack = () => {
            if (token !== switchToken || isIntroActive()) return;
            stopAndResetAllTracks(bayIdx);
            const nextAudio = bayAudioTracks[bayIdx];
            nextAudio.playbackRate = CAR_BAYS[bayIdx].audioRate || 1.0;
            nextAudio.currentTime = 0;
            nextAudio.volume = 0;
            status.audio.activeBay = bayIdx;
            status.audio.activeSrc = CAR_BAYS[bayIdx].audioSrc;
            status.audio.lastPlayedBay = bayIdx;

            const playPromise = nextAudio.play();
            if (playPromise && playPromise.then) {
                playPromise
                    .then(() => {
                        if (token === switchToken) {
                            fadeVolume(nextAudio, 0, TARGET_AUDIO_VOLUME, 220, token);
                        }
                    })
                    .catch(() => {
                        // Browser blocked autoplay until explicit user gesture
                    });
            } else {
                fadeVolume(nextAudio, 0, TARGET_AUDIO_VOLUME, 220, token);
            }
        };

        if (prevIdx >= 0 && prevIdx < bayAudioTracks.length && !bayAudioTracks[prevIdx].paused) {
            const prevAudio = bayAudioTracks[prevIdx];
            fadeVolume(prevAudio, prevAudio.volume, 0, 110, token, () => {
                try {
                    prevAudio.pause();
                    prevAudio.currentTime = 0;
                } catch (e) {}
                startNextTrack();
            });
        } else {
            startNextTrack();
        }
    }

    function scheduleBayAudioForScroll() {
        if (!audioUnlocked || isIntroActive()) return;
        if (scrollAudioTimer !== null) {
            clearTimeout(scrollAudioTimer);
        }
        scrollAudioTimer = setTimeout(() => {
            scrollAudioTimer = null;
            const nearestBay = Math.round(targetScroll * (CAR_BAYS.length - 1));
            playBayAudio(nearestBay);
        }, 120);
    }

    function unlockAudio() {
        if (!audioUnlocked) {
            audioUnlocked = true;
            status.audio.unlocked = true;
        }
    }

    const clock = new THREE.Clock();
    let lastTime = performance.now();
    let slowFrames = 0;
    let dprReduced = false;

    ['pointerdown', 'click', 'touchstart', 'keydown', 'wheel'].forEach(evt => {
        window.addEventListener(evt, unlockAudio, { passive: true, once: true });
    });
    window.addEventListener('intro-finished', () => {
        lastTime = performance.now();
        slowFrames = 0;
        bayAudioTracks.forEach(a => { a.preload = 'auto'; });
        unlockAudio();
        scheduleBayAudioForScroll();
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
        scheduleBayAudioForScroll();
    }, { passive: true });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        const dims = getReflectDims();
        reflectRT.setSize(dims.w, dims.h);
        reflectUniforms.uReflectTexel.value.set(1 / dims.w, 1 / dims.h);
    });

    // Live interpolated environment colors
    const curBg = new THREE.Color();
    const curAccent = new THREE.Color();
    const curHemiSky = new THREE.Color();
    const curFloorTint = new THREE.Color();
    const lookTarget = new THREE.Vector3();
    const bayFocus = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const camPosSmooth = new THREE.Vector3(2.2, 3.2, 7.5);
    const lookSmooth = new THREE.Vector3(-0.45, 0.65, -12.5);

    window.__CHECK_GARAGE_VISIBILITY__ = () => {
        camera.updateMatrixWorld();
        return CAR_BAYS.map((bay, idx) => {
            const ndc = bay.pos.clone().setY(0.8).project(camera);
            return {
                name: bay.name,
                visible: Boolean(bayDecor[idx].group.visible && bayDecor[idx].carHolder.children.length > 1),
                ndc: {
                    x: Number(ndc.x.toFixed(2)),
                    y: Number(ndc.y.toFixed(2)),
                    z: Number(ndc.z.toFixed(2))
                },
                inFrontAndOnScreen: ndc.z > -1 && ndc.z < 1 && Math.abs(ndc.x) < 0.92 && Math.abs(ndc.y) < 0.92
            };
        });
    };

    function animate(now) {
        requestAnimationFrame(animate);
        if (isIntroActive()) {
            lastTime = now;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;
        const elapsed = clock.getElapsedTime();

        if (!dprReduced && renderer.getPixelRatio() > 0.75) {
            slowFrames = dt > 0.045 ? slowFrames + 1 : 0;
            if (slowFrames >= 4) {
                dprReduced = true;
                renderer.setPixelRatio(0.75);
                renderer.setSize(window.innerWidth, window.innerHeight, false);
            }
        }

        const damp = 1 - Math.exp(-dt * 5.5);
        smoothPX += (pointerX - smoothPX) * damp;
        smoothPY += (pointerY - smoothPY) * damp;
        smoothScroll += (targetScroll - smoothScroll) * damp;

        // Map scroll progress across all 7 vehicle bays
        const maxIdx = CAR_BAYS.length - 1;
        const fIdx = smoothScroll * maxIdx;
        const i0 = Math.min(maxIdx, Math.max(0, Math.floor(fIdx)));
        const i1 = Math.min(maxIdx, i0 + 1);
        const alpha = fIdx - i0;
        const nearestBay = Math.max(0, Math.min(maxIdx, Math.round(fIdx)));

        // Blend from diagonal Hero Gallery overview (clear of Rubik's Cube) to close-up bay framing on scroll
        bayFocus.lerpVectors(CAR_BAYS[i0].pos, CAR_BAYS[i1].pos, alpha);

        const heroBlend = Math.max(0, 1 - smoothScroll * 4.5);
        const swingAngle = Math.sin(elapsed * 0.26) * 0.22 + smoothPX * 0.48;
        const r0 = CAR_BAYS[i0].camRadius || 6.4;
        const r1 = CAR_BAYS[i1].camRadius || 6.4;
        const radius = r0 + (r1 - r0) * alpha;
        const camHeight = (radius < 5.0 ? 1.95 : 2.55) + heroBlend * 0.65 + Math.sin(elapsed * 0.38) * 0.07 - smoothPY * 0.28;
        const baseCamX = bayFocus.x + Math.sin(swingAngle) * radius;
        const baseCamZ = bayFocus.z + Math.cos(swingAngle) * radius;
        desiredCamPos.set(
            baseCamX * (1 - heroBlend) + (2.2 + smoothPX * 0.8) * heroBlend,
            camHeight,
            baseCamZ * (1 - heroBlend) + 7.5 * heroBlend
        );
        lookTarget.set(
            bayFocus.x * (1 - heroBlend) + (-0.45) * heroBlend,
            0.88 - smoothPY * 0.18 - heroBlend * 0.22,
            (bayFocus.z - 3.2) * (1 - heroBlend) + (-12.5) * heroBlend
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

        scene.background.copy(curBg);
        scene.fog.color.copy(curBg);
        hemiLight.color.copy(curHemiSky);
        floorMat.color.copy(curFloorTint);

        keyLight.position.set(lookSmooth.x + 6, 12, lookSmooth.z + 9);
        keyLight.target.position.copy(lookSmooth);

        fillLight.position.set(lookSmooth.x - 8, 5.5, lookSmooth.z + 6);
        fillLight.target.position.copy(lookSmooth);

        // Keep all 7 bays visible down the studio gallery, switch active LOD, and rotate active turntables
        bayDecor.forEach((decor, idx) => {
            decor.group.visible = true;
            setBayLod(idx, idx === nearestBay);
            if (idx === i0 || idx === i1) {
                decor.carHolder.rotation.y = CAR_BAYS[idx].bayYaw + elapsed * 0.18;
            }
        });

        // Animate mounted car photo frames inside the studio house & match active vehicle color
        frameBorderMat.color.copy(curAccent);
        const frameSpan = 56;
        wallPhotoFrames.forEach(({ frameGroup, baseZ, idx }) => {
            const shiftedZ = ((baseZ + elapsed * 1.1 + 48) % frameSpan + frameSpan) % frameSpan - 48;
            frameGroup.position.z = shiftedZ;
            frameGroup.position.y = 3.35 + Math.sin(elapsed * 1.1 + idx * 0.85) * 0.18;
        });

        // Sync CSS ambient accent & backdrop gradient variables only when active vehicle bay changes
        // (avoids 60 FPS root style invalidation across the entire DOM)
        if (nearestBay !== lastAppliedThemeBay) {
            lastAppliedThemeBay = nearestBay;
            const themePal = bayPalettes[nearestBay];
            const rootStyle = document.documentElement.style;
            rootStyle.setProperty('--garage-accent', '#' + themePal.accent.getHexString());
            rootStyle.setProperty('--garage-bg-tint', '#' + themePal.bg.getHexString());
            rootStyle.setProperty(
                '--garage-accent-rgb',
                `${Math.round(themePal.accent.r * 255)}, ${Math.round(themePal.accent.g * 255)}, ${Math.round(themePal.accent.b * 255)}`
            );
        }

        dustPoints.rotation.y = elapsed * 0.015;

        // Render glossy planar reflection pass (vehicles, wall frames & studio light bars) onto floor + plinths
        renderer.getDrawingBufferSize(reflectDrawSize);
        reflectUniforms.uReflectRes.value.copy(reflectDrawSize);

        reflectCam.fov = camera.fov;
        reflectCam.aspect = camera.aspect;
        reflectCam.near = camera.near;
        reflectCam.far = camera.far;
        reflectCam.updateProjectionMatrix();
        reflectCam.position.set(camera.position.x, 0.05 - camera.position.y, camera.position.z);
        reflectCam.up.set(0, 1, 0);
        reflectCam.lookAt(lookSmooth.x, 0.05 - lookSmooth.y, lookSmooth.z);

        floorMesh.visible = false;
        dustPoints.visible = false;
        for (let i = 0; i < bayDecor.length; i++) {
            const d = bayDecor[i];
            d.plinth.visible = false;
            d.pool.visible = false;
            d.contactShadow.visible = false;
            setBayLod(i, false);
        }
        renderer.setRenderTarget(reflectRT);
        renderer.clear();
        renderer.render(scene, reflectCam);
        renderer.setRenderTarget(null);

        floorMesh.visible = true;
        dustPoints.visible = true;
        for (let i = 0; i < bayDecor.length; i++) {
            const d = bayDecor[i];
            d.plinth.visible = true;
            d.pool.visible = true;
            d.contactShadow.visible = true;
            setBayLod(i, i === nearestBay);
        }

        renderer.render(scene, camera);
    }

    requestAnimationFrame(animate);
})();
