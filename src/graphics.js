import * as THREE from "three";

import {
    clamp,
    createRandom
} from "./events.js";

import {
    TextureLibrary,
    AssetLoader
} from "./textures.js";

export const PRESETS = Object.freeze({
    low: {
        title: "Low",

        radius: 2,
        detailRadius: 1,

        pixelRatio: 0.8,

        textureSize: 128,

        shadowSize: 0,
        shadowDistance: 50,

        shadowType: THREE.BasicShadowMap,

        targetFPS: 30,

        traffic: 8,
        pedestrians: 12,

        fogNear: 140,
        fogFar: 285,

        buildBudget: 2,

        stars: 120
    },

    medium: {
        title: "Medium",

        radius: 3,
        detailRadius: 1,

        pixelRatio: 1,

        textureSize: 256,

        shadowSize: 512,
        shadowDistance: 60,

        shadowType: THREE.BasicShadowMap,

        targetFPS: 60,

        traffic: 16,
        pedestrians: 24,

        fogNear: 210,
        fogFar: 430,

        buildBudget: 3,

        stars: 300
    },

    high: {
        title: "High",

        radius: 4,
        detailRadius: 2,

        pixelRatio: 1.3,

        textureSize: 512,

        shadowSize: 1024,
        shadowDistance: 75,

        shadowType: THREE.PCFShadowMap,

        targetFPS: 90,

        traffic: 28,
        pedestrians: 42,

        fogNear: 310,
        fogFar: 580,

        buildBudget: 3,

        stars: 600
    },

    ultra: {
        title: "Ultra",

        radius: 5,
        detailRadius: 2,

        pixelRatio: 1.6,

        textureSize: 512,

        shadowSize: 2048,
        shadowDistance: 90,

        shadowType: THREE.PCFSoftShadowMap,

        targetFPS: 120,

        traffic: 42,
        pedestrians: 65,

        fogNear: 390,
        fogFar: 730,

        buildBudget: 4,

        stars: 1000
    }
});

export class Graphics {
    constructor(canvas, quality = "medium") {
        this.canvas = canvas;

        this.quality = Object.hasOwn(
            PRESETS,
            quality
        ) ? quality : "medium";

        this.preset = PRESETS[this.quality];

        const context = canvas.getContext("webgl2", {
            alpha: false,
            antialias: false,
            depth: true,
            stencil: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: false
        });

        if (!context) {
            throw new Error(
                "WebGL 2 недоступен. Откройте игру в современном Chrome."
            );
        }

        this.renderer = new THREE.WebGLRenderer({
            canvas,

            context,

            antialias: false,

            alpha: false,

            stencil: false,

            powerPreference: "high-performance",

            preserveDrawingBuffer: false
        });

        this.renderer.outputColorSpace =
            THREE.SRGBColorSpace;

        this.renderer.toneMapping =
            THREE.ACESFilmicToneMapping;

        this.renderer.toneMappingExposure = 1.05;

        this.renderer.sortObjects = true;

        this.scene = new THREE.Scene();

        this.camera = new THREE.PerspectiveCamera(
            74,
            1,
            0.055,
            1800
        );

        this.camera.rotation.order = "YXZ";

        this.scene.add(this.camera);

        this.scene.background =
            new THREE.Color(0x91c9ef);

        this.scene.fog = new THREE.Fog(
            0xb4d4e9,
            this.preset.fogNear,
            this.preset.fogFar
        );

        this.hemi = new THREE.HemisphereLight(
            0xdceeff,
            0x83916f,
            1.7
        );

        this.scene.add(this.hemi);

        this.sun = new THREE.DirectionalLight(
            0xfff0d0,
            2.7
        );

        this.scene.add(this.sun);
        this.scene.add(this.sun.target);

        this.moonLight =
            new THREE.DirectionalLight(
                0x799cde,
                0
            );

        this.scene.add(this.moonLight);

        this.scene.add(this.moonLight.target);

        this.daySky =
            new THREE.Color(0x79bdec);

        this.dayHorizon =
            new THREE.Color(0xc8e3f6);

        this.nightSky =
            new THREE.Color(0x041025);

        this.nightHorizon =
            new THREE.Color(0x192c49);

        this.sunsetSky =
            new THREE.Color(0xef9974);

        this.sunsetHorizon =
            new THREE.Color(0xffba7c);

        this.dayFog =
            new THREE.Color(0xb4d4e9);

        this.nightFog =
            new THREE.Color(0x102039);

        this.sunDay =
            new THREE.Color(0xfff2da);

        this.sunEvening =
            new THREE.Color(0xffa76c);

        this.dayGround =
            new THREE.Color(0x8b987d);

        this.nightGround =
            new THREE.Color(0x303d59);

        this.night = 0;

        this.daylight = 1;

        this.elapsedTime = 0;

        this.sunDirection = new THREE.Vector3();

        this.moonDirection = new THREE.Vector3();

        this.assets = new AssetLoader();

        this.textures = new TextureLibrary(
            this.renderer,
            this.preset.textureSize
        );

        this.createSky();

        this.createStars();

        this.createSunAndMoon();

        this.configureShadows();

        this.resize();

        this.resizeHandler = () => {
            this.resize();
        };

        window.addEventListener(
            "resize",
            this.resizeHandler
        );

        window.addEventListener(
            "orientationchange",
            this.resizeHandler
        );

        if (window.visualViewport) {
            window.visualViewport.addEventListener(
                "resize",
                this.resizeHandler
            );
        }
    }

