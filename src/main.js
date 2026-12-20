import {
    events,
    clamp,
    formatMoney,
    loadSettings,
    saveSettings,
    loadGame,
    saveGame,
    deleteSave,
    VERSION
} from "./events.js";

import {
    Graphics
} from "./graphics.js";

import {
    World,
    DISTRICTS,
    RESERVE
} from "./world.js";

import {
    Player,
    PlayerInput
} from "./player.js";

const $ = id => document.getElementById(id);

class GameAudio {
    constructor(settings) {
        this.settings = settings;

        this.context = null;
        this.master = null;
        this.noiseBuffer = null;

        events.on("player:step", data => {
            this.step(data);
        });

        events.on("player:jump", () => {
            this.noise(0.1, 0.045, 250);
        });

        events.on("player:land", speed => {
            this.noise(
                0.16,
                Math.min(0.2, speed * 0.011),
                165
            );
        });

        events.on("player:damage", () => {
            this.tone(105, 0.16, 0.09, "sine", 48);
        });

        events.on("ui:confirmation", () => {
            this.tone(540, 0.09, 0.05, "sine", 810);
        });
    }

    async unlock() {
        const AudioContextClass =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContextClass) {
            return;
        }

        try {
            if (!this.context) {
                this.context = new AudioContextClass({
                    latencyHint: "interactive"
                });

                this.master = this.context.createGain();

                this.master.gain.value =
                    this.settings.sound ? 0.8 : 0;

                this.master.connect(this.context.destination);

                const sampleRate = this.context.sampleRate;

                this.noiseBuffer =
                    this.context.createBuffer(
                        1,
                        sampleRate,
                        sampleRate
                    );

                const samples =
                    this.noiseBuffer.getChannelData(0);

                for (let i = 0; i < samples.length; i++) {
                    samples[i] = Math.random() * 2 - 1;
                }
            }

            if (this.context.state === "suspended") {
                await this.context.resume();
            }
        } catch (error) {
            console.warn("Аудио недоступно", error);
        }
    }

    setEnabled(enabled) {
        this.settings.sound = enabled;

        if (!this.master || !this.context) {
            return;
        }

        this.master.gain.setTargetAtTime(
            enabled ? 0.8 : 0,
            this.context.currentTime,
            0.02
        );
    }

    noise(duration, volume, frequency) {
        if (
            !this.context ||
            !this.settings.sound ||
            !this.noiseBuffer
        ) {
            return;
        }

        const now = this.context.currentTime;

        const source = this.context.createBufferSource();

        source.buffer = this.noiseBuffer;

        const filter = this.context.createBiquadFilter();

        filter.type = "lowpass";
        filter.frequency.value = frequency;

        const gain = this.context.createGain();

        gain.gain.setValueAtTime(
            Math.max(0.0001, volume),
            now
        );

        gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);

        source.start(now);
        source.stop(now + duration);

        source.onended = () => {
            source.disconnect();
            filter.disconnect();
            gain.disconnect();
        };
    }

    tone(
        frequency,
        duration,
        volume,
        waveform = "sine",
        endFrequency = frequency
    ) {
        if (!this.context || !this.settings.sound) {
            return;
        }

        const now = this.context.currentTime;

        const oscillator = this.context.createOscillator();

        const gain = this.context.createGain();

        oscillator.type = waveform;

        oscillator.frequency.setValueAtTime(
            frequency,
            now
        );

        oscillator.frequency.exponentialRampToValueAtTime(
            Math.max(1, endFrequency),
            now + duration
        );

        gain.gain.setValueAtTime(
            Math.max(0.0001, volume),
            now
        );

        gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + duration
        );

        oscillator.connect(gain);
        gain.connect(this.master);

        oscillator.start(now);
        oscillator.stop(now + duration);

        oscillator.onended = () => {
            oscillator.disconnect();
            gain.disconnect();
        };
    }

    step(data) {
        if (data.water) {
            this.noise(0.22, 0.12, 1150);
            return;
        }

        const volume = data.crouching
            ? 0.025
            : data.sprinting
                ? 0.095
                : 0.055;

        this.noise(
            0.12,
            volume,
            data.sprinting ? 530 : 370
        );

        this.tone(
            89,
            0.085,
            volume * 0.7,
            "sine",
            52
        );
    }
}

class HUD {
    constructor(settings) {
        this.settings = settings;

        this.bars = {};

        for (const id of ["hp", "armor", "stamina", "hunger"]) {
            this.bars[id] = {
                fill: $(id),
                value: $(`${id}-value`),
                last: -1
            };
        }

        this.toastTimer = 0;
        this.damageTimer = 0;

        this.directionNames = [
            "С",
            "СВ",
            "В",
            "ЮВ",
            "Ю",
            "ЮЗ",
            "З",
            "СЗ"
        ];

        this.cache = Object.create(null);
    }

