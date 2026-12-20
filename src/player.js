import * as THREE from "three";

import {
    clamp,
    damp,
    events,
    WORLD_HALF
} from "./events.js";

export const ARMOR_CLASSES = Object.freeze({
    none: {
        name: "Без брони",
        capacity: 0,
        absorption: 0,
        speedMultiplier: 1
    },

    light: {
        name: "Лёгкий бронежилет",
        capacity: 40,
        absorption: 0.42,
        speedMultiplier: 0.99
    },

    medium: {
        name: "Средний бронежилет",
        capacity: 75,
        absorption: 0.62,
        speedMultiplier: 0.96
    },

    heavy: {
        name: "Тяжёлый бронежилет",
        capacity: 100,
        absorption: 0.80,
        speedMultiplier: 0.91
    }
});

export const PLAYER_MODES = Object.freeze({
    FOOT: "foot",
    VEHICLE: "vehicle",
    HELICOPTER: "helicopter",
    MENU: "menu"
});

function validNumber(value, fallback) {
    return Number.isFinite(value)
        ? value
        : fallback;
}

function validMoney(value) {
    return Math.floor(
        clamp(
            validNumber(value, 0),
            0,
            Number.MAX_SAFE_INTEGER
        )
    );
}

export class PlayerInput {
    constructor(settings) {
        this.settings = settings;

        this.enabled = false;

        this.moveX = 0;
        this.moveY = 0;

        this.lookX = 0;
        this.lookY = 0;

        this.run = false;
        this.crouch = false;

        this.jumpQueued = false;
        this.useQueued = false;

        this.movePointer = null;
        this.lookPointer = null;

        this.startX = 0;
        this.startY = 0;

        this.lastLookX = 0;
        this.lastLookY = 0;

        this.touchRun = false;
        this.touchCrouch = false;

        this.keys = new Set();

        this.buttons = [];

        this.moveZone =
            document.getElementById("move-zone");

        this.lookZone =
            document.getElementById("look-zone");

        this.joystick =
            document.getElementById("joystick");

        this.stick =
            document.getElementById("stick");

        this.bindMovement();

        this.bindLook();

        this.bindButton("run", down => {
            this.touchRun = down;
        });

        this.bindButton("crouch", down => {
            this.touchCrouch = down;
        });

        this.bindButton("jump", down => {
            if (down) {
                this.jumpQueued = true;
            }
        });

        this.bindButton("use", down => {
            if (down) {
                this.useQueued = true;
            }
        });

        this.bindKeyboard();

        window.addEventListener(
            "blur",
            () => this.reset()
        );

        window.addEventListener(
            "orientationchange",
            () => this.reset()
        );

        document.addEventListener(
            "contextmenu",
            event => {
                if (this.enabled) {
                    event.preventDefault();
                }
            }
        );
    }

    bindMovement() {
        const zone = this.moveZone;

        zone.addEventListener(
            "pointerdown",
            event => {
                if (
                    !this.enabled ||
                    this.movePointer !== null
                ) {
                    return;
                }

                event.preventDefault();

                this.movePointer =
                    event.pointerId;

                this.startX =
                    event.clientX;

                this.startY =
                    event.clientY;

                this.joystick.hidden = false;

                this.joystick.style.left =
                    `${this.startX}px`;

                this.joystick.style.top =
                    `${this.startY}px`;

                zone.setPointerCapture(
                    event.pointerId
                );
            }
        );

        zone.addEventListener(
            "pointermove",
            event => {
                if (
                    !this.enabled ||
                    event.pointerId !== this.movePointer
                ) {
                    return;
                }

                const dx =
                    event.clientX - this.startX;

                const dy =
                    event.clientY - this.startY;

                const radius = 48;

                const length =
                    Math.hypot(dx, dy);

                const limited =
                    Math.min(
                        1,
                        radius / (length || 1)
                    );

                const x = dx * limited;
                const y = dy * limited;

                const deadZone = 0.08;

                const normalizedLength =
                    Math.min(1, length / radius);

                if (normalizedLength < deadZone) {
                    this.moveX = 0;
                    this.moveY = 0;
                } else {
                    const power =
                        (normalizedLength - deadZone) /
                        (1 - deadZone);

                    this.moveX =
                        dx / length * power;

                    this.moveY =
                        -dy / length * power;
                }

                this.stick.style.transform =
                    `translate(${x}px, ${y}px)`;
            }
        );

        const release = event => {
            if (
                event.pointerId !== this.movePointer
            ) {
                return;
            }

            this.movePointer = null;

            this.moveX = 0;
            this.moveY = 0;

            this.stick.style.transform =
                "translate(0, 0)";

            this.joystick.hidden = true;
        };

        zone.addEventListener(
            "pointerup",
            release
        );

        zone.addEventListener(
            "pointercancel",
            release
        );

        zone.addEventListener(
            "lostpointercapture",
            release
        );
    }