    createSky() {
        this.skyUniforms = {
            topColor: {
                value: this.daySky.clone()
            },

            bottomColor: {
                value: this.dayHorizon.clone()
            },

            sunDirection: {
                value: new THREE.Vector3(0, 1, 0)
            },

            sunColor: {
                value: new THREE.Color(0xffeed0)
            },

            sunStrength: {
                value: 1
            },

            horizonPower: {
                value: 0.65
            }
        };

        const geometry = new THREE.SphereGeometry(
            1200,
            32,
            18
        );

        const material = new THREE.ShaderMaterial({
            uniforms: this.skyUniforms,

            vertexShader: `
                varying vec3 vSkyDirection;

                void main() {
                    vSkyDirection = position;

                    vec4 worldPosition =
                        modelMatrix * vec4(position, 1.0);

                    gl_Position =
                        projectionMatrix *
                        viewMatrix *
                        worldPosition;
                }
            `,

            fragmentShader: `
                uniform vec3 topColor;
                uniform vec3 bottomColor;

                uniform vec3 sunDirection;
                uniform vec3 sunColor;

                uniform float sunStrength;
                uniform float horizonPower;

                varying vec3 vSkyDirection;

                void main() {
                    vec3 direction =
                        normalize(vSkyDirection);

                    float elevation =
                        max(direction.y, 0.0);

                    float gradient =
                        pow(elevation, horizonPower);

                    vec3 skyColor =
                        mix(
                            bottomColor,
                            topColor,
                            gradient
                        );

                    float sunAlignment = max(
                        dot(
                            direction,
                            normalize(sunDirection)
                        ),
                        0.0
                    );

                    float glow =
                        pow(sunAlignment, 32.0);

                    float innerGlow =
                        pow(sunAlignment, 240.0);

                    skyColor += sunColor *
                        glow *
                        sunStrength *
                        0.19;

                    skyColor += sunColor *
                        innerGlow *
                        sunStrength *
                        0.48;

                    gl_FragColor =
                        vec4(skyColor, 1.0);

                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `,

            side: THREE.BackSide,

            depthWrite: false,

            depthTest: false,

            fog: false
        });

        this.sky = new THREE.Mesh(
            geometry,
            material
        );

        this.sky.name = "DistrictZeroSky";

        this.sky.frustumCulled = false;

        this.sky.renderOrder = -1000;

        this.scene.add(this.sky);
    }

