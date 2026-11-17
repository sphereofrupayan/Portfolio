import * as THREE from 'three';

/* ==========================================================================
   Lightweight cinematic post-processing pipeline (no external addons).

   scene (HDR half-float + depth texture)
     -> screen-space ambient occlusion (half res, depth-aware blur)
     -> dual-Kawase bloom (5 levels)
     -> composite: AO, bloom, ACES filmic tone-map, colour grade, vignette, dither
     -> FXAA to the canvas
   Every optional stage can be switched off by the quality governor.
   ========================================================================== */

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const AO_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uStrength;
varying vec2 vUv;

vec3 viewPos(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
    float d0 = texture2D(tDepth, vUv).x;
    if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 P = viewPos(vUv);
    vec3 Px = viewPos(vUv + vec2(uTexel.x, 0.0));
    vec3 Pn = viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 Py = viewPos(vUv + vec2(0.0, uTexel.y));
    vec3 Pm = viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 dx = abs(Px.z - P.z) < abs(Pn.z - P.z) ? Px - P : P - Pn;
    vec3 dy = abs(Py.z - P.z) < abs(Pm.z - P.z) ? Py - P : P - Pm;
    vec3 N = normalize(cross(dx, dy));

    float rs = min(uRadius * uProj[1][1] * 0.5 / max(-P.z, 0.2), 0.10);
    float aspect = uTexel.y / uTexel.x;
    float ang = ign(gl_FragCoord.xy) * 6.2831853;
    float occ = 0.0;
    const int N_SAMPLES = 12;
    for (int i = 0; i < N_SAMPLES; i++) {
        float fi = (float(i) + 0.5) / float(N_SAMPLES);
        float r = sqrt(fi);
        float a = ang + float(i) * 2.399963;
        vec2 off = vec2(cos(a) / aspect, sin(a)) * r * rs;
        vec3 S = viewPos(vUv + off);
        vec3 v = S - P;
        float len = length(v);
        float h = max(dot(N, v) / (len + 1e-4) - 0.18, 0.0);
        float fall = 1.0 - smoothstep(0.3 * uRadius, uRadius, len);
        occ += h * fall;
    }
    occ /= float(N_SAMPLES);
    float ao = 1.0 - clamp(occ * uStrength, 0.0, 0.92);
    gl_FragColor = vec4(vec3(ao), 1.0);
}`;

const AO_BLUR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform vec2 uTexel;
varying vec2 vUv;
float linZ(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return -p.z / p.w;
}
void main() {
    float zc = linZ(vUv);
    float sum = 0.0;
    float wsum = 0.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 uv = vUv + vec2(float(x), float(y)) * uTexel * 1.5;
            float z = linZ(uv);
            float w = exp(-abs(z - zc) / (0.06 * zc + 0.02)) * (x == 0 && y == 0 ? 1.5 : 1.0);
            sum += texture2D(tAO, uv).r * w;
            wsum += w;
        }
    }
    gl_FragColor = vec4(vec3(sum / wsum), 1.0);
}`;

