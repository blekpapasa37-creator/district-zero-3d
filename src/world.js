import * as THREE from "three";

import {
    CHUNK_SIZE,
    WORLD_HALF,
    chunkCoordinate,
    chunkKey,
    validChunk,
    hash2D,
    createRandom,
    randomRange,
    clamp,
    events
} from "./events.js";

export const DISTRICTS = [
    {
        id: 0,
        name: "Пригород",
        spawn: [75, 0, -1420],
        color: 0x79b973
    },

    {
        id: 1,
        name: "Спальные кварталы",
        spawn: [1575, 0, -1420],
        color: 0xb2b8c6
    },

    {
        id: 2,
        name: "Деловой центр",
        spawn: [75, 0, 126],
        color: 0x668eb9
    },

    {
        id: 3,
        name: "Порт и промзона",
        spawn: [-1575, 0, 830],
        color: 0xc88a58
    },

    {
        id: 4,
        name: "Горное шоссе",
        spawn: [-1575, 0, -1420],
        color: 0x858d80
    },

    {
        id: 5,
        name: "Пляж и марина",
        spawn: [2325, 0, 830],
        color: 0x41b5cd
    }
];

export const RESERVE = Object.freeze({
    x: 75,
    z: 75,
    roof: 34,
    entranceZ: 103
});

export const ROAD_WIDTH = 20;

export const SEA_START = 2400;

export function districtAtChunk(cx, cz) {
    if (cz < 0) {
        if (cx < -7) {
            return DISTRICTS[4];
        }

        if (cx >= 7) {
            return DISTRICTS[1];
        }

        return DISTRICTS[0];
    }

    if (cx < -7) {
        return DISTRICTS[3];
    }

    if (cx >= 7) {
        return DISTRICTS[5];
    }

    return DISTRICTS[2];
}

export function districtAt(x, z) {
    return districtAtChunk(
        chunkCoordinate(x),
        chunkCoordinate(z)
    );
}

const LOD_COLORS = {
    asphalt: 0x464c55,
    concrete: 0xa8aaa7,
    brick: 0xaa6752,
    grass: 0x628a4d,
    metal: 0x8b9ba8,
    water: 0x298aa8,
    sand: 0xdaca9b,
    rock: 0x777c79,
    wood: 0x956c49,
    paint: 0xffffff,
    glass: 0x688da2,
    flat: 0xffffff,
    light: 0xffefad,
    darkGlass: 0x243849,
    redLight: 0xff3434,
    blueLight: 0x328aff
};

class ChunkBuilder {
    constructor(world, cx, cz, detailed) {
        this.world = world;

        this.cx = cx;
        this.cz = cz;

        this.originX = cx * CHUNK_SIZE;
        this.originZ = cz * CHUNK_SIZE;

        this.detailed = detailed;

        this.district = districtAtChunk(
            cx,
            cz
        );

        this.random = createRandom(
            hash2D(cx, cz)
        );

        this.group = new THREE.Group();

        this.group.position.set(
            this.originX,
            0,
            this.originZ
        );

        this.group.name =
            `Chunk_${cx}_${cz}`;

        this.batches = new Map();

        this.colliders = [];

        this.helipads = [];

        this.parkingSpots = [];

        this.tempColor = new THREE.Color();

        this.baseColor = new THREE.Color();
    }

    range(min, max) {
        return randomRange(
            this.random,
            min,
            max
        );
    }

    collider(
        x,
        y,
        z,
        width,
        height,
        depth
    ) {
        this.colliders.push({
            minX:
                this.originX + x - width / 2,

            maxX:
                this.originX + x + width / 2,

            minY:
                y - height / 2,

            maxY:
                y + height / 2,

            minZ:
                this.originZ + z - depth / 2,

            maxZ:
                this.originZ + z + depth / 2
        });
    }

    box(
        material,
        x,
        y,
        z,
        width,
        height,
        depth,
        color = 0xffffff,
        solid = false
    ) {
        const batchName = this.detailed
            ? material
            : "lod";

        let batch = this.batches.get(batchName);

        if (!batch) {
            batch = [];

            this.batches.set(
                batchName,
                batch
            );
        }

        this.tempColor.setHex(color);

        if (!this.detailed) {
            this.baseColor.setHex(
                LOD_COLORS[material] ??
                0xffffff
            );

            this.tempColor.multiply(
                this.baseColor
            );
        }

        batch.push(
            x,
            y,
            z,

            width,
            height,
            depth,

            this.tempColor.r,
            this.tempColor.g,
            this.tempColor.b
        );

        if (solid) {
            this.collider(
                x,
                y,
                z,
                width,
                height,
                depth
            );
        }
    }

    buildGround() {
        const district = this.district.id;

        const ocean =
            this.cx >= 16 &&
            this.cz >= 0;

        if (ocean) {
            this.box(
                "water",
                75, -0.5, 75,
                150, 0.4, 150
            );

            if (
                this.cx === 16 &&
                this.cz % 3 === 0
            ) {
                this.buildPier();
            }

            return false;
        }

        this.box(
            "asphalt",
            75, -0.26, 75,
            150, 0.5, 150
        );

        let ground = "concrete";

        if (
            district === 0 ||
            district === 4
        ) {
            ground = "grass";
        }

        if (
            district === 5 &&
            this.cx >= 14
        ) {
            ground = "sand";
        }

        this.box(
            ground,
            75, -0.10, 75,
            130, 0.20, 130
        );

        if (this.detailed) {
            this.roadDetails();

            if (
                district !== 4 &&
                !(district === 5 && this.cx >= 14)
            ) {
                this.sidewalks();
            }
        }

        return true;
    }