    createStars() {
        if (this.stars) {
            this.scene.remove(this.stars);

            this.stars.geometry.dispose();

            this.stars.material.dispose();
        }

        const count = this.preset.stars;

        const positions =
            new Float32Array(count * 3);

        const colors =
            new Float32Array(count * 3);

        const random = createRandom(821356);

        for (let i = 0; i < count; i++) {
            const angle =
                random() * Math.PI * 2;

            const height =
                0.07 + random() * 0.93;

            const horizontal =
                Math.sqrt(1 - height * height);

            const radius = 925;

            const index = i * 3;

            positions[index] =
                Math.cos(angle) *
                horizontal *
                radius;

            positions[index + 1] =
                height * radius;

            positions[index + 2] =
                Math.sin(angle) *
                horizontal *
                radius;

            const brightness =
                0.5 + random() * 0.5;

            colors[index] =
                brightness * 0.89;

            colors[index + 1] =
                brightness * 0.94;

            colors[index + 2] =
                brightness;
        }

        const geometry =
            new THREE.BufferGeometry();

        geometry.setAttribute(
            "position",

            new THREE.BufferAttribute(
                positions,
                3
            )
        );

        geometry.setAttribute(
            "color",

            new THREE.BufferAttribute(
                colors,
                3
            )
        );

        const material =
            new THREE.PointsMaterial({
                size: 1.65,

                sizeAttenuation: false,

                transparent: true,

                opacity: 0,

                vertexColors: true,

                fog: false,

                depthWrite: false,

                depthTest: true
            });

        this.stars = new THREE.Points(
            geometry,
            material
        );

        this.stars.name = "DistrictZeroStars";

        this.stars.frustumCulled = false;

        this.stars.renderOrder = -900;

        this.scene.add(this.stars);
    }

    createSunAndMoon() {
        const sunGeometry =
            new THREE.SphereGeometry(
                19,
                24,
                16
            );

        const sunMaterial =
            new THREE.MeshBasicMaterial({
                color: 0xfff5cc,

                fog: false,

                depthWrite: false,

                toneMapped: false
            });

        this.sunDisc = new THREE.Mesh(
            sunGeometry,
            sunMaterial
        );

        this.sunDisc.name = "Sun";

        this.sunDisc.renderOrder = -800;

        this.scene.add(this.sunDisc);

        const moonGeometry =
            new THREE.SphereGeometry(
                15,
                20,
                12
            );

        const moonMaterial =
            new THREE.MeshBasicMaterial({
                color: 0xcbdfff,

                fog: false,

                depthWrite: false,

                toneMapped: false
            });

        this.moonDisc = new THREE.Mesh(
            moonGeometry,
            moonMaterial
        );

        this.moonDisc.name = "Moon";

        this.moonDisc.renderOrder = -800;

        this.scene.add(this.moonDisc);
    }

    configureShadows() {
        const enabled =
            this.preset.shadowSize > 0;

        this.renderer.shadowMap.enabled =
            enabled;

        this.renderer.shadowMap.type =
            this.preset.shadowType;

        this.renderer.shadowMap.autoUpdate = true;

        this.sun.castShadow = enabled;

        const resolution =
            this.preset.shadowSize || 512;

        const distance =
            this.preset.shadowDistance;

        this.sun.shadow.mapSize.set(
            resolution,
            resolution
        );

        this.sun.shadow.camera.left =
            -distance;

        this.sun.shadow.camera.right =
            distance;

        this.sun.shadow.camera.top =
            distance;

        this.sun.shadow.camera.bottom =
            -distance;

        this.sun.shadow.camera.near = 1;

        this.sun.shadow.camera.far = 650;

        this.sun.shadow.bias = -0.00025;

        this.sun.shadow.normalBias = 0.055;

        this.sun.shadow.radius = 2;

        this.sun.shadow.camera
            .updateProjectionMatrix();

        if (this.sun.shadow.map) {
            this.sun.shadow.map.dispose();

            this.sun.shadow.map = null;
        }

        this.sun.shadow.needsUpdate = true;

        this.renderer.shadowMap.needsUpdate =
            true;
    }