    setText(id, value) {
        if (this.cache[id] === value) {
            return;
        }

        this.cache[id] = value;

        $(id).textContent = value;
    }

    setBar(id, value) {
        const bar = this.bars[id];

        const n = Math.round(clamp(value, 0, 100));

        if (bar.last === n) {
            return;
        }

        bar.last = n;

        bar.fill.style.transform =
            `scaleX(${n / 100})`;

        bar.value.textContent = String(n);
    }

    toast(message, duration = 2600) {
        const element = $("toast");

        element.textContent = message;
        element.hidden = false;

        clearTimeout(this.toastTimer);

        this.toastTimer = setTimeout(() => {
            element.hidden = true;
        }, duration);
    }

    flashDamage() {
        $("damage").style.opacity = "1";

        clearTimeout(this.damageTimer);

        this.damageTimer = setTimeout(() => {
            $("damage").style.opacity = "0";
        }, 120);
    }

    update(player, world, hour) {
        this.setBar("hp", player.health);
        this.setBar("armor", player.armor);
        this.setBar("stamina", player.stamina);
        this.setBar("hunger", player.hunger);

        this.setText("cash", formatMoney(player.cash));

        this.setText(
            "bank",
            `Банк: ${formatMoney(player.bank)}`
        );

        this.setText(
            "tokens",
            `Жетоны: ${player.tokens}`
        );

        this.setText(
            "keys",
            `Ключи: ${player.keyCount}/6`
        );

        const district = world.getDistrict(
            player.position.x,
            player.position.z
        );

        this.setText("district", district.name);

        const degrees =
            ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360;

        const direction = this.directionNames[
            Math.round(degrees / 45) % 8
        ];

        this.setText(
            "compass",
            `${direction} · ${
                String(Math.round(degrees) % 360).padStart(3, "0")
            }°`
        );

        const hours = Math.floor(hour);

        const minutes = Math.floor(
            (hour - hours) * 60
        );

        this.setText(
            "clock",
            `${String(hours).padStart(2, "0")}:${
                String(minutes).padStart(2, "0")
            }`
        );

        const interaction = world.getInteraction(
            player.position
        );

        const hint = $("hint");

        if (interaction === "reserveEntrance") {
            hint.hidden = false;

            this.setText(
                "hint",
                "USE · Служебный лифт на крышу Резерва"
            );
        } else if (interaction === "reserveRoof") {
            hint.hidden = false;

            this.setText(
                "hint",
                "USE · Спуститься к главному входу"
            );
        } else {
            hint.hidden = true;
        }

        $("stats").hidden = !this.settings.showFPS;
    }

    updateFPS(fps, world, graphics) {
        const info = graphics.getInfo();

        this.setText(
            "stats",
            `${fps} FPS · ${world.count} Ч · ${
                info.calls
            } DC`
        );
    }
}

class DistrictZero {
    constructor() {
        this.settings = loadSettings();

        this.started = false;
        this.paused = true;

        this.hour = 9;

        this.day = 1;

        this.dayDuration = 1800;

        this.lastTime = 0;
        this.lastRender = 0;

        this.fpsFrames = 0;
        this.fpsStart = 0;

        this.hudTimer = 0;
        this.saveTimer = 0;

        this.deathTimer = 0;

        $("loading-text").textContent =
            "Инициализация WebGL 2…";

        this.graphics = new Graphics(
            $("game"),
            this.settings.quality
        );

        $("loading-text").textContent =
            "Построение городского округа…";

        this.world = new World(this.graphics);

        this.input = new PlayerInput(this.settings);

        this.player = new Player(
            this.graphics.camera,
            this.world,
            this.input
        );

        this.hud = new HUD(this.settings);
        this.audio = new GameAudio(this.settings);

        this.bindEvents();
        this.bindMenu();

        this.restore();

        this.graphics.update(
            0,
            this.hour,
            this.player.position
        );

        this.hud.update(
            this.player,
            this.world,
            this.hour
        );

        this.graphics.render();

        $("loading-text").textContent =
            "Округ готов · 36 км² · 6 районов";

        $("start").hidden = false;

        $("start").addEventListener("click", () => {
            this.start();
        });

        this.frame = this.frame.bind(this);

        requestAnimationFrame(this.frame);
    }