    sidewalks() {
        this.box(
            "concrete",
            75, 0.012, 11.5,
            130, 0.024, 3,
            0xe1e1df
        );

        this.box(
            "concrete",
            75, 0.012, 138.5,
            130, 0.024, 3,
            0xe1e1df
        );

        this.box(
            "concrete",
            11.5, 0.012, 75,
            3, 0.024, 124,
            0xe1e1df
        );

        this.box(
            "concrete",
            138.5, 0.012, 75,
            3, 0.024, 124,
            0xe1e1df
        );

        for (const offset of [10.2, 139.8]) {
            this.box(
                "flat",
                75, 0.045, offset,
                130, 0.09, 0.24,
                0xb3b6b8
            );

            this.box(
                "flat",
                offset, 0.045, 75,
                0.24, 0.09, 130,
                0xb3b6b8
            );
        }
    }

    roadDetails() {
        for (
            let i = 18;
            i < 140;
            i += 12
        ) {
            this.box(
                "paint",
                i, 0.012, 0.16,
                5.6, 0.022, 0.18,
                0xe9dfb5
            );

            this.box(
                "paint",
                0.16, 0.012, i,
                0.18, 0.022, 5.6,
                0xe9dfb5
            );
        }

        for (const edge of [8.8, 141.2]) {
            this.box(
                "paint",
                75, 0.012, edge,
                126, 0.02, 0.12,
                0xe0e3df
            );

            this.box(
                "paint",
                edge, 0.012, 75,
                0.12, 0.02, 126,
                0xe0e3df
            );
        }

        for (let i = 0; i < 6; i++) {
            this.box(
                "paint",
                12.5,
                0.017,
                1 + i * 1.35,
                3.5,
                0.025,
                0.66,
                0xe7e8e3
            );

            this.box(
                "paint",
                1 + i * 1.35,
                0.017,
                12.5,
                0.66,
                0.025,
                3.5,
                0xe7e8e3
            );
        }

        const positions = [
            28,
            75,
            122
        ];

        for (const p of positions) {
            this.streetLight(11.5, p);

            this.streetLight(p, 138.5);
        }

        if (
            this.district.id === 2 ||
            this.district.id === 1
        ) {
            this.trafficLight(11.7, 11.7);
        }
    }

    streetLight(x, z) {
        this.box(
            "metal",
            x, 3, z,
            0.16, 6, 0.16,
            0x707985
        );

        this.box(
            "metal",
            x - 0.65, 6, z,
            1.45, 0.14, 0.16,
            0x747c85
        );

        this.box(
            "light",
            x - 1.2, 5.91, z,
            0.65, 0.09, 0.35
        );
    }

    trafficLight(x, z) {
        this.box(
            "metal",
            x, 1.8, z,
            0.16, 3.6, 0.16,
            0x545a61
        );

        this.box(
            "flat",
            x, 3.7, z,
            0.6, 1.65, 0.5,
            0x252a32
        );

        this.box(
            "redLight",
            x, 4.14, z + 0.265,
            0.28, 0.28, 0.06
        );

        this.box(
            "flat",
            x, 3.7, z + 0.265,
            0.28, 0.28, 0.06,
            0x8b6a22
        );

        this.box(
            "flat",
            x, 3.25, z + 0.265,
            0.28, 0.28, 0.06,
            0x285537
        );
    }

    bench(x, z) {
        if (!this.detailed) {
            return;
        }

        this.box(
            "wood",
            x, 0.53, z,
            2.8, 0.16, 0.75
        );

        this.box(
            "wood",
            x, 0.95, z - 0.32,
            2.8, 0.76, 0.13
        );

        for (const offset of [-1, 1]) {
            this.box(
                "metal",
                x + offset,
                0.25,
                z,
                0.13, 0.5, 0.52,
                0x555d65
            );
        }
    }

    parking(x, z, count = 4) {
        const spacing = 3.3;

        const width = spacing * count;

        this.box(
            "asphalt",
            x, 0.022, z,
            width, 0.044, 6.3
        );

        for (let i = 0; i < count; i++) {
            const px =
                x - width / 2 +
                spacing * i +
                spacing / 2;

            this.parkingSpots.push({
                x: this.originX + px,

                y: 0.06,

                z: this.originZ + z,

                rotation: 0
            });
        }

        if (!this.detailed) {
            return;
        }

        for (let i = 0; i <= count; i++) {
            this.box(
                "paint",
                x - width / 2 + i * spacing,
                0.057,
                z,
                0.11,
                0.025,
                6,
                0xf0efdf
            );
        }
    }

