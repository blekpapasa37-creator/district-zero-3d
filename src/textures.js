import * as THREE from "three";

import {
    clamp,
    createRandom
} from "./events.js";

function makeCanvas(size) {
    if (typeof OffscreenCanvas !== "undefined") {
        try {
            const canvas = new OffscreenCanvas(size, size);

            if (canvas.getContext("2d")) {
                return canvas;
            }
        } catch {
            // Переходим на HTML Canvas.
        }
    }

    const canvas = document.createElement("canvas");

    canvas.width = size;
    canvas.height = size;

    return canvas;
}

function makeTexture(canvas, isColor, anisotropy) {
    const texture = new THREE.CanvasTexture(canvas);

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.magFilter = THREE.LinearFilter;

    texture.minFilter =
        THREE.LinearMipmapLinearFilter;

    texture.generateMipmaps = true;

    texture.anisotropy = anisotropy;

    texture.colorSpace = isColor
        ? THREE.SRGBColorSpace
        : THREE.NoColorSpace;

    texture.needsUpdate = true;

    return texture;
}

function byte(value) {
    return clamp(Math.round(value), 0, 255);
}

function generateMaps(type, size, anisotropy) {
    const colorCanvas = makeCanvas(size);
    const bumpCanvas = makeCanvas(size);
    const roughCanvas = makeCanvas(size);

    const colorContext = colorCanvas.getContext("2d");
    const bumpContext = bumpCanvas.getContext("2d");
    const roughContext = roughCanvas.getContext("2d");

    const colorImage =
        colorContext.createImageData(size, size);

    const bumpImage =
        bumpContext.createImageData(size, size);

    const roughImage =
        roughContext.createImageData(size, size);

    const color = colorImage.data;
    const bump = bumpImage.data;
    const rough = roughImage.data;

    const seeds = {
        asphalt: 101,
        concrete: 202,
        brick: 303,
        grass: 404,
        metal: 505,
        water: 606,
        sand: 707,
        rock: 808,
        wood: 909
    };

    const random = createRandom(seeds[type]);

    const tau = Math.PI * 2;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = (y * size + x) * 4;

            const u = x / size;
            const v = y / size;

            const noise = random() - 0.5;

            const waves =
                Math.sin(u * tau * 3) *
                Math.cos(v * tau * 5);

            const detail =
                Math.sin(u * tau * 11 + v * tau * 4) *
                Math.cos(v * tau * 9 - u * tau * 3);

            let r = 128;
            let g = 128;
            let b = 128;

            let h = 128;
            let q = 220;

            switch (type) {
                case "asphalt": {
                    const n =
                        noise * 43 +
                        waves * 4 +
                        detail * 3;

                    r = 65 + n;
                    g = 70 + n;
                    b = 77 + n;

                    h = 126 + noise * 83;

                    q = 225 + noise * 32;

                    if (random() < 0.014) {
                        const stone = 22 + random() * 29;

                        r += stone;
                        g += stone;
                        b += stone;

                        h += 28;
                    }

                    if (random() < 0.004) {
                        r -= 18;
                        g -= 18;
                        b -= 18;

                        h -= 22;
                    }

                    break;
                }

                case "concrete": {
                    const n =
                        noise * 23 +
                        waves * 5 +
                        detail * 4;

                    r = 166 + n;
                    g = 168 + n;
                    b = 165 + n;

                    h = 130 + noise * 38;

                    q = 225 + noise * 29;

                    const seamX = (u * 2) % 1;
                    const seamY = (v * 2) % 1;

                    if (seamX < 0.009 || seamY < 0.009) {
                        r -= 29;
                        g -= 29;
                        b -= 29;

                        h -= 55;
                    }

                    if (random() < 0.007) {
                        r -= 14;
                        g -= 14;
                        b -= 14;

                        h -= 25;
                    }

                    break;
                }

                case "brick": {
                    const row = Math.floor(v * 12);

                    const offset = (row % 2) * 0.5;

                    const bx = (u * 6 + offset) % 1;
                    const by = (v * 12) % 1;

                    const column =
                        Math.floor(u * 6 + offset) % 6;

                    const mortar =
                        bx < 0.045 ||
                        by < 0.085;

                    const brickTone =
                        Math.sin(
                            column * 37 + row * 13
                        ) * 13;

                    if (mortar) {
                        r = 158 + noise * 15;
                        g = 151 + noise * 15;
                        b = 139 + noise * 15;

                        h = 60 + noise * 12;
                    } else {
                        r = 169 + brickTone + noise * 22;
                        g = 90 + brickTone + noise * 18;
                        b = 68 + brickTone + noise * 18;

                        h = 164 + noise * 47;

                        if (bx < 0.09 || by < 0.14) {
                            h -= 28;

                            r -= 6;
                            g -= 6;
                            b -= 6;
                        }
                    }

                    q = 224 + noise * 24;

                    break;
                }

                case "grass": {
                    const n =
                        noise * 42 +
                        waves * 11 +
                        detail * 8;

                    r = 84 + n * 0.6;
                    g = 132 + n;
                    b = 71 + n * 0.5;

                    h = 128 + noise * 80;

                    q = 235 + noise * 20;

                    if (random() < 0.045) {
                        r += 17;
                        g += 30;
                        b += 9;

                        h += 20;
                    }

                    if (random() < 0.018) {
                        r += 15;
                        g -= 13;
                        b -= 11;
                    }

                    break;
                }

                case "metal": {
                    const stripe =
                        Math.sin(v * tau * 48) * 5;

                    const n =
                        noise * 17 +
                        stripe +
                        detail * 2;

                    r = 149 + n;
                    g = 160 + n;
                    b = 172 + n;

                    h = 128 + noise * 15 + stripe;

                    q = 100 + noise * 44;

                    if ((v * 4) % 1 < 0.015) {
                        h -= 42;

                        r -= 28;
                        g -= 28;
                        b -= 28;

                        q += 32;
                    }

                    break;
                }

                case "water": {
                    const wave =
                        Math.sin(
                            (u * 6 + v * 3) * tau
                        ) * 0.5 +

                        Math.sin(
                            (v * 9 - u * 4) * tau
                        ) * 0.3 +

                        waves * 0.2;

                    r = 26 + wave * 9;
                    g = 137 + wave * 18;
                    b = 171 + wave * 23;

                    h =
                        128 +
                        wave * 83 +
                        noise * 13 +
                        detail * 8;

                    q = 54 + wave * 14;

                    break;
                }

                case "sand": {
                    const ripple =
                        Math.sin(
                            v * tau * 12 +
                            Math.sin(u * tau * 3)
                        ) * 3;

                    const n =
                        noise * 29 +
                        waves * 8 +
                        ripple;

                    r = 219 + n;
                    g = 199 + n;
                    b = 151 + n;

                    h =
                        128 +
                        noise * 45 +
                        ripple * 3;

                    q = 236 + noise * 12;

                    if (random() < 0.009) {
                        r -= 18;
                        g -= 16;
                        b -= 12;
                    }

                    break;
                }

                case "rock": {
                    const n =
                        noise * 35 +
                        waves * 19 +
                        detail * 13;

                    r = 119 + n;
                    g = 122 + n;
                    b = 118 + n;

                    h =
                        128 +
                        noise * 57 +
                        waves * 55 +
                        detail * 31;

                    q = 224 + noise * 23;

                    break;
                }

                case "wood": {
                    const grain =
                        Math.sin(
                            u * tau * 24 +
                            Math.sin(v * tau * 2)
                        ) * 12;

                    r = 147 + grain + noise * 20;
                    g = 105 + grain + noise * 16;
                    b = 68 + grain + noise * 15;

                    h = 128 + grain * 2;

                    q = 195 + noise * 30;

                    if ((u * 5) % 1 < 0.018) {
                        r -= 42;
                        g -= 35;
                        b -= 28;

                        h -= 55;
                    }

                    break;
                }
            }

            color[index] = byte(r);
            color[index + 1] = byte(g);
            color[index + 2] = byte(b);
            color[index + 3] = 255;

            const height = byte(h);

            bump[index] = height;
            bump[index + 1] = height;
            bump[index + 2] = height;
            bump[index + 3] = 255;

            const roughness = byte(q);

            rough[index] = roughness;
            rough[index + 1] = roughness;
            rough[index + 2] = roughness;
            rough[index + 3] = 255;
        }
    }

    colorContext.putImageData(colorImage, 0, 0);

    bumpContext.putImageData(bumpImage, 0, 0);

    roughContext.putImageData(roughImage, 0, 0);

    return {
        map: makeTexture(
            colorCanvas,
            true,
            anisotropy
        ),

        bumpMap: makeTexture(
            bumpCanvas,
            false,
            anisotropy
        ),

        roughnessMap: makeTexture(
            roughCanvas,
            false,
            anisotropy
        )
    };
}