    bindLook() {
        const zone = this.lookZone;

        zone.addEventListener(
            "pointerdown",
            event => {
                if (
                    !this.enabled ||
                    this.lookPointer !== null
                ) {
                    return;
                }

                event.preventDefault();

                this.lookPointer =
                    event.pointerId;

                this.lastLookX =
                    event.clientX;

                this.lastLookY =
                    event.clientY;

                zone.setPointerCapture(
                    event.pointerId
                );
            }
        );

        zone.addEventListener(
            "pointermove",
            event => {
                if (
                    !this.enabled ||
                    event.pointerId !== this.lookPointer
                ) {
                    return;
                }

                this.lookX +=
                    event.clientX - this.lastLookX;

                this.lookY +=
                    event.clientY - this.lastLookY;

                this.lastLookX =
                    event.clientX;

                this.lastLookY =
                    event.clientY;
            }
        );

        const release = event => {
            if (
                event.pointerId === this.lookPointer
            ) {
                this.lookPointer = null;
            }
        };

        zone.addEventListener(
            "pointerup",
            release
        );

        zone.addEventListener(
            "pointercancel",
            release
        );

        zone.addEventListener(
            "lostpointercapture",
            release
        );
    }

    bindButton(id, callback) {
        const button =
            document.getElementById(id);

        const state = {
            element: button,
            pointer: null,
            callback
        };

        this.buttons.push(state);

        button.addEventListener(
            "pointerdown",
            event => {
                if (
                    !this.enabled ||
                    state.pointer !== null
                ) {
                    return;
                }

                event.preventDefault();

                state.pointer =
                    event.pointerId;

                button.setPointerCapture(
                    event.pointerId
                );

                button.classList.add("pressed");

                callback(true);
            }
        );

        const release = event => {
            if (
                event.pointerId !== state.pointer
            ) {
                return;
            }

            state.pointer = null;

            button.classList.remove("pressed");

            callback(false);
        };

        button.addEventListener(
            "pointerup",
            release
        );

        button.addEventListener(
            "pointercancel",
            release
        );

        button.addEventListener(
            "lostpointercapture",
            release
        );
    }

    bindKeyboard() {
        window.addEventListener(
            "keydown",
            event => {
                if (
                    event.code === "Escape" &&
                    !event.repeat
                ) {
                    events.emit(
                        "ui:togglePause"
                    );

                    return;
                }

                if (!this.enabled) {
                    return;
                }

                this.keys.add(event.code);

                if (
                    event.code === "Space" ||
                    event.code === "ControlLeft"
                ) {
                    event.preventDefault();
                }

                if (event.repeat) {
                    return;
                }

                if (event.code === "Space") {
                    this.jumpQueued = true;
                }

                if (event.code === "KeyE") {
                    this.useQueued = true;
                }
            }
        );

        window.addEventListener(
            "keyup",
            event => {
                this.keys.delete(
                    event.code
                );
            }
        );
    }

    update() {
        this.run =
            this.touchRun ||
            this.keys.has("ShiftLeft") ||
            this.keys.has("ShiftRight");

        this.crouch =
            this.touchCrouch ||
            this.keys.has("ControlLeft") ||
            this.keys.has("KeyC");
    }

    get horizontal() {
        return clamp(
            this.moveX +
            Number(this.keys.has("KeyD")) -
            Number(this.keys.has("KeyA")),

            -1,
            1
        );
    }