    tree(
        x,
        z,
        scale = 1,
        palm = false
    ) {
        this.box(
            "wood",
            x,
            1.7 * scale,
            z,

            0.42 * scale,
            3.4 * scale,
            0.42 * scale,

            0xb99569,

            true
        );

        if (palm) {
            this.box(
                "flat",
                x,
                3.7 * scale,
                z,

                5.1 * scale,
                0.72 * scale,
                1.2 * scale,

                0x458649
            );

            if (this.detailed) {
                this.box(
                    "flat",
                    x,
                    3.78 * scale,
                    z,

                    1.2 * scale,
                    0.75 * scale,
                    5.1 * scale,

                    0x548f4b
                );
            }

            return;
        }

        this.box(
            "flat",
            x,
            4.1 * scale,
            z,

            3.6 * scale,
            3.8 * scale,
            3.6 * scale,

            0x427a43
        );

        if (this.detailed) {
            this.box(
                "flat",
                x,
                5.8 * scale,
                z,

                2.4 * scale,
                2.1 * scale,
                2.4 * scale,

                0x5b9549
            );
        }
    }

    building(
        x,
        z,
        width,
        depth,
        height,
        material,
        tint,
        helipad = false
    ) {
        this.box(
            material,

            x,
            height / 2,
            z,

            width,
            height,
            depth,

            tint,

            true
        );

        if (this.detailed) {
            const floors = Math.min(
                29,
                Math.floor(height / 3.8)
            );

            for (
                let floor = 0;
                floor < floors;
                floor++
            ) {
                const y =
                    2.2 + floor * 3.8;

                if (y + 0.8 >= height) {
                    break;
                }

                const windowWidth =
                    width * 0.78;

                const windowDepth =
                    depth * 0.72;

                this.box(
                    "glass",
                    x,
                    y,
                    z + depth / 2 + 0.045,

                    windowWidth,
                    1.43,
                    0.09
                );

                this.box(
                    "glass",
                    x,
                    y,
                    z - depth / 2 - 0.045,

                    windowWidth,
                    1.43,
                    0.09
                );

                this.box(
                    "glass",
                    x + width / 2 + 0.045,
                    y,
                    z,

                    0.09,
                    1.43,
                    windowDepth
                );

                this.box(
                    "glass",
                    x - width / 2 - 0.045,
                    y,
                    z,

                    0.09,
                    1.43,
                    windowDepth
                );
            }

            this.box(
                "darkGlass",
                x,
                1.45,
                z + depth / 2 + 0.12,

                2.7,
                2.9,
                0.24
            );

            this.box(
                "metal",
                x,
                3.1,
                z + depth / 2 + 0.8,

                4.5,
                0.2,
                1.8,

                0x909aa6
            );

            this.box(
                "metal",
                x,
                height + 0.05,
                z,

                width + 0.2,
                0.1,
                depth + 0.2,

                0x9ca7b0
            );

            if (!helipad && height > 12) {
                this.box(
                    "metal",
                    x - width * 0.26,
                    height + 0.85,
                    z,

                    4,
                    1.5,
                    3,

                    0x86919a
                );

                this.box(
                    "flat",
                    x - width * 0.26,
                    height + 1.63,
                    z,

                    2.8,
                    0.08,
                    2.1,

                    0x424b55
                );
            }

            if (height > 60 && !helipad) {
                this.box(
                    "metal",

                    x + width * 0.25,
                    height + 3,
                    z,

                    0.15,
                    6,
                    0.15,

                    0xa7acb5
                );

                this.box(
                    "redLight",

                    x + width * 0.25,
                    height + 6.08,
                    z,

                    0.32,
                    0.32,
                    0.32
                );
            }
        }

        if (helipad) {
            this.helipad(
                x,
                height + 0.16,
                z
            );
        }
    }

    helipad(x, y, z) {
        this.helipads.push({
            x: this.originX + x,

            y: y + 0.12,

            z: this.originZ + z
        });

        this.box(
            "flat",
            x, y, z,
            20, 0.12, 20,
            0x46535c
        );

        this.box(
            "paint",
            x - 3,
            y + 0.08,
            z,
            1.6,
            0.04,
            11,
            0xffed90
        );

        this.box(
            "paint",
            x + 3,
            y + 0.08,
            z,
            1.6,
            0.04,
            11,
            0xffed90
        );

        this.box(
            "paint",
            x,
            y + 0.08,
            z,
            6,
            0.04,
            1.6,
            0xffed90
        );

        if (!this.detailed) {
            return;
        }

        for (const offset of [-9, 9]) {
            this.box(
                "paint",
                x + offset,
                y + 0.08,
                z,
                0.33,
                0.04,
                18,
                0xffffff
            );

            this.box(
                "paint",
                x,
                y + 0.08,
                z + offset,
                18,
                0.04,
                0.33,
                0xffffff
            );
        }

        for (const dx of [-9.3, 9.3]) {
            for (const dz of [-9.3, 9.3]) {
                this.box(
                    "redLight",
                    x + dx,
                    y + 0.2,
                    z + dz,

                    0.36,
                    0.3,
                    0.36
                );
            }
        }
    }

