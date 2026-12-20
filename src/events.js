export const VERSION = "0.1.0";

export const WORLD_SEED = 782419;

export const CHUNK_SIZE = 150;

export const WORLD_CHUNKS = 40;

export const WORLD_HALF = 3000;

export const SAVE_KEY = "district-zero-save-v1";

export const SETTINGS_KEY = "district-zero-settings-v1";

export const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

export const lerp = (a, b, t) =>
    a + (b - a) * t;

export function damp(a, b, speed, dt) {
    return lerp(a, b, 1 - Math.exp(-speed * dt));
}

export function hash2D(x, z, seed = WORLD_SEED) {
    let h = seed | 0;

    h ^= Math.imul(x, 374761393);
    h ^= Math.imul(z, 668265263);

    h = Math.imul(h ^ (h >>> 13), 1274126177);

    return (h ^ (h >>> 16)) >>> 0;
}

export function createRandom(seed) {
    let state = seed >>> 0;

    return function random() {
        state = (state + 0x6D2B79F5) | 0;

        let t = state;

        t = Math.imul(t ^ (t >>> 15), t | 1);

        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function randomRange(random, min, max) {
    return min + random() * (max - min);
}

export function chunkCoordinate(position) {
    return Math.floor(position / CHUNK_SIZE);
}

export function chunkKey(x, z) {
    return `${x}:${z}`;
}

export function validChunk(x, z) {
    const half = WORLD_CHUNKS / 2;

    return x >= -half && x < half &&
           z >= -half && z < half;
}

export function formatMoney(value) {
    return "$" + Math.floor(value).toLocaleString("en-US");
}

class EventBus {
    constructor() {
        this.listeners = new Map();
    }

    on(name, handler) {
        let handlers = this.listeners.get(name);

        if (!handlers) {
            handlers = new Set();
            this.listeners.set(name, handlers);
        }

        handlers.add(handler);

        return () => this.off(name, handler);
    }

    once(name, handler) {
        const unsubscribe = this.on(name, payload => {
            unsubscribe();
            handler(payload);
        });

        return unsubscribe;
    }

    off(name, handler) {
        const handlers = this.listeners.get(name);

        if (!handlers) {
            return;
        }

        handlers.delete(handler);

        if (handlers.size === 0) {
            this.listeners.delete(name);
        }
    }

    emit(name, payload) {
        const handlers = this.listeners.get(name);

        if (!handlers) {
            return;
        }

        for (const handler of handlers) {
            try {
                handler(payload);
            } catch (error) {
                console.error(`Event error: ${name}`, error);
            }
        }
    }

    clear(name) {
        if (name === undefined) {
            this.listeners.clear();
        } else {
            this.listeners.delete(name);
        }
    }
}

export const events = new EventBus();

export const DEFAULT_SETTINGS = Object.freeze({
    quality: "medium",
    sensitivity: 1,
    sound: true,
    showFPS: true
});

export function readJSON(key, fallback = null) {
    try {
        const raw = localStorage.getItem(key);

        if (!raw) {
            return fallback;
        }

        return JSON.parse(raw);
    } catch (error) {
        console.warn("Не удалось прочитать сохранение", error);
        return fallback;
    }
}

export function writeJSON(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));

        return true;
    } catch (error) {
        console.warn("Не удалось записать сохранение", error);

        return false;
    }
}

export function loadSettings() {
    const saved = readJSON(SETTINGS_KEY, {});

    const settings = {
        ...DEFAULT_SETTINGS,
        ...saved
    };

    if (!["low", "medium", "high", "ultra"].includes(
        settings.quality
    )) {
        settings.quality = "medium";
    }

    const sensitivity = Number(settings.sensitivity);

    settings.sensitivity = Number.isFinite(sensitivity)
        ? clamp(sensitivity, 0.4, 2.5)
        : 1;

    settings.sound = Boolean(settings.sound);
    settings.showFPS = Boolean(settings.showFPS);

    return settings;
}

export function saveSettings(settings) {
    return writeJSON(SETTINGS_KEY, settings);
}

export function loadGame() {
    const data = readJSON(SAVE_KEY);

    if (!data || data.schema !== 1) {
        return null;
    }

    return data;
}

export function saveGame(data) {
    return writeJSON(SAVE_KEY, {
        ...data,
        schema: 1,
        version: VERSION,
        timestamp: Date.now()
    });
}

export function deleteSave() {
    try {
        localStorage.removeItem(SAVE_KEY);

        return true;
    } catch {
        return false;
    }
}

export class ObjectPool {
    constructor(factory, reset, capacity) {
        this.items = [];
        this.free = [];

        this.reset = reset;
        this.capacity = capacity;

        for (let i = 0; i < capacity; i++) {
            const item = factory(i);

            item.poolActive = false;

            this.items.push(item);
            this.free.push(item);
        }
    }

    acquire() {
        const item = this.free.pop();

        if (!item) {
            return null;
        }

        item.poolActive = true;

        return item;
    }

    release(item) {
        if (!item || !item.poolActive) {
            return;
        }

        this.reset(item);

        item.poolActive = false;

        this.free.push(item);
    }

    releaseAll() {
        for (let i = 0; i < this.items.length; i++) {
            const item = this.items[i];

            if (item.poolActive) {
                this.release(item);
            }
        }
    }

    forEachActive(callback) {
        for (let i = 0; i < this.items.length; i++) {
            const item = this.items[i];

            if (item.poolActive) {
                callback(item, i);
            }
        }
    }

    get activeCount() {
        return this.items.length - this.free.length;
    }

    get availableCount() {
        return this.free.length;
    }
}