function applyInstanceUV(material, meters) {
    material.onBeforeCompile = shader => {
        shader.vertexShader =
            shader.vertexShader.replace(
                "#include <uv_vertex>",
                `
                #include <uv_vertex>

                #ifdef USE_INSTANCING

                    vec3 dzScale = vec3(
                        length(instanceMatrix[0].xyz),
                        length(instanceMatrix[1].xyz),
                        length(instanceMatrix[2].xyz)
                    );

                    vec3 dzNormal = abs(normal);

                    vec2 dzFaceScale;

                    if (dzNormal.y > 0.5) {
                        dzFaceScale = dzScale.xz;
                    } else if (dzNormal.x > 0.5) {
                        dzFaceScale = dzScale.zy;
                    } else {
                        dzFaceScale = dzScale.xy;
                    }

                    vec2 dzUV = uv * max(
                        dzFaceScale / ${meters.toFixed(3)},
                        vec2(0.05)
                    );

                    #ifdef USE_MAP
                        vMapUv = (
                            mapTransform *
                            vec3(dzUV, 1.0)
                        ).xy;
                    #endif

                    #ifdef USE_BUMPMAP
                        vBumpMapUv = (
                            bumpMapTransform *
                            vec3(dzUV, 1.0)
                        ).xy;
                    #endif

                    #ifdef USE_ROUGHNESSMAP
                        vRoughnessMapUv = (
                            roughnessMapTransform *
                            vec3(dzUV, 1.0)
                        ).xy;
                    #endif

                #endif
                `
            );
    };

    material.customProgramCacheKey = () =>
        `district-world-uv-${meters}`;
}