    buildReserve() {
        this.box(
            "concrete",
            75, 17, 75,
            70, 34, 48,
            0xe4e0d2,
            true
        );

        this.box(
            "metal",
            75, 33.7, 75,
            72, 0.6, 50,
            0x848d99
        );

        this.box(
            "flat",
            75, 0.025, 115,
            35, 0.05, 30,
            0xb8bec4
        );

        for (let i = 0; i < 8; i++) {
            this.box(
                "concrete",
                45 + i * 8.55,
                6,
                100,

                1.5,
                12,
                1.6,

                0xfff4db,

                true
            );
        }

        if (this.detailed) {
            this.box(
                "glass",
                75, 4.1, 99.18,
                12, 8.2, 0.35
            );

            this.box(
                "metal",
                75, 12.5, 100,
                72, 1, 4,
                0x99855b
            );

            this.box(
                "flat",
                75, 32.4, 99.25,
                70, 0.5, 0.6,
                0xe5bf71
            );

            for (let i = 0; i < 4; i++) {
                this.box(
                    "glass",
                    75,
                    16 + i * 4,
                    99.06,

                    61,
                    1.85,
                    0.12
                );

                this.box(
                    "glass",
                    75,
                    16 + i * 4,
                    50.94,

                    61,
                    1.85,
                    0.12
                );
            }

            for (const x of [39.94, 110.06]) {
                for (let i = 0; i < 5; i++) {
                    this.box(
                        "glass",
                        x,
                        12 + i * 4,
                        75,

                        0.12,
                        1.8,
                        37
                    );
                }
            }

            const sign = new THREE.Mesh(
                this.world.signGeometry,
                this.world.reserveSign
            );

            sign.position.set(
                75,
                10.1,
                101.05
            );

            this.group.add(sign);

            for (const x of [57, 93]) {
                this.bench(x, 113);

                this.bench(x, 124);
            }

            for (const x of [64, 86]) {
                this.box(
                    "metal",

                    x,
                    0.65,
                    105,

                    0.32,
                    1.3,
                    0.32,

                    0x555f6b
                );
            }
        }

        for (const x of [29, 121]) {
            for (const z of [40, 65, 90, 115]) {
                this.tree(x, z, 1.08);
            }
        }

        this.parking(35, 130, 5);

        this.parking(115, 130, 5);

        this.helipad(75, 34.1, 75);
    }

    buildSuburb() {
        const colors = [
            0xfff1e2,
            0xffdbbf,
            0xe9d2bd,
            0xf1e4d4
        ];

        for (const x of [40, 110]) {
            for (const z of [40, 110]) {
                const width =
                    this.range(20, 27);

                const depth =
                    this.range(18, 25);

                const height =
                    this.range(5.8, 8.5);

                const tint = colors[
                    Math.floor(
                        this.random() * colors.length
                    )
                ];

                this.building(
                    x,
                    z,

                    width,
                    depth,
                    height,

                    "brick",

                    tint
                );

                this.box(
                    "flat",
                    x,
                    height + 0.48,
                    z,

                    width + 1.1,
                    0.96,
                    depth + 1.1,

                    0x7f4e42
                );

                this.box(
                    "flat",
                    x,
                    height + 1.24,
                    z,

                    width * 0.82,
                    0.56,
                    depth * 0.78,

                    0x975b4b
                );

                this.tree(
                    x - 17,
                    z + 9,
                    1.1
                );

                this.tree(
                    x + 17,
                    z - 8,
                    0.92
                );

                if (this.detailed) {
                    this.box(
                        "concrete",

                        x,
                        0.018,
                        z + depth / 2 + 4,

                        2.4,
                        0.036,
                        8,

                        0xe2e0d5
                    );
                }
            }
        }

        this.parking(41, 75, 3);

        this.parking(109, 75, 3);
    }

    buildResidential() {
        const colors = [
            0xe4e5df,
            0xd4dce4,
            0xe8d2bc,
            0xc8d3cc
        ];

        for (const x of [40, 110]) {
            for (const z of [39, 111]) {
                const height =
                    Math.floor(
                        this.range(4, 11)
                    ) * 3.8;

                const color = colors[
                    Math.floor(
                        this.random() * colors.length
                    )
                ];

                this.building(
                    x,
                    z,
                    34,
                    27,
                    height,
                    "concrete",
                    color
                );

                this.tree(
                    x - 20,
                    z + 16,
                    0.95
                );
            }
        }

        this.box(
            "grass",
            75, 0.025, 75,
            30, 0.05, 30
        );

        for (const x of [65, 85]) {
            this.tree(x, 67, 1.15);

            this.tree(x, 83, 1.08);
        }

        this.bench(69, 86);

        this.bench(81, 86);

        this.parking(37, 75, 7);

        this.parking(113, 75, 7);
    }

    buildDowntown() {
        const colors = [
            0xd6e4eb,
            0xc3ccd6,
            0xd6d2c9,
            0xb8c6d0,
            0xa8bbc8
        ];

        for (const x of [40, 110]) {
            for (const z of [40, 110]) {
                const width =
                    this.range(29, 38);

                const depth =
                    this.range(29, 38);

                const height =
                    Math.floor(
                        this.range(7, 31)
                    ) * 3.8;

                const color = colors[
                    Math.floor(
                        this.random() * colors.length
                    )
                ];

                const helipad =
                    height >= 65 &&
                    this.random() < 0.36;

                this.building(
                    x,
                    z,

                    width,
                    depth,
                    height,

                    "concrete",

                    color,

                    helipad
                );
            }
        }

        this.tree(75, 23, 1.2);

        this.tree(75, 127, 1.14);

        this.bench(68, 72);

        this.bench(82, 72);

        this.parking(39, 75, 5);

        this.parking(111, 75, 5);
    }