    get vertical() {
        return clamp(
            this.moveY +
            Number(this.keys.has("KeyW")) -
            Number(this.keys.has("KeyS")),

            -1,
            1
        );
    }

    reset() {
        this.movePointer = null;

        this.lookPointer = null;

        this.moveX = 0;
        this.moveY = 0;

        this.lookX = 0;
        this.lookY = 0;

        this.run = false;
        this.crouch = false;

        this.touchRun = false;
        this.touchCrouch = false;

        this.jumpQueued = false;
        this.useQueued = false;

        this.keys.clear();

        this.joystick.hidden = true;

        this.stick.style.transform =
            "translate(0, 0)";

        for (const button of this.buttons) {
            button.pointer = null;

            button.element.classList.remove(
                "pressed"
            );

            button.callback(false);
        }
    }

    setEnabled(enabled) {
        this.enabled = enabled;

        if (!enabled) {
            this.reset();
        }
    }
}

export class Player {
    constructor(camera, world, input) {
        this.camera = camera;

        this.world = world;

        this.input = input;

        this.mode = PLAYER_MODES.FOOT;

        this.position =
            new THREE.Vector3(
                75,
                0,
                126
            );

        this.velocity =
            new THREE.Vector3();

        this.yaw = 0;
        this.pitch = 0;

        this.radius = 0.34;

        this.standingHeight = 1.82;

        this.crouchingHeight = 1.18;

        this.height = this.standingHeight;

        this.eyeHeight = 1.68;

        this.grounded = true;

        this.crouching = false;

        this.sprinting = false;

        this.exhausted = false;

        this.inWater = false;

        this.walkSpeed = 4.15;

        this.runSpeed = 7.8;

        this.crouchSpeed = 2.05;

        this.waterSpeed = 2.6;

        this.jumpSpeed = 6.65;

        this.gravity = 19.6;

        this.jumpBuffer = 0;

        this.coyoteTime = 0;

        this.stepProgress = 0;

        this.bobTime = 0;

        this.bobAmount = 0;

        this.landingOffset = 0;

        this.health = 100;

        this.maxHealth = 100;

        this.stamina = 100;

        this.hunger = 100;

        this.armorClass = "none";

        this.armor = 0;

        this.cash = 0;

        this.bank = 0;

        this.tokens = 0;

        this.reputation = [
            0,
            0,
            0,
            0,
            0,
            0
        ];

        this.reserveKeys = [
            false,
            false,
            false,
            false,
            false,
            false
        ];

        this.inventory = {
            slots: 8,
            items: []
        };

        this.phone = null;

        this.properties = [];

        this.businesses = [];

        this.garage = [];

        this.companions = [];

        this.currentVehicle = null;

        this.dead = false;

        this.hungerDamageTimer = 0;

        this.currentDistrict = -1;

        this.distanceWalked = 0;

        this.totalJumps = 0;

        this.deathCount = 0;

        this.syncCamera(0);
    }

    setMode(mode) {
        if (
            !Object.values(
                PLAYER_MODES
            ).includes(mode)
        ) {
            return false;
        }

        const previous = this.mode;

        this.mode = mode;

        this.velocity.set(0, 0, 0);

        this.input.reset();

        events.emit("player:mode", {
            previous,
            current: mode
        });

        return true;
    }

    equipArmor(type) {
        if (
            !Object.hasOwn(
                ARMOR_CLASSES,
                type
            )
        ) {
            return false;
        }

        const armor =
            ARMOR_CLASSES[type];

        this.armorClass = type;

        this.armor = armor.capacity;

        events.emit("player:armor", {
            type,

            amount: this.armor
        });

        return true;
    }

    repairArmor(amount) {
        if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            this.armorClass === "none"
        ) {
            return false;
        }

        const maximum =
            ARMOR_CLASSES[
                this.armorClass
            ].capacity;

        this.armor = clamp(
            this.armor + amount,

            0,

            maximum
        );