export class AssetLoader {
    constructor() {
        this.textureLoader = new THREE.TextureLoader();

        this.cache = new Map();

        this.gltfLoader = null;
    }

    async loadTexture(url, color = true) {
        const key = `texture:${url}:${color}`;

        if (this.cache.has(key)) {
            return this.cache.get(key);
        }

        const promise = this.textureLoader
            .loadAsync(url)
            .then(texture => {
                texture.colorSpace = color
                    ? THREE.SRGBColorSpace
                    : THREE.NoColorSpace;

                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.RepeatWrapping;

                texture.generateMipmaps = true;

                return texture;
            });

        this.cache.set(key, promise);

        try {
            return await promise;
        } catch (error) {
            this.cache.delete(key);

            throw error;
        }
    }

    async loadGLB(url) {
        const key = `glb:${url}`;

        if (this.cache.has(key)) {
            return this.cache.get(key);
        }

        const promise = (async () => {
            if (!this.gltfLoader) {
                const { GLTFLoader } = await import(
                    "three/addons/loaders/GLTFLoader.js"
                );

                this.gltfLoader = new GLTFLoader();
            }

            return this.gltfLoader.loadAsync(url);
        })();

        this.cache.set(key, promise);

        try {
            return await promise;
        } catch (error) {
            this.cache.delete(key);

            throw error;
        }
    }

    async createModel(url) {
        const gltf = await this.loadGLB(url);

        const { clone } = await import(
            "three/addons/utils/SkeletonUtils.js"
        );

        return clone(gltf.scene);
    }

    async loadPBR({
        color,
        roughness,
        normal,
        metalness = 0
    }) {
        const [
            map,
            roughnessMap,
            normalMap
        ] = await Promise.all([
            this.loadTexture(color, true),

            roughness
                ? this.loadTexture(roughness, false)
                : Promise.resolve(null),

            normal
                ? this.loadTexture(normal, false)
                : Promise.resolve(null)
        ]);

        return new THREE.MeshStandardMaterial({
            map,
            roughnessMap,
            normalMap,
            roughness: 1,
            metalness
        });
    }

    has(url) {
        return this.cache.has(`glb:${url}`) ||
            this.cache.has(`texture:${url}:true`) ||
            this.cache.has(`texture:${url}:false`);
    }

    clearCache() {
        this.cache.clear();
    }

    get cacheSize() {
        return this.cache.size;
    }
}

export class TextureLibrary {
    constructor(renderer, resolution = 256) {
        this.renderer = renderer;

        this.resolution = resolution;

        this.materials = {};

        this.maps = [];

        this.anisotropy = Math.min(
            4,
            renderer.capabilities.getMaxAnisotropy()
        );

        this.build();
    }

    createPBR(
        name,
        meters,
        metalness,
        bumpScale
    ) {
        const maps = generateMaps(
            name,
            this.resolution,
            this.anisotropy
        );

        this.maps.push(
            maps.map,
            maps.bumpMap,
            maps.roughnessMap
        );

        const material =
            new THREE.MeshStandardMaterial({
                color: 0xffffff,

                map: maps.map,

                roughnessMap: maps.roughnessMap,

                bumpMap: maps.bumpMap,

                roughness: 1,

                metalness,

                bumpScale
            });

        material.name = `DZ_${name}`;

        applyInstanceUV(material, meters);

        this.materials[name] = material;

        return material;
    }