    buildPort() {
        this.building(
            44, 40,
            52, 39, 13,
            "metal",
            0xb1c0c8
        );

        this.building(
            109, 107,
            41, 45, 17,
            "concrete",
            0xc1c8ca
        );

        const colors = [
            0xa94c42,
            0x35698b,
            0x46805c,
            0xbb8a43,
            0x98583e
        ];

        for (let i = 0; i < 7; i++) {
            for (let j = 0; j < 2; j++) {
                const color = colors[
                    Math.floor(
                        this.random() *
                        colors.length
                    )
                ];

                const x = 20 + i * 7;

                const z = 97 + j * 16;

                this.box(
                    "metal",

                    x,
                    1.45,
                    z,

                    5.3,
                    2.9,
                    12,

                    color,

                    true
                );

                if (this.random() < 0.32) {
                    this.box(
                        "metal",

                        x,
                        4.35,
                        z,

                        5.3,
                        2.9,
                        12,

                        color,

                        true
                    );
                }
            }
        }

        this.helipad(108, 0.1, 42);

        this.parking(40, 73, 6);

        this.box(
            "metal",
            78, 12, 26,
            2.1, 24, 2.1,
            0xe9a44d,
            true
        );

        this.box(
            "metal",
            88, 24, 26,
            30, 1.8, 1.8,
            0xe9a44d
        );

        if (this.detailed) {
            this.box(
                "metal",
                78, 26, 26,
                0.5, 4, 0.5,
                0xe9a44d
            );

            this.box(
                "glass",
                80, 22, 26,
                3, 2.6, 3
            );

            this.box(
                "flat",
                101, 16, 26,
                0.09, 15, 0.09,
                0x303641
            );

            this.box(
                "metal",
                101, 8.5, 26,
                1.5, 0.45, 0.5,
                0x50565a
            );
        }
    }

    buildMountain() {
        const h1 =
            this.range(29, 49);

        const h2 =
            this.range(30, 52);

        this.box(
            "rock",
            37, h1 / 2, 75,
            52, h1, 128,
            0xa6aaa2,
            true
        );

        this.box(
            "rock",
            113, h2 / 2, 75,
            52, h2, 128,
            0x9da59b,
            true
        );

        this.box(
            "asphalt",
            75, 0.01, 75,
            24, 0.02, 150
        );

        this.box(
            "rock",
            75, 18, 75,
            24, 20, 75,
            0xa3aaa0,
            true
        );

        this.box(
            "concrete",
            75, 8.08, 75,
            24, 0.3, 75,
            0x9a9d9f,
            true
        );

        this.box(
            "rock",
            37, h1 + 5, 75,
            40, 10, 94,
            0xa2a59d,
            true
        );

        this.box(
            "rock",
            113, h2 + 6, 75,
            38, 12, 90,
            0xa3aaa0,
            true
        );

        if (!this.detailed) {
            return;
        }

        for (
            let z = 14;
            z < 140;
            z += 12
        ) {
            this.box(
                "paint",
                75, 0.035, z,
                0.2, 0.025, 5,
                0xf4e4b0
            );
        }

        for (
            let z = 42;
            z < 112;
            z += 11
        ) {
            this.box(
                "light",
                75, 7.87, z,
                3.5, 0.1, 0.65
            );
        }

        for (const x of [64, 86]) {
            this.box(
                "paint",
                x, 0.035, 75,
                0.12, 0.025, 145,
                0xf0f0e8
            );

            for (
                let z = 42;
                z < 112;
                z += 9
            ) {
                this.box(
                    "light",
                    x, 1.1, z,
                    0.18, 0.35, 0.15
                );
            }
        }
    }

    buildPier() {
        this.box(
            "wood",
            35, -0.15, 75,
            70, 0.3, 8
        );

        this.box(
            "wood",
            66, -0.15, 75,
            8, 0.3, 35
        );

        if (!this.detailed) {
            return;
        }

        for (
            let x = 4;
            x < 70;
            x += 8
        ) {
            for (const z of [71.5, 78.5]) {
                this.box(
                    "wood",
                    x, -0.35, z,
                    0.38, 1.9, 0.38
                );
            }
        }

        this.bench(65, 65);

        this.bench(65, 85);
    }

    buildBeach() {
        if (this.cx < 14) {
            this.building(
                40, 40,
                35,
                28,
                this.range(10, 19),
                "concrete",
                0xffeed6
            );

            this.building(
                108, 109,
                34,
                32,
                this.range(12, 25),
                "concrete",
                0xe5f2f5
            );

            this.parking(40, 74, 5);
        }

        for (let i = 0; i < 7; i++) {
            const x = 22 + i * 17;

            if (this.cx >= 14 || x > 63) {
                this.tree(
                    x,
                    22,
                    1.4,
                    true
                );
            }

            if (this.cx >= 14 || x < 87) {
                this.tree(
                    x,
                    128,
                    1.25,
                    true
                );
            }
        }

        if (this.cx !== 15) {
            return;
        }

        if (this.cz % 3 === 0) {
            this.box(
                "wood",
                130, 0.04, 75,
                40, 0.08, 8
            );
        }

        if (!this.detailed) {
            return;
        }

        for (let i = 0; i < 4; i++) {
            const z = 38 + i * 23;

            this.box(
                "metal",
                86, 1.3, z,
                0.11, 2.6, 0.11
            );

            this.box(
                "flat",
                86, 2.7, z,
                4.4, 0.24, 4.4,

                i % 2
                    ? 0xe75a59
                    : 0x50accf
            );

            this.box(
                "flat",
                86, 2.93, z,
                2.8, 0.24, 2.8,

                i % 2
                    ? 0xf57b70
                    : 0x77c9e3
            );

            this.box(
                "flat",
                88, 0.25, z,
                1.2, 0.3, 3.4,
                0xf4e8d7
            );
        }

        this.bench(104, 47);

        this.bench(104, 106);
    }