    resize() {
        const width = Math.max(
            1,
            window.innerWidth
        );

        const height = Math.max(
            1,
            window.innerHeight
        );

        const deviceRatio =
            window.devicePixelRatio || 1;

        const ratio = Math.min(
            deviceRatio,
            this.preset.pixelRatio
        );

        this.renderer.setPixelRatio(ratio);

        this.renderer.setSize(
            width,
            height,
            false
        );

        this.camera.aspect = width / height;

        this.camera.updateProjectionMatrix();
    }

    setQuality(quality) {
        if (!Object.hasOwn(PRESETS, quality)) {
            return false;
        }

        if (quality === this.quality) {
            return true;
        }

        const oldTextures = this.textures;

        this.quality = quality;

        this.preset = PRESETS[quality];

        this.textures = new TextureLibrary(
            this.renderer,
            this.preset.textureSize
        );

        oldTextures.dispose();

        this.scene.fog.near =
            this.preset.fogNear;

        this.scene.fog.far =
            this.preset.fogFar;

        this.createStars();

        this.configureShadows();

        this.resize();

        return true;
    }

    updateSky(daylight, sunset) {
        const uniforms = this.skyUniforms;

        uniforms.topColor.value
            .copy(this.nightSky)
            .lerp(
                this.daySky,
                daylight
            )
            .lerp(
                this.sunsetSky,
                sunset * 0.36
            );

        uniforms.bottomColor.value
            .copy(this.nightHorizon)
            .lerp(
                this.dayHorizon,
                daylight
            )
            .lerp(
                this.sunsetHorizon,
                sunset * 0.8
            );

        uniforms.sunDirection.value
            .copy(this.sunDirection);

        uniforms.sunColor.value
            .copy(this.sunDay)
            .lerp(
                this.sunEvening,
                sunset
            );

        uniforms.sunStrength.value =
            daylight;

        this.sky.position.copy(
            this.camera.position
        );

        this.stars.position.copy(
            this.camera.position
        );

        this.stars.material.opacity =
            this.night * 0.95;

        this.stars.visible =
            this.night > 0.055;

        this.stars.rotation.y =
            this.elapsedTime * 0.00045;

        this.sunDisc.position
            .copy(this.camera.position)
            .addScaledVector(
                this.sunDirection,
                850
            );

        this.moonDisc.position
            .copy(this.camera.position)
            .addScaledVector(
                this.moonDirection,
                850
            );

        this.sunDisc.visible =
            this.sunDirection.y > -0.025;

        this.moonDisc.visible =
            this.moonDirection.y > 0.025 &&
            this.night > 0.08;

        this.sunDisc.material.color
            .copy(this.sunDay)
            .lerp(
                this.sunEvening,
                sunset
            );
    }

    updateLighting(
        position,
        elevation,
        daylight,
        sunset
    ) {
        this.hemi.intensity =
            0.38 + daylight * 1.42;

        this.hemi.color
            .copy(this.nightHorizon)
            .lerp(
                this.dayHorizon,
                daylight
            );

        this.hemi.groundColor
            .copy(this.nightGround)
            .lerp(
                this.dayGround,
                daylight
            );

        this.sun.intensity =
            daylight * (
                1.35 +
                Math.max(
                    0,
                    elevation
                ) * 1.75
            );

        this.sun.color
            .copy(this.sunDay)
            .lerp(
                this.sunEvening,
                sunset
            );

        this.moonLight.intensity =
            this.night * 0.58;

        const lightX =
            Math.round(position.x / 2) * 2;

        const lightZ =
            Math.round(position.z / 2) * 2;

        const lightY = Math.max(
            0,
            position.y
        );

        this.sun.target.position.set(
            lightX,
            lightY,
            lightZ
        );

        this.sun.position.set(
            lightX + this.sunDirection.x * 235,

            lightY + Math.max(
                32,
                this.sunDirection.y * 235
            ),

            lightZ + this.sunDirection.z * 235
        );

        this.moonLight.target.position.set(
            lightX,
            lightY,
            lightZ
        );

        this.moonLight.position.set(
            lightX + this.moonDirection.x * 180,

            lightY + Math.max(
                45,
                this.moonDirection.y * 180
            ),

            lightZ + this.moonDirection.z * 180
        );

        this.renderer.toneMappingExposure =
            1.03 + this.night * 0.16;
    }

