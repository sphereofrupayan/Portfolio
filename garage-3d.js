import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PostPipeline } from './garage-post.js';
import {
    HALL, SPOT_ANCHORS, createTextures, createMaterials, buildStudioEnvironmentScene,
    buildHall, createLightShafts, prepareDeskModel
} from './garage-studio.js';

(function initRealistic3DGarage() {
    const canvas = document.getElementById('garage-3d-canvas');
    if (!canvas) return;

    // Expose diagnostics for verification
    const status = {
        ready: false,
        allBaysLoaded: false,
        garageMode: false,
        activeGarageBay: 0,
        garageBayTarget: 0,
        orbitYaw: 0,
        framesRendered: 0,
        cars: [],
        errors: [],
        desk: { loaded: false, size: null, position: null, minY: null },
        quality: 'high',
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
            antialias: false,            // anti-aliasing is handled by the post pipeline (FXAA on a supersampled buffer)
            powerPreference: 'high-performance',
            alpha: false,
            stencil: false
        });
    } catch (err) {
        status.errors.push('WebGLRenderer init failed: ' + err.message);
        return;
    }

    const params = new URLSearchParams(location.search);
    const forcedQuality = params.get('gq');
    const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Quality tiers (the governor steps down when the frame time stays high; never steps back up to avoid flicker)
    const dpr = window.devicePixelRatio || 1;
    const TIERS = [
        { name: 'low', pr: Math.min(dpr, 0.85), ao: false, bloom: false, reflect: 0.34 },
        { name: 'medium', pr: Math.min(dpr, 1.0), ao: false, bloom: true, reflect: 0.46 },
        { name: 'high', pr: Math.min(dpr, 1.5), ao: true, bloom: true, reflect: 0.58 }
    ];
    let tierIndex = isCoarsePointer ? 1 : 2;
    if (forcedQuality) {
        const forced = TIERS.findIndex(t => t.name === forcedQuality);
        if (forced >= 0) tierIndex = forced;
    }
    const governorEnabled = !forcedQuality;

    renderer.setPixelRatio(TIERS[tierIndex].pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.NoToneMapping;       // tone mapping + grading happen in the HDR post pipeline
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;            // the desk is static: shadow maps are rendered once (on demand)

    let post = null;
    try {
        post = new PostPipeline(renderer);
    } catch (err) {
        status.errors.push('Post pipeline unavailable, using direct rendering: ' + err.message);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
    }

    const scene = new THREE.Scene();
    const initialBg = new THREE.Color(0x050814);
    scene.background = initialBg.clone();
    scene.fog = new THREE.FogExp2(0x050814, 0.015);

    // Studio image-based lighting: long LED strips + softboxes (gives car paint & chrome long clean highlights)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = buildStudioEnvironmentScene();
    const envTex = pmremGenerator.fromScene(envScene, 0.035).texture;
    scene.environment = envTex;
    envScene.traverse(o => {
        if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
    });
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
        40,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.12,
        120
    );

    // ---------------------------------------------------------------------
    // Cinematic lighting rig
    // ---------------------------------------------------------------------
    const ambientLight = new THREE.AmbientLight(0x9fb4d6, 0.08);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xcfe0ff, 0x040608, 0.30);
    hemiLight.position.set(0, 18, 0);
    scene.add(hemiLight);

    // Studio key + cool fill follow the camera focus (no shadow cost)
    const keyLight = new THREE.DirectionalLight(0xfff3e2, 0.45);
    keyLight.position.set(6, 12, 9);
    keyLight.castShadow = false;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new THREE.DirectionalLight(0xaecbff, 0.38);
    fillLight.position.set(-8, 5.5, 6);
    scene.add(fillLight);
    scene.add(fillLight.target);

    // Soft focused spotlights on the desk. The key light renders a high-quality static shadow map.
    const deskKey = new THREE.SpotLight(0xfff0dc, 250, 18, 0.36, 0.92, 2);
    deskKey.position.copy(SPOT_ANCHORS.key);
    deskKey.target.position.copy(SPOT_ANCHORS.target);
    deskKey.castShadow = true;
    deskKey.shadow.mapSize.set(2048, 2048);
    deskKey.shadow.camera.near = 2.0;
    deskKey.shadow.camera.far = 13;
    deskKey.shadow.bias = -0.0002;
    deskKey.shadow.normalBias = 0.015;
    deskKey.shadow.radius = 2.5;
    scene.add(deskKey, deskKey.target);

    const deskTop = new THREE.SpotLight(0xf3f7ff, 95, 18, 0.44, 1.0, 2);
    deskTop.position.copy(SPOT_ANCHORS.top);
    deskTop.target.position.copy(SPOT_ANCHORS.target);
    scene.add(deskTop, deskTop.target);

    // Asphalt Legends dual-neon rim lights carve the centered gaming desk out of the dark
    const deskRim = new THREE.SpotLight(0x00e5ff, 185, 20, 0.52, 1.0, 2);
    deskRim.position.copy(SPOT_ANCHORS.rim);
    deskRim.target.position.set(0, 0.7, 0);
    scene.add(deskRim, deskRim.target);

    const deskMagentaRim = new THREE.SpotLight(0xff1f8e, 155, 20, 0.54, 1.0, 2);
    deskMagentaRim.position.set(-SPOT_ANCHORS.rim.x, 3.2, -SPOT_ANCHORS.rim.z);
    deskMagentaRim.target.position.set(0, 0.7, 0);
    scene.add(deskMagentaRim, deskMagentaRim.target);

    // Warm practical glow from the desk lamp bulb (positioned once the desk is loaded)
    const lampLight = new THREE.PointLight(0xffb36b, 0, 3.4, 2);
    scene.add(lampLight);

    // Overhead spot that follows the active vehicle bay
    const bayLight = new THREE.SpotLight(0xf2f6ff, 340, 24, 0.52, 0.92, 2);
    bayLight.position.set(0, 8, 0);
    scene.add(bayLight, bayLight.target);

    // ---------------------------------------------------------------------
    // Procedural PBR textures + materials
    // ---------------------------------------------------------------------
    const tex = createTextures(maxAniso);
    const M = createMaterials(tex);

    // ---------------------------------------------------------------------
    // Planar reflection buffer (HDR, mip-mapped, depth aware) for the polished epoxy
    // ---------------------------------------------------------------------
    const reflectCam = camera.clone();
    const reflectUniforms = {
        uReflectMap: { value: null },
        uReflectDepth: { value: null },
        uReflectRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uReflectSize: { value: new THREE.Vector2(512, 288) },
        uNear: { value: camera.near },
        uFar: { value: camera.far }
    };
    let reflectRT = null;
    function buildReflectTarget() {
        const base = new THREE.Vector2();
        renderer.getDrawingBufferSize(base);
        const s = TIERS[tierIndex].reflect;
        const w = Math.min(1280, Math.max(256, Math.round(base.x * s)));
        const h = Math.min(720, Math.max(144, Math.round(base.y * s)));
        if (reflectRT) {
            reflectRT.depthTexture.dispose();
            reflectRT.dispose();
        }
        const depth = new THREE.DepthTexture(w, h);
        depth.type = THREE.UnsignedIntType;
        reflectRT = new THREE.WebGLRenderTarget(w, h, {
            type: THREE.HalfFloatType,
            format: THREE.RGBAFormat,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: true,
            depthBuffer: true,
            depthTexture: depth
        });
        reflectUniforms.uReflectMap.value = reflectRT.texture;
        reflectUniforms.uReflectDepth.value = depth;
        reflectUniforms.uReflectSize.value.set(w, h);
        reflectUniforms.uReflectRes.value.set(post ? post.width : base.x, post ? post.height : base.y);
    }

    /**
     * Injects a physically-motivated planar reflection into a MeshStandard/Physical material:
     *  - Schlick Fresnel (stronger at grazing angles, subtle straight down)
     *  - contact-hardening blur: reflection sharpness depends on the distance between the floor and the reflected object
     *  - roughness-driven vertical streaking and micro-normal distortion (no perfect mirror)
     */
    function applyPlanarReflection(mat, { strength = 0.95, f0 = 0.085, blurBase = 0.0042, blurTravel = 0.0026, distort = 0.045, key }) {
        mat.onBeforeCompile = shader => {
            Object.keys(reflectUniforms).forEach(k => { shader.uniforms[k] = reflectUniforms[k]; });
            shader.fragmentShader =
                'uniform sampler2D uReflectMap;\nuniform sampler2D uReflectDepth;\nuniform vec2 uReflectRes;\nuniform vec2 uReflectSize;\nuniform float uNear;\nuniform float uFar;\n' +
                shader.fragmentShader.replace(
                    '#include <opaque_fragment>',
                    `
                    {
                        vec2 pSuv = gl_FragCoord.xy / uReflectRes;
                        vec2 pRuv = vec2(pSuv.x, 1.0 - pSuv.y);
                        vec3 pDn = normal - nonPerturbedNormal;
                        pRuv += vec2(pDn.x, -pDn.y) * ${distort.toFixed(3)};
                        pRuv = clamp(pRuv, vec2(0.004), vec2(0.996));
                        float pZf = vViewPosition.z;
                        float pDr = texture2D(uReflectDepth, pRuv).x;
                        float pZr = -perspectiveDepthToViewZ(pDr, uNear, uFar);
                        float pTravel = pDr >= 0.9999 ? 14.0 : clamp(pZr - pZf, 0.0, 14.0);
                        float pSpread = ${blurBase.toFixed(4)} * (0.30 + roughnessFactor * 3.0) + pTravel * ${blurTravel.toFixed(4)};
                        float pLod = clamp(log2(max(pSpread * uReflectSize.y, 1.0)), 0.0, 5.5);
                        float pAspect = uReflectSize.x / uReflectSize.y;
                        float pIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                        float pJitter = (pIgn - 0.5) * 0.25;
                        vec3 pRefl = vec3(0.0);
                        float pW = 0.0;
                        for (int i = -3; i <= 3; i++) {
                            float fi = float(i) + pJitter;
                            float w = exp(-fi * fi * 0.22);
                            vec2 o = vec2(fi * 0.16 / pAspect, fi * 0.62) * pSpread;
                            pRefl += textureLod(uReflectMap, clamp(pRuv + o, vec2(0.003), vec2(0.997)), pLod).rgb * w;
                            pW += w;
                        }
                        pRefl /= pW;
                        float pNdv = clamp(dot(normalize(nonPerturbedNormal), normalize(geometryViewDir)), 0.0, 1.0);
                        float pF = ${f0.toFixed(3)} + (1.0 - ${f0.toFixed(3)}) * pow(1.0 - pNdv, 3.6);
                        float pAtt = 1.0 / (1.0 + pTravel * 0.022);
                        float pK = clamp(pF * ${strength.toFixed(3)}, 0.0, 0.90);
                        outgoingLight = outgoingLight * (1.0 - pK) + pRefl * pK * pAtt;
                    }
                    #include <opaque_fragment>`
                );
        };
        mat.customProgramCacheKey = () => key;
    }

    applyPlanarReflection(M.floor, { strength: 1.0, f0: 0.085, key: 'floor-planar-v4' });
    M.floor.color.set(0xffffff);

    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(HALL.half * 2 + 1.2, HALL.half * 2 + 1.2), M.floor);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    floorMesh.matrixAutoUpdate = false;
    floorMesh.updateMatrix();
    scene.add(floorMesh);

    // Soft radial helpers for each vehicle bay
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
        grad.addColorStop(0, 'rgba(0,0,0,0.9)');
        grad.addColorStop(0.5, 'rgba(0,0,0,0.55)');
        grad.addColorStop(0.82, 'rgba(0,0,0,0.16)');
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

    // ---------------------------------------------------------------------
    // Vehicle bays: arranged on a ring around the centred desk.
    // Actual 3D car & motorcycle assets in /cars, matching engine audio in /audios
    // ---------------------------------------------------------------------
    const BAY_RING_START = Math.PI * (154 / 180);
    const BAY_COUNT = 7;
    const ringPos = (i) => {
        const phi = BAY_RING_START + (i * Math.PI * 2) / BAY_COUNT;
        return { phi, pos: new THREE.Vector3(Math.sin(phi) * HALL.ringRadius, 0, Math.cos(phi) * HALL.ringRadius) };
    };
    const CAR_BAYS = [
        {
            name: 'Lamborghini Aventador',
            url: 'cars/lamborghini_aventador.glb',
            bayYaw: 0.48,
            targetLength: 4.78,
            plinthRadius: 2.70,
            camRadius: 6.4,
            paintHints: ['mt_body', 'aventador', 'body', 'paint'],
            fallbackHex: 0xff6a00,
            audioSrc: 'audios/freesound_community-lambo-start-up-sound-26364.mp3',
            audioRate: 1.0
        },
        {
            name: '2026 Zenvo Aurora Tur',
            url: 'cars/2026_zenvo_aurora_tur.glb',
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
            name: '2015 McLaren P1 GTR',
            url: 'cars/mclaren_p1_gtr.glb',
            bayYaw: -0.48,
            targetLength: 4.65,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0xffb800,
            audioSrc: 'audios/dragon-studio-car-engine-372477.mp3',
            audioRate: 1.0
        },
        {
            name: 'Ferrari Italia',
            url: 'cars/ferrari_supercar.glb',
            bayYaw: 0.50,
            targetLength: 4.58,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['scocca', 'body', 'paint'],
            fallbackHex: 0xd41920,
            audioSrc: 'audios/dragon-studio-car-engine-roaring-376881.mp3',
            audioRate: 1.06
        },
        {
            name: '1962 Ferrari 250 GTO',
            url: 'cars/1962_ferrari_250_gto.glb',
            bayYaw: -0.48,
            targetLength: 4.55,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['mm_ext', 'ext', 'paint', 'body'],
            fallbackHex: 0xc81c24,
            audioSrc: 'audios/freesound_community-lambo-start-up-sound-26364.mp3',
            audioRate: 1.0
        },
        {
            name: 'SHC MC Concept',
            url: 'cars/shc_mc_free_promotion_car.glb',
            bayYaw: 0.48,
            targetLength: 4.75,
            plinthRadius: 2.65,
            camRadius: 6.4,
            paintHints: ['grey_car_paint', 'paint', 'body'],
            fallbackHex: 0x62748a,
            audioSrc: 'audios/dragon-studio-car-engine-372477.mp3',
            audioRate: 1.0
        },
        {
            name: '2026 Red Bull RB22',
            url: 'cars/2026_redbull_rb22.glb',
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
    CAR_BAYS.forEach((bay, i) => {
        const rp = ringPos(i);
        bay.pos = rp.pos;
        bay.phi = rp.phi;
        // direction from the bay toward the desk (camera sits on this side, looking outward at the vehicle)
        bay.inward = new THREE.Vector3(-Math.sin(rp.phi), 0, -Math.cos(rp.phi));
        bay.inwardAngle = Math.atan2(bay.inward.x, bay.inward.z);
    });

    // Sleek smoked-obsidian reflective turntables + overhead diffused softboxes
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.78, roughness: 0.3, envMapIntensity: 0.85 });
    const turntableMat = new THREE.MeshPhysicalMaterial({
        color: 0x0a0d12, metalness: 0.18, roughness: 0.14, clearcoat: 0.65, clearcoatRoughness: 0.07, envMapIntensity: 0.18
    });
    applyPlanarReflection(turntableMat, { strength: 0.9, f0: 0.085, distort: 0.0, key: 'turntable-planar-v4' });
    const softboxDiffuserMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf6f9ff).multiplyScalar(3.2) });
    const cableGeo = new THREE.BoxGeometry(0.014, 3.4, 0.014);

    const bayDecor = CAR_BAYS.map((bay) => {
        const group = new THREE.Group();
        group.position.copy(bay.pos);
        group.rotation.y = bay.phi + Math.PI;   // local -Z points away from the desk (toward the wall)

        const pRad = bay.plinthRadius || 3.05;
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad + 0.07, 0.04, 72), turntableMat);
        plinth.position.y = 0.02;
        plinth.matrixAutoUpdate = false;
        plinth.updateMatrix();
        group.add(plinth);

        // Delicate hairline accent ring around the turntable (HDR so it blooms softly)
        const ringMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(bay.fallbackHex).multiplyScalar(1.6),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(pRad + 0.02, pRad + 0.06, 96), ringMat);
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
            opacity: 0.2,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(pRad * 2.7, pRad * 2.7), poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.006;
        pool.matrixAutoUpdate = false;
        pool.updateMatrix();
        group.add(pool);

        // Suspended overhead diffused lightbox panel (reflects cleanly on vehicle body & tank)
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

        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
            const cable = new THREE.Mesh(cableGeo, M.darkSteel);
            cable.position.set(sx * (sbW / 2 - 0.15), 7.15, sz * (sbL / 2 - 0.15));
            cable.matrixAutoUpdate = false;
            cable.updateMatrix();
            group.add(cable);
        });

        // Architectural studio monolith portal behind the bay with recessed accent LED strip
        const portalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(bay.fallbackHex).multiplyScalar(1.6), transparent: true, opacity: 0.88 });
        const gateW = sbW + 1.2;
        const gateZ = -(pRad + 1.25);
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.36, 0.20, 0.24), plinthMat);
        topBeam.position.set(0, 4.25, gateZ);
        topBeam.matrixAutoUpdate = false;
        topBeam.updateMatrix();
        group.add(topBeam);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.032, 0.04), portalMat);
        topBar.position.set(0, 4.14, gateZ + 0.11);
        topBar.matrixAutoUpdate = false;
        topBar.updateMatrix();
        group.add(topBar);
        [-1, 1].forEach(s => {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.25, 0.26), plinthMat);
            pillar.position.set(s * (gateW / 2 + 0.07), 2.125, gateZ);
            pillar.matrixAutoUpdate = false;
            pillar.updateMatrix();
            group.add(pillar);
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 4.12, 0.04), portalMat);
            blade.position.set(s * (gateW / 2 - 0.02), 2.06, gateZ + 0.12);
            blade.matrixAutoUpdate = false;
            blade.updateMatrix();
            group.add(blade);
        });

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
        return { group, plinth, pool, contactShadow, carHolder, ringMat, poolMat, portalMat, lodMeshes: [], currentLod: -1, turntableYaw: bay.bayYaw, turnSpeed: 0 };
    });

    // ---------------------------------------------------------------------
    // Architecture, equipment, accessories (merged static geometry)
    // ---------------------------------------------------------------------
    const hall = buildHall(M, CAR_BAYS.map(b => ({ phi: b.phi, plinthRadius: b.plinthRadius })));
    scene.add(hall.root);

    // Light shafts from the desk spotlights
    const shafts = createLightShafts([SPOT_ANCHORS.key, SPOT_ANCHORS.top], SPOT_ANCHORS.target);
    scene.add(shafts.group);

    // ---------------------------------------------------------------------
    // Gallery frames hung flush on the walls (gently drifting + bobbing, no popping)
    // ---------------------------------------------------------------------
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
    const frameBorderMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.1 });
    const frameBackingMat = new THREE.MeshStandardMaterial({ color: 0x07090d, metalness: 0.7, roughness: 0.35 });
    const frameGeos = {
        backing: new THREE.BoxGeometry(3.4, 2.1, 0.07),
        border: new THREE.BoxGeometry(3.54, 2.24, 0.04),
        photo: new THREE.PlaneGeometry(3.26, 1.96)
    };
    const wallPhotoFrames = [];
    const wallDefs = [
        { n: new THREE.Vector3(0, 0, 1), t: new THREE.Vector3(1, 0, 0), ry: 0, p: new THREE.Vector3(0, 0, -HALL.half) },
        { n: new THREE.Vector3(-1, 0, 0), t: new THREE.Vector3(0, 0, 1), ry: -Math.PI / 2, p: new THREE.Vector3(HALL.half, 0, 0) },
        { n: new THREE.Vector3(0, 0, -1), t: new THREE.Vector3(-1, 0, 0), ry: Math.PI, p: new THREE.Vector3(0, 0, HALL.half) },
        { n: new THREE.Vector3(1, 0, 0), t: new THREE.Vector3(0, 0, -1), ry: Math.PI / 2, p: new THREE.Vector3(-HALL.half, 0, 0) }
    ];
    const slotOffsets = [-11.5, 0, 11.5];
    CAR_PHOTO_FILES.forEach((url, idx) => {
        const wall = wallDefs[idx % 4];
        const slot = slotOffsets[Math.floor(idx / 4)];
        const frameGroup = new THREE.Group();

        frameGroup.add(new THREE.Mesh(frameGeos.backing, frameBackingMat));
        const border = new THREE.Mesh(frameGeos.border, frameBorderMat);
        border.position.z = -0.025;
        frameGroup.add(border);

        const photoMat = new THREE.MeshBasicMaterial({ color: 0xd9dde4 });
        texLoader.load(url, t => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = Math.min(4, maxAniso);
            photoMat.map = t;
            photoMat.needsUpdate = true;
        });
        const photoPlane = new THREE.Mesh(frameGeos.photo, photoMat);
        photoPlane.position.z = 0.04;
        frameGroup.add(photoPlane);

        const base = wall.p.clone().addScaledVector(wall.n, 0.34).addScaledVector(wall.t, slot);
        base.y = 5.45;
        frameGroup.position.copy(base);
        frameGroup.rotation.y = wall.ry;
        scene.add(frameGroup);
        wallPhotoFrames.push({ frameGroup, base, tangent: wall.t, idx });
    });

    // Asphalt Legends atmospheric neon embers / nitro sparks
    const dustCount = 260;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * 36;
        dustPositions[i * 3 + 1] = Math.random() * 7 + 0.3;
        dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 36;
        const r = Math.random();
        if (r < 0.42) {
            dustColors[i * 3] = 0.0; dustColors[i * 3 + 1] = 0.9; dustColors[i * 3 + 2] = 1.0;
        } else if (r < 0.72) {
            dustColors[i * 3] = 1.0; dustColors[i * 3 + 1] = 0.12; dustColors[i * 3 + 2] = 0.56;
        } else {
            dustColors[i * 3] = 0.85; dustColors[i * 3 + 1] = 0.93; dustColors[i * 3 + 2] = 1.0;
        }
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const dustMat = new THREE.PointsMaterial({
        vertexColors: true,
        size: 0.042,
        transparent: true,
        opacity: 0.48,
        depthWrite: false
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // ---------------------------------------------------------------------
    // Desk (desk_set.glb) state — loaded by loadDeskSet() below
    // ---------------------------------------------------------------------
    const deskState = { group: null, info: null, contactShadow: null };
    const DESK_FOCUS = new THREE.Vector3(0, 0.58, 0);
    const deskShadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowMat.map,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
    });

    function applyDeskModel(gltf) {
        const info = prepareDeskModel(gltf, maxAniso);
        deskState.group = info.group;
        deskState.info = info;
        scene.add(info.group);

        // Soft studio contact shadow directly under the centred desk + chair footprint
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.85), deskShadowMat);
        cs.rotation.x = -Math.PI / 2;
        cs.position.y = 0.002;
        cs.matrixAutoUpdate = false;
        cs.updateMatrix();
        scene.add(cs);
        deskState.contactShadow = cs;

        // desk lamp bulb -> real warm practical light
        if (info.bulbCenter) {
            lampLight.position.copy(info.bulbCenter);
            lampLight.intensity = 1.25;
        }
        DESK_FOCUS.set(0, info.size.y * 0.46, 0);
        renderer.shadowMap.needsUpdate = true;   // render the static desk shadow map once
        status.desk = {
            loaded: true,
            size: info.size.toArray().map(v => Number(v.toFixed(3))),
            scaleApplied: Number(info.scale.toFixed(5)),
            centerXZ: [
                Number(((info.bounds.min.x + info.bounds.max.x) / 2).toFixed(4)),
                Number(((info.bounds.min.z + info.bounds.max.z) / 2).toFixed(4))
            ],
            minY: Number(info.bounds.min.y.toFixed(5))
        };
    }

    // The tail of this module (below) continues with loading, audio, camera and the render loop.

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
        const bg = new THREE.Color().setHSL(accentHue, Math.min(0.22, accentSat * 0.30), 0.026);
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

    const PREWARM_TEX_KEYS = [
        'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
        'aoMap', 'alphaMap', 'clearcoatNormalMap', 'specularColorMap', 'sheenColorMap'
    ];

    async function prewarmModelGPU(root) {
        if (!root) return;
        const seenTex = new Set();
        root.traverse(node => {
            if (!node.isMesh || !node.material) return;
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (let i = 0; i < mats.length; i++) {
                const m = mats[i];
                if (!m) continue;
                for (let k = 0; k < PREWARM_TEX_KEYS.length; k++) {
                    const t = m[PREWARM_TEX_KEYS[k]];
                    if (t && t.isTexture) seenTex.add(t);
                }
            }
        });
        let uploaded = 0;
        for (const tex of seenTex) {
            try {
                renderer.initTexture(tex);
            } catch (e) {}
            if (++uploaded % 3 === 0) {
                await new Promise(r => setTimeout(r, 0));
            }
        }
        try {
            if (renderer.compileAsync) {
                await renderer.compileAsync(root, camera, scene);
            } else {
                renderer.compile(root, camera, scene);
            }
        } catch (e) {}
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
                        } else {
                            ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(k => {
                                if (m[k]) m[k].anisotropy = Math.min(8, maxAniso);
                            });
                            if ('envMapIntensity' in m) {
                                m.envMapIntensity = 1.6;
                            }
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

                        // Yield between heavy LOD meshes so main thread frames stay responsive
                        if (denseMesh) {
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
                    decor.ringMat.color.copy(palette.accent).multiplyScalar(1.6);
                    decor.poolMat.color.copy(palette.accent);
                    decor.portalMat.color.copy(palette.accent).multiplyScalar(1.8);

                    decor.carHolder.add(model);

                    // Freeze static internal GLB node transforms so rotating carHolder skips per-node matrix compose
                    model.traverse(node => {
                        node.updateMatrix();
                        node.matrixAutoUpdate = false;
                    });

                    // Upload textures and compile shaders ahead of time so scrolling into view never hitches
                    await prewarmModelGPU(model);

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

    function loadDeskSet() {
        return new Promise(resolve => {
            loader.load(
                'cars/desk_set.glb',
                async gltf => {
                    applyDeskModel(gltf);
                    await prewarmModelGPU(deskState.group || gltf.scene);
                    resolve();
                },
                undefined,
                err => {
                    const msg = err?.message || String(err);
                    status.errors.push("cars/desk_set.glb: " + msg);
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

    // Load ONLY desk + Bay 0 on initial page load so the fixed hero background is fast & zero-lag.
    // Remaining cars load lazily once the user clicks "Enter into my garage".
    let remainingBaysPromise = null;
    function ensureRemainingBaysLoaded() {
        if (remainingBaysPromise) return remainingBaysPromise;
        const loadingEl = document.getElementById('garage-hud-loading');
        if (loadingEl) loadingEl.hidden = false;
        remainingBaysPromise = (async () => {
            for (let idx = 1; idx < CAR_BAYS.length; idx++) {
                await loadCarIntoBay(idx);
                if (idx < CAR_BAYS.length - 1) {
                    await new Promise(r => setTimeout(r, 16));
                }
            }
            try {
                if (renderer.compileAsync) {
                    await renderer.compileAsync(scene, camera);
                } else {
                    renderer.compile(scene, camera);
                }
            } catch (e) {}
            renderer.shadowMap.needsUpdate = true;
            status.allBaysLoaded = true;
            if (loadingEl) loadingEl.hidden = true;
            if (!garageMode) {
                renderStaticHeroFrame();
            }
        })();
        return remainingBaysPromise;
    }

    (async function loadHeroAndDesk() {
        await waitForIntroVideoBuffered();
        await loadDeskSet();
        if (!garageMode) {
            renderStaticHeroFrame();
        }
        await loadCarIntoBay(0);
        try {
            if (renderer.compileAsync) {
                await renderer.compileAsync(scene, camera);
            } else {
                renderer.compile(scene, camera);
            }
        } catch (e) {}
        renderer.shadowMap.needsUpdate = true;
        status.ready = true;
        if (!garageMode) {
            renderStaticHeroFrame();
        }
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

    const DESK_AUDIO_EXIT_SCROLL = 0.09;

    function stopBayAudio() {
        if (currentAudioBay < 0) return;
        const token = ++switchToken;
        const prevIdx = currentAudioBay;
        currentAudioBay = -1;
        status.audio.activeBay = -1;
        status.audio.activeSrc = null;
        const prevAudio = bayAudioTracks[prevIdx];
        if (prevAudio && !prevAudio.paused) {
            fadeVolume(prevAudio, prevAudio.volume, 0, 180, token, () => {
                try {
                    prevAudio.pause();
                    prevAudio.currentTime = 0;
                } catch (e) {}
            });
        } else {
            stopAndResetAllTracks(-1);
        }
    }

    function scheduleBayAudioForScroll() {
        // Portfolio scroll is intentionally decoupled from the 3D garage audio.
    }

    function unlockAudio() {
        if (!audioUnlocked) {
            audioUnlocked = true;
            status.audio.unlocked = true;
        }
    }

    let simTime = 0;
    let lastTime = performance.now();

    function syncScrollTarget() {
        // Kept as a no-op outside Garage Mode so scrolling portfolio content does zero WebGL work.
    }

    // Garage Mode state (off by default: background is a fixed, zero-lag still frame)
    let garageMode = false;
    let rafId = 0;
    let activeGarageBay = 0;
    let garageBayTarget = 0;
    let garageBaySmooth = 0;
    let garageEntryBlend = 0;
    let savedScrollY = 0;
    let lastWheelStep = 0;

    // 360-degree drag orbit state inside Garage Mode
    let isDraggingOrbit = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let orbitYawTarget = 0;
    let orbitYawSmooth = 0;
    let orbitPitchTarget = 0;
    let orbitPitchSmooth = 0;

    const garageBgEl = document.getElementById('garage-3d-bg');
    const modeToggleBtn = document.getElementById('garage-mode-toggle');
    const garageHud = document.getElementById('garage-hud');
    const hudCountEl = document.getElementById('garage-hud-count');
    const hudNameEl = document.getElementById('garage-hud-name');
    const hudDotsEl = document.getElementById('garage-hud-dots');
    const hudPrevBtn = document.getElementById('garage-prev');
    const hudNextBtn = document.getElementById('garage-next');
    const hudDotButtons = [];

    if (hudDotsEl) {
        hudDotsEl.innerHTML = '';
        CAR_BAYS.forEach((bay, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'garage-hud-dot' + (idx === 0 ? ' is-active' : '');
            dot.setAttribute('role', 'tab');
            dot.setAttribute('aria-label', `View ${bay.name}`);
            dot.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
            dot.addEventListener('click', () => {
                if (garageMode) setGarageBay(idx);
            });
            hudDotsEl.appendChild(dot);
            hudDotButtons.push(dot);
        });
    }

    function resetOrbit() {
        orbitYawTarget = 0;
        orbitYawSmooth = 0;
        orbitPitchTarget = 0;
        orbitPitchSmooth = 0;
        isDraggingOrbit = false;
        status.orbitYaw = 0;
    }

    function updateGarageHud() {
        if (hudCountEl) {
            const cur = String(activeGarageBay + 1).padStart(2, '0');
            const tot = String(CAR_BAYS.length).padStart(2, '0');
            hudCountEl.textContent = `${cur} / ${tot}`;
        }
        if (hudNameEl) {
            hudNameEl.textContent = CAR_BAYS[activeGarageBay].name;
        }
        hudDotButtons.forEach((dot, idx) => {
            const isActive = idx === activeGarageBay;
            dot.classList.toggle('is-active', isActive);
            dot.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
    }

    // Seamless circular step: going forward from the last car wraps smoothly to car 1 (and vice versa)
    function stepGarageBay(delta) {
        const count = CAR_BAYS.length;
        garageBayTarget += delta;
        activeGarageBay = ((Math.round(garageBayTarget) % count) + count) % count;
        status.garageBayTarget = garageBayTarget;
        status.activeGarageBay = activeGarageBay;
        resetOrbit();
        updateGarageHud();
        if (audioUnlocked && garageMode) {
            playBayAudio(activeGarageBay);
        }
    }

    function setGarageBay(targetIdx) {
        const count = CAR_BAYS.length;
        const curMod = ((Math.round(garageBayTarget) % count) + count) % count;
        let diff = ((targetIdx - curMod) + count) % count;
        if (diff > count / 2) diff -= count;
        garageBayTarget += diff;
        activeGarageBay = ((targetIdx % count) + count) % count;
        status.garageBayTarget = garageBayTarget;
        status.activeGarageBay = activeGarageBay;
        resetOrbit();
        updateGarageHud();
        if (audioUnlocked && garageMode) {
            playBayAudio(activeGarageBay);
        }
    }

    function enterGarageMode() {
        if (garageMode || isIntroActive()) return;
        savedScrollY = window.scrollY;
        garageMode = true;
        status.garageMode = true;
        garageEntryBlend = 0;
        activeGarageBay = 0;
        garageBayTarget = 0;
        garageBaySmooth = 0;
        status.activeGarageBay = 0;
        status.garageBayTarget = 0;
        resetOrbit();
        smoothVel = 0;
        smoothRoll = 0;
        document.documentElement.classList.add('garage-mode-active');

        if (modeToggleBtn) {
            modeToggleBtn.setAttribute('aria-pressed', 'true');
            const label = modeToggleBtn.querySelector('.garage-mode-label');
            const arrow = modeToggleBtn.querySelector('.garage-mode-arrow');
            if (label) label.textContent = 'Exit garage';
            if (arrow) arrow.textContent = '✕';
        }
        if (garageHud) garageHud.hidden = false;
        updateGarageHud();

        unlockAudio();
        bayAudioTracks.forEach(a => { a.preload = 'auto'; });
        ensureRemainingBaysLoaded();
        if (audioUnlocked) {
            playBayAudio(0);
        }

        lastTime = performance.now();
        if (!rafId) {
            rafId = requestAnimationFrame(animate);
        }
    }

    function exitGarageMode() {
        if (!garageMode) return;
        garageMode = false;
        status.garageMode = false;
        resetOrbit();
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        stopBayAudio();
        document.documentElement.classList.remove('garage-mode-active');

        if (modeToggleBtn) {
            modeToggleBtn.setAttribute('aria-pressed', 'false');
            const label = modeToggleBtn.querySelector('.garage-mode-label');
            const arrow = modeToggleBtn.querySelector('.garage-mode-arrow');
            if (label) label.textContent = 'Enter into my garage';
            if (arrow) arrow.textContent = '↗';
        }
        if (garageHud) garageHud.hidden = true;

        window.scrollTo(0, savedScrollY);
        renderStaticHeroFrame();
    }

    if (modeToggleBtn) {
        modeToggleBtn.addEventListener('click', () => {
            if (garageMode) exitGarageMode();
            else enterGarageMode();
        });
    }
    if (hudPrevBtn) {
        hudPrevBtn.addEventListener('click', () => {
            if (garageMode) stepGarageBay(-1);
        });
    }
    if (hudNextBtn) {
        hudNextBtn.addEventListener('click', () => {
            if (garageMode) stepGarageBay(1);
        });
    }

    // Drag to rotate the active car 360° (mouse & touch) inside Garage Mode
    if (garageBgEl) {
        garageBgEl.addEventListener('pointerdown', e => {
            if (!garageMode) return;
            isDraggingOrbit = true;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            try { garageBgEl.setPointerCapture(e.pointerId); } catch (_) {}
        });
        garageBgEl.addEventListener('pointermove', e => {
            if (!garageMode || !isDraggingOrbit) return;
            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            orbitYawTarget -= (dx / Math.max(240, window.innerWidth)) * Math.PI * 2.2;
            orbitPitchTarget = Math.max(-0.35, Math.min(0.55, orbitPitchTarget + dy / Math.max(240, window.innerHeight)));
        });
        const endOrbitDrag = () => { isDraggingOrbit = false; };
        garageBgEl.addEventListener('pointerup', endOrbitDrag);
        garageBgEl.addEventListener('pointercancel', endOrbitDrag);
    }

    window.addEventListener('wheel', e => {
        if (!garageMode) return;
        e.preventDefault();
        const now = performance.now();
        if (now - lastWheelStep < 420) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (Math.abs(delta) < 12) return;
        lastWheelStep = now;
        stepGarageBay(delta > 0 ? 1 : -1);
    }, { passive: false });

    window.addEventListener('keydown', e => {
        if (!garageMode) return;
        if (e.key === 'Escape') {
            exitGarageMode();
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            stepGarageBay(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            stepGarageBay(-1);
        }
    });

    ['pointerdown', 'click', 'touchstart', 'keydown', 'wheel'].forEach(evt => {
        window.addEventListener(evt, unlockAudio, { passive: true, once: true });
    });
    window.addEventListener('intro-finished', () => {
        lastTime = performance.now();
        if (!garageMode) {
            renderStaticHeroFrame();
        }
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) lastTime = performance.now();
    });

    // Smooth camera state (active only inside Interactive Garage Mode)
    let pointerX = 0;
    let pointerY = 0;
    let smoothPX = 0;
    let smoothPY = 0;
    let smoothVel = 0;
    let smoothFov = 40;
    let smoothRoll = 0;

    window.addEventListener('pointermove', e => {
        if (!garageMode) return;
        pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });


    function resizeAll() {
        camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (post) {
            const s = renderer.getDrawingBufferSize(new THREE.Vector2());
            post.setSize(s.x, s.y);
        }
        buildReflectTarget();
        if (!garageMode) {
            renderStaticHeroFrame();
        }
    }

    function applyTier(idx) {
        tierIndex = idx;
        const t = TIERS[idx];
        status.quality = t.name;
        renderer.setPixelRatio(t.pr);
        if (post) {
            post.useAO = t.ao;
            post.useBloom = t.bloom;
        }
        resizeAll();
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        // debounce: resizing GPU targets every event causes hitching
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resizeAll, 120);
    });

    applyTier(tierIndex);

    // Live interpolated environment colors
    const curBg = new THREE.Color();
    const curAccent = new THREE.Color();
    const curHemiSky = new THREE.Color();
    const curFloorTint = new THREE.Color();
    const tmpColor = new THREE.Color();
    const coolBlue = new THREE.Color(0x3aa4ff);
    const lookTarget = new THREE.Vector3();
    const bayFocus = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const heroPos = new THREE.Vector3();
    const camPosSmooth = new THREE.Vector3(-3.247, 1.44, 4.746);
    const lookSmooth = new THREE.Vector3(0.182, 0.636, 0.124);
    const heroLook = new THREE.Vector3();
    const bayCamPos = new THREE.Vector3();
    const bayCamLook = new THREE.Vector3();
    const smoothstep = t => t * t * (3 - 2 * t);

    function applyThemeForBay(bayIdx) {
        if (bayIdx === lastAppliedThemeBay) return;
        lastAppliedThemeBay = bayIdx;
        const themePal = bayPalettes[bayIdx];
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--garage-accent', '#' + themePal.accent.getHexString());
        rootStyle.setProperty('--garage-bg-tint', '#' + themePal.bg.getHexString());
        rootStyle.setProperty(
            '--garage-accent-rgb',
            `${Math.round(themePal.accent.r * 255)}, ${Math.round(themePal.accent.g * 255)}, ${Math.round(themePal.accent.b * 255)}`
        );
    }

    function renderFrameNow(activeLodBay) {
        // ---- Planar reflection pass (mirrored camera about the floor plane y = 0)
        reflectCam.fov = camera.fov;
        reflectCam.aspect = camera.aspect;
        reflectCam.near = camera.near;
        reflectCam.far = camera.far;
        reflectCam.updateProjectionMatrix();
        reflectCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
        reflectCam.up.set(0, 1, 0);
        reflectCam.lookAt(lookSmooth.x, -lookSmooth.y, lookSmooth.z);

        floorMesh.visible = false;
        hall.floorInlays.visible = false;
        dustPoints.visible = false;
        if (deskState.contactShadow) deskState.contactShadow.visible = false;
        for (let i = 0; i < bayDecor.length; i++) {
            const d = bayDecor[i];
            d.plinth.visible = false;
            d.pool.visible = false;
            d.contactShadow.visible = false;
            setBayLod(i, false);
        }
        const prevFog = scene.fog;
        renderer.setRenderTarget(reflectRT);
        renderer.clear();
        renderer.render(scene, reflectCam);
        renderer.setRenderTarget(null);
        scene.fog = prevFog;

        floorMesh.visible = true;
        hall.floorInlays.visible = true;
        dustPoints.visible = true;
        if (deskState.contactShadow) deskState.contactShadow.visible = true;
        for (let i = 0; i < bayDecor.length; i++) {
            const d = bayDecor[i];
            d.plinth.visible = true;
            d.pool.visible = true;
            d.contactShadow.visible = true;
            setBayLod(i, i === activeLodBay);
        }

        if (post) {
            post.options.exposure = 1.0;
            post.render(scene, camera);
        } else {
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
        }
        status.framesRendered++;
    }

    function renderStaticHeroFrame() {
        if (isIntroActive()) return;
        const heroAz = -0.60;
        const heroR = 5.75;
        heroPos.set(Math.sin(heroAz) * heroR, 1.44, Math.cos(heroAz) * heroR);
        heroLook.set(
            DESK_FOCUS.x + Math.cos(heroAz) * 0.22,
            DESK_FOCUS.y + 0.04,
            DESK_FOCUS.z - Math.sin(heroAz) * 0.22
        );
        camPosSmooth.copy(heroPos);
        lookSmooth.copy(heroLook);
        smoothVel = 0;
        smoothRoll = 0;
        smoothFov = 40;
        camera.fov = 40;
        camera.up.set(0, 1, 0);
        camera.position.copy(heroPos);
        camera.lookAt(heroLook);
        camera.updateProjectionMatrix();

        const p0 = bayPalettes[0];
        curBg.copy(p0.bg);
        curAccent.copy(p0.accent);
        curHemiSky.copy(p0.hemiSky);
        curFloorTint.copy(p0.floorTint);
        scene.background.copy(curBg);
        scene.fog.color.copy(curBg);
        hemiLight.color.copy(curHemiSky);
        M.floor.color.setRGB(1, 1, 1).lerp(curFloorTint, 0.06);
        tmpColor.copy(coolBlue).lerp(curAccent, 0.12);
        M.ledAccent.color.copy(tmpColor).multiplyScalar(2.2);
        M.ledAccentDim.color.copy(tmpColor).multiplyScalar(1.5);

        keyLight.position.set(lookSmooth.x + 6, 12, lookSmooth.z + 9);
        keyLight.target.position.copy(lookSmooth);
        fillLight.position.set(lookSmooth.x - 8, 5.5, lookSmooth.z + 6);
        fillLight.target.position.copy(lookSmooth);

        const b0 = CAR_BAYS[0];
        bayFocus.set(Math.sin(b0.phi) * HALL.ringRadius, 0, Math.cos(b0.phi) * HALL.ringRadius);
        bayLight.position.set(bayFocus.x, 8.2, bayFocus.z);
        bayLight.target.position.set(bayFocus.x, 0.4, bayFocus.z);
        bayLight.intensity = 340 * 0.35;
        bayLight.color.setRGB(1, 1, 1).lerp(curAccent, 0.07);
        deskKey.intensity = 250;
        deskTop.intensity = 95;
        deskRim.intensity = 185;
        deskMagentaRim.intensity = 155;
        shafts.material.uniforms.uOpacity.value = 0.045;

        bayDecor.forEach((decor, idx) => {
            decor.group.visible = true;
            decor.turnSpeed = 0;
            setBayLod(idx, idx === 0);
        });

        applyThemeForBay(0);
        renderFrameNow(0);
    }

    window.__CHECK_GARAGE_VISIBILITY__ = () => {
        camera.updateMatrixWorld();
        const rows = CAR_BAYS.map((bay, idx) => {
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
        const dn = new THREE.Vector3(0, deskState.info ? deskState.info.size.y * 0.5 : 0.6, 0).project(camera);
        rows.push({ name: 'desk_set', visible: Boolean(deskState.group), ndc: { x: Number(dn.x.toFixed(2)), y: Number(dn.y.toFixed(2)), z: Number(dn.z.toFixed(2)) }, inFrontAndOnScreen: dn.z > -1 && dn.z < 1 && Math.abs(dn.x) < 0.92 && Math.abs(dn.y) < 0.92 });
        return rows;
    };
    // Debug hook: force a camera pose for visual verification
    window.__GARAGE_DEBUG__ = { camera, scene, renderer, post, setQuality: applyTier, enterGarageMode, exitGarageMode, setGarageBay, stepGarageBay, get tier() { return TIERS[tierIndex].name; } };

    // Frame-time governor (steps quality down only; active inside Garage Mode)
    let govFrames = 0;
    let govAccum = 0;
    let govCooldown = 0;

    function animate(now) {
        if (!garageMode || isIntroActive()) {
            rafId = 0;
            return;
        }
        rafId = requestAnimationFrame(animate);

        const rawDt = (now - lastTime) * 0.001;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));
        lastTime = now;
        simTime += dt;
        const elapsed = simTime;

        if (governorEnabled && status.allBaysLoaded && tierIndex > 0) {
            govCooldown = Math.max(0, govCooldown - rawDt);
            if (govCooldown <= 0) {
                govFrames++;
                govAccum += Math.min(rawDt, 0.25);
                if (govFrames >= 75) {
                    const avg = govAccum / govFrames;
                    govFrames = 0;
                    govAccum = 0;
                    if (avg > 0.027) {
                        applyTier(tierIndex - 1);
                        govCooldown = 2.0;
                    }
                }
            }
        }

        // Smooth pointer parallax, 360° orbit damping & camera entry blend
        const ptrDamp = 1 - Math.exp(-dt * 4.2);
        smoothPX += (pointerX - smoothPX) * ptrDamp;
        smoothPY += (pointerY - smoothPY) * ptrDamp;
        const orbitDamp = 1 - Math.exp(-dt * 8.0);
        orbitYawSmooth += (orbitYawTarget - orbitYawSmooth) * orbitDamp;
        orbitPitchSmooth += (orbitPitchTarget - orbitPitchSmooth) * orbitDamp;
        status.orbitYaw = Number(orbitYawSmooth.toFixed(3));
        garageEntryBlend = Math.min(1, garageEntryBlend + dt * 1.45);
        const heroBlend = 1 - smoothstep(garageEntryBlend);

        // Smoothly glide continuously around the circular 7-bay ring (6 -> 7 wraps seamlessly to Bay 0)
        const prevBaySmooth = garageBaySmooth;
        const bayDamp = 1 - Math.exp(-dt * 4.2);
        garageBaySmooth += (garageBayTarget - garageBaySmooth) * bayDamp;
        const instVel = (garageBaySmooth - prevBaySmooth) / dt;
        smoothVel += (instVel * 0.16 - smoothVel) * (1 - Math.exp(-dt * 5.0));

        // Subtle Asphalt Legends dynamic FOV widening during car transitions
        const targetFov = 40 + Math.min(3.0, Math.abs(smoothVel) * 4.2);
        smoothFov += (targetFov - smoothFov) * (1 - Math.exp(-dt * 4.5));
        if (Math.abs(camera.fov - smoothFov) > 0.005) {
            camera.fov = smoothFov;
            camera.updateProjectionMatrix();
        }

        const count = CAR_BAYS.length;
        const floorIdx = Math.floor(garageBaySmooth);
        const i0 = ((floorIdx % count) + count) % count;
        const i1 = (i0 + 1) % count;
        const alpha = smoothstep(garageBaySmooth - floorIdx);
        const nearestBay = ((Math.round(garageBaySmooth) % count) + count) % count;

        const swingAngle = Math.sin(elapsed * 0.24) * 0.14 + (isDraggingOrbit ? 0 : smoothPX * 0.22);

        // hero camera pose used solely for smooth entry transition into Bay 0
        const heroAz = -0.60 + Math.sin(elapsed * 0.19) * 0.14 + smoothPX * 0.28;
        const heroR = 5.75 + Math.sin(elapsed * 0.15) * 0.16;
        heroPos.set(
            Math.sin(heroAz) * heroR,
            1.44 + Math.sin(elapsed * 0.28) * 0.045 - smoothPY * 0.14,
            Math.cos(heroAz) * heroR
        );
        heroLook.set(
            DESK_FOCUS.x + Math.cos(heroAz) * 0.22,
            DESK_FOCUS.y + 0.04,
            DESK_FOCUS.z - Math.sin(heroAz) * 0.22
        );

        const b0 = CAR_BAYS[i0];
        const b1 = CAR_BAYS[i1];
        const ringPhi = BAY_RING_START + (garageBaySmooth * Math.PI * 2) / count;
        const ringCamR = (b0.camRadius || 6.4) + ((b1.camRadius || 6.4) - (b0.camRadius || 6.4)) * alpha;
        const baseCamHeight = (ringCamR < 5.0 ? 1.65 : 2.05) + Math.sin(elapsed * 0.34) * 0.055;
        const bayCamHeight = Math.max(0.85, Math.min(3.4, baseCamHeight - smoothPY * 0.18 + orbitPitchSmooth * 1.35));
        bayFocus.set(Math.sin(ringPhi) * HALL.ringRadius, 0, Math.cos(ringPhi) * HALL.ringRadius);
        const inwardAngle = Math.atan2(-Math.sin(ringPhi), -Math.cos(ringPhi));
        const bayCamAngle = inwardAngle + swingAngle;
        bayCamPos.set(
            bayFocus.x + Math.sin(bayCamAngle) * ringCamR,
            bayCamHeight,
            bayFocus.z + Math.cos(bayCamAngle) * ringCamR
        );
        bayCamLook.set(
            bayFocus.x + Math.sin(ringPhi) * 0.4,
            0.82 - smoothPY * 0.14,
            bayFocus.z + Math.cos(ringPhi) * 0.4
        );
        desiredCamPos.copy(bayCamPos).lerp(heroPos, heroBlend);
        lookTarget.copy(bayCamLook).lerp(heroLook, heroBlend);

        const camDamp = 1 - Math.exp(-dt * 5.2);
        camPosSmooth.lerp(desiredCamPos, camDamp);
        lookSmooth.lerp(lookTarget, camDamp);
        const targetRoll = Math.max(-0.024, Math.min(0.024, smoothVel * 0.045 - smoothPX * 0.01));
        smoothRoll += (targetRoll - smoothRoll) * (1 - Math.exp(-dt * 5.5));
        camera.up.set(Math.sin(smoothRoll), Math.cos(smoothRoll), 0);
        camera.position.copy(camPosSmooth);
        camera.lookAt(lookSmooth);

        // Smoothly transition showroom colors to match the active car's paint color
        const p0 = bayPalettes[i0];
        const p1 = bayPalettes[i1];
        curBg.lerpColors(p0.bg, p1.bg, alpha);
        curAccent.lerpColors(p0.accent, p1.accent, alpha);
        curHemiSky.lerpColors(p0.hemiSky, p1.hemiSky, alpha);
        curFloorTint.lerpColors(p0.floorTint, p1.floorTint, alpha);
        const accentMix = (1 - heroBlend) * 0.3 + 0.12;

        scene.background.copy(curBg);
        scene.fog.color.copy(curBg);
        hemiLight.color.copy(curHemiSky);
        M.floor.color.setRGB(1, 1, 1).lerp(curFloorTint, 0.06);
        tmpColor.copy(coolBlue).lerp(curAccent, accentMix);
        M.ledAccent.color.copy(tmpColor).multiplyScalar(2.2);
        M.ledAccentDim.color.copy(tmpColor).multiplyScalar(1.5);

        keyLight.position.set(lookSmooth.x + 6, 12, lookSmooth.z + 9);
        keyLight.target.position.copy(lookSmooth);
        fillLight.position.set(lookSmooth.x - 8, 5.5, lookSmooth.z + 6);
        fillLight.target.position.copy(lookSmooth);

        bayLight.position.set(bayFocus.x, 8.2, bayFocus.z);
        bayLight.target.position.set(bayFocus.x, 0.4, bayFocus.z);
        bayLight.intensity = 340 * (0.35 + 0.65 * (1 - heroBlend));
        bayLight.color.setRGB(1, 1, 1).lerp(curAccent, 0.07);
        deskKey.intensity = 250 * (0.65 + 0.35 * heroBlend);
        deskTop.intensity = 95 * (0.65 + 0.35 * heroBlend);
        deskRim.intensity = 185 * (0.65 + 0.35 * heroBlend);
        deskMagentaRim.intensity = 155 * (0.65 + 0.35 * heroBlend);
        shafts.material.uniforms.uOpacity.value = 0.045 * (0.25 + 0.75 * heroBlend);

        // Smoothly spin the active car's turntable 360° inside Garage Mode (pauses during manual drag orbit)
        const turnDamp = 1 - Math.exp(-dt * 2.4);
        bayDecor.forEach((decor, idx) => {
            decor.group.visible = true;
            setBayLod(idx, idx === nearestBay);
            const active = idx === activeGarageBay || idx === i0 || idx === i1;
            const targetSpeed = (active && !isDraggingOrbit) ? 0.28 : 0;
            decor.turnSpeed += (targetSpeed - decor.turnSpeed) * turnDamp;
            if (decor.turnSpeed > 0.0005) {
                decor.turntableYaw += decor.turnSpeed * dt;
            }
            decor.carHolder.rotation.y = decor.turntableYaw + (idx === activeGarageBay ? orbitYawSmooth : 0);
        });

        if (hall.dynamic.spinWheel) hall.dynamic.spinWheel.rotation.y += dt * 0.45;

        frameBorderMat.color.setHex(0x3b424d).lerp(curAccent, 0.16);
        wallPhotoFrames.forEach(({ frameGroup, base, tangent, idx }) => {
            const drift = Math.sin(elapsed * 0.08 + idx * 1.7) * 0.9;
            frameGroup.position.copy(base).addScaledVector(tangent, drift);
            frameGroup.position.y = base.y + Math.sin(elapsed * 0.6 + idx * 0.85) * 0.04;
        });

        applyThemeForBay(nearestBay);
        dustPoints.rotation.y = elapsed * 0.012;

        renderFrameNow(nearestBay);
    }

    // Initial static frame if intro is already finished
    if (!isIntroActive()) {
        renderStaticHeroFrame();
    }
})();