    build() {
        const land = this.buildGround();

        if (land) {
            if (
                this.cx === 0 &&
                this.cz === 0
            ) {
                this.buildReserve();
            } else {
                switch (this.district.id) {
                    case 0:
                        this.buildSuburb();
                        break;

                    case 1:
                        this.buildResidential();
                        break;

                    case 2:
                        this.buildDowntown();
                        break;

                    case 3:
                        this.buildPort();
                        break;

                    case 4:
                        this.buildMountain();
                        break;

                    case 5:
                        this.buildBeach();
                        break;
                }
            }
        }

        this.createInstances();

        return {
            x: this.cx,

            z: this.cz,

            detailed: this.detailed,

            district: this.district.id,

            group: this.group,

            colliders: this.colliders,

            helipads: this.helipads,

            parkingSpots: this.parkingSpots
        };
    }

    createInstances() {
        const matrix = new THREE.Matrix4();

        const color = new THREE.Color();

        for (
            const [name, batch]
            of this.batches
        ) {
            const count = batch.length / 9;

            if (!count) {
                continue;
            }

            const material =
                this.world.graphics.textures.get(
                    name
                );

            const mesh = new THREE.InstancedMesh(
                this.world.boxGeometry,

                material,

                count
            );

            mesh.name =
                `Batch_${name}_${this.cx}_${this.cz}`;

            for (let i = 0; i < count; i++) {
                const n = i * 9;

                matrix.makeScale(
                    batch[n + 3],
                    batch[n + 4],
                    batch[n + 5]
                );

                matrix.setPosition(
                    batch[n],
                    batch[n + 1],
                    batch[n + 2]
                );

                mesh.setMatrixAt(
                    i,
                    matrix
                );

                color.setRGB(
                    batch[n + 6],
                    batch[n + 7],
                    batch[n + 8]
                );

                mesh.setColorAt(
                    i,
                    color
                );
            }

            mesh.instanceMatrix.needsUpdate =
                true;

            if (mesh.instanceColor) {
                mesh.instanceColor.needsUpdate =
                    true;
            }

            const shadowEnabled =
                this.world.graphics.preset.shadowSize > 0;

            const canCast =
                name !== "water" &&
                name !== "paint" &&
                name !== "light" &&
                name !== "redLight" &&
                name !== "asphalt" &&
                name !== "grass" &&
                name !== "sand" &&
                name !== "glass";

            mesh.castShadow =
                shadowEnabled &&
                this.detailed &&
                canCast;

            mesh.receiveShadow =
                shadowEnabled &&
                this.detailed &&
                name !== "light" &&
                name !== "redLight";

            mesh.computeBoundingSphere();

            mesh.matrixAutoUpdate = false;

            mesh.updateMatrix();

            this.group.add(mesh);
        }

        this.batches.clear();
    }
}

export class World {
    constructor(graphics) {
        this.graphics = graphics;

        this.scene = graphics.scene;

        this.chunks = new Map();

        this.queue = [];

        this.centerX = Infinity;

        this.centerZ = Infinity;

        this.boxGeometry =
            new THREE.BoxGeometry(
                1,
                1,
                1
            );

        this.signGeometry =
            new THREE.PlaneGeometry(
                42,
                4.4
            );

        this.reserveSign =
            graphics.textures.createSign(
                "CENTRAL FEDERAL RESERVE"
            );
    }

    get count() {
        return this.chunks.size;
    }

    getDistrict(x, z) {
        return districtAt(x, z);
    }

    isPier(x, z) {
        if (
            x < SEA_START ||
            x > SEA_START + 70 ||
            z < 0
        ) {
            return false;
        }

        const cz = chunkCoordinate(z);

        if (cz % 3 !== 0) {
            return false;
        }

        const localX = x - SEA_START;

        const localZ =
            z - cz * CHUNK_SIZE;

        const mainPier =
            localX >= 0 &&
            localX <= 70 &&
            localZ >= 71 &&
            localZ <= 79;

        const endPier =
            localX >= 62 &&
            localX <= 70 &&
            localZ >= 57.5 &&
            localZ <= 92.5;

        return mainPier || endPier;
    }

    isWater(x, z) {
        return (
            x >= SEA_START &&
            z >= 0 &&
            !this.isPier(x, z)
        );
    }

    groundHeight(x, z) {
        return this.isWater(x, z)
            ? -0.75
            : 0;
    }

    isInsideWorld(x, z) {
        return (
            x >= -WORLD_HALF &&
            x < WORLD_HALF &&
            z >= -WORLD_HALF &&
            z < WORLD_HALF
        );
    }

    ensureChunk(cx, cz, detailed) {
        if (!validChunk(cx, cz)) {
            return null;
        }

        const key = chunkKey(cx, cz);

        const current =
            this.chunks.get(key);

        if (
            current &&
            current.detailed === detailed
        ) {
            return current;
        }

        const builder = new ChunkBuilder(
            this,
            cx,
            cz,
            detailed
        );

        const chunk = builder.build();

        if (current) {
            this.removeChunk(key);
        }

        this.chunks.set(
            key,
            chunk
        );

        this.scene.add(chunk.group);

        events.emit(
            "world:chunkLoaded",
            chunk
        );

        return chunk;
    }