const BLOOM_DOWN_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uHalfPixel;
uniform float uPrefilter;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 prefilter(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = soft * soft / (4.0 * uKnee + 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    return c * contrib;
}
void main() {
    vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
    s += texture2D(tSrc, vUv + uHalfPixel * vec2(-1.0, -1.0)).rgb;
    s += texture2D(tSrc, vUv + uHalfPixel * vec2( 1.0, -1.0)).rgb;
    s += texture2D(tSrc, vUv + uHalfPixel * vec2(-1.0,  1.0)).rgb;
    s += texture2D(tSrc, vUv + uHalfPixel * vec2( 1.0,  1.0)).rgb;
    s /= 8.0;
    if (uPrefilter > 0.5) s = prefilter(min(s, vec3(64.0)));
    gl_FragColor = vec4(s, 1.0);
}`;

const BLOOM_UP_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uHalfPixel;
varying vec2 vUv;
void main() {
    vec3 s = texture2D(tSrc, vUv + vec2(-uHalfPixel.x * 2.0, 0.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(-uHalfPixel.x,  uHalfPixel.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0,  uHalfPixel.y * 2.0)).rgb;
    s += texture2D(tSrc, vUv + vec2( uHalfPixel.x,  uHalfPixel.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2( uHalfPixel.x * 2.0, 0.0)).rgb;
    s += texture2D(tSrc, vUv + vec2( uHalfPixel.x, -uHalfPixel.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0, -uHalfPixel.y * 2.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(-uHalfPixel.x, -uHalfPixel.y)).rgb * 2.0;
    gl_FragColor = vec4(s / 12.0, 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tAO;
uniform sampler2D tBloom;
uniform float uExposure;
uniform float uBloom;
uniform float uAO;
uniform float uVignette;
uniform vec2 uRes;
varying vec2 vUv;

vec3 aces(vec3 x) {
    const float a = 2.51; const float b = 0.03; const float c = 2.43; const float d = 0.59; const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
    vec3 col = texture2D(tColor, vUv).rgb;
    float lum0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (uAO > 0.0) {
        float ao = texture2D(tAO, vUv).r;
        // emissive / very bright pixels are not occluded
        ao = mix(ao, 1.0, smoothstep(1.5, 5.0, lum0));
        col *= mix(1.0, ao, uAO);
    }
    col += texture2D(tBloom, vUv).rgb * uBloom;
    col *= uExposure;

    // cinematic grade (pre tone-map): cool shadows, neutral-warm highlights
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col *= mix(vec3(0.93, 0.99, 1.10), vec3(1.03, 1.0, 0.97), smoothstep(0.02, 0.9, lum));

    vec3 mapped = aces(col);
    // gentle S-curve for contrast + a touch of saturation
    mapped = mix(mapped, mapped * mapped * (3.0 - 2.0 * mapped), 0.35);
    float l = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
    mapped = mix(vec3(l), mapped, 1.07);

    vec2 q = vUv - 0.5;
    q.x *= uRes.x / uRes.y;
    float vig = smoothstep(0.95, 0.25, length(q) * 1.05);
    mapped *= mix(1.0, vig, uVignette);

    vec3 outc = toSRGB(clamp(mapped, 0.0, 1.0));
    // static dithering removes banding in the dark gradients (no temporal shimmer)
    outc += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(outc, 1.0);
}`;

const FXAA_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
    vec3 rgbM = texture2D(tSrc, vUv).rgb;
    vec3 rgbNW = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    vec3 rgbNE = texture2D(tSrc, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    vec3 rgbSW = texture2D(tSrc, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    vec3 rgbSE = texture2D(tSrc, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    float lM = luma(rgbM), lNW = luma(rgbNW), lNE = luma(rgbNE), lSW = luma(rgbSW), lSE = luma(rgbSE);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < max(0.0312, lMax * 0.125)) { gl_FragColor = vec4(rgbM, 1.0); return; }
    vec2 dir;
    dir.x = -((lNW + lNE) - (lSW + lSE));
    dir.y =  ((lNW + lSW) - (lNE + lSE));
    float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
    vec3 rgbA = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tSrc, vUv + dir * -0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
    float lB = luma(rgbB);
    gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}`;

function fsMaterial(fragmentShader, uniforms, extra = {}) {
    return new THREE.ShaderMaterial({
        vertexShader: FS_VERT,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        ...extra
    });
}

export class PostPipeline {
    constructor(renderer) {
        this.renderer = renderer;
        this.options = {
            exposure: 1.05,
            bloom: 0.14,
            bloomThreshold: 1.45,
            ao: true,
            aoStrength: 2.75,
            aoRadius: 0.85,
            aoIntensity: 1.0,
            vignette: 0.48
        };
        this.useAO = true;
        this.useBloom = true;
        this.useFXAA = true;
        this.bloomLevels = 5;

        const tri = new THREE.BufferGeometry();
        tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
        this.quad = new THREE.Mesh(tri, null);
        this.quad.frustumCulled = false;
        this.quadScene = new THREE.Scene();
        this.quadScene.add(this.quad);
        this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.mats = {
            ao: fsMaterial(AO_FRAG, {
                tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() },
                uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.75 }, uStrength: { value: 2.6 }
            }),
            aoBlur: fsMaterial(AO_BLUR_FRAG, {
                tAO: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }
            }),
            down: fsMaterial(BLOOM_DOWN_FRAG, {
                tSrc: { value: null }, uHalfPixel: { value: new THREE.Vector2() }, uPrefilter: { value: 0 },
                uThreshold: { value: 1.05 }, uKnee: { value: 0.6 }
            }),
            up: fsMaterial(BLOOM_UP_FRAG, { tSrc: { value: null }, uHalfPixel: { value: new THREE.Vector2() } }, {
                blending: THREE.AdditiveBlending
            }),
            composite: fsMaterial(COMPOSITE_FRAG, {
                tColor: { value: null }, tAO: { value: null }, tBloom: { value: null },
                uExposure: { value: 1 }, uBloom: { value: 0.16 }, uAO: { value: 1 }, uVignette: { value: 0.5 },
                uRes: { value: new THREE.Vector2(1, 1) }
            }),
            fxaa: fsMaterial(FXAA_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } })
        };

        const size = renderer.getDrawingBufferSize(new THREE.Vector2());
        this.width = 0;
        this.height = 0;
        this._createTargets(size.x, size.y);
    }

    _createTargets(w, h) {
        this.width = w;
        this.height = h;
        const depth = new THREE.DepthTexture(w, h);
        depth.type = THREE.UnsignedIntType;
        this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
            type: THREE.HalfFloatType, format: THREE.RGBAFormat,
            minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
            depthBuffer: true, stencilBuffer: false, depthTexture: depth, generateMipmaps: false
        });
        const hw = Math.max(2, Math.ceil(w / 2));
        const hh = Math.max(2, Math.ceil(h / 2));
        const small = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
        this.aoRT = new THREE.WebGLRenderTarget(hw, hh, small);
        this.aoBlurRT = new THREE.WebGLRenderTarget(hw, hh, small);
        this.ldrRT = new THREE.WebGLRenderTarget(w, h, { ...small, colorSpace: THREE.NoColorSpace });
        this.bloomRT = [];
        for (let i = 0; i < this.bloomLevels; i++) {
            this.bloomRT.push(new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / 2 ** (i + 1))), Math.max(2, Math.ceil(h / 2 ** (i + 1))), {
                type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
                depthBuffer: false, generateMipmaps: false
            }));
        }
    }

    _disposeTargets() {
        this.sceneRT.depthTexture.dispose();
        [this.sceneRT, this.aoRT, this.aoBlurRT, this.ldrRT, ...this.bloomRT].forEach(t => t.dispose());
    }

    setSize(w, h) {
        w = Math.max(2, Math.floor(w));
        h = Math.max(2, Math.floor(h));
        if (w === this.width && h === this.height) return;
        this._disposeTargets();
        this._createTargets(w, h);
    }

    _pass(material, target, clear = true) {
        const r = this.renderer;
        this.quad.material = material;
        r.setRenderTarget(target);
        if (clear) r.clear();
        r.render(this.quadScene, this.quadCam);
    }

    render(scene, camera) {
        const r = this.renderer;
        const o = this.options;
        const m = this.mats;

        r.setRenderTarget(this.sceneRT);
        r.clear();
        r.render(scene, camera);

        const prevAuto = r.autoClear;
        r.autoClear = false;

        // ---- ambient occlusion
        const doAO = this.useAO && o.ao;
        if (doAO) {
            const u = m.ao.uniforms;
            u.tDepth.value = this.sceneRT.depthTexture;
            u.uProj.value.copy(camera.projectionMatrix);
            u.uProjInv.value.copy(camera.projectionMatrixInverse);
            u.uTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
            u.uRadius.value = o.aoRadius;
            u.uStrength.value = o.aoStrength;
            this._pass(m.ao, this.aoRT);
            const b = m.aoBlur.uniforms;
            b.tAO.value = this.aoRT.texture;
            b.tDepth.value = this.sceneRT.depthTexture;
            b.uProjInv.value.copy(camera.projectionMatrixInverse);
            b.uTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
            this._pass(m.aoBlur, this.aoBlurRT);
        }

        // ---- bloom (dual Kawase)
        const doBloom = this.useBloom && o.bloom > 0;
        if (doBloom) {
            const L = this.bloomRT;
            let src = this.sceneRT;
            for (let i = 0; i < L.length; i++) {
                const u = m.down.uniforms;
                u.tSrc.value = src.texture;
                u.uHalfPixel.value.set(1 / src.width, 1 / src.height);
                u.uPrefilter.value = i === 0 ? 1 : 0;
                u.uThreshold.value = o.bloomThreshold;
                this._pass(m.down, L[i]);
                src = L[i];
            }
            for (let i = L.length - 1; i > 0; i--) {
                const u = m.up.uniforms;
                u.tSrc.value = L[i].texture;
                u.uHalfPixel.value.set(0.5 / L[i].width, 0.5 / L[i].height);
                this._pass(m.up, L[i - 1], false);
            }
        }

        // ---- composite -> LDR
        const c = m.composite.uniforms;
        c.tColor.value = this.sceneRT.texture;
        c.tAO.value = this.aoBlurRT.texture;
        c.tBloom.value = this.bloomRT[0].texture;
        c.uExposure.value = o.exposure;
        c.uBloom.value = doBloom ? o.bloom : 0;
        c.uAO.value = doAO ? o.aoIntensity : 0;
        c.uVignette.value = o.vignette;
        c.uRes.value.set(this.width, this.height);

        if (this.useFXAA) {
            this._pass(m.composite, this.ldrRT);
            const f = m.fxaa.uniforms;
            f.tSrc.value = this.ldrRT.texture;
            f.uTexel.value.set(1 / this.width, 1 / this.height);
            this._pass(m.fxaa, null);
        } else {
            this._pass(m.composite, null);
        }
        r.autoClear = prevAuto;
    }

    dispose() {
        this._disposeTargets();
        Object.values(this.mats).forEach(mt => mt.dispose());
        this.quad.geometry.dispose();
    }
}