    build() {
        this.createPBR(
            "asphalt", 5, 0, 0.028
        );

        this.createPBR(
            "concrete", 6, 0, 0.025
        );

        this.createPBR(
            "brick", 4, 0, 0.04
        );

        this.createPBR(
            "grass", 5, 0, 0.035
        );

        this.createPBR(
            "metal", 5, 0.54, 0.018
        );

        this.createPBR(
            "water", 9, 0.18, 0.12
        );

        this.createPBR(
            "sand", 4, 0, 0.03
        );

        this.createPBR(
            "rock", 8, 0, 0.09
        );

        this.createPBR(
            "wood", 3, 0, 0.02
        );

        this.materials.flat =
            new THREE.MeshLambertMaterial({
                color: 0xffffff
            });

        this.materials.glass =
            new THREE.MeshStandardMaterial({
                color: 0x729ab2,

                metalness: 0.35,

                roughness: 0.2,

                emissive: 0x243b51,

                emissiveIntensity: 0.25
            });

        this.materials.light =
            new THREE.MeshBasicMaterial({
                color: 0xfff0ba
            });

        this.materials.paint =
            new THREE.MeshLambertMaterial({
                color: 0xffffff
            });

        this.materials.lod =
            new THREE.MeshLambertMaterial({
                color: 0xffffff
            });

        this.materials.darkGlass =
            new THREE.MeshStandardMaterial({
                color: 0x263c4e,

                metalness: 0.32,

                roughness: 0.18
            });

        this.materials.rubber =
            new THREE.MeshStandardMaterial({
                color: 0x24262b,

                metalness: 0.02,

                roughness: 0.92
            });

        this.materials.chrome =
            new THREE.MeshStandardMaterial({
                color: 0xd1d9df,

                metalness: 0.78,

                roughness: 0.21
            });

        this.materials.redLight =
            new THREE.MeshBasicMaterial({
                color: 0xff263e
            });

        this.materials.blueLight =
            new THREE.MeshBasicMaterial({
                color: 0x278aff
            });

        this.materials.orangeLight =
            new THREE.MeshBasicMaterial({
                color: 0xffa023
            });

        this.materials.headlight =
            new THREE.MeshBasicMaterial({
                color: 0xfff7d8
            });

        this.materials.vehiclePaint =
            new THREE.MeshStandardMaterial({
                color: 0xffffff,

                metalness: 0.35,

                roughness: 0.28
            });
    }

    get(name) {
        return this.materials[name] ||
            this.materials.flat;
    }

    createVehiclePaint(color) {
        return new THREE.MeshStandardMaterial({
            color,

            metalness: 0.38,

            roughness: 0.26
        });
    }

    update(dt, night) {
        const material = this.materials.water;

        material.map.offset.x =
            (material.map.offset.x + dt * 0.016) % 1;

        material.map.offset.y =
            (material.map.offset.y + dt * 0.006) % 1;

        material.bumpMap.offset.y =
            (material.bumpMap.offset.y + dt * 0.026) % 1;

        material.bumpMap.offset.x =
            (material.bumpMap.offset.x + dt * 0.011) % 1;

        material.roughnessMap.offset.x =
            (
                material.roughnessMap.offset.x +
                dt * 0.009
            ) % 1;

        const darkness = clamp(night, 0, 1);

        this.materials.glass.emissiveIntensity =
            0.12 + darkness * 1.8;
    }

    createSign(text, options = {}) {
        const canvas = document.createElement("canvas");

        canvas.width = 1024;
        canvas.height = 128;

        const context = canvas.getContext("2d");

        context.fillStyle =
            options.background || "#142436";

        context.fillRect(0, 0, 1024, 128);

        context.strokeStyle =
            options.border || "#b79c63";

        context.lineWidth = 4;

        context.strokeRect(5, 5, 1014, 118);

        context.fillStyle =
            options.color || "#f4d18a";

        context.font = "bold 56px Arial";

        context.textAlign = "center";
        context.textBaseline = "middle";

        context.fillText(
            text,
            512,
            66,
            985
        );

        const texture = new THREE.CanvasTexture(canvas);

        texture.colorSpace =
            THREE.SRGBColorSpace;

        texture.anisotropy = this.anisotropy;

        this.maps.push(texture);

        const material =
            new THREE.MeshBasicMaterial({
                map: texture,

                side: THREE.DoubleSide
            });

        const name =
            options.name || "reserveSign";

        if (this.materials[name]) {
            this.materials[name].dispose();
        }

        this.materials[name] = material;

        return material;
    }

    getInfo() {
        return {
            resolution: this.resolution,

            textures: this.maps.length,

            materials: Object.keys(
                this.materials
            ).length,

            anisotropy: this.anisotropy
        };
    }

    dispose() {
        for (const texture of this.maps) {
            texture.dispose();
        }

        for (const material of Object.values(
            this.materials
        )) {
            material.dispose();
        }

        this.maps.length = 0;

        this.materials = {};
    }
}