    removeChunk(key) {
        const chunk =
            this.chunks.get(key);

        if (!chunk) {
            return;
        }

        events.emit(
            "world:chunkUnloaded",
            chunk
        );

        this.scene.remove(chunk.group);

        chunk.group.traverse(object => {
            if (object.isInstancedMesh) {
                object.dispose();
            }
        });

        chunk.group.clear();

        this.chunks.delete(key);
    }

    updateCenter(x, z, force = false) {
        const cx = chunkCoordinate(x);

        const cz = chunkCoordinate(z);

        if (
            !force &&
            cx === this.centerX &&
            cz === this.centerZ
        ) {
            return;
        }

        this.centerX = cx;

        this.centerZ = cz;

        const preset =
            this.graphics.preset;

        const radius = preset.radius;

        this.queue.length = 0;

        for (
            const [key, chunk]
            of this.chunks
        ) {
            const distance = Math.max(
                Math.abs(chunk.x - cx),

                Math.abs(chunk.z - cz)
            );

            if (distance > radius) {
                this.removeChunk(key);
            }
        }

        for (
            let dz = -radius;
            dz <= radius;
            dz++
        ) {
            for (
                let dx = -radius;
                dx <= radius;
                dx++
            ) {
                const xIndex = cx + dx;

                const zIndex = cz + dz;

                if (
                    !validChunk(
                        xIndex,
                        zIndex
                    )
                ) {
                    continue;
                }

                const distance = Math.max(
                    Math.abs(dx),

                    Math.abs(dz)
                );

                const detailed =
                    distance <= preset.detailRadius;

                const key = chunkKey(
                    xIndex,
                    zIndex
                );

                const existing =
                    this.chunks.get(key);

                if (
                    existing &&
                    existing.detailed === detailed
                ) {
                    continue;
                }

                this.queue.push({
                    cx: xIndex,

                    cz: zIndex,

                    detailed,

                    priority:
                        dx * dx +
                        dz * dz
                });
            }
        }

        this.queue.sort(
            (a, b) =>
                a.priority - b.priority
        );

        this.ensureChunk(
            cx,
            cz,
            true
        );
    }

    processQueue() {
        const start = performance.now();

        const budget =
            this.graphics.preset.buildBudget;

        let generated = 0;

        while (this.queue.length > 0) {
            const job = this.queue.shift();

            this.ensureChunk(
                job.cx,
                job.cz,
                job.detailed
            );

            generated++;

            if (
                generated >= 3 ||
                performance.now() - start >= budget
            ) {
                break;
            }
        }
    }

    update(position) {
        this.updateCenter(
            position.x,
            position.z
        );

        this.processQueue();
    }