    restore() {
        const saved = loadGame();

        if (saved?.player) {
            this.player.restore(saved.player);

            if (Number.isFinite(saved.hour)) {
                this.hour = clamp(saved.hour, 0, 23.9999);
            }

            if (Number.isFinite(saved.day)) {
                this.day = Math.max(1, Math.floor(saved.day));
            }
        } else {
            this.player.teleport(75, 0, 126);
        }
    }

    save() {
        if (this.player.dead) {
            return false;
        }

        const result = saveGame({
            player: this.player.serialize(),
            hour: this.hour,
            day: this.day,
            quality: this.settings.quality
        });

        saveSettings(this.settings);

        return result;
    }

    start() {
        if (this.started) {
            return;
        }

        this.started = true;

        this.audio.unlock();

        $("loading").hidden = true;

        this.resume();

        this.hud.toast(
            "Добро пожаловать в DISTRICT ZERO",
            3200
        );
    }

    pause() {
        if (!this.started || this.paused) {
            return;
        }

        this.paused = true;

        this.input.setEnabled(false);

        $("menu").hidden = false;

        const info = this.graphics.getInfo();

        $("system-info").textContent =
            `Версия ${VERSION} · День ${this.day} · ` +
            `Чанков: ${this.world.count} · ` +
            `Треугольников: ${info.triangles.toLocaleString()} · ` +
            `Draw calls: ${info.calls} · ` +
            `X: ${this.player.position.x.toFixed(0)} · ` +
            `Z: ${this.player.position.z.toFixed(0)}`;

        this.save();
    }

    resume() {
        if (!this.started) {
            return;
        }

        this.paused = false;

        $("menu").hidden = true;

        this.input.setEnabled(true);

        this.lastTime = performance.now();
        this.lastRender = this.lastTime;

        this.fpsStart = this.lastTime;
        this.fpsFrames = 0;
    }

    togglePause() {
        if (!this.started) {
            return;
        }

        if (this.paused) {
            this.resume();
        } else {
            this.pause();
        }
    }