    updateAtmosphere(daylight, sunset) {
        this.scene.background
            .copy(this.nightSky)
            .lerp(
                this.daySky,
                daylight
            )
            .lerp(
                this.sunsetSky,
                sunset * 0.62
            );

        this.scene.fog.color
            .copy(this.nightFog)
            .lerp(
                this.dayFog,
                daylight
            )
            .lerp(
                this.sunsetHorizon,
                sunset * 0.48
            );

        this.scene.fog.near =
            this.preset.fogNear *
            (1 - this.night * 0.14);

        this.scene.fog.far =
            this.preset.fogFar *
            (1 - this.night * 0.08);
    }

    update(dt, hour, position) {
        this.elapsedTime += dt;

        const angle =
            (hour - 6) /
            24 *
            Math.PI *
            2;

        const elevation = Math.sin(angle);

        const daylight = clamp(
            (elevation + 0.15) / 0.42,
            0,
            1
        );

        const sunset = clamp(
            1 - Math.abs(elevation) * 3.8,
            0,
            1
        ) * daylight;

        this.daylight = daylight;

        this.night = 1 - daylight;

        this.sunDirection.set(
            Math.cos(angle),
            elevation,
            -0.32
        ).normalize();

        this.moonDirection
            .copy(this.sunDirection)
            .multiplyScalar(-1);

        this.updateSky(
            daylight,
            sunset
        );

        this.updateLighting(
            position,
            elevation,
            daylight,
            sunset
        );

        this.updateAtmosphere(
            daylight,
            sunset
        );

        this.textures.update(
            dt,
            this.night
        );
    }

    render() {
        this.renderer.render(
            this.scene,
            this.camera
        );
    }

    getInfo() {
        const info = this.renderer.info;

        return {
            calls: info.render.calls,

            triangles: info.render.triangles,

            points: info.render.points,

            lines: info.render.lines,

            geometries: info.memory.geometries,

            textures: info.memory.textures,

            quality: this.quality,

            pixelRatio:
                this.renderer.getPixelRatio(),

            targetFPS:
                this.preset.targetFPS,

            shadowResolution:
                this.preset.shadowSize,

            width:
                this.renderer.domElement.width,

            height:
                this.renderer.domElement.height
        };
    }

    getCapabilities() {
        const caps =
            this.renderer.capabilities;

        return {
            maxTextures:
                caps.maxTextures,

            maxTextureSize:
                caps.maxTextureSize,

            maxAnisotropy:
                caps.getMaxAnisotropy(),

            maxVertexTextures:
                caps.maxVertexTextures,

            precision:
                caps.precision
        };
    }

    dispose() {
        window.removeEventListener(
            "resize",
            this.resizeHandler
        );

        window.removeEventListener(
            "orientationchange",
            this.resizeHandler
        );

        if (window.visualViewport) {
            window.visualViewport.removeEventListener(
                "resize",
                this.resizeHandler
            );
        }

        const objects = [
            this.sky,
            this.stars,
            this.sunDisc,
            this.moonDisc
        ];

        for (const object of objects) {
            if (!object) {
                continue;
            }

            this.scene.remove(object);

            object.geometry.dispose();

            object.material.dispose();
        }

        this.sun.shadow.dispose();

        this.scene.remove(this.sun);

        this.scene.remove(this.sun.target);

        this.scene.remove(this.hemi);

        this.scene.remove(this.moonLight);

        this.scene.remove(
            this.moonLight.target
        );

        this.textures.dispose();

        this.assets.clearCache();

        this.renderer.dispose();
    }
}