    prepare(position) {
        this.updateCenter(
            position.x,
            position.z,
            true
        );

        const cx = chunkCoordinate(
            position.x
        );

        const cz = chunkCoordinate(
            position.z
        );

        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                this.ensureChunk(
                    cx + dx,
                    cz + dz,
                    true
                );
            }
        }
    }

    forColliders(
        x,
        z,
        radius,
        callback
    ) {
        const minX =
            chunkCoordinate(x - radius);

        const maxX =
            chunkCoordinate(x + radius);

        const minZ =
            chunkCoordinate(z - radius);

        const maxZ =
            chunkCoordinate(z + radius);

        for (
            let cz = minZ;
            cz <= maxZ;
            cz++
        ) {
            for (
                let cx = minX;
                cx <= maxX;
                cx++
            ) {
                if (!validChunk(cx, cz)) {
                    continue;
                }

                let chunk = this.chunks.get(
                    chunkKey(cx, cz)
                );

                if (!chunk) {
                    chunk = this.ensureChunk(
                        cx,
                        cz,
                        true
                    );
                }

                const colliders =
                    chunk.colliders;

                for (
                    let i = 0;
                    i < colliders.length;
                    i++
                ) {
                    callback(colliders[i]);
                }
            }
        }
    }

    intersectsCircle(
        box,
        x,
        z,
        radius
    ) {
        const nearestX = clamp(
            x,
            box.minX,
            box.maxX
        );

        const nearestZ = clamp(
            z,
            box.minZ,
            box.maxZ
        );

        const dx = x - nearestX;

        const dz = z - nearestZ;

        return (
            dx * dx +
            dz * dz
        ) < radius * radius;
    }

    blocked(
        x,
        feet,
        z,
        radius,
        height
    ) {
        let blocked = false;

        this.forColliders(
            x,
            z,
            radius,
            box => {
                if (blocked) {
                    return;
                }

                if (
                    feet >= box.maxY - 0.001 ||
                    feet + height <= box.minY + 0.001
                ) {
                    return;
                }

                if (
                    this.intersectsCircle(
                        box,
                        x,
                        z,
                        radius
                    )
                ) {
                    blocked = true;
                }
            }
        );

        return blocked;
    }

    moveHorizontal(
        position,
        dx,
        dz,
        radius,
        height
    ) {
        const steps = Math.max(
            1,

            Math.ceil(
                Math.max(
                    Math.abs(dx),
                    Math.abs(dz)
                ) /
                (radius * 0.65)
            )
        );

        const stepX = dx / steps;

        const stepZ = dz / steps;

        const limit = WORLD_HALF - radius;

        for (
            let i = 0;
            i < steps;
            i++
        ) {
            const x = clamp(
                position.x + stepX,

                -limit,

                limit
            );

            if (
                !this.blocked(
                    x,

                    position.y,

                    position.z,

                    radius,

                    height
                )
            ) {
                position.x = x;
            }

            const z = clamp(
                position.z + stepZ,

                -limit,

                limit
            );

            if (
                !this.blocked(
                    position.x,

                    position.y,

                    z,

                    radius,

                    height
                )
            ) {
                position.z = z;
            }
        }
    }

    resolveVertical(
        position,
        nextY,
        radius,
        height
    ) {
        const oldY = position.y;

        let result = nextY;

        if (nextY <= oldY) {
            const ground =
                this.groundHeight(
                    position.x,
                    position.z
                );

            result = Math.max(
                result,
                ground
            );
        }

        this.forColliders(
            position.x,

            position.z,

            radius,

            box => {
                if (
                    !this.intersectsCircle(
                        box,

                        position.x,

                        position.z,

                        radius
                    )
                ) {
                    return;
                }

                if (nextY <= oldY) {
                    if (
                        oldY >= box.maxY - 0.001 &&
                        nextY <= box.maxY
                    ) {
                        result = Math.max(
                            result,
                            box.maxY
                        );
                    }
                } else {
                    const oldHead =
                        oldY + height;

                    const newHead =
                        nextY + height;

                    if (
                        oldHead <= box.minY + 0.001 &&
                        newHead >= box.minY
                    ) {
                        result = Math.min(
                            result,

                            box.minY - height
                        );
                    }
                }
            }
        );

        return result;
    }

    getSurfaceHeight(
        x,
        z,
        maxHeight = 1000
    ) {
        let surface = this.groundHeight(
            x,
            z
        );

        this.forColliders(
            x,
            z,
            0.01,

            box => {
                if (
                    x >= box.minX &&
                    x <= box.maxX &&

                    z >= box.minZ &&
                    z <= box.maxZ &&

                    box.maxY <= maxHeight
                ) {
                    surface = Math.max(
                        surface,
                        box.maxY
                    );
                }
            }
        );

        return surface;
    }

    getHelipads() {
        const result = [];

        for (
            const chunk
            of this.chunks.values()
        ) {
            for (
                const pad
                of chunk.helipads
            ) {
                result.push(pad);
            }
        }

        return result;
    }

    getParkingSpots() {
        const result = [];

        for (
            const chunk
            of this.chunks.values()
        ) {
            for (
                const spot
                of chunk.parkingSpots
            ) {
                result.push(spot);
            }
        }

        return result;
    }

    getNearestHelipad(
        x,
        z,
        maxDistance = 500
    ) {
        let nearest = null;

        let bestDistance =
            maxDistance * maxDistance;

        for (
            const chunk
            of this.chunks.values()
        ) {
            for (
                const pad
                of chunk.helipads
            ) {
                const dx = pad.x - x;

                const dz = pad.z - z;

                const distance =
                    dx * dx +
                    dz * dz;

                if (distance < bestDistance) {
                    bestDistance = distance;

                    nearest = pad;
                }
            }
        }

        return nearest;
    }

    getNearestRoad(x, z) {
        const roadX =
            Math.round(x / CHUNK_SIZE) *
            CHUNK_SIZE;

        const roadZ =
            Math.round(z / CHUNK_SIZE) *
            CHUNK_SIZE;

        if (
            Math.abs(x - roadX) <
            Math.abs(z - roadZ)
        ) {
            return {
                x: roadX,

                z,

                direction: "vertical"
            };
        }

        return {
            x,

            z: roadZ,

            direction: "horizontal"
        };
    }

    getInteraction(position) {
        const dx =
            position.x - RESERVE.x;

        const dz =
            position.z - RESERVE.entranceZ;

        if (
            dx * dx + dz * dz < 30 &&
            position.y < 2
        ) {
            return "reserveEntrance";
        }

        const roofX =
            position.x - RESERVE.x;

        const roofZ =
            position.z - RESERVE.z;

        if (
            roofX * roofX +
            roofZ * roofZ < 180 &&

            position.y > 32 &&
            position.y < 38
        ) {
            return "reserveRoof";
        }

        return null;
    }

    getInfo() {
        let detailed = 0;

        let simplified = 0;

        let colliders = 0;

        let helipads = 0;

        let parking = 0;

        for (
            const chunk
            of this.chunks.values()
        ) {
            if (chunk.detailed) {
                detailed++;
            } else {
                simplified++;
            }

            colliders +=
                chunk.colliders.length;

            helipads +=
                chunk.helipads.length;

            parking +=
                chunk.parkingSpots.length;
        }

        return {
            chunks: this.chunks.size,

            detailed,

            simplified,

            colliders,

            helipads,

            parking,

            pending: this.queue.length
        };
    }

    rebuild(position) {
        this.clear();

        this.reserveSign =
            this.graphics.textures.createSign(
                "CENTRAL FEDERAL RESERVE"
            );

        this.prepare(position);
    }

    clear() {
        for (
            const key
            of this.chunks.keys()
        ) {
            this.removeChunk(key);
        }

        this.queue.length = 0;

        this.centerX = Infinity;

        this.centerZ = Infinity;
    }

    dispose() {
        this.clear();

        this.boxGeometry.dispose();

        this.signGeometry.dispose();
    }
}