    bindEvents() {
        events.on("ui:togglePause", () => {
            this.togglePause();
        });

        events.on("world:district", district => {
            if (this.started) {
                this.hud.toast(district.name, 2200);
            }
        });

        events.on("player:damage", () => {
            this.hud.flashDamage();
        });

        events.on("player:dead", () => {
            this.deathTimer = 2.8;

            this.input.reset();

            this.hud.toast(
                "Вы потеряли сознание",
                2800
            );
        });

        events.on("player:respawn", () => {
            this.hud.toast("Вы вернулись в округ");

            this.save();
        });

        events.on("player:use", () => {
            this.handleInteraction();
        });

        events.on("player:key", () => {
            this.hud.toast(
                `Получен ключ Резерва: ${
                    this.player.keyCount
                }/6`
            );

            this.save();
        });

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                if (this.started) {
                    this.pause();
                    this.save();
                }
            }
        });

        window.addEventListener("pagehide", () => {
            if (this.started) {
                this.save();
            }
        });

        $("game").addEventListener(
            "webglcontextlost",
            event => {
                event.preventDefault();

                this.pause();

                $("loading").hidden = false;

                $("start").hidden = true;

                $("loading-text").textContent =
                    "Восстановление графического контекста…";
            }
        );

        $("game").addEventListener(
            "webglcontextrestored",
            () => {
                this.save();
                location.reload();
            }
        );
    }

    bindMenu() {
        $("quality").value = this.settings.quality;

        $("sensitivity").value =
            String(this.settings.sensitivity);

        $("sound").checked = this.settings.sound;

        $("show-fps").checked = this.settings.showFPS;

        $("pause").addEventListener("click", () => {
            this.pause();
        });

        $("resume").addEventListener("click", () => {
            this.audio.unlock();
            this.resume();
        });

        $("quality").addEventListener("change", event => {
            const quality = event.target.value;

            if (quality === this.settings.quality) {
                return;
            }

            this.world.clear();

            this.graphics.setQuality(quality);

            this.settings.quality = quality;

            this.world.rebuild(this.player.position);

            this.graphics.update(
                0,
                this.hour,
                this.player.position
            );

            this.graphics.render();

            saveSettings(this.settings);

            $("system-info").textContent =
                `Применено качество: ${
                    this.graphics.preset.title
                }`;
        });

        $("sensitivity").addEventListener("input", event => {
            this.settings.sensitivity = Number(
                event.target.value
            );

            saveSettings(this.settings);
        });

        $("sound").addEventListener("change", event => {
            const enabled = event.target.checked;

            if (enabled) {
                this.audio.unlock();
            }

            this.audio.setEnabled(enabled);

            saveSettings(this.settings);

            if (enabled) {
                events.emit("ui:confirmation");
            }
        });

        $("show-fps").addEventListener("change", event => {
            this.settings.showFPS = event.target.checked;

            $("stats").hidden = !this.settings.showFPS;

            saveSettings(this.settings);
        });

        $("save").addEventListener("click", () => {
            const success = this.save();

            $("system-info").textContent = success
                ? "Игра успешно сохранена"
                : "Сохранение недоступно";

            events.emit("ui:confirmation");
        });

        $("respawn").addEventListener("click", () => {
            this.deathTimer = 0;

            this.player.respawn();

            this.resume();
        });

        $("reset").addEventListener("click", () => {
            const accepted = window.confirm(
                "Начать новую игру? Текущее сохранение будет удалено."
            );

            if (!accepted) {
                return;
            }

            this.started = false;

            deleteSave();

            location.reload();
        });

        $("fullscreen").addEventListener("click", async () => {
            try {
                if (document.fullscreenElement) {
                    await document.exitFullscreen();
                    return;
                }

                if (!document.documentElement.requestFullscreen) {
                    throw new Error("Fullscreen unavailable");
                }

                await document.documentElement.requestFullscreen();

                if (screen.orientation?.lock) {
                    try {
                        await screen.orientation.lock("landscape");
                    } catch {
                        // Браузер может запретить фиксацию ориентации.
                    }
                }

                this.graphics.resize();
            } catch {
                $("system-info").textContent =
                    "Браузер не разрешил полноэкранный режим";
            }
        });

        for (const district of DISTRICTS) {
            const button = document.createElement("button");

            button.textContent = district.name;

            button.addEventListener("click", () => {
                if (this.player.dead) {
                    this.player.respawn();
                }

                this.player.teleport(...district.spawn);

                this.resume();

                this.hud.toast(district.name);

                this.save();
            });

            $("travel").appendChild(button);
        }
    }

    handleInteraction() {
        const interaction = this.world.getInteraction(
            this.player.position
        );

        if (interaction === "reserveEntrance") {
            this.player.teleport(
                RESERVE.x,
                RESERVE.roof + 0.36,
                RESERVE.z,
                Math.PI
            );

            this.hud.toast(
                "Крыша Центрального Федерального Резерва"
            );

            events.emit("ui:confirmation");

            return;
        }

        if (interaction === "reserveRoof") {
            this.player.teleport(
                RESERVE.x,
                0,
                105,
                0
            );

            this.hud.toast("Главный вход");

            events.emit("ui:confirmation");

            return;
        }

        this.hud.toast(
            "Рядом нет доступного взаимодействия",
            1300
        );
    }

    updateTime(dt) {
        this.hour += dt * 24 / this.dayDuration;

        if (this.hour >= 24) {
            this.hour -= 24;
            this.day++;

            events.emit("world:newDay", this.day);

            this.save();
        }
    }

    simulate(dt) {
        this.updateTime(dt);

        if (this.player.dead) {
            this.deathTimer -= dt;

            if (this.deathTimer <= 0) {
                this.player.respawn();
            }

            return;
        }

        const subSteps = Math.max(
            1,
            Math.ceil(dt / (1 / 60))
        );

        const step = dt / subSteps;

        for (let i = 0; i < subSteps; i++) {
            this.player.update(step);
        }

        this.world.update(this.player.position);

        this.graphics.update(
            dt,
            this.hour,
            this.player.position
        );

        this.hudTimer += dt;

        if (this.hudTimer >= 0.08) {
            this.hudTimer = 0;

            this.hud.update(
                this.player,
                this.world,
                this.hour
            );
        }

        this.saveTimer += dt;

        if (this.saveTimer >= 15) {
            this.saveTimer = 0;

            this.save();
        }
    }

    frame(now) {
        requestAnimationFrame(this.frame);

        if (!this.started || this.paused) {
            return;
        }

        const fpsLimit = this.graphics.preset.targetFPS;

        const interval = 1000 / fpsLimit;

        const elapsed = now - this.lastRender;

        if (elapsed + 0.4 < interval) {
            return;
        }

        this.lastRender =
            now - Math.max(0, elapsed % interval);

        const dt = clamp(
            (now - this.lastTime) / 1000,
            0.001,
            0.075
        );

        this.lastTime = now;

        this.simulate(dt);

        this.graphics.render();

        this.fpsFrames++;

        const fpsElapsed = now - this.fpsStart;

        if (fpsElapsed >= 1000) {
            const fps = Math.round(
                this.fpsFrames * 1000 / fpsElapsed
            );

            this.hud.updateFPS(
                fps,
                this.world,
                this.graphics
            );

            this.fpsFrames = 0;
            this.fpsStart = now;
        }
    }
}

const game = new DistrictZero();

export default game;