        return true;
    }

    damage(amount, type = "physical") {
        if (
            this.dead ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            return;
        }

        let remaining = amount;

        if (
            type !== "fall" &&
            type !== "hunger" &&
            this.armor > 0
        ) {
            const protection =
                ARMOR_CLASSES[
                    this.armorClass
                ];

            const absorbed = Math.min(
                this.armor,

                remaining *
                protection.absorption
            );

            this.armor -= absorbed;

            remaining -= absorbed;

            if (this.armor <= 0) {
                this.armor = 0;

                this.armorClass = "none";

                events.emit(
                    "player:armorBroken"
                );
            }
        }

        this.health = Math.max(
            0,

            this.health - remaining
        );

        events.emit("player:damage", {
            amount: remaining,

            type,

            health: this.health,

            armor: this.armor
        });

        if (this.health <= 0) {
            this.dead = true;

            this.deathCount++;

            this.velocity.set(0, 0, 0);

            events.emit("player:dead", {
                type,

                deaths: this.deathCount
            });
        }
    }

    heal(amount) {
        if (
            this.dead ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            return false;
        }

        this.health = clamp(
            this.health + amount,

            0,

            this.maxHealth
        );

        events.emit(
            "player:heal",

            this.health
        );

        return true;
    }

    eat(amount) {
        if (
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            return false;
        }

        this.hunger = clamp(
            this.hunger + amount,

            0,

            100
        );

        events.emit(
            "player:eat",

            this.hunger
        );

        return true;
    }

    addCash(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            !Number.isSafeInteger(
                this.cash + amount
            )
        ) {
            return false;
        }

        this.cash += amount;

        events.emit(
            "economy:cash",

            this.cash
        );

        return true;
    }

    spendCash(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount < 0 ||
            this.cash < amount
        ) {
            return false;
        }

        this.cash -= amount;

        events.emit(
            "economy:cash",

            this.cash
        );

        return true;
    }

    deposit(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            this.cash < amount ||
            !Number.isSafeInteger(
                this.bank + amount
            )
        ) {
            return false;
        }

        this.cash -= amount;

        this.bank += amount;

        events.emit(
            "economy:cash",

            this.cash
        );

        events.emit(
            "economy:bank",

            this.bank
        );

        return true;
    }

    withdraw(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            this.bank < amount ||
            !Number.isSafeInteger(
                this.cash + amount
            )
        ) {
            return false;
        }

        this.bank -= amount;

        this.cash += amount;

        events.emit(
            "economy:cash",

            this.cash
        );

        events.emit(
            "economy:bank",

            this.bank
        );

        return true;
    }

    addTokens(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            !Number.isSafeInteger(
                this.tokens + amount
            )
        ) {
            return false;
        }

        this.tokens += amount;

        events.emit(
            "economy:tokens",

            this.tokens
        );

        return true;
    }

    spendTokens(amount) {
        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            this.tokens < amount
        ) {
            return false;
        }

        this.tokens -= amount;

        events.emit(
            "economy:tokens",

            this.tokens
        );

        return true;
    }

    addReputation(districtId, amount) {
        if (
            !Number.isInteger(districtId) ||
            districtId < 0 ||
            districtId >= 6 ||
            !Number.isFinite(amount)
        ) {
            return false;
        }

        this.reputation[districtId] =
            clamp(
                this.reputation[districtId] +
                amount,

                0,

                1000
            );

        events.emit(
            "player:reputation",

            {
                districtId,

                value:
                    this.reputation[districtId]
            }
        );

        return true;
    }

    collectKey(districtId) {
        if (
            !Number.isInteger(districtId) ||
            districtId < 0 ||
            districtId >= 6 ||
            this.reserveKeys[districtId]
        ) {
            return false;
        }

        this.reserveKeys[districtId] =
            true;

        events.emit(
            "player:key",

            districtId
        );

        if (this.keyCount === 6) {
            events.emit(
                "campaign:reserveUnlocked"
            );
        }

        return true;
    }

    get keyCount() {
        let count = 0;

        for (
            const acquired
            of this.reserveKeys
        ) {
            count += Number(acquired);
        }

        return count;
    }

    get totalReputation() {
        let total = 0;

        for (
            const reputation
            of this.reputation
        ) {
            total += reputation;
        }

        return total;
    }

    get freeInventorySlots() {
        return Math.max(
            0,

            this.inventory.slots -
            this.inventory.items.length
        );
    }

    addItem(item) {
        if (
            !item ||
            typeof item !== "object" ||
            typeof item.id !== "string" ||
            this.freeInventorySlots <= 0
        ) {
            return false;
        }

        this.inventory.items.push({
            ...item
        });

        events.emit(
            "inventory:added",

            item
        );

        return true;
    }

    hasItem(id) {
        return this.inventory.items.some(
            item => item.id === id
        );
    }

    removeItem(id) {
        const index =
            this.inventory.items.findIndex(
                item => item.id === id
            );

        if (index < 0) {
            return null;
        }

        const item =
            this.inventory.items.splice(
                index,
                1
            )[0];

        events.emit(
            "inventory:removed",

            item
        );

        return item;
    }

    upgradeBackpack(slots) {
        if (
            !Number.isInteger(slots) ||
            slots <= this.inventory.slots ||
            slots > 80
        ) {
            return false;
        }

        this.inventory.slots = slots;

        events.emit(
            "inventory:upgrade",

            slots
        );

        return true;
    }

    teleport(x, y, z, yaw = 0) {
        this.position.set(
            clamp(
                validNumber(x, 75),

                -WORLD_HALF + 1,

                WORLD_HALF - 1
            ),

            clamp(
                validNumber(y, 0),

                -1,

                1000
            ),

            clamp(
                validNumber(z, 126),

                -WORLD_HALF + 1,

                WORLD_HALF - 1
            )
        );

        this.velocity.set(0, 0, 0);

        this.yaw = validNumber(
            yaw,
            0
        );

        this.pitch = 0;

        this.grounded = false;

        this.sprinting = false;

        this.jumpBuffer = 0;

        this.coyoteTime = 0;

        this.bobAmount = 0;

        this.landingOffset = 0;

        this.stepProgress = 0;

        this.world.prepare(
            this.position
        );

        const floor =
            this.world.groundHeight(
                this.position.x,

                this.position.z
            );

        this.position.y = Math.max(
            this.position.y,

            floor
        );

        if (
            this.world.blocked(
                this.position.x,

                this.position.y,

                this.position.z,

                this.radius,

                this.height
            )
        ) {
            this.position.set(
                75,
                0,
                126
            );

            this.world.prepare(
                this.position
            );
        }

        this.inWater =
            this.world.isWater(
                this.position.x,

                this.position.z
            ) &&
            this.position.y < -0.2;

        this.syncCamera(0);

        events.emit(
            "player:teleport",

            this.position
        );
    }

    respawn() {
        this.dead = false;

        this.health = this.maxHealth;

        this.stamina = 100;

        this.hunger = Math.max(
            60,

            this.hunger
        );

        this.crouching = false;

        this.height =
            this.standingHeight;

        this.eyeHeight = 1.68;

        this.exhausted = false;

        this.sprinting = false;

        this.hungerDamageTimer = 0;

        this.mode = PLAYER_MODES.FOOT;

        this.currentVehicle = null;

        this.input.reset();

        this.teleport(
            75,
            0,
            126,
            0
        );

        events.emit(
            "player:respawn"
        );
    }

    updateLook() {
        const sensitivity =
            0.0038 *
            this.input.settings.sensitivity;

        this.yaw -=
            this.input.lookX *
            sensitivity;

        this.pitch -=
            this.input.lookY *
            sensitivity;

        this.pitch = clamp(
            this.pitch,

            -1.45,

            1.45
        );

        this.yaw %= Math.PI * 2;

        this.input.lookX = 0;

        this.input.lookY = 0;
    }

    updateSurvival(dt) {
        const hungerRate =
            this.sprinting
                ? 0.032
                : 0.018;

        this.hunger = Math.max(
            0,

            this.hunger -
            dt * hungerRate
        );

        if (this.hunger <= 0) {
            this.hungerDamageTimer += dt;

            if (
                this.hungerDamageTimer >= 3
            ) {
                this.hungerDamageTimer -= 3;

                this.damage(
                    2,
                    "hunger"
                );
            }
        } else {
            this.hungerDamageTimer = 0;
        }
    }

    updateCrouch(dt) {
        if (this.input.crouch) {
            this.crouching = true;
        } else if (
            this.crouching &&
            !this.world.blocked(
                this.position.x,

                this.position.y,

                this.position.z,

                this.radius,

                this.standingHeight
            )
        ) {
            this.crouching = false;
        }

        this.height = this.crouching
            ? this.crouchingHeight
            : this.standingHeight;

        this.eyeHeight = damp(
            this.eyeHeight,

            this.crouching
                ? 1.04
                : 1.68,

            13,

            dt
        );
    }

    updateMovement(dt) {
        let horizontal =
            this.input.horizontal;

        let vertical =
            this.input.vertical;

        const length = Math.hypot(
            horizontal,

            vertical
        );

        if (length > 1) {
            horizontal /= length;

            vertical /= length;
        }

        const moving = length > 0.08;

        this.inWater =
            this.world.isWater(
                this.position.x,

                this.position.z
            ) &&
            this.position.y < -0.2;

        if (this.stamina < 1) {
            this.exhausted = true;
        }

        if (this.stamina >= 24) {
            this.exhausted = false;
        }

        this.sprinting =
            moving &&
            this.input.run &&
            !this.crouching &&
            !this.exhausted &&
            !this.inWater;

        if (
            this.sprinting &&
            this.grounded
        ) {
            this.stamina = Math.max(
                0,

                this.stamina -
                dt * 16
            );
        } else {
            const regeneration =
                this.hunger > 15
                    ? 12
                    : 6;

            this.stamina = Math.min(
                100,

                this.stamina +
                dt * regeneration
            );
        }

        let speed = this.walkSpeed;

        if (this.sprinting) {
            speed = this.runSpeed;
        }

        if (this.crouching) {
            speed = this.crouchSpeed;
        }

        if (this.inWater) {
            speed = this.waterSpeed;
        }

        speed *= ARMOR_CLASSES[
            this.armorClass
        ].speedMultiplier;

        if (this.health < 20) {
            speed *= 0.78;
        }

        const sin = Math.sin(this.yaw);

        const cos = Math.cos(this.yaw);

        const targetX =
            (
                horizontal * cos -
                vertical * sin
            ) * speed;

        const targetZ =
            (
                -horizontal * sin -
                vertical * cos
            ) * speed;

        const acceleration =
            this.grounded
                ? 15
                : 4.5;

        this.velocity.x = damp(
            this.velocity.x,

            targetX,

            acceleration,

            dt
        );

        this.velocity.z = damp(
            this.velocity.z,

            targetZ,

            acceleration,

            dt
        );

        const oldX = this.position.x;

        const oldZ = this.position.z;

        this.world.moveHorizontal(
            this.position,

            this.velocity.x * dt,

            this.velocity.z * dt,

            this.radius,

            this.height
        );

        const actualDistance =
            Math.hypot(
                this.position.x - oldX,

                this.position.z - oldZ
            );

        const actualSpeed =
            actualDistance /
            Math.max(dt, 0.00001);

        if (this.grounded) {
            this.coyoteTime = 0.1;
        } else {
            this.coyoteTime = Math.max(
                0,

                this.coyoteTime - dt
            );
        }

        if (this.input.jumpQueued) {
            this.jumpBuffer = 0.14;

            this.input.jumpQueued = false;
        } else {
            this.jumpBuffer = Math.max(
                0,

                this.jumpBuffer - dt
            );
        }

        if (
            this.jumpBuffer > 0 &&
            this.coyoteTime > 0 &&
            this.stamina >= 11 &&
            !this.crouching
        ) {
            this.velocity.y =
                this.inWater
                    ? 4.5
                    : this.jumpSpeed;

            this.grounded = false;

            this.stamina -= 11;

            this.jumpBuffer = 0;

            this.coyoteTime = 0;

            this.totalJumps++;

            events.emit("player:jump");
        }

        this.velocity.y = Math.max(
            -55,

            this.velocity.y -
            this.gravity * dt
        );

        const targetY =
            this.position.y +
            this.velocity.y * dt;

        const resolvedY =
            this.world.resolveVertical(
                this.position,

                targetY,

                this.radius,

                this.height
            );

        const impactSpeed =
            -this.velocity.y;

        if (resolvedY > targetY + 0.00001) {
            if (!this.grounded) {
                const waterLanding =
                    this.world.isWater(
                        this.position.x,

                        this.position.z
                    ) &&
                    resolvedY < 0;

                if (impactSpeed > 13) {
                    const fallDamage =
                        (impactSpeed - 13) *
                        4.8;

                    this.damage(
                        waterLanding
                            ? fallDamage * 0.22
                            : fallDamage,

                        "fall"
                    );
                }

                if (impactSpeed > 4.5) {
                    this.landingOffset =
                        -Math.min(
                            0.14,

                            impactSpeed * 0.007
                        );

                    events.emit(
                        "player:land",

                        impactSpeed
                    );
                }
            }

            this.grounded = true;

            this.velocity.y = 0;
        } else if (
            resolvedY < targetY - 0.00001
        ) {
            this.velocity.y = 0;

            this.grounded = false;
        } else {
            this.grounded = false;
        }

        this.position.y = resolvedY;

        const walking =
            this.grounded &&
            moving &&
            actualSpeed > 0.4;

        this.bobAmount = damp(
            this.bobAmount,

            walking ? 1 : 0,

            9,

            dt
        );

        if (walking) {
            this.distanceWalked +=
                actualDistance;

            this.bobTime +=
                actualDistance * 2.5;

            this.stepProgress +=
                actualDistance;

            const stepLength =
                this.crouching
                    ? 1.95
                    : 2.25;

            if (
                this.stepProgress > stepLength
            ) {
                this.stepProgress -=
                    stepLength;

                events.emit(
                    "player:step",

                    {
                        sprinting:
                            this.sprinting,

                        crouching:
                            this.crouching,

                        water:
                            this.inWater
                    }
                );
            }
        }
    }

    syncCamera(dt) {
        const amplitude =
            this.sprinting
                ? 0.034
                : 0.018;

        const bob =
            Math.sin(this.bobTime) *
            amplitude *
            this.bobAmount;

        this.landingOffset = damp(
            this.landingOffset,

            0,

            13,

            dt
        );

        this.camera.position.set(
            this.position.x,

            this.position.y +
            this.eyeHeight +
            bob +
            this.landingOffset,

            this.position.z
        );

        this.camera.rotation.set(
            this.pitch,

            this.yaw,

            0,

            "YXZ"
        );

        const targetFOV =
            this.sprinting
                ? 79
                : this.crouching
                    ? 71
                    : 74;

        const fov = damp(
            this.camera.fov,

            targetFOV,

            6,

            dt
        );

        if (
            Math.abs(
                fov - this.camera.fov
            ) > 0.001
        ) {
            this.camera.fov = fov;

            this.camera.updateProjectionMatrix();
        }
    }

    getForwardDirection(
        target = new THREE.Vector3()
    ) {
        const cosPitch =
            Math.cos(this.pitch);

        return target.set(
            -Math.sin(this.yaw) *
            cosPitch,

            Math.sin(this.pitch),

            -Math.cos(this.yaw) *
            cosPitch
        ).normalize();
    }

    getForwardPosition(
        distance,
        target = new THREE.Vector3()
    ) {
        target.set(
            this.position.x -
            Math.sin(this.yaw) * distance,

            this.position.y,

            this.position.z -
            Math.cos(this.yaw) * distance
        );

        return target;
    }

    updateDistrict() {
        const district =
            this.world.getDistrict(
                this.position.x,

                this.position.z
            );

        if (
            this.currentDistrict !== district.id
        ) {
            this.currentDistrict =
                district.id;

            events.emit(
                "world:district",

                district
            );
        }
    }

    update(dt) {
        if (this.dead) {
            return;
        }

        if (
            this.mode !== PLAYER_MODES.FOOT
        ) {
            return;
        }

        this.input.update();

        this.updateLook();

        this.updateCrouch(dt);

        this.updateMovement(dt);

        if (this.dead) {
            return;
        }

        this.updateSurvival(dt);

        if (this.dead) {
            return;
        }

        if (this.input.useQueued) {
            this.input.useQueued = false;

            events.emit(
                "player:use",

                this
            );
        }

        this.updateDistrict();

        if (
            this.mode === PLAYER_MODES.FOOT
        ) {
            this.syncCamera(dt);
        }
    }

    serialize() {
        return {
            position:
                this.position.toArray(),

            yaw:
                this.yaw,

            pitch:
                this.pitch,

            health:
                this.health,

            stamina:
                this.stamina,

            hunger:
                this.hunger,

            armor:
                this.armor,

            armorClass:
                this.armorClass,

            cash:
                this.cash,

            bank:
                this.bank,

            tokens:
                this.tokens,

            reputation:
                [...this.reputation],

            reserveKeys:
                [...this.reserveKeys],

            inventory: {
                slots:
                    this.inventory.slots,

                items:
                    this.inventory.items.map(
                        item => ({ ...item })
                    )
            },

            phone:
                this.phone,

            properties:
                this.properties,

            businesses:
                this.businesses,

            garage:
                this.garage,

            distanceWalked:
                this.distanceWalked,

            totalJumps:
                this.totalJumps,

            deathCount:
                this.deathCount
        };
    }

    restore(data) {
        if (
            !data ||
            typeof data !== "object"
        ) {
            this.teleport(
                75,
                0,
                126
            );

            return;
        }

        this.dead = false;

        this.mode = PLAYER_MODES.FOOT;

        this.currentVehicle = null;

        this.health = clamp(
            validNumber(
                data.health,
                100
            ),

            1,

            this.maxHealth
        );

        this.stamina = clamp(
            validNumber(
                data.stamina,
                100
            ),

            0,

            100
        );

        this.hunger = clamp(
            validNumber(
                data.hunger,
                100
            ),

            0,

            100
        );

        this.armorClass =
            Object.hasOwn(
                ARMOR_CLASSES,

                data.armorClass
            )
                ? data.armorClass
                : "none";

        this.armor = clamp(
            validNumber(
                data.armor,
                0
            ),

            0,

            ARMOR_CLASSES[
                this.armorClass
            ].capacity
        );

        if (this.armor <= 0) {
            this.armorClass = "none";
        }

        this.cash = validMoney(
            data.cash
        );

        this.bank = validMoney(
            data.bank
        );

        this.tokens = validMoney(
            data.tokens
        );

        if (
            Array.isArray(data.reputation)
        ) {
            for (let i = 0; i < 6; i++) {
                this.reputation[i] =
                    clamp(
                        validNumber(
                            data.reputation[i],

                            0
                        ),

                        0,

                        1000
                    );
            }
        }

        if (
            Array.isArray(data.reserveKeys)
        ) {
            for (let i = 0; i < 6; i++) {
                this.reserveKeys[i] =
                    data.reserveKeys[i] === true;
            }
        }

        if (
            data.inventory &&
            Array.isArray(
                data.inventory.items
            )
        ) {
            const slots = Math.floor(
                clamp(
                    validNumber(
                        data.inventory.slots,

                        8
                    ),

                    8,

                    80
                )
            );

            this.inventory = {
                slots,

                items:
                    data.inventory.items
                        .filter(item =>
                            item &&
                            typeof item === "object" &&
                            typeof item.id === "string"
                        )
                        .slice(0, slots)
            };
        }

        this.phone =
            data.phone ?? null;

        this.properties =
            Array.isArray(data.properties)
                ? data.properties
                : [];

        this.businesses =
            Array.isArray(data.businesses)
                ? data.businesses
                : [];

        this.garage =
            Array.isArray(data.garage)
                ? data.garage
                : [];

        this.distanceWalked = Math.max(
            0,

            validNumber(
                data.distanceWalked,

                0
            )
        );

        this.totalJumps = Math.floor(
            Math.max(
                0,

                validNumber(
                    data.totalJumps,

                    0
                )
            )
        );

        this.deathCount = Math.floor(
            Math.max(
                0,

                validNumber(
                    data.deathCount,

                    0
                )
            )
        );

        const position =
            Array.isArray(data.position)
                ? data.position
                : [75, 0, 126];

        this.teleport(
            validNumber(
                position[0],
                75
            ),

            validNumber(
                position[1],
                0
            ),

            validNumber(
                position[2],
                126
            ),

            validNumber(
                data.yaw,
                0
            )
        );

        this.pitch = clamp(
            validNumber(
                data.pitch,

                0
            ),

            -1.45,

            1.45
        );

        this.syncCamera(0);
    }
}
