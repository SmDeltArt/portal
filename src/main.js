import { bindApiSettingsPopupClose } from "./portal-settings-popup.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  CSS3DRenderer,
  CSS3DObject,
} from "three/addons/renderers/CSS3DRenderer.js";
import { gsap } from "gsap";
import { initThemeTransform } from "./theme/transform.js";
import { initDebugPanel } from "./debug-panel.js";
import {
  initWheelThumbs,
  updateWheelThumbs,
  releaseWheelThumbsOnClick,
} from "./wheel-thumbs.js";

const CURSOR_LIGHT_COLOR = 0xff3366;
const CURSOR_BEACON_INTENSITY = 0.05;
const CURSOR_BEACON_DISTANCE = 0.4;
const CURSOR_POSITION_MULTIPLIERS = { x: 2.0, y: 1.2, z: 1.5 };
const CURSOR_LERP_SPEED = 0.08;
const CURSOR_FOLLOWING_LIGHT_INDEX = 0;
const CURSOR_FOLLOWING_LERP_SPEED = 0.12;
// 🎛️ Exposed for debug panel
window.ACTION_DELAY = 0.5;
window.FOCUS_HOLD_DURATION = 2.0;
window.GLOW_DURATION = 0.3;
window.CAMERA_RETURN_DURATION = 1.5;
window.FOCUS_DISTANCE = 2.0;
const WIDGET_MODAL_SIZE = { width: 430, height: 600 };
const FULL_APP_MODAL_PERCENTAGE = 80;
const WIDGET_WHEEL_NAMES = ["Wheel_3-7", "Wheel_3-8", "Wheel_3-9"];
const WIDGET_PANEL_SIZE = { width: 410, height: 630 };
const MIN_WIDGET_SIZE = { width: 300, height: 200 };
const WIDGET_POSITION_OFFSET = { x: 0, y: 0 };
const TITLE_EFFECT_DURATION = 6.0;
const TITLE_EFFECT_INTENSITY = 0.8;
// 🎛️ Exposed for debug panel - Initial zoom (higher = further back)
/* @tweakable Initial camera distance on page load */
window.INITIAL_CAMERA_DISTANCE = 3.5;
window.ZOOM_TRANSITION_DURATION = 3.0;
/* @tweakable Scene interaction lock (blocks orbit/pan/zoom when true) */
window.sceneInteractionLocked = false;
const CURSOR_GLOW_SPEED = 0.15;
const AUTO_UNFOCUS_ON_WIDGET = true;
window.WIDGET_AUTO_UNFOCUS_DELAY = 0.3;
const FORCE_UNFOCUS_ON_WIDGET_OPEN = true;
const MOUSE_BUTTON_SENSITIVITY = 0.02;
const BACKGROUND_ANIMATION_DURATION = 30.0;
const BACKGROUND_PARTICLE_OPACITY = 0.6;
const TITLE_CIRCLE_SIZE = 400;
const TITLE_CIRCLE_DURATION = 8.0;
const TITLE_CIRCLE_MAX_SCALE = 1.5;
const TITLE_CIRCLE_PARTICLE_COUNT = 8;
// === SmΔrt Galaxy Configuration ===
const GALAXY_STAR_COUNT = 1200;
const GALAXY_STAR_SIZE = { min: 0.015, max: 0.06 };
const GALAXY_TWINKLE_SPEED = 1.5;
const GALAXY_SPIRAL_ARMS = 3; // Match delta triangle - 3 arms
const GALAXY_RADIUS = 15.0;
// SmΔrt Brand Colors for Galaxy (cyan, green, yellow)
const SMART_GALAXY_COLORS = {
  cyan: new THREE.Color(0x00ffff),
  green: new THREE.Color(0x1dff00),
  yellow: new THREE.Color(0xfcf20a),
  purple: new THREE.Color(0xff00ff), // Accent
  white: new THREE.Color(0xffffff),
};
const ORBITAL_PARTICLE_COUNT = 60;
const ORBITAL_RING_RADIUS = 4.0;
const ORBITAL_SPEED = 0.3;
const NEBULA_FOG_DENSITY = 0.02;
const NEBULA_FOG_COLOR = 0x1a0033;
const GALAXY_CRYSTAL_COUNT = 20;
const CRYSTAL_FLOAT_AMPLITUDE = 0.5;
const CRYSTAL_ROTATION_SPEED = 0.8;
const GALAXY_DRIFT_SPEED = 0.1;
const COSMIC_RAY_INTENSITY = 0.3;
const COSMIC_RAY_COUNT = 15;
const GALAXY_GLOW_INTENSITY = 0.4;
const ENABLE_FOCUS_ON_CLICK = true;

// === Active App Tracking ===
// Short display names for apps (used in title click)
const APP_DISPLAY_NAMES = {
  "01-streaming-studio": "Streaming Studio",
  "w1-clipboard-manager": "Clipboard Manager",
  "Media-Player": "Smart Player",
  "tetrAIs-3d": "TetrAIs 3D",
};
let activeAppId = null; // Track currently active app/widget
window.getActiveApp = () => activeAppId;
window.setActiveApp = (id) => {
  activeAppId = id;
};

// === Active Button/Widget Glow Configuration ===
const ACTIVE_BUTTON_GLOW_COLOR = 0x00ffff; // Cyan glow for active buttons
const ACTIVE_BUTTON_GLOW_INTENSITY = 0.3; // Emissive intensity for active buttons
const ACTIVE_WIDGET_GLOW_COLOR = 0x1dff00; // Green glow for widgets
const ACTIVE_WIDGET_GLOW_INTENSITY = 0.15; // Softer glow for widgets
const ACTIVE_GLOW_PULSE_SPEED = 2.0; // Pulse animation speed
let activeGlowMeshes = []; // Track meshes with active glow for animation

// 🎛️ Exposed for debug panel
window.WIDGET_FOCUS_DURATION = 1.0;
const MAINTAIN_FOCUS_DURING_WIDGET_OPEN = true;
const APPEND_WEBSIM_PIN_PARAM = true;
const WEBSIM_PIN_PARAM_NAME = "__Websim_pin_display";
const WEBSIM_PIN_PARAM_VALUE = "true";
const RESET_FOCUS_ON_MODAL_CLOSE = true;
const FOCUS_RESET_DELAY = 0.1;
const INFO_PANEL_HORIZONTAL_OFFSET = 30;
const INFO_PANEL_TRANSITION_DURATION = 1.0;
const INFO_PANEL_FOCUS_DISTANCE = 2.5;
const OVERLAY_CONTAINER_OPACITY = 0.95;
const OVERLAY_BORDER_RADIUS = 12;
const OVERLAY_CLOSE_BUTTON_SIZE = 32;
const OVERLAY_CONTAINER_PADDING = 20;
const VIDEO_AUTOPLAY = true;
const VIDEO_SHOW_CONTROLS = true;
const VIDEO_LOOP = false;
const VIDEO_DEFAULT_VOLUME = 0.8;
const VIDEO_MUTED_BY_DEFAULT = false;
// 🎛️ Exposed for debug panel
window.RIGHT_INFO_PANEL_HORIZONTAL_OFFSET = 70;
window.RIGHT_INFO_PANEL_VERTICAL_OFFSET = 0;
window.RIGHT_PANEL_TRANSITION_DURATION = 1.0;
window.RIGHT_PANEL_FOCUS_DISTANCE = 2.5;
const RIGHT_PANEL_OVERLAY_WIDTH = 60;
const RIGHT_PANEL_OVERLAY_HEIGHT = 70;
const VIDEO_TEXTURE_WIDTH = 1920;
const VIDEO_TEXTURE_HEIGHT = 1080;
const VIDEO_MESH_AUTOPLAY = true;
const VIDEO_MESH_LOOP = false;
const VIDEO_MESH_VOLUME = 0.8;
const VIDEO_MESH_FOCUS_DISTANCE = 2.8;
const VIDEO_MESH_TRANSITION_DURATION = 1.2;
const VIDEO_MESH_CAMERA_ANGLE_Y = 0;
const VIDEO_MESH_CAMERA_ANGLE_X = 0;
const VIDEO_AUTO_CLOSE_ON_END = true;
const VIDEO_CLOSE_DELAY = 1.0;
// 🎛️ Exposed for debug panel
window.LEFT_VIDEO_PANEL_FOCUS_DISTANCE = 1.7;
window.LEFT_VIDEO_PANEL_TRANSITION_DURATION = 1.2;
window.LEFT_VIDEO_PANEL_CAMERA_ANGLE_Y = 0;
window.LEFT_VIDEO_PANEL_CAMERA_ANGLE_X = 0;
window.RIGHT_HTML_PANEL_FOCUS_DISTANCE = 1.8;
window.RIGHT_HTML_PANEL_TRANSITION_DURATION = 1.0;
const BOTTOM_PANEL_OVERLAY_WIDTH = 1 / 2;
const BOTTOM_PANEL_OVERLAY_HEIGHT = 85;
// 🎛️ Exposed for debug panel - Small Bottom Panel (default)
window.BOTTOM_PANEL_HORIZONTAL_OFFSET = 0;
window.BOTTOM_PANEL_VERTICAL_OFFSET = 0;
window.BOTTOM_PANEL_FOCUS_DISTANCE = 2.1;
window.BOTTOM_PANEL_TRANSITION_DURATION = 1.1;
window.BOTTOM_PANEL_CONTAINER_OPACITY = 0.2;
window.BOTTOM_PANEL_WIDTH_PERCENTAGE = 41;
window.BOTTOM_PANEL_ROTATION_X = -6;
window.BOTTOM_PANEL_ROTATION_Y = 6;
window.BOTTOM_PANEL_BOTTOM_POSITION = 7;
// 🎛️ Extended Mode Settings
window.BOTTOM_PANEL_EXTENDED_WIDTH = 70;
window.BOTTOM_PANEL_EXTENDED_ROTATION_X = 0;
window.BOTTOM_PANEL_EXTENDED_ROTATION_Y = 0;
window.BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION = 2;
// 🌐 CSS3D Chat Panel (rendered on Bottom_info_panel1 mesh) — live tunable via debug panel
window.CHAT_3D_ROT_X_DEG = 25;
window.CHAT_3D_ROT_Y_DEG = 0;
window.CHAT_3D_ROT_Z_DEG = 0;
window.CHAT_3D_POS_X_OFFSET = 0;
window.CHAT_3D_POS_Y_OFFSET = 0;
window.CHAT_3D_POS_Z_OFFSET = 0.1;
window.CHAT_3D_WIDTH_PX = 510;
window.CHAT_3D_HEIGHT_PX = 710;
window.CHAT_3D_SCALE = 1.2;
window.CHAT_3D_FRAME_INSET_PX = 56; // clip-path mask cropping each edge to fit inside cyan mesh frame
const BOTTOM_PANEL_CLOSE_BUTTON_SIZE = 32;
const FULLSCREEN_MODE_WIDTH = 90;
const FULLSCREEN_MODE_HEIGHT = 95;
const FULLSCREEN_BUTTON_SIZE = 32;
const HIDE_BOTTOM_PANEL_AFTER_FOCUS = true;
const BOTTOM_PANEL_HIDE_DELAY = 0.5;
const BOTTOM_PANEL_HIDE_DURATION = 0.3;
const LOADING_GROUP_ANIMATION_DURATION = 4.0;
const LOADING_GROUP_1_NAME = "rotating-1";
const LOADING_GROUP_2_NAME = "rotating-2";
const LOADING_GROUP_1_HIDE_TIME = 0.33;
const LOADING_GROUP_2_HIDE_TIME = 0.66;
const LOADING_GROUPS_SHOW_TIME = 0.0;

// Global state
let scene, camera, renderer, model, raycaster, mouse;
let rendererCSS3D = null; // CSS3D renderer for HTML-in-3D panels
let css3DContainer = null; // Container for CSS3D renderer
let activeCSS3DObject = null; // Current CSS3D object in scene
let isModelLoaded = false;
// GLB Animation Mixer for baked animations (logo color cycling)
let mixer = null;
const clock = new THREE.Clock();
let originalCameraPosition = { x: 0, y: 0, z: 5.5 };
let isZoomedIn = false;
let dynamicLights = [];
let magneticEffect = { x: 0, y: 0 };
let isMobile =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  );
let cursorLight; // Add cursor light variable
let cursorFollowTarget = { x: 0, y: 0, z: 1.5 }; // Target position for cursor following light
let isAutoUnfocused = false; // Track auto-unfocus state
let galaxyEffects = {}; // Container for galaxy effects

// === SmΔrt Spatial Audio System ===
const SPATIAL_AUDIO_ENABLED = true;
const SPATIAL_AUDIO_VOLUME = 0.7; // Increased for better audibility
let spatialAudioSystem = null;
let spatialAudioPaused = false; // Track if sounds should be paused (iframe active)
let lastZoomSoundTime = 0; // Throttle zoom sounds
const ZOOM_SOUND_THROTTLE = 150; // ms between zoom sounds

// Initialize Spatial Audio System
function initSpatialAudio() {
  if (!SPATIAL_AUDIO_ENABLED) {
    return;
  }

  spatialAudioSystem = {
    // Audio context for synthesized sounds
    ctx: null,
    convolver: null, // Reverb
    masterGain: null,

    // Check if audio should play (not paused for iframe)
    canPlay: function () {
      return !spatialAudioPaused;
    },

    // Initialize synthesized sounds with reverb
    initSynthSounds: function () {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();

        // Create master gain
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = SPATIAL_AUDIO_VOLUME;
        this.masterGain.connect(this.ctx.destination);

        // Create convolver for reverb effect
        this.convolver = this.ctx.createConvolver();
        this.createReverbImpulse();
        this.convolver.connect(this.masterGain);
      } catch (e) {
        return;
      }
    },

    // Create impulse response for deep reverb with more echo
    createReverbImpulse: function () {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2.5; // 2.5 second reverb (longer echo)
      const impulse = this.ctx.createBuffer(2, length, sampleRate);

      for (let channel = 0; channel < 2; channel++) {
        const channelData = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
          // Longer decay with more early reflections for spacious sound
          const decay = Math.pow(1 - i / length, 1.8);
          // Add some early reflections (echo effect)
          const echo = i < sampleRate * 0.3 ? 0.5 : 0.2;
          channelData[i] = (Math.random() * 2 - 1) * decay * echo;
        }
      }
      this.convolver.buffer = impulse;
    },

    // Play zoom sound - deep bass whoosh with reverb
    playZoom: function (zoomIn = true) {
      if (!this.canPlay()) return;

      // Throttle zoom sounds to prevent audio spam
      const now = Date.now();
      if (now - lastZoomSoundTime < ZOOM_SOUND_THROTTLE) return;
      lastZoomSoundTime = now;

      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const oscBass = this.ctx.createOscillator(); // Deep bass oscillator
      const osc2 = this.ctx.createOscillator(); // Harmonic richness
      const gain = this.ctx.createGain();
      const gainBass = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const dryGain = this.ctx.createGain();
      const wetGain = this.ctx.createGain();

      osc.connect(filter);
      osc2.connect(filter);
      oscBass.connect(gainBass);
      gainBass.connect(this.masterGain); // Bass direct to output
      filter.connect(gain);

      // Dry/wet mix for reverb - more wet for spacious sound
      gain.connect(dryGain);
      gain.connect(wetGain);
      dryGain.connect(this.masterGain);
      wetGain.connect(this.convolver);

      dryGain.gain.value = 0.5;
      wetGain.gain.value = 0.6; // More reverb
      gainBass.gain.value = 0.4; // Deep bass

      osc.type = "sine";
      osc2.type = "triangle";
      oscBass.type = "sine"; // Pure bass
      filter.type = "lowpass";
      filter.Q.value = 3;

      if (zoomIn) {
        // Zoom IN: deep whoosh sweep up
        filter.frequency.setValueAtTime(1200, this.ctx.currentTime);
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          600,
          this.ctx.currentTime + 0.4,
        );
        osc2.frequency.setValueAtTime(153, this.ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(
          606,
          this.ctx.currentTime + 0.4,
        );
        // Deep bass rumble
        oscBass.frequency.setValueAtTime(60, this.ctx.currentTime);
        oscBass.frequency.exponentialRampToValueAtTime(
          120,
          this.ctx.currentTime + 0.3,
        );
      } else {
        // Zoom OUT: deep whoosh sweep down
        filter.frequency.setValueAtTime(600, this.ctx.currentTime);
        osc.frequency.setValueAtTime(400, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          80,
          this.ctx.currentTime + 0.5,
        );
        osc2.frequency.setValueAtTime(402, this.ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(
          82,
          this.ctx.currentTime + 0.5,
        );
        // Deep bass drop
        oscBass.frequency.setValueAtTime(100, this.ctx.currentTime);
        oscBass.frequency.exponentialRampToValueAtTime(
          40,
          this.ctx.currentTime + 0.4,
        );
      }

      gain.gain.setValueAtTime(0.35, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
      gainBass.gain.setValueAtTime(0.4, this.ctx.currentTime);
      gainBass.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.4,
      );

      osc.start();
      osc2.start();
      oscBass.start();
      osc.stop(this.ctx.currentTime + 0.55);
      osc2.stop(this.ctx.currentTime + 0.55);
      oscBass.stop(this.ctx.currentTime + 0.45);
    },

    // Play wheel/panel hover sound - spatial with bass undertone
    playHover: function (x = 0, y = 0) {
      if (!this.canPlay()) return;
      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const oscBass = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const gainBass = this.ctx.createGain();
      const panner = this.ctx.createStereoPanner();
      const wetGain = this.ctx.createGain();

      osc.connect(gain);
      oscBass.connect(gainBass);
      gain.connect(panner);
      gainBass.connect(panner);
      panner.connect(this.masterGain);
      // More reverb for spacious sound
      gain.connect(wetGain);
      wetGain.connect(this.convolver);
      wetGain.gain.value = 0.5;

      // Spatial panning based on x position (-1 to 1)
      panner.pan.setValueAtTime(
        Math.max(-1, Math.min(1, x)),
        this.ctx.currentTime,
      );

      osc.type = "triangle";
      oscBass.type = "sine";
      osc.frequency.setValueAtTime(700 + y * 150, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        1000 + y * 150,
        this.ctx.currentTime + 0.15,
      );
      oscBass.frequency.setValueAtTime(80, this.ctx.currentTime); // Deep bass

      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);
      gainBass.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gainBass.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.15,
      );

      osc.start();
      oscBass.start();
      osc.stop(this.ctx.currentTime + 0.25);
      oscBass.stop(this.ctx.currentTime + 0.2);
    },

    // Play panel open sound - deep ascending with bass and long reverb
    playPanelOpen: function () {
      if (!this.canPlay()) return;
      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      // Bass foundation
      const bassDrum = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassDrum.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassDrum.type = "sine";
      bassDrum.frequency.setValueAtTime(80, this.ctx.currentTime);
      bassDrum.frequency.exponentialRampToValueAtTime(
        50,
        this.ctx.currentTime + 0.3,
      );
      bassGain.gain.setValueAtTime(0.5, this.ctx.currentTime);
      bassGain.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.4,
      );
      bassDrum.start();
      bassDrum.stop(this.ctx.currentTime + 0.4);

      // Ascending arpeggio with more notes
      const notes = [200, 300, 400, 500, 700, 900];
      notes.forEach((freq, i) => {
        setTimeout(() => {
          if (!this.canPlay()) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const wetGain = this.ctx.createGain();

          osc.connect(gain);
          gain.connect(this.masterGain);
          gain.connect(wetGain);
          wetGain.connect(this.convolver);
          wetGain.gain.value = 0.7; // More reverb

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

          gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            this.ctx.currentTime + 0.35,
          );

          osc.start();
          osc.stop(this.ctx.currentTime + 0.35);
        }, i * 60);
      });
    },

    // Play panel close sound - deep descending with bass drop
    playPanelClose: function () {
      if (!this.canPlay()) return;
      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      // Bass drop
      const bassDrop = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassDrop.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassDrop.type = "sine";
      bassDrop.frequency.setValueAtTime(120, this.ctx.currentTime);
      bassDrop.frequency.exponentialRampToValueAtTime(
        35,
        this.ctx.currentTime + 0.5,
      );
      bassGain.gain.setValueAtTime(0.5, this.ctx.currentTime);
      bassGain.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.5,
      );
      bassDrop.start();
      bassDrop.stop(this.ctx.currentTime + 0.5);

      const notes = [800, 600, 400, 250, 150];
      notes.forEach((freq, i) => {
        setTimeout(() => {
          if (!this.canPlay()) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const wetGain = this.ctx.createGain();

          osc.connect(gain);
          gain.connect(this.masterGain);
          gain.connect(wetGain);
          wetGain.connect(this.convolver);
          wetGain.gain.value = 0.6;

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

          gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            this.ctx.currentTime + 0.3,
          );

          osc.start();
          osc.stop(this.ctx.currentTime + 0.3);
        }, i * 70);
      });
    },

    // Play click/select sound - deep punchy click with bass and reverb
    playClick: function () {
      if (!this.canPlay()) return;
      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      // Bass thump
      const bassTap = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassTap.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassTap.type = "sine";
      bassTap.frequency.setValueAtTime(100, this.ctx.currentTime);
      bassTap.frequency.exponentialRampToValueAtTime(
        50,
        this.ctx.currentTime + 0.15,
      );
      bassGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
      bassGain.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.2,
      );
      bassTap.start();
      bassTap.stop(this.ctx.currentTime + 0.2);

      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const wetGain = this.ctx.createGain();

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.masterGain);
      gain.connect(wetGain);
      wetGain.connect(this.convolver);
      wetGain.gain.value = 0.5; // More reverb

      // Dual oscillator for rich click
      osc.type = "sine";
      osc2.type = "triangle";
      osc.frequency.setValueAtTime(600, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        350,
        this.ctx.currentTime + 0.12,
      );
      osc2.frequency.setValueAtTime(900, this.ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(
        500,
        this.ctx.currentTime + 0.1,
      );

      // Punchy click
      gain.gain.setValueAtTime(0.35, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        this.ctx.currentTime + 0.15,
      );

      osc.start();
      osc2.start();
      osc.stop(this.ctx.currentTime + 0.18);
      osc2.stop(this.ctx.currentTime + 0.15);
    },

    // === AMBIENT WIND SOUND ===
    windNoiseNode: null,
    windGain: null,
    windFilter: null,
    windLFO: null,
    windLFOGain: null,
    isWindPlaying: false,

    // Start ambient wind sound - sfffouuuufff... sfffffoouuffff...
    startWindAmbient: function () {
      if (this.isWindPlaying) return;
      if (!this.ctx) this.initSynthSounds();
      if (!this.ctx) return;

      // Create white noise source
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(
        1,
        bufferSize,
        this.ctx.sampleRate,
      );
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      this.windNoiseNode = this.ctx.createBufferSource();
      this.windNoiseNode.buffer = noiseBuffer;
      this.windNoiseNode.loop = true;

      // Bandpass filter to shape wind sound
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = "bandpass";
      this.windFilter.frequency.value = 400;
      this.windFilter.Q.value = 0.5;

      // Second filter for more shaping
      const windFilter2 = this.ctx.createBiquadFilter();
      windFilter2.type = "lowpass";
      windFilter2.frequency.value = 800;

      // Main gain for wind volume
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.08; // Subtle background

      // LFO for wind gusts (sfffouuuufff... sfffffoouuffff...)
      this.windLFO = this.ctx.createOscillator();
      this.windLFO.type = "sine";
      this.windLFO.frequency.value = 0.15; // Slow breathing rhythm

      this.windLFOGain = this.ctx.createGain();
      this.windLFOGain.gain.value = 0.06; // Modulation depth

      // Second LFO for variation
      const windLFO2 = this.ctx.createOscillator();
      windLFO2.type = "sine";
      windLFO2.frequency.value = 0.08; // Even slower wave

      const windLFO2Gain = this.ctx.createGain();
      windLFO2Gain.gain.value = 150; // Modulates filter frequency

      // Connect LFO to gain (volume modulation)
      this.windLFO.connect(this.windLFOGain);
      this.windLFOGain.connect(this.windGain.gain);

      // Connect LFO2 to filter frequency (tone modulation)
      windLFO2.connect(windLFO2Gain);
      windLFO2Gain.connect(this.windFilter.frequency);

      // Main signal path
      this.windNoiseNode.connect(this.windFilter);
      this.windFilter.connect(windFilter2);
      windFilter2.connect(this.windGain);
      this.windGain.connect(this.convolver); // Through reverb
      this.windGain.connect(this.masterGain); // Direct too

      // Start everything
      this.windNoiseNode.start();
      this.windLFO.start();
      windLFO2.start();
      this.isWindPlaying = true;
    },

    // Stop wind ambient
    stopWindAmbient: function () {
      if (!this.isWindPlaying) return;

      try {
        if (this.windNoiseNode) {
          this.windNoiseNode.stop();
          this.windNoiseNode = null;
        }
        if (this.windLFO) {
          this.windLFO.stop();
          this.windLFO = null;
        }
      } catch (e) {}

      this.isWindPlaying = false;
    },

    // Pause/resume audio (for iframe content)
    pause: function () {
      spatialAudioPaused = true;
      // Fade out wind to very low volume (not zero - keeps audio context alive)
      if (this.windGain && this.isWindPlaying && this.ctx) {
        // Cancel any scheduled changes first
        this.windGain.gain.cancelScheduledValues(this.ctx.currentTime);
        // Set current value, then ramp down
        this.windGain.gain.setValueAtTime(
          this.windGain.gain.value,
          this.ctx.currentTime,
        );
        this.windGain.gain.linearRampToValueAtTime(
          0.001,
          this.ctx.currentTime + 0.3,
        );
      }
    },

    resume: function () {
      spatialAudioPaused = false;
      // Fade in wind back to normal volume
      if (this.windGain && this.isWindPlaying && this.ctx) {
        // Cancel any scheduled changes first
        this.windGain.gain.cancelScheduledValues(this.ctx.currentTime);
        // Set current value, then ramp up
        this.windGain.gain.setValueAtTime(
          this.windGain.gain.value,
          this.ctx.currentTime,
        );
        this.windGain.gain.linearRampToValueAtTime(
          0.08,
          this.ctx.currentTime + 0.5,
        );
      }
    },
  };

  // Audio initialization is now handled by initWelcomeSystem() on first user interaction
  // This avoids duplicate listeners and ensures TTS + Wind start together
}

// ============================================
// BROWSER & LANGUAGE DETECTION SYSTEM
// ============================================
const SmartBrowserDetect = {
  // Detect browser type
  getBrowser: () => {
    const ua = navigator.userAgent;
    if (ua.includes("Edg/")) return "edge";
    if (ua.includes("Chrome/") && !ua.includes("Edg/")) return "chrome";
    if (ua.includes("Firefox/")) return "firefox";
    if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "safari";
    if (ua.includes("Opera") || ua.includes("OPR/")) return "opera";
    return "unknown";
  },

  // Get user's language (2-letter code)
  getLanguage: () => {
    const lang = navigator.language || navigator.userLanguage || "en";
    return lang.split("-")[0].toLowerCase();
  },

  // Check if browser is fully supported
  isFullySupported: () => {
    const browser = SmartBrowserDetect.getBrowser();
    return browser === "chrome" || browser === "edge";
  },

  // Welcome message - English only (no translations)
  welcomeMessage: "Welcome to the Portal",

  // Get welcome message (always English)
  getWelcomeMessage: () => {
    return SmartBrowserDetect.welcomeMessage;
  },

  // Browser compatibility warnings (English only)
  browserWarnings: {
    firefox:
      "🦊 Firefox detected • 3D games (TetrAIs) will auto-open in new tab. Other widgets: use 🔗 button for best experience.",
    safari:
      "🧭 Safari detected • 3D games (TetrAIs) will auto-open in new tab. Other widgets: use 🔗 button for best experience.",
    opera:
      "🎭 Opera detected • Generally compatible, but Chrome or Edge offer optimal 3D performance.",
    unknown:
      "⚠️ Browser not recognized • For the best SmΔrt Portal experience, we recommend Chrome or Edge.",
  },

  // Recommended browsers message with download links (English only)
  recommendedBrowsers:
    "💡 Get Chrome: google.com/chrome | Edge: microsoft.com/edge",

  // Get browser warning for current browser
  getBrowserWarning: () => {
    const browser = SmartBrowserDetect.getBrowser();

    if (browser === "chrome" || browser === "edge") return null;

    return (
      SmartBrowserDetect.browserWarnings[browser] ||
      SmartBrowserDetect.browserWarnings.unknown
    );
  },

  // Show browser warning toast
  showBrowserWarning: () => {
    const warning = SmartBrowserDetect.getBrowserWarning();
    if (!warning) return;

    const recommended = SmartBrowserDetect.recommendedBrowsers;

    // Use SmartPopup if available, otherwise create custom toast
    if (window.SmartPopup && window.SmartPopup.toast) {
      window.SmartPopup.toast(warning, "warning", 8000);
      setTimeout(() => {
        window.SmartPopup.toast(recommended, "info", 6000);
      }, 2000);
    } else {
      // Fallback: create custom warning element
      const warningEl = document.createElement("div");
      warningEl.className = "browser-compat-warning";
      warningEl.innerHTML = `
                <div class="warning-content">
                    <div class="warning-main">${warning}</div>
                    <div class="warning-recommend">${recommended}</div>
                    <button class="warning-dismiss">✕</button>
                </div>
            `;
      document.body.appendChild(warningEl);

      // Fade in
      setTimeout(() => warningEl.classList.add("visible"), 100);

      // Dismiss button
      warningEl.querySelector(".warning-dismiss").onclick = () => {
        warningEl.classList.remove("visible");
        setTimeout(() => warningEl.remove(), 500);
      };

      // Auto-dismiss after 12s
      setTimeout(() => {
        if (warningEl.parentNode) {
          warningEl.classList.remove("visible");
          setTimeout(() => warningEl.remove(), 500);
        }
      }, 12000);
    }
  },
};

// Expose globally
window.SmartBrowserDetect = SmartBrowserDetect;

// ============================================
// WELCOME SYSTEM - TTS + Effects (During Loading Phase)
// ============================================
let welcomeShown = false;
let welcomeTTSUtterance = null;
let ttsWithEchoContext = null;
let welcomeTTSTriggered = false; // Track if TTS already triggered

// Force reset TTS on page load (Chrome bug workaround)
if ("speechSynthesis" in window) {
  window.speechSynthesis.cancel();
  // Chrome needs voices to be loaded first - they load async
  window.speechSynthesis.getVoices();
  // Listen for voices loaded event (Chrome)
  if (window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = () => {
      // Voices loaded
    };
  }
}

function initWelcomeSystem() {
  // Reset TTS triggered flag on each init (handles page refresh)
  welcomeTTSTriggered = false;

  const welcomeText = document.getElementById("welcome-text-loading");
  const bottomArrow = document.getElementById("bottom-arrow-loading");

  if (!welcomeText || !bottomArrow) {
    console.warn("Welcome loading elements not found");
    return;
  }

  // Update welcome text to user's language
  const localizedWelcome = SmartBrowserDetect.getWelcomeMessage();
  const welcomeSpan = welcomeText.querySelector("span");
  if (welcomeSpan) {
    welcomeSpan.textContent = localizedWelcome;
  }

  // Show browser warning after a short delay (non-blocking)
  setTimeout(() => {
    SmartBrowserDetect.showBrowserWarning();
  }, 4000);

  // === SPLIT AUDIO TRIGGERS ===
  // Wind: starts on mousemove (more permissive in Chrome)
  // TTS: requires REAL click/tap (Chrome autoplay policy)

  let windStarted = false;
  let ttsSpoken = false;

  // Wind trigger - mousemove is usually allowed
  const triggerWind = (event) => {
    if (windStarted) return;
    windStarted = true;

    // Remove wind listeners
    document.removeEventListener("mousemove", triggerWind);
    document.removeEventListener("pointermove", triggerWind);

    // Initialize spatial audio context
    if (spatialAudioSystem) {
      spatialAudioSystem.initSynthSounds();
    }

    // Start wind ambient after short delay
    setTimeout(() => {
      if (spatialAudioSystem && !spatialAudioPaused) {
        spatialAudioSystem.startWindAmbient();
      }
    }, 200);
  };

  // TTS trigger - MUST be real click (Chrome policy)
  const triggerTTS = (event) => {
    if (ttsSpoken) return;

    // Check if this is a REAL user gesture (isTrusted = true)
    if (!event.isTrusted) {
      return;
    }

    ttsSpoken = true;
    welcomeTTSTriggered = true;

    // Remove TTS listeners
    document.removeEventListener("click", triggerTTS);
    document.removeEventListener("mousedown", triggerTTS);
    document.removeEventListener("keydown", triggerTTS);
    document.removeEventListener("touchstart", triggerTTS);

    // Also start wind if not started yet
    if (!windStarted) {
      windStarted = true;
      document.removeEventListener("mousemove", triggerWind);
      document.removeEventListener("pointermove", triggerWind);

      if (spatialAudioSystem) {
        spatialAudioSystem.initSynthSounds();
        spatialAudioSystem.startWindAmbient();
      }
    }

    // TTS removed - no more voice announcements
  };

  // Wind listeners (mousemove is often allowed without strict gesture)
  document.addEventListener("mousemove", triggerWind, {
    once: true,
    passive: true,
  });
  document.addEventListener("pointermove", triggerWind, {
    once: true,
    passive: true,
  });

  // Also trigger wind on click/touch (for mobile)
  document.addEventListener("click", triggerWind, {
    once: true,
    passive: true,
  });
  document.addEventListener("touchstart", triggerWind, {
    once: true,
    passive: true,
  });

  // Pulse effect after animation
  setTimeout(() => {
    welcomeText.classList.add("pulse");
    bottomArrow.classList.add("float");
  }, 5500);

  // Fade out on loading complete
  window.addEventListener("loadingAnimationComplete", () => {
    welcomeText.style.transition = "opacity 1s ease-out";
    welcomeText.style.opacity = "0";
    bottomArrow.style.transition = "opacity 0.8s ease-out";
    bottomArrow.style.opacity = "0";
  });
}

// ============================================
// TTS WITH REAL ECHO/REVERB EFFECTS
// ============================================
function speakWelcomeWithEcho(text) {
  if (!("speechSynthesis" in window)) {
    console.warn("TTS not supported");
    return;
  }

  // CRITICAL: Force reset speechSynthesis (fixes Chrome bug where it gets stuck)
  window.speechSynthesis.cancel();

  // Chrome fix: speechSynthesis can get "stuck" - this hack resets it
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  // Function to actually speak with echo
  const doSpeak = () => {
    const userLang = SmartBrowserDetect.getLanguage();
    const voices = window.speechSynthesis.getVoices();

    // Find best voice for language
    const langVoice = voices.find(
      (v) => v.lang.split("-")[0].toLowerCase() === userLang,
    );
    const defaultVoice = voices.find((v) => v.default) || voices[0];
    const selectedVoice = langVoice || defaultVoice;

    // === MAIN VOICE (full volume) ===
    const mainUtterance = new SpeechSynthesisUtterance(text);
    mainUtterance.lang = userLang;
    mainUtterance.rate = 0.72;
    mainUtterance.pitch = 0.65;
    mainUtterance.volume = 1.0;
    if (selectedVoice) mainUtterance.voice = selectedVoice;

    mainUtterance.onerror = (e) => console.warn("🗣️ TTS error:", e.error);

    // Play reverb atmosphere BEFORE voice starts (creates the "room")
    playReverbAtmosphere();

    // Speak main message (single voice, no repeats)
    window.speechSynthesis.speak(mainUtterance);
  };

  // Chrome loads voices asynchronously - wait if needed
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    // Wait for voices then speak
    window.speechSynthesis.onvoiceschanged = () => {
      setTimeout(doSpeak, 50);
    };
    // Also try after a timeout in case onvoiceschanged doesn't fire
    setTimeout(() => {
      if (window.speechSynthesis.getVoices().length > 0) {
        doSpeak();
      }
    }, 500);
  } else {
    // Voices already loaded, speak after small delay
    setTimeout(doSpeak, 100);
  }
}

// 🗣️ TTS disabled - no-op function (kept for compatibility)
function speakShort(text) {
  // TTS removed per user request
  return;
}

// Play reverb atmosphere - creates cathedral/hall ambience for TTS
function playReverbAtmosphere() {
  const ctx = spatialAudioSystem?.ctx;
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // === REVERB BED: Low drone that creates the "room" ===
    const drone = ctx.createOscillator();
    const droneGain = ctx.createGain();
    const droneFilter = ctx.createBiquadFilter();

    drone.type = "sine";
    drone.frequency.setValueAtTime(55, now); // Low A
    drone.frequency.linearRampToValueAtTime(52, now + 4);

    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 200;
    droneFilter.Q.value = 1;

    droneGain.gain.setValueAtTime(0, now);
    droneGain.gain.linearRampToValueAtTime(0.08, now + 0.5);
    droneGain.gain.setValueAtTime(0.08, now + 3);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 5);

    drone.connect(droneFilter);
    droneFilter.connect(droneGain);

    // Route through convolver reverb
    if (spatialAudioSystem.convolver) {
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.7;
      droneGain.connect(reverbSend);
      reverbSend.connect(spatialAudioSystem.convolver);
      spatialAudioSystem.convolver.connect(ctx.destination);
    }
    droneGain.connect(ctx.destination);

    drone.start(now);
    drone.stop(now + 5);

    // === SHIMMER: High sparkles that follow voice timing ===
    const createShimmer = (delay, freq, duration, vol) => {
      setTimeout(() => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          freq * 0.7,
          ctx.currentTime + duration,
        );

        filter.type = "highpass";
        filter.frequency.value = 400;

        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          ctx.currentTime + duration,
        );

        osc.connect(filter);
        filter.connect(gain);

        if (spatialAudioSystem.convolver) {
          const wet = ctx.createGain();
          wet.gain.value = 0.8;
          gain.connect(spatialAudioSystem.convolver);
        }
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + duration);
      }, delay);
    };

    // Shimmer notes that create "tail" effect
    createShimmer(200, 880, 2.0, 0.03); // A5
    createShimmer(600, 660, 1.8, 0.025); // E5
    createShimmer(1000, 550, 1.5, 0.02); // C#5
    createShimmer(1500, 440, 2.5, 0.035); // A4
    createShimmer(2000, 330, 2.0, 0.025); // E4

    // === SUB BASS: Adds depth/presence ===
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();

    sub.type = "sine";
    sub.frequency.value = 35; // Very low

    subGain.gain.setValueAtTime(0, now);
    subGain.gain.linearRampToValueAtTime(0.1, now + 0.3);
    subGain.gain.setValueAtTime(0.1, now + 2.5);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 4);

    sub.connect(subGain);
    subGain.connect(ctx.destination);

    sub.start(now);
    sub.stop(now + 4);
  } catch (e) {
    console.warn("Reverb atmosphere error:", e);
  }
}

// Legacy function for compatibility
let ttsAudioContext = null;
let ttsConvolver = null;
let ttsVoicesLoaded = false;

// Create reverb impulse response for echo effect
function createReverbImpulse(ctx, duration = 2.5, decay = 3, reverse = false) {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * duration;
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const impulseL = impulse.getChannelData(0);
  const impulseR = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const n = reverse ? length - i : i;
    const envelope = Math.pow(1 - n / length, decay);
    // Slight stereo variation for spaciousness
    impulseL[i] = (Math.random() * 2 - 1) * envelope;
    impulseR[i] = (Math.random() * 2 - 1) * envelope;
  }

  return impulse;
}

// Initialize TTS audio processing
function initTTSAudio() {
  if (ttsAudioContext) return ttsAudioContext;

  try {
    ttsAudioContext = new (window.AudioContext || window.webkitAudioContext)();

    // Create convolver for reverb/echo
    ttsConvolver = ttsAudioContext.createConvolver();
    ttsConvolver.buffer = createReverbImpulse(ttsAudioContext, 2.0, 2.5);

    return ttsAudioContext;
  } catch (e) {
    console.warn("Could not initialize TTS audio context:", e);
    return null;
  }
}

// Ensure voices are loaded early AND reset TTS on page load
if ("speechSynthesis" in window) {
  // Force cancel any stuck speech from previous session
  window.speechSynthesis.cancel();

  // Preload voices
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    // Voices loaded
  };

  // Clean up TTS when page unloads (prevents stuck state)
  window.addEventListener("beforeunload", () => {
    window.speechSynthesis.cancel();
  });

  // Also reset on page show (for back/forward navigation)
  window.addEventListener("pageshow", () => {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  });
}

// Expose for external access
window.playSpatialSound = (type, x = 0, y = 0) => {
  if (!spatialAudioSystem) return;
  switch (type) {
    case "zoom":
      spatialAudioSystem.playZoom(x > 0);
      break;
    case "hover":
      spatialAudioSystem.playHover(x, y);
      break;
    case "panelOpen":
      spatialAudioSystem.playPanelOpen();
      break;
    case "panelClose":
      spatialAudioSystem.playPanelClose();
      break;
    case "click":
      spatialAudioSystem.playClick();
      break;
  }
};

// Pause/resume spatial audio (for iframes)
window.pauseSpatialAudio = () => {
  if (spatialAudioSystem) spatialAudioSystem.pause();
};
window.resumeSpatialAudio = () => {
  if (spatialAudioSystem) spatialAudioSystem.resume();
};

window.addEventListener("message", (event) => {
  if (
    event.data?.type === "smart-player" &&
    event.data?.action === "playback-started"
  ) {
    window.pauseSpatialAudio();
  }
});

// Toggle spatial audio on/off (for Header_btn_sound)
window.isSpatialAudioMuted = false;
window.toggleSpatialAudio = () => {
  if (window.isSpatialAudioMuted) {
    if (spatialAudioSystem) spatialAudioSystem.resume();
    window.isSpatialAudioMuted = false;
  } else {
    if (spatialAudioSystem) spatialAudioSystem.pause();
    window.isSpatialAudioMuted = true;
  }
};

// ============================================
// BUTTON TEXTURE SWAPPING (runtime)
// ============================================
const buttonTextures = {
  sound_on: null,
  sound_off: null,
  fullscreen: null,
  smallscreen: null,
};

// Preload button textures
function preloadButtonTextures() {
  const textureLoader = new THREE.TextureLoader();
  const basePath = "./assets/textures/btns/";

  textureLoader.load(basePath + "btn_sound_on.png", (tex) => {
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    buttonTextures.sound_on = tex;
  });

  textureLoader.load(basePath + "btn_sound_off.png", (tex) => {
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    buttonTextures.sound_off = tex;
  });

  textureLoader.load(basePath + "btn_fullscreen_blue.png", (tex) => {
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    buttonTextures.fullscreen = tex;
  });

  textureLoader.load(basePath + "btn_smallscreen.png", (tex) => {
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    buttonTextures.smallscreen = tex;
  });
}

// Swap texture on a mesh by name
function swapButtonTexture(meshName, newTexture) {
  if (!window.panelModel || !newTexture) return;

  window.panelModel.traverse((child) => {
    if (child.isMesh && child.name === meshName && child.material) {
      if (child.material.map) {
        child.material.map = newTexture;
        child.material.needsUpdate = true;
      }
    }
  });
}

// Toggle WIND ONLY on/off (for Header_btn_sound)
window.isWindMuted = false;
window.toggleWindSound = () => {
  if (!spatialAudioSystem) return;

  if (window.isWindMuted) {
    // Turn wind back ON - restart if needed
    if (
      spatialAudioSystem.isWindPlaying &&
      spatialAudioSystem.windGain &&
      spatialAudioSystem.ctx
    ) {
      spatialAudioSystem.windGain.gain.cancelScheduledValues(
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.setValueAtTime(
        0.001,
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.linearRampToValueAtTime(
        0.08,
        spatialAudioSystem.ctx.currentTime + 0.5,
      );
    }
    window.isWindMuted = false;
    spatialAudioPaused = false; // Also enable spatial sounds
  } else {
    // Turn wind OFF completely - set to 0 and stop spatial sounds
    if (spatialAudioSystem.windGain && spatialAudioSystem.ctx) {
      spatialAudioSystem.windGain.gain.cancelScheduledValues(
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.setValueAtTime(
        spatialAudioSystem.windGain.gain.value,
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.linearRampToValueAtTime(
        0,
        spatialAudioSystem.ctx.currentTime + 0.3,
      );
    }
    window.isWindMuted = true;
    spatialAudioPaused = true; // Also disable spatial sounds (click, zoom, etc.)
  }
};

// Toggle ALL sounds on/off with TTS announcement (for Header_btn1)
window.toggleAllSounds = () => {
  if (!spatialAudioSystem) return;

  if (window.isWindMuted) {
    // Turn ALL sounds back ON
    if (
      spatialAudioSystem.isWindPlaying &&
      spatialAudioSystem.windGain &&
      spatialAudioSystem.ctx
    ) {
      spatialAudioSystem.windGain.gain.cancelScheduledValues(
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.setValueAtTime(
        0.001,
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.linearRampToValueAtTime(
        0.08,
        spatialAudioSystem.ctx.currentTime + 0.5,
      );
    }
    window.isWindMuted = false;
    spatialAudioPaused = false;

    // Swap to sound ON texture
    swapButtonTexture("Header_btn1", buttonTextures.sound_on);

    // TTS: "sound on"
    if ("speechSynthesis" in window) {
      const msg = new SpeechSynthesisUtterance("sound on");
      msg.rate = 0.9;
      msg.pitch = 0.8;
      msg.volume = 0.7;
      window.speechSynthesis.speak(msg);
    }
  } else {
    // TTS removed - silent sound off transition

    // Swap to sound OFF texture
    swapButtonTexture("Header_btn1", buttonTextures.sound_off);

    // Turn ALL sounds OFF - wind + spatial + master gain
    if (spatialAudioSystem.windGain && spatialAudioSystem.ctx) {
      spatialAudioSystem.windGain.gain.cancelScheduledValues(
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.setValueAtTime(
        spatialAudioSystem.windGain.gain.value,
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.windGain.gain.linearRampToValueAtTime(
        0,
        spatialAudioSystem.ctx.currentTime + 0.3,
      );
    }
    // Also mute master gain if exists
    if (spatialAudioSystem.masterGain && spatialAudioSystem.ctx) {
      spatialAudioSystem.masterGain.gain.cancelScheduledValues(
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.masterGain.gain.setValueAtTime(
        spatialAudioSystem.masterGain.gain.value,
        spatialAudioSystem.ctx.currentTime,
      );
      spatialAudioSystem.masterGain.gain.linearRampToValueAtTime(
        0,
        spatialAudioSystem.ctx.currentTime + 0.3,
      );
    }
    window.isWindMuted = true;
    spatialAudioPaused = true;
  }
};

// Reusable THREE.js objects (Swiss efficiency - avoid repeated allocations)
const _box3 = new THREE.Box3();
const _vector3 = new THREE.Vector3();
const _vector3b = new THREE.Vector3(); // Second vector for operations needing two

// Data loading and categorization
// 🌐 Config URLs: relative first, then absolute fallback
const CONFIG_URLS = [
  "./config/smart-collection-linked-data.json",
  `${window.location.origin}/config/smart-collection-linked-data.json`,
];

// 🎞️ Wheel thumbnails (webm 512 → 1024): starts once the GLB model and linked data both exist
function startWheelThumbs() {
  if (!model || !camera || !Array.isArray(window.linkData)) return;
  initWheelThumbs({ THREE, model, camera, linkData: window.linkData });
}

export async function loadCollectionData() {
  let items = null;
  let loadedFrom = "";

  // Try each URL in order until one works
  for (const url of CONFIG_URLS) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        items = await response.json();
        loadedFrom = url;
        console.log(`📦 Config loaded from: ${url}`);
        break;
      } else {
        console.warn(`⚠️ Config fetch returned ${response.status} for: ${url}`);
      }
    } catch (error) {
      console.warn(`⚠️ Failed to load from ${url}:`, error.message);
    }
  }

  if (!items) {
    console.error("❌ Failed to load config from all sources");
    return [];
  }

  window.linkData = items;
  window.linkMap = Object.fromEntries(items.map((o) => [o.id, o]));
  startWheelThumbs();

  // Create glob rules from the data based on mesh names
  window.globRules = items
    .map((item) => ({
      pattern: item["glb-object"],
      target: item.live,
      action: determineAction(item),
      item: item,
    }))
    .filter((rule) => rule.pattern);

  return items;
}

// 3D Scene setup
export function initThreeJS() {
  scene = new THREE.Scene();

  // 📱 Responsive FOV - wider on mobile for better view
  const baseFOV = 35;
  const aspectRatio = window.innerWidth / window.innerHeight;
  const isPortrait = aspectRatio < 1;
  const responsiveFOV = isPortrait ? baseFOV * 1.3 : baseFOV; // Wider FOV on portrait

  // Start camera far away (20) for dramatic zoom transition
  camera = new THREE.PerspectiveCamera(responsiveFOV, aspectRatio, 0.1, 1000);
  camera.position.set(0, 0, 20);

  // 📱 Adjust initial zoom distance for mobile
  if (isMobile || isPortrait) {
    window.INITIAL_CAMERA_DISTANCE = 4.5; // Further back on mobile
  }

  // 🎛️ Expose camera for debug panel
  window.camera = camera;
  window.isZoomedIn = false;

  const canvas = document.getElementById("canvas");

  // Detect browser for compatibility adjustments
  const browserType = SmartBrowserDetect.getBrowser();
  const isFirefoxOrSafari =
    browserType === "firefox" || browserType === "safari";

  renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    alpha: !isFirefoxOrSafari, // Disable alpha on Firefox/Safari for better compatibility
    antialias: !isMobile, // Disable antialiasing on mobile for performance
    powerPreference: "high-performance", // Request high-performance GPU
    stencil: false, // Disable stencil buffer if not needed
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Limit pixel ratio for performance
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // Firefox/Safari: Use solid dark background instead of transparent
  if (isFirefoxOrSafari) {
    renderer.setClearColor(0x0f1423, 1); // Dark blue matching the body gradient
    console.log(
      `🦊 ${browserType}: Using solid background for WebGL compatibility`,
    );
  } else {
    renderer.setClearColor(0x000000, 0); // Transparent for Chrome/Edge
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // 📐 Initialize CSS3D Renderer for HTML-in-3D panels
  initCSS3DRenderer();

  // Add nebula fog effect
  scene.fog = new THREE.Fog(NEBULA_FOG_COLOR, 10, 30);

  // Initialize raycaster and mouse
  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  // Enhanced lighting setup
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(5, 10, 5);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  scene.add(directionalLight);

  // Add cursor firefly light
  cursorLight = new THREE.PointLight(
    CURSOR_LIGHT_COLOR,
    CURSOR_BEACON_INTENSITY,
    CURSOR_BEACON_DISTANCE,
  );
  cursorLight.name = "cursorLight";
  cursorLight.position.set(0, 0, CURSOR_POSITION_MULTIPLIERS.z);
  cursorLight.castShadow = false; // Disable shadows for pin-point beacon
  scene.add(cursorLight);

  // Add dynamic colored lights
  setupDynamicLights();

  // Add galaxy effects
  setupGalaxyEffects();

  // Load GLB model
  loadPanelsModel();

  // Add cursor glow initialization
  initializeCursorGlow();

  // Add mouse button listeners for orbit/pan/dolly controls
  renderer.domElement.addEventListener("mousedown", onMouseDown);
  renderer.domElement.addEventListener("mouseup", onMouseUp);
  document.addEventListener("mouseup", onMouseUp); // Catch mouseup outside canvas
  document.addEventListener("mousemove", onMouseDrag); // Drag handling
  renderer.domElement.addEventListener("contextmenu", onContextMenu); // Prevent right-click menu

  window.addEventListener("resize", onWindowResize);

  // Add mousemove listener for cursor firefly
  renderer.domElement.addEventListener("mousemove", onMouseMove);

  // 🎛️ Debug panel
  initDebugPanel();

  // ⌨️ API Settings keyboard shortcut (Ctrl+Shift+A)
  setupAPISettingsShortcut();

  animate();
}

// ⌨️ Setup API Settings keyboard shortcut
function setupAPISettingsShortcut() {
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === "A") {
      e.preventDefault();
      openAPISettingsWidget();
    }
  });
}

// 🔧 Open API Settings in Widget Modal
function openAPISettingsWidget() {
  // Open API Settings in Widget Modal (keeping other widgets open)
  if (window.SmartPopup) {
    const apiSettingsUrl = "/api-settings/";
    console.log("📍 API Settings URL:", apiSettingsUrl);

    let unbindSettingsClose = () => {};
    const settingsPopup = window.SmartPopup.widget({
      title: "API Settings",
      icon: "🔧",
      url: apiSettingsUrl,
      width: "35vw", // Viewport-relative for zoom responsiveness
      height: "75vh", // Auto-scales with browser zoom
      minWidth: "400px", // Minimum usable size
      maxWidth: "600px", // Maximum size constraint
      minHeight: "600px", // Prevent too small
      maxHeight: "85vh", // Prevent overflow
      keepOthersOpen: true, // Keep clipboard manager open underneath
      onClose: () => {
        unbindSettingsClose();
        // 🔊 Resume spatial audio
        if (window.resumeSpatialAudio) window.resumeSpatialAudio();
      },
    });
    unbindSettingsClose = bindApiSettingsPopupClose(settingsPopup);
  } else {
    window.location.assign("/api-settings/");
  }
}

// Make openAPISettingsWidget globally accessible for clipboard manager
window.openAPISettingsWidget = openAPISettingsWidget;

// Helper: Create circular texture for smooth star points
function createCircleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");

  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.4, "rgba(255, 255, 255, 0.8)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);

  const texture = new THREE.Texture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Setup galaxy effects
function setupGalaxyEffects() {
  // Create twinkling star field
  createStarField();

  // Create orbital particles
  createOrbitalParticles();

  // Create floating crystals
  createFloatingCrystals();

  // Create cosmic rays
  createCosmicRays();

  // Create galaxy spiral background
  createGalaxySpiral();
}

// Create twinkling star field with SmΔrt brand colors
function createStarField() {
  const starGeometry = new THREE.BufferGeometry();
  const starPositions = new Float32Array(GALAXY_STAR_COUNT * 3);
  const starColors = new Float32Array(GALAXY_STAR_COUNT * 3);
  const starSizes = new Float32Array(GALAXY_STAR_COUNT);

  // SmΔrt brand color palette
  const smartColors = [
    { r: 0, g: 1, b: 1 }, // Cyan #00ffff
    { r: 0.114, g: 1, b: 0 }, // Green #1dff00
    { r: 0.988, g: 0.949, b: 0.039 }, // Yellow #fcf20a
    { r: 1, g: 0, b: 1 }, // Purple accent #ff00ff
    { r: 1, g: 1, b: 1 }, // White
  ];

  for (let i = 0; i < GALAXY_STAR_COUNT; i++) {
    const i3 = i * 3;

    // Create spiral galaxy distribution (3 arms like delta triangle)
    const arm = i % GALAXY_SPIRAL_ARMS;
    const armAngle = (arm / GALAXY_SPIRAL_ARMS) * Math.PI * 2;
    const progress = i / GALAXY_STAR_COUNT;

    // Spiral formula with randomness
    const spiralRadius = 5 + progress * GALAXY_RADIUS;
    const spiralAngle =
      armAngle + progress * Math.PI * 3 + (Math.random() - 0.5) * 0.8;
    const spreadY = (Math.random() - 0.5) * 4;
    const spreadXZ = (Math.random() - 0.5) * 3;

    // Some stars in outer sphere for depth
    if (Math.random() < 0.3) {
      // Random spherical distribution for background
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const radius = 18 + Math.random() * 15;

      starPositions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      starPositions[i3 + 2] = radius * Math.cos(phi);
    } else {
      // Spiral arm stars
      starPositions[i3] = Math.cos(spiralAngle) * spiralRadius + spreadXZ;
      starPositions[i3 + 1] = spreadY;
      starPositions[i3 + 2] = Math.sin(spiralAngle) * spiralRadius + spreadXZ;
    }

    // Color assignment - SmΔrt brand colors with weighting
    const colorChoice = Math.random();
    let color;
    if (colorChoice < 0.35) {
      // Cyan (primary) - most common
      color = smartColors[0];
    } else if (colorChoice < 0.55) {
      // Green
      color = smartColors[1];
    } else if (colorChoice < 0.7) {
      // Yellow
      color = smartColors[2];
    } else if (colorChoice < 0.8) {
      // Purple accent
      color = smartColors[3];
    } else {
      // White/neutral stars
      color = smartColors[4];
    }

    // Add subtle variation
    const variation = 0.1;
    starColors[i3] = Math.min(1, color.r + (Math.random() - 0.5) * variation);
    starColors[i3 + 1] = Math.min(
      1,
      color.g + (Math.random() - 0.5) * variation,
    );
    starColors[i3 + 2] = Math.min(
      1,
      color.b + (Math.random() - 0.5) * variation,
    );

    // Variable star sizes - smaller in center, larger at edges
    const distFromCenter = Math.sqrt(
      starPositions[i3] ** 2 + starPositions[i3 + 2] ** 2,
    );
    const sizeFactor = Math.min(1, distFromCenter / 20);
    starSizes[i] =
      GALAXY_STAR_SIZE.min +
      sizeFactor *
        (GALAXY_STAR_SIZE.max - GALAXY_STAR_SIZE.min) *
        Math.random();
  }

  starGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(starPositions, 3),
  );
  starGeometry.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
  starGeometry.setAttribute("size", new THREE.BufferAttribute(starSizes, 1));

  // Use reliable PointsMaterial for star field (SmArt precision over complexity)
  const starMaterial = new THREE.PointsMaterial({
    size: 0.04,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    sizeAttenuation: true,
    map: createCircleTexture(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  galaxyEffects.starField = new THREE.Points(starGeometry, starMaterial);
  scene.add(galaxyEffects.starField);
}

// Create orbital particles around the model with SmΔrt colors
function createOrbitalParticles() {
  const orbitalGroup = new THREE.Group();
  galaxyEffects.orbitalParticles = [];

  // SmΔrt brand colors for orbital particles
  const orbitalColors = [0x00ffff, 0x1dff00, 0xfcf20a];

  for (let i = 0; i < ORBITAL_PARTICLE_COUNT; i++) {
    const geometry = new THREE.SphereGeometry(
      0.015 + Math.random() * 0.025,
      8,
      6,
    );

    // Cycle through SmΔrt colors
    const colorIndex = i % 3;
    const material = new THREE.MeshBasicMaterial({
      color: orbitalColors[colorIndex],
      transparent: true,
      opacity: 0.6 + Math.random() * 0.3,
    });

    const particle = new THREE.Mesh(geometry, material);

    // Random orbital parameters
    const angle = (i / ORBITAL_PARTICLE_COUNT) * Math.PI * 2;
    const radius = ORBITAL_RING_RADIUS + Math.random() * 2 - 1;
    const height = Math.random() * 2 - 1;

    particle.userData.angle = angle;
    particle.userData.radius = radius;
    particle.userData.height = height;
    particle.userData.speed = 0.5 + Math.random() * 1.0;
    particle.userData.colorIndex = colorIndex;

    orbitalGroup.add(particle);
    galaxyEffects.orbitalParticles.push(particle);
  }

  scene.add(orbitalGroup);
  galaxyEffects.orbitalGroup = orbitalGroup;
}

// Create floating crystals with delta-colored wireframes
function createFloatingCrystals() {
  galaxyEffects.crystals = [];

  // Delta brand colors for wireframe strokes
  const deltaColors = [0x00ffff, 0x1dff00, 0xfcf20a]; // Cyan, Green, Yellow

  for (let i = 0; i < GALAXY_CRYSTAL_COUNT; i++) {
    // Use icosahedron geometry for triangulated sphere look
    const geometry = new THREE.IcosahedronGeometry(
      0.12 + Math.random() * 0.1,
      0,
    );

    // Assign a random delta color to this crystal
    const colorIndex = Math.floor(Math.random() * 3);
    const material = new THREE.MeshBasicMaterial({
      color: deltaColors[colorIndex],
      transparent: true,
      opacity: 0.6,
      wireframe: true,
    });

    const crystal = new THREE.Mesh(geometry, material);

    // Random position in a larger sphere
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const radius = 8 + Math.random() * 6;

    crystal.position.set(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi),
    );

    crystal.userData.floatOffset = Math.random() * Math.PI * 2;
    crystal.userData.floatSpeed = 0.5 + Math.random() * 0.5;
    crystal.userData.rotationSpeed = Math.random() * 0.02 + 0.01;
    crystal.userData.colorIndex = colorIndex; // Track current color
    crystal.userData.colorSwitchInterval = 3 + Math.random() * 2; // 3-5 seconds
    crystal.userData.lastColorSwitch = 0; // Initialize for animation loop

    scene.add(crystal);
    galaxyEffects.crystals.push(crystal);
  }
}

// Create cosmic ray streaks
function createCosmicRays() {
  galaxyEffects.cosmicRays = [];

  for (let i = 0; i < COSMIC_RAY_COUNT; i++) {
    const points = [];
    const rayLength = 20 + Math.random() * 30;

    // Random direction
    const direction = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5,
    ).normalize();

    const startPoint = direction.clone().multiplyScalar(-rayLength / 2);
    const endPoint = direction.clone().multiplyScalar(rayLength / 2);

    points.push(startPoint, endPoint);

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(Math.random() * 0.3 + 0.5, 0.8, 0.3),
      transparent: true,
      opacity: 0.2,
    });

    const ray = new THREE.Line(geometry, material);
    ray.userData.fadeSpeed = 0.5 + Math.random() * 1.0;
    ray.userData.maxOpacity = 0.2 + Math.random() * 0.3;

    scene.add(ray);
    galaxyEffects.cosmicRays.push(ray);
  }
}

// Create galaxy spiral background
function createGalaxySpiral() {
  const spiralGroup = new THREE.Group();

  for (let arm = 0; arm < GALAXY_SPIRAL_ARMS; arm++) {
    const points = [];
    const armOffset = (arm / GALAXY_SPIRAL_ARMS) * Math.PI * 2;

    for (let i = 0; i < 100; i++) {
      const t = i / 100;
      const angle = armOffset + t * Math.PI * 4;
      const radius = t * GALAXY_RADIUS;

      points.push(
        new THREE.Vector3(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius * 0.1,
          Math.sin(angle) * radius,
        ),
      );
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(0.6 + arm * 0.1, 0.7, 0.3),
      transparent: true,
      opacity: GALAXY_GLOW_INTENSITY,
    });

    const spiral = new THREE.Line(geometry, material);
    spiralGroup.add(spiral);
  }

  spiralGroup.position.set(0, 0, -15);
  scene.add(spiralGroup);
  galaxyEffects.spiralGroup = spiralGroup;
}

// Animate galaxy effects
function animateGalaxyEffects() {
  const time = Date.now() * 0.001;

  // Animate twinkling stars
  if (galaxyEffects.starField) {
    // Only update uniforms if using ShaderMaterial
    if (galaxyEffects.starField.material.uniforms) {
      galaxyEffects.starField.material.uniforms.time.value = time;
    }
    galaxyEffects.starField.rotation.y += 0.0002 * GALAXY_DRIFT_SPEED;
  }

  // Animate orbital particles
  if (galaxyEffects.orbitalParticles) {
    galaxyEffects.orbitalParticles.forEach((particle, index) => {
      const userData = particle.userData;
      userData.angle += 0.01 * ORBITAL_SPEED * userData.speed;

      particle.position.set(
        Math.cos(userData.angle) * userData.radius,
        userData.height + Math.sin(time * 2 + index) * 0.3,
        Math.sin(userData.angle) * userData.radius,
      );

      particle.rotation.x += userData.speed * 0.02;
      particle.rotation.y += userData.speed * 0.01;
    });
  }

  // Animate floating crystals with delta color switching
  if (galaxyEffects.crystals) {
    const deltaColors = [0x00ffff, 0x1dff00, 0xfcf20a]; // Cyan, Green, Yellow

    galaxyEffects.crystals.forEach((crystal, index) => {
      const userData = crystal.userData;

      // Float and rotate animation
      crystal.position.y +=
        Math.sin(time * userData.floatSpeed + userData.floatOffset) *
        CRYSTAL_FLOAT_AMPLITUDE *
        0.01;
      crystal.rotation.x += userData.rotationSpeed * CRYSTAL_ROTATION_SPEED;
      crystal.rotation.y +=
        userData.rotationSpeed * CRYSTAL_ROTATION_SPEED * 0.7;
      crystal.rotation.z +=
        userData.rotationSpeed * CRYSTAL_ROTATION_SPEED * 0.5;

      // Random color switching for wireframe strokes
      if (
        userData.colorSwitchInterval &&
        userData.lastColorSwitch !== undefined
      ) {
        if (time - userData.lastColorSwitch > userData.colorSwitchInterval) {
          // Switch to a random delta color
          const newColorIndex = Math.floor(Math.random() * 3);
          const newColor = deltaColors[newColorIndex];

          // Update the wireframe material color directly
          if (crystal.material) {
            crystal.material.color.setHex(newColor);
          }

          // Reset timer with new random interval (3-5 seconds)
          userData.lastColorSwitch = time;
          userData.colorSwitchInterval = 3 + Math.random() * 2;
        }
      }
    });
  }

  // Animate cosmic rays
  if (galaxyEffects.cosmicRays) {
    galaxyEffects.cosmicRays.forEach((ray, index) => {
      const userData = ray.userData;
      const fadePhase = Math.sin(time * userData.fadeSpeed + index * 0.5);
      ray.material.opacity =
        (fadePhase * 0.5 + 0.5) * userData.maxOpacity * COSMIC_RAY_INTENSITY;
    });
  }

  // Slowly rotate galaxy spiral
  if (galaxyEffects.spiralGroup) {
    galaxyEffects.spiralGroup.rotation.y += 0.0001 * GALAXY_DRIFT_SPEED;
    galaxyEffects.spiralGroup.rotation.z += 0.00005 * GALAXY_DRIFT_SPEED;
  }
}

// Initialize cursor glow effect
function initializeCursorGlow() {
  const cursorGlow = document.querySelector(".cursor-glow");
  if (!cursorGlow) return;

  // Desktop: follow mouse
  document.addEventListener("mousemove", (e) => {
    const targetX = e.clientX - 10;
    const targetY = e.clientY - 10;

    gsap.to(cursorGlow, {
      duration: CURSOR_GLOW_SPEED,
      x: targetX,
      y: targetY,
      ease: "power2.out",
    });
  });

  // 📱 Mobile: show glow on tap for 500ms
  if (isMobile || "ontouchstart" in window) {
    document.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) {
          const touch = e.touches[0];
          const targetX = touch.clientX - 10;
          const targetY = touch.clientY - 10;

          // Move glow to tap position and show
          gsap.to(cursorGlow, {
            duration: 0.1,
            x: targetX,
            y: targetY,
            opacity: 1,
            scale: 1.5,
            ease: "power2.out",
          });

          // Fade out after 500ms
          gsap.to(cursorGlow, {
            delay: 0.5,
            duration: 0.3,
            opacity: 0,
            scale: 0.5,
            ease: "power2.in",
          });
        }
      },
      { passive: true },
    );

    // Initially hide glow on mobile
    cursorGlow.style.opacity = "0";
  }
}

// 📱 Device Orientation Controls (tilt phone to control scene)
let deviceOrientationEnabled = false;
let deviceOrientationPermission = false;
let initialDeviceOrientation = { alpha: null, beta: null, gamma: null };

/* @tweakable Device tilt sensitivity for rotation */
const DEVICE_TILT_SENSITIVITY = 0.02;
/* @tweakable Device tilt deadzone (degrees) */
const DEVICE_TILT_DEADZONE = 5;

function initDeviceOrientationControls() {
  if (!isMobile && !("ontouchstart" in window)) return;

  // Check if DeviceOrientationEvent is supported
  if (!window.DeviceOrientationEvent) {
    console.log("📱 Device orientation not supported");
    return;
  }

  // iOS 13+ requires permission
  if (typeof DeviceOrientationEvent.requestPermission === "function") {
    // Create a button to request permission (iOS requirement)
    const permBtn = document.createElement("button");
    permBtn.id = "device-orientation-btn";
    permBtn.innerHTML = "🔄";
    permBtn.title = "Enable tilt control";
    permBtn.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            width: 44px;
            height: 44px;
            background: rgba(0, 0, 0, 0.5);
            border: 2px solid rgba(255, 255, 255, 0.3);
            border-radius: 50%;
            color: white;
            font-size: 20px;
            cursor: pointer;
            z-index: 2000;
            backdrop-filter: blur(10px);
            display: flex;
            align-items: center;
            justify-content: center;
        `;

    permBtn.addEventListener("click", async () => {
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission === "granted") {
          deviceOrientationPermission = true;
          startDeviceOrientationListening();
          permBtn.innerHTML = "✓";
          permBtn.style.borderColor = "rgba(29, 255, 0, 0.6)";
          setTimeout(() => {
            permBtn.style.display = "none";
          }, 1000);
        }
      } catch (e) {
        console.error("Device orientation permission error:", e);
      }
    });

    document.body.appendChild(permBtn);
  } else {
    // Android and older iOS - just start listening
    deviceOrientationPermission = true;
    startDeviceOrientationListening();
  }
}

function startDeviceOrientationListening() {
  window.addEventListener("deviceorientation", onDeviceOrientation, {
    passive: true,
  });
  deviceOrientationEnabled = true;
  console.log("📱 Device orientation controls enabled");
}

function onDeviceOrientation(event) {
  if (!deviceOrientationEnabled || !model || window.sceneInteractionLocked)
    return;

  const { alpha, beta, gamma } = event;

  // Store initial orientation on first reading
  if (initialDeviceOrientation.gamma === null) {
    initialDeviceOrientation = { alpha, beta, gamma };
    return;
  }

  // Calculate relative tilt from initial position
  let deltaGamma = gamma - initialDeviceOrientation.gamma; // Left/right tilt
  let deltaBeta = beta - initialDeviceOrientation.beta; // Forward/back tilt

  // Apply deadzone
  if (Math.abs(deltaGamma) < DEVICE_TILT_DEADZONE) deltaGamma = 0;
  if (Math.abs(deltaBeta) < DEVICE_TILT_DEADZONE) deltaBeta = 0;

  // Apply rotation based on tilt (gamma = left/right = rotate model)
  if (deltaGamma !== 0 && controlBarState.rotate) {
    const targetRotation =
      initialModelRotationY + deltaGamma * DEVICE_TILT_SENSITIVITY;
    const limitedRotation = Math.max(
      initialModelRotationY - ORBIT_LIMIT_Y,
      Math.min(initialModelRotationY + ORBIT_LIMIT_Y, targetRotation),
    );
    model.rotation.y += (limitedRotation - model.rotation.y) * 0.1;
  }

  // Apply zoom based on tilt (beta = forward/back = zoom in/out)
  // Disabled by default - controlled by controlBarState.tiltZoom
  if (deltaBeta !== 0 && camera && controlBarState.tiltZoom) {
    const zoomChange = deltaBeta * 0.02; // Sensitivity
    const targetZ = camera.position.z - zoomChange; // Forward = negative beta = zoom in
    const limitedZ = Math.max(1.0, Math.min(9.0, targetZ));
    camera.position.z += (limitedZ - camera.position.z) * 0.08;
  }
}

// 🎮 Mouse control state for orbit/pan/dolly
let mouseControlState = {
  isLeftDragging: false,
  isRightDragging: false,
  isMiddleDragging: false,
  lastX: 0,
  lastY: 0,
};

/* @tweakable Orbit rotation speed (radians per pixel) */
const ORBIT_SPEED = 0.003;
/* @tweakable Maximum orbit rotation in radians (limits how far you can rotate) */
const ORBIT_LIMIT_Y = Math.PI / 4; // 45 degrees max rotation
/* @tweakable Pan speed (units per pixel) */
const PAN_SPEED = 0.002;
/* @tweakable Maximum pan distance */
const PAN_LIMIT = 1.0;
/* @tweakable Middle button dolly speed */
const DOLLY_DRAG_SPEED = 0.01;

// Store initial model rotation for orbit limits
let initialModelRotationY = 0;

// Mouse button handlers for scene interactions (orbit, pan, dolly)
function onMouseDown(event) {
  // Don't start drag if clicking on UI elements
  if (event.target !== renderer.domElement) return;

  mouseControlState.lastX = event.clientX;
  mouseControlState.lastY = event.clientY;

  if (event.button === 0) {
    // Left mouse button - orbit rotation
    mouseControlState.isLeftDragging = true;
  }
  if (event.button === 1) {
    // Middle mouse button - dolly (drag up/down)
    event.preventDefault();
    mouseControlState.isMiddleDragging = true;
  }
  if (event.button === 2) {
    // Right mouse button - pan
    event.preventDefault();
    mouseControlState.isRightDragging = true;
  }
}

function onMouseUp(event) {
  if (event.button === 0) mouseControlState.isLeftDragging = false;
  if (event.button === 1) mouseControlState.isMiddleDragging = false;
  if (event.button === 2) mouseControlState.isRightDragging = false;
}

function onMouseDrag(event) {
  // 🔒 Check if scene interaction is locked
  if (window.sceneInteractionLocked) return;

  const deltaX = event.clientX - mouseControlState.lastX;
  const deltaY = event.clientY - mouseControlState.lastY;
  mouseControlState.lastX = event.clientX;
  mouseControlState.lastY = event.clientY;

  // Left drag: Orbit rotation (rotate model around Y axis)
  if (mouseControlState.isLeftDragging && model) {
    const newRotation = model.rotation.y + deltaX * ORBIT_SPEED;
    // Limit rotation range
    const limitedRotation = Math.max(
      initialModelRotationY - ORBIT_LIMIT_Y,
      Math.min(initialModelRotationY + ORBIT_LIMIT_Y, newRotation),
    );
    model.rotation.y = limitedRotation;
  }

  // Right drag: Pan (move camera target slightly)
  if (mouseControlState.isRightDragging && camera) {
    const panX = -deltaX * PAN_SPEED;
    const panY = deltaY * PAN_SPEED;
    // Limit pan range
    camera.position.x = Math.max(
      -PAN_LIMIT,
      Math.min(PAN_LIMIT, camera.position.x + panX),
    );
    camera.position.y = Math.max(
      -PAN_LIMIT,
      Math.min(PAN_LIMIT, camera.position.y + panY),
    );
  }

  // Middle drag: Dolly (zoom in/out based on vertical movement)
  if (mouseControlState.isMiddleDragging && camera) {
    const dolly = deltaY * DOLLY_DRAG_SPEED;
    const newZ = camera.position.z + dolly;
    camera.position.z = Math.max(1.0, Math.min(9.0, newZ));
    window.INITIAL_CAMERA_DISTANCE = camera.position.z;
  }
}

// Prevent context menu on right-click
function onContextMenu(event) {
  event.preventDefault();
}

// 📱 Touch Control State for mobile devices
let touchControlState = {
  isTouching: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  touchCount: 0,
  pinchStartDistance: 0,
  lastPinchDistance: 0,
  // 👆 Tap detection for raycast clicks
  touchStartTime: 0,
  totalMovement: 0,
  isTap: false,
};

// 📱 Mobile touch mode: 'rotate' (default) or 'pan' (for raycast/tap mode)
let mobileTouchMode = "rotate";
window.mobileTouchMode = mobileTouchMode;

/* @tweakable Touch rotation speed */
const TOUCH_ORBIT_SPEED = 0.004;
/* @tweakable Touch pan speed */
const TOUCH_PAN_SPEED = 0.003;
/* @tweakable Touch pinch zoom speed */
const TOUCH_PINCH_SPEED = 0.015;
/* @tweakable Max time (ms) for a touch to be considered a tap */
const TOUCH_TAP_MAX_DURATION = 300;
/* @tweakable Max movement (px) for a touch to be considered a tap */
const TOUCH_TAP_MAX_MOVEMENT = 15;

// Store initial model position for pan limits
let initialModelPositionX = 0;
let initialModelPositionY = 0;
const PAN_LIMIT_X = 1.0;
const PAN_LIMIT_Y = 0.5;

// 📱 Create mobile touch mode toggle button (square icon version)
function createMobileTouchModeToggle() {
  // Show on both mobile AND desktop for unified control
  const toggleBtn = document.createElement("button");
  toggleBtn.id = "mobile-touch-mode-toggle";
  toggleBtn.innerHTML = "🟡"; // Rotate mode = yellow
  toggleBtn.title = "Rotate Mode (swipe to rotate)";
  toggleBtn.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        width: 50px;
        height: 50px;
        background: linear-gradient(135deg, rgba(252, 242, 10, 0.9), rgba(200, 180, 0, 0.9));
        border: 3px solid rgba(255, 255, 255, 0.6);
        border-radius: 12px;
        color: white;
        font-size: 24px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2000;
        box-shadow: 
            0 0 20px rgba(252, 242, 10, 0.6),
            0 0 40px rgba(252, 242, 10, 0.3),
            0 4px 15px rgba(0, 0, 0, 0.4),
            inset 0 2px 4px rgba(255, 255, 255, 0.3);
        transition: all 0.3s ease;
        backdrop-filter: blur(10px);
        text-shadow: 0 0 10px rgba(255, 255, 255, 0.8);
    `;

  toggleBtn.addEventListener("click", () => {
    mobileTouchMode = mobileTouchMode === "rotate" ? "pan" : "rotate";
    window.mobileTouchMode = mobileTouchMode;
    updateControlBarActiveState();

    if (mobileTouchMode === "pan") {
      toggleBtn.innerHTML = "🟩"; // Pan/tap mode = green
      toggleBtn.style.background =
        "linear-gradient(135deg, rgba(29, 255, 0, 0.9), rgba(20, 180, 0, 0.9))";
      toggleBtn.style.boxShadow = `
                0 0 20px rgba(29, 255, 0, 0.6),
                0 0 40px rgba(29, 255, 0, 0.3),
                0 4px 15px rgba(0, 0, 0, 0.4),
                inset 0 2px 4px rgba(255, 255, 255, 0.3)
            `;
      toggleBtn.title = "Pan Mode (drag to pan, tap to click)";
    } else {
      toggleBtn.innerHTML = "🟡"; // Rotate mode = yellow
      toggleBtn.style.background =
        "linear-gradient(135deg, rgba(252, 242, 10, 0.9), rgba(200, 180, 0, 0.9))";
      toggleBtn.style.boxShadow = `
                0 0 20px rgba(252, 242, 10, 0.6),
                0 0 40px rgba(252, 242, 10, 0.3),
                0 4px 15px rgba(0, 0, 0, 0.4),
                inset 0 2px 4px rgba(255, 255, 255, 0.3)
            `;
      toggleBtn.title = "Rotate Mode (swipe to rotate)";
    }

    console.log("📱 Touch mode:", mobileTouchMode);
  });

  document.body.appendChild(toggleBtn);
  console.log("📱 Mobile touch mode toggle created");
}

// 🎮 Control bar state - track which controls are active
const controlBarState = {
  zoom: true,
  rotate: true,
  pan: true,
  tiltZoom: false, // Disabled by default on mobile (too complicated)
  mobilePinchZoom: false, // Disabled by default on mobile - toggle via zoom icon
};

// 🎮 Create minimalist 3-cell control bar (icons + bars only, no container)
function createControlBar() {
  const controlBar = document.createElement("div");
  controlBar.id = "smart-control-bar";
  controlBar.innerHTML = `
        <div class="control-cell" data-control="zoom">
            <div class="control-icon" title="Click to toggle zoom">🔷</div>
            <input type="range" class="control-slider" id="zoom-slider" min="1" max="9" step="0.1" value="7.5">
        </div>
        <div class="control-cell" data-control="rotate">
            <div class="control-icon" title="Click to toggle rotation">🟡</div>
            <input type="range" class="control-slider" id="rotate-slider" min="-45" max="45" step="1" value="0">
        </div>
        <div class="control-cell" data-control="pan">
            <div class="control-icon" title="Click to toggle pan">🟩</div>
            <input type="range" class="control-slider" id="pan-slider" min="-100" max="100" step="1" value="0">
        </div>
    `;

  // Minimal inline styles - positioning handled in CSS for media query support
  controlBar.style.cssText = `
        position: fixed;
        display: flex;
        background: transparent;
        border: none;
        padding: 0;
        z-index: 1999;
    `;

  // Add minimalist styles
  const style = document.createElement("style");
  style.textContent = `
        /* Mobile default: horizontal bottom center */
        #smart-control-bar {
            bottom: 25px;
            left: 50%;
            right: auto;
            top: auto;
            transform: translateX(-50%);
            flex-direction: row;
            gap: 20px;
            max-width: 380px;
            width: 85%;
        }
        
        #smart-control-bar .control-cell {
            flex: 1;
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 8px;
            padding: 0;
            background: transparent;
            transition: opacity 0.3s ease;
        }
        
        /* Disabled state for control cells */
        #smart-control-bar .control-cell.disabled {
            opacity: 0.3;
            pointer-events: none;
        }
        #smart-control-bar .control-cell.disabled .control-icon {
            pointer-events: auto;
            cursor: pointer;
        }
        
        #smart-control-bar .control-icon {
            font-size: 18px;
            filter: drop-shadow(0 0 8px currentColor);
            flex-shrink: 0;
            cursor: pointer;
            transition: transform 0.2s ease, filter 0.2s ease;
            user-select: none;
        }
        
        #smart-control-bar .control-icon:hover {
            transform: scale(1.2);
        }
        
        #smart-control-bar .control-icon:active {
            transform: scale(0.9);
        }
        
        /* Disabled icon style */
        #smart-control-bar .control-cell.disabled .control-icon {
            filter: grayscale(1) brightness(0.5);
            opacity: 0.5;
        }
        
        #smart-control-bar .control-slider {
            width: 100%;
            height: 6px;
            -webkit-appearance: none;
            appearance: none;
            background: rgba(255, 255, 255, 0.15);
            border-radius: 3px;
            outline: none;
            cursor: pointer;
        }
        
        /* Zoom slider - cyan glow */
        #smart-control-bar .control-cell[data-control="zoom"] .control-slider {
            box-shadow: 0 0 10px rgba(0, 255, 255, 0.4), 0 0 20px rgba(0, 255, 255, 0.2);
        }
        #smart-control-bar .control-cell[data-control="zoom"] .control-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #00ffff, #0088aa);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(0, 255, 255, 0.8), 0 0 25px rgba(0, 255, 255, 0.4);
        }
        #smart-control-bar .control-cell[data-control="zoom"] .control-slider::-moz-range-thumb {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #00ffff, #0088aa);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(0, 255, 255, 0.8), 0 0 25px rgba(0, 255, 255, 0.4);
        }
        
        /* Rotate slider - yellow glow */
        #smart-control-bar .control-cell[data-control="rotate"] .control-slider {
            box-shadow: 0 0 10px rgba(252, 242, 10, 0.4), 0 0 20px rgba(252, 242, 10, 0.2);
        }
        #smart-control-bar .control-cell[data-control="rotate"] .control-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #fcf20a, #c8b800);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(252, 242, 10, 0.8), 0 0 25px rgba(252, 242, 10, 0.4);
        }
        #smart-control-bar .control-cell[data-control="rotate"] .control-slider::-moz-range-thumb {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #fcf20a, #c8b800);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(252, 242, 10, 0.8), 0 0 25px rgba(252, 242, 10, 0.4);
        }
        
        /* Pan slider - green glow */
        #smart-control-bar .control-cell[data-control="pan"] .control-slider {
            box-shadow: 0 0 10px rgba(29, 255, 0, 0.4), 0 0 20px rgba(29, 255, 0, 0.2);
        }
        #smart-control-bar .control-cell[data-control="pan"] .control-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #1dff00, #14b400);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(29, 255, 0, 0.8), 0 0 25px rgba(29, 255, 0, 0.4);
        }
        #smart-control-bar .control-cell[data-control="pan"] .control-slider::-moz-range-thumb {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: linear-gradient(135deg, #1dff00, #14b400);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 12px rgba(29, 255, 0, 0.8), 0 0 25px rgba(29, 255, 0, 0.4);
        }
        
        /* Hide toggle button completely */
        #mobile-touch-mode-toggle {
            display: none !important;
        }
        
        /* Desktop: vertical bar on center-right of screen, sliders rotated 90° */
        @media (min-width: 768px) {
            #smart-control-bar {
                bottom: auto;
                left: auto;
                right: 50px;
                top: 50%;
                transform: translateY(-50%);
                flex-direction: column;
                gap: 30px;
                width: auto;
                max-width: none;
            }
            
            #smart-control-bar .control-cell {
                flex-direction: column;
                gap: 8px;
            }
            
            #smart-control-bar .control-slider {
                width: 80px;
                transform: rotate(-90deg);
                transform-origin: center center;
            }
        }
        
        /* Tablet: slightly larger horizontal */
        @media (min-width: 500px) and (max-width: 767px) {
            #smart-control-bar {
                max-width: 420px;
                gap: 25px;
            }
        }
    `;
  document.head.appendChild(style);
  document.body.appendChild(controlBar);

  // Setup slider handlers
  const zoomSlider = controlBar.querySelector("#zoom-slider");
  const rotateSlider = controlBar.querySelector("#rotate-slider");
  const panSlider = controlBar.querySelector("#pan-slider");

  // Zoom slider (inverted: high value = zoomed in, low = zoomed out)
  zoomSlider.addEventListener("input", (e) => {
    if (camera && controlBarState.zoom) {
      // Invert: slider 1-9 maps to camera.z 9-1 (higher zoom = closer)
      camera.position.z = 10 - parseFloat(e.target.value);
      window.INITIAL_CAMERA_DISTANCE = camera.position.z;
    }
  });

  // Rotate slider
  rotateSlider.addEventListener("input", (e) => {
    if (model && controlBarState.rotate) {
      const degrees = parseFloat(e.target.value);
      model.rotation.y = initialModelRotationY + (degrees * Math.PI) / 180;
    }
  });

  // Pan slider (horizontal pan)
  panSlider.addEventListener("input", (e) => {
    if (model && controlBarState.pan) {
      const panValue = parseFloat(e.target.value) / 100; // -1 to 1
      model.position.x = initialModelPositionX + panValue * PAN_LIMIT_X;
    }
  });

  // Tap on icon to toggle control on/off
  controlBar.querySelectorAll(".control-cell").forEach((cell) => {
    cell.querySelector(".control-icon").addEventListener("click", (e) => {
      e.stopPropagation();
      const control = cell.dataset.control;

      // Toggle the control state
      controlBarState[control] = !controlBarState[control];

      // Update visual state
      if (controlBarState[control]) {
        cell.classList.remove("disabled");
      } else {
        cell.classList.add("disabled");
        // Reset slider to default when disabled
        const slider = cell.querySelector(".control-slider");
        if (control === "zoom") {
          slider.value = 3.5;
          if (camera) camera.position.z = 3.5;
        } else if (control === "rotate") {
          slider.value = 0;
          if (model) model.rotation.y = initialModelRotationY;
        } else if (control === "pan") {
          slider.value = 0;
          if (model) model.position.x = initialModelPositionX;
        }
      }

      // Visual feedback - flash the icon
      const icon = cell.querySelector(".control-icon");
      icon.style.transform = "scale(1.3)";
      setTimeout(() => {
        icon.style.transform = "";
      }, 200);
    });
  });

  console.log("🎮 Minimalist control bar created");

  // Create mobile left-side vertical zoom slider (only on mobile)
  if (isMobile || window.innerWidth <= 768) {
    createMobileZoomSlider();
  }
}

// 📱 Create mobile left-side vertical zoom slider
function createMobileZoomSlider() {
  const mobileZoom = document.createElement("div");
  mobileZoom.id = "mobile-zoom-slider";
  mobileZoom.innerHTML = `
        <div class="mobile-zoom-icon">🔷</div>
        <input type="range" class="mobile-zoom-range" id="mobile-zoom-range" min="1" max="9" step="0.1" value="7.5" orient="vertical">
    `;

  // Add styles - slider hidden by default, shown on icon click
  const style = document.createElement("style");
  style.textContent = `
        #mobile-zoom-slider {
            position: fixed;
            left: 15px;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            z-index: 1999;
            padding: 10px 5px;
            background: rgba(0, 0, 0, 0.3);
            border-radius: 20px;
            backdrop-filter: blur(5px);
        }
        
        #mobile-zoom-slider .mobile-zoom-icon {
            font-size: 20px;
            filter: drop-shadow(0 0 10px rgba(0, 255, 255, 0.8));
            cursor: pointer;
        }
        
        #mobile-zoom-slider .mobile-zoom-range {
            width: 30px;
            height: 120px;
            writing-mode: vertical-lr;
            direction: rtl;
            background: rgba(255, 255, 255, 0.15);
            border-radius: 15px;
            outline: none;
            cursor: pointer;
            /* Hidden by default - click icon to show */
            display: none;
        }
        
        #mobile-zoom-slider.expanded .mobile-zoom-range {
            display: block;
        }
        
        #mobile-zoom-slider .mobile-zoom-range::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 24px;
            height: 24px;
            border-radius: 50%;
            background: linear-gradient(135deg, #00ffff, #0088aa);
            border: 2px solid rgba(255, 255, 255, 0.8);
            cursor: grab;
            box-shadow: 0 0 15px rgba(0, 255, 255, 0.8);
        }
        
        /* Hide on desktop */
        @media (min-width: 769px) {
            #mobile-zoom-slider {
                display: none;
            }
        }
    `;
  document.head.appendChild(style);
  document.body.appendChild(mobileZoom);

  // Zoom slider handler (inverted: high value = zoomed in)
  const zoomRange = mobileZoom.querySelector("#mobile-zoom-range");
  zoomRange.addEventListener("input", (e) => {
    if (camera && controlBarState.zoom) {
      // Invert: slider 1-9 maps to camera.z 9-1
      camera.position.z = 10 - parseFloat(e.target.value);
      window.INITIAL_CAMERA_DISTANCE = camera.position.z;
      // Sync with main zoom slider
      const mainZoomSlider = document.getElementById("zoom-slider");
      if (mainZoomSlider) mainZoomSlider.value = e.target.value;
    }
  });

  // Icon click to toggle slider visibility (expand/collapse) + enable pinch zoom
  mobileZoom
    .querySelector(".mobile-zoom-icon")
    .addEventListener("click", () => {
      mobileZoom.classList.toggle("expanded");
      const isExpanded = mobileZoom.classList.contains("expanded");
      const icon = mobileZoom.querySelector(".mobile-zoom-icon");

      // Toggle pinch zoom when slider is visible
      controlBarState.mobilePinchZoom = isExpanded;

      if (isExpanded) {
        icon.style.filter = "drop-shadow(0 0 15px rgba(0, 255, 255, 1))";
        icon.title = "Pinch zoom ON - click to disable";
      } else {
        icon.style.filter = "drop-shadow(0 0 8px rgba(0, 255, 255, 0.5))";
        icon.title = "Pinch zoom OFF - click to enable";
      }
    });

  console.log(
    "📱 Mobile zoom slider created (collapsed by default, pinch zoom off)",
  );
}

// Update control bar active state (highlight active icon)
function updateControlBarActiveState() {
  const controlBar = document.getElementById("smart-control-bar");
  if (!controlBar) return;

  controlBar.querySelectorAll(".control-cell").forEach((cell) => {
    const icon = cell.querySelector(".control-icon");
    if (cell.dataset.control === mobileTouchMode) {
      icon.style.transform = "scale(1.3)";
      icon.style.filter = "drop-shadow(0 0 15px currentColor)";
    } else {
      icon.style.transform = "scale(1)";
      icon.style.filter = "drop-shadow(0 0 8px currentColor)";
    }
  });
}

// Sync sliders with current state (call in animate loop occasionally)
function syncControlBarSliders() {
  const zoomSlider = document.getElementById("zoom-slider");
  const rotateSlider = document.getElementById("rotate-slider");
  const panSlider = document.getElementById("pan-slider");

  if (zoomSlider && camera) {
    // Invert: camera.z → slider value (10 - z)
    zoomSlider.value = 10 - camera.position.z;
  }
  if (rotateSlider && model) {
    const degrees =
      ((model.rotation.y - initialModelRotationY) * 180) / Math.PI;
    rotateSlider.value = Math.max(-45, Math.min(45, degrees));
  }
  if (panSlider && model) {
    const panValue =
      ((model.position.x - initialModelPositionX) / PAN_LIMIT_X) * 100;
    panSlider.value = Math.max(-100, Math.min(100, panValue));
  }
}

// Get distance between two touch points
function getTouchDistance(touch1, touch2) {
  const dx = touch1.clientX - touch2.clientX;
  const dy = touch1.clientY - touch2.clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

// Touch start handler
function onTouchStart(event) {
  // Don't prevent default for single touch - allow normal click events to fire
  // Only prevent for multi-touch (pinch zoom)
  if (event.touches.length > 1) {
    event.preventDefault();
  }

  touchControlState.touchCount = event.touches.length;
  touchControlState.touchStartTime = Date.now();
  touchControlState.totalMovement = 0;
  touchControlState.isTap = true; // Assume tap until proven otherwise

  if (event.touches.length === 1) {
    // Single finger - prepare for rotation or tap
    touchControlState.isTouching = true;
    touchControlState.startX = event.touches[0].clientX;
    touchControlState.startY = event.touches[0].clientY;
    touchControlState.lastX = event.touches[0].clientX;
    touchControlState.lastY = event.touches[0].clientY;
  } else if (event.touches.length === 2) {
    // Two fingers - prepare for pinch zoom
    touchControlState.isTap = false; // Multi-touch is never a tap
    touchControlState.pinchStartDistance = getTouchDistance(
      event.touches[0],
      event.touches[1],
    );
    touchControlState.lastPinchDistance = touchControlState.pinchStartDistance;
  }
}

// Touch move handler
function onTouchMove(event) {
  // 🔒 Check if scene interaction is locked
  if (window.sceneInteractionLocked) return;

  if (event.touches.length === 1 && touchControlState.isTouching && model) {
    // Track movement for tap detection
    const deltaX = event.touches[0].clientX - touchControlState.lastX;
    const deltaY = event.touches[0].clientY - touchControlState.lastY;
    const movement = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    touchControlState.totalMovement += movement;

    // If moved too much, it's not a tap anymore
    if (touchControlState.totalMovement > TOUCH_TAP_MAX_MOVEMENT) {
      touchControlState.isTap = false;
      // Prevent default for both rotate and pan modes
      event.preventDefault();
    }

    touchControlState.lastX = event.touches[0].clientX;
    touchControlState.lastY = event.touches[0].clientY;

    // Only apply movement if not a tap (moved enough)
    if (!touchControlState.isTap) {
      if (mobileTouchMode === "rotate") {
        // Rotate model
        const newRotation = model.rotation.y + deltaX * TOUCH_ORBIT_SPEED;
        const limitedRotation = Math.max(
          initialModelRotationY - ORBIT_LIMIT_Y,
          Math.min(initialModelRotationY + ORBIT_LIMIT_Y, newRotation),
        );
        model.rotation.y = limitedRotation;
      } else if (mobileTouchMode === "pan") {
        // Pan model (move X and Y)
        const newPosX = model.position.x + deltaX * TOUCH_PAN_SPEED;
        const newPosY = model.position.y - deltaY * TOUCH_PAN_SPEED; // Invert Y for natural feel

        // Apply limits
        model.position.x = Math.max(
          initialModelPositionX - PAN_LIMIT_X,
          Math.min(initialModelPositionX + PAN_LIMIT_X, newPosX),
        );
        model.position.y = Math.max(
          initialModelPositionY - PAN_LIMIT_Y,
          Math.min(initialModelPositionY + PAN_LIMIT_Y, newPosY),
        );
      }
    }
  } else if (
    event.touches.length === 2 &&
    camera &&
    controlBarState.mobilePinchZoom
  ) {
    event.preventDefault();
    // Two finger pinch zoom (only when enabled via icon)
    const currentDistance = getTouchDistance(
      event.touches[0],
      event.touches[1],
    );
    const pinchDelta = currentDistance - touchControlState.lastPinchDistance;
    touchControlState.lastPinchDistance = currentDistance;

    // Zoom in/out based on pinch
    const zoomDelta = pinchDelta * TOUCH_PINCH_SPEED;
    const newZ = camera.position.z - zoomDelta; // Pinch in = zoom in (decrease Z)
    camera.position.z = Math.max(1.0, Math.min(9.0, newZ));
    window.INITIAL_CAMERA_DISTANCE = camera.position.z;
    // Sync mobile slider (inverted)
    const mobileSlider = document.getElementById("mobile-zoom-range");
    if (mobileSlider) mobileSlider.value = 10 - camera.position.z;
  }
}

// Touch end handler
function onTouchEnd(event) {
  const touchDuration = Date.now() - touchControlState.touchStartTime;

  // 👆 Check if this was a tap (quick touch with minimal movement)
  if (
    event.touches.length === 0 &&
    touchControlState.touchCount === 1 &&
    touchControlState.isTap &&
    touchDuration < TOUCH_TAP_MAX_DURATION &&
    touchControlState.totalMovement < TOUCH_TAP_MAX_MOVEMENT
  ) {
    // This is a tap! Perform raycast click
    console.log("📱 Touch tap detected - performing raycast");
    performTouchRaycast(touchControlState.startX, touchControlState.startY);
  }

  if (event.touches.length === 0) {
    touchControlState.isTouching = false;
    touchControlState.touchCount = 0;
    touchControlState.isTap = false;
  } else if (event.touches.length === 1) {
    // Switched from pinch to single touch
    touchControlState.lastX = event.touches[0].clientX;
    touchControlState.lastY = event.touches[0].clientY;
    touchControlState.touchStartTime = Date.now();
    touchControlState.totalMovement = 0;
    touchControlState.isTap = true;
  }
}

// 👆 Perform raycast from touch coordinates (same as click)
function performTouchRaycast(clientX, clientY) {
  if (!renderer || !camera || !model) return;

  const rect = renderer.domElement.getBoundingClientRect();
  const touchMouse = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );

  raycaster.setFromCamera(touchMouse, camera);
  const allHits = raycaster.intersectObject(model, true);

  // Filter out hidden meshes
  const hits = allHits.filter((hit) => {
    let obj = hit.object;
    while (obj) {
      if (!obj.visible) return false;
      obj = obj.parent;
    }
    return true;
  });

  if (hits.length === 0) {
    console.log("📱 No mesh hit on tap");
    return;
  }

  // Create a synthetic click event for the existing handler
  const syntheticEvent = {
    clientX: clientX,
    clientY: clientY,
  };

  // Call the existing click handler
  onCanvasClick(syntheticEvent);
}

// Setup dynamic lighting
export function setupDynamicLights() {
  const lightColors = [
    0xff3366, 0x33ff66, 0x3366ff, 0xff6633, 0x6633ff, 0x33ffff,
  ];

  for (let i = 0; i < 3; i++) {
    const pointLight = new THREE.PointLight(lightColors[i], 0.3, 10);
    pointLight.position.set(
      Math.sin(i * 2) * 3,
      Math.cos(i * 2) * 2 + 1,
      Math.sin(i * 3) * 2,
    );
    scene.add(pointLight);
    dynamicLights.push(pointLight);
  }
}

// Animate dynamic lights
export function animateDynamicLights() {
  const time = Date.now() * 0.001;

  dynamicLights.forEach((light, index) => {
    if (index === CURSOR_FOLLOWING_LIGHT_INDEX) {
      // Make the first light follow cursor smoothly
      light.position.lerp(
        new THREE.Vector3(
          cursorFollowTarget.x,
          cursorFollowTarget.y,
          cursorFollowTarget.z,
        ),
        CURSOR_FOLLOWING_LERP_SPEED,
      );
    } else {
      // Keep other lights animating as before
      light.position.x = Math.sin(time + index * 2) * 3;
      light.position.y = Math.cos(time + index * 1.5) * 2 + 1;
      light.position.z = Math.sin(time + index * 3) * 2;
      light.intensity = 0.2 + Math.sin(time * 2 + index) * 0.1;
    }
  });
}

export function loadPanelsModel() {
  const loader = new GLTFLoader();
  loader.load(
    "assets/Panels-support.glb",
    (gltf) => {
      model = gltf.scene;
      scene.add(model);

      // 🎬 Setup GLB Animation Mixer for baked animations (logo color cycling)
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach((clip) => {
          const action = mixer.clipAction(clip);
          action.play();
        });
      }

      // Ensure Header_Material is visible and hide specific panels by default
      model.traverse((mesh) => {
        if (mesh.isMesh) {
          if (mesh.material && mesh.material.name === "Header_Material") {
            mesh.visible = true;
          }

          // 🙈 Panels hidden by default
          if (
            mesh.name === "Bottom_info_panel1" ||
            mesh.name === "Left_info_panel1" ||
            mesh.name === "Right_info_panel1" ||
            mesh.name === "Right_Perpendicular_modal_panel1" ||
            mesh.name === "Left_Perpendicular_modal_panel1"
          ) {
            mesh.visible = false;
          }

          // 🙈 Close button hidden by default
          if (mesh.name === "Left_info_panel1_btn_close") {
            mesh.visible = false;
          }
        }
      });

      // 🔘 Apply button visibility from JSON display-btn* fields
      if (window.linkData) {
        applyButtonVisibility(model, window.linkData);
      }

      startWheelThumbs();
      // Find the Wheel_2-5 mesh for centering
      let targetMesh = null;
      model.traverse((mesh) => {
        if (mesh.name === "Wheel_2-5") {
          targetMesh = mesh;
        }
      });

      // Scale based on overall model size
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      /* @tweakable GLB model scale multiplier */
      const scale = 4.0 / maxDim;
      model.scale.setScalar(scale);

      // Center the model based on Wheel_2-5 if found, otherwise use overall center
      if (targetMesh) {
        const targetBox = new THREE.Box3().setFromObject(targetMesh);
        const targetCenter = targetBox.getCenter(new THREE.Vector3());
        /* @tweakable horizontal centering offset for Wheel_2-5 */
        const horizontalOffset = 0.0;
        /* @tweakable vertical centering offset for Wheel_2-5 */
        const verticalOffset = 0.0;
        targetCenter.x += horizontalOffset;
        targetCenter.y += verticalOffset;
        model.position.copy(targetCenter.multiplyScalar(-scale));
      } else {
        // Fallback to overall center if Wheel_2-5 not found
        const center = box.getCenter(new THREE.Vector3());
        model.position.copy(center.multiplyScalar(-scale));
      }

      // Zoom transition from far away (20 → 3.5)
      gsap.to(camera.position, {
        duration: window.ZOOM_TRANSITION_DURATION,
        z: window.INITIAL_CAMERA_DISTANCE,
        ease: "power2.out",
        onComplete: () => {
          signalModelReady();
        },
      });

      isModelLoaded = true;

      // Store model reference globally for texture swapping
      window.panelModel = model;

      // Capture initial model rotation for orbit limits
      initialModelRotationY = model.rotation.y;

      // Capture initial model position for pan limits
      initialModelPositionX = model.position.x;
      initialModelPositionY = model.position.y;

      // Preload button textures for runtime swapping
      preloadButtonTextures();

      // Listen for fullscreen changes to swap button texture
      document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement) {
          swapButtonTexture("Header_btn2", buttonTextures.smallscreen);
        } else {
          swapButtonTexture("Header_btn2", buttonTextures.fullscreen);
        }
      });

      // Add click listener after model loads
      renderer.domElement.addEventListener("click", onCanvasClick);

      // Add mouse wheel zoom (limited 2 to 6)
      renderer.domElement.addEventListener("wheel", onMouseWheel, {
        passive: false,
      });

      // 📱 Add touch controls for mobile
      if (isMobile || "ontouchstart" in window) {
        renderer.domElement.addEventListener("touchstart", onTouchStart, {
          passive: false,
        });
        renderer.domElement.addEventListener("touchmove", onTouchMove, {
          passive: false,
        });
        renderer.domElement.addEventListener("touchend", onTouchEnd, {
          passive: false,
        });
        renderer.domElement.addEventListener("touchcancel", onTouchEnd, {
          passive: false,
        });

        console.log("📱 Touch controls enabled");
      }

      // 🎮 Create control bar (works on mobile + desktop)
      createControlBar();

      // 📱 Also create toggle button as fallback (hidden when control bar visible)
      createMobileTouchModeToggle();

      // 📱 Initialize device orientation controls (tilt to rotate)
      initDeviceOrientationControls();

      // 🎨 Start 3D logo color cycling animation (blue → green → yellow)
      init3DLogoColorCycling(model);
    },
    undefined,
    (error) => {
      console.error("Error loading panels model:", error);
      signalModelReady(); // Still hide loading on error
    },
  );
}

// 🎨 3D Logo Color Cycling Animation
// Cycles visibility of blue_74, green_74, yellow_74 meshes in the GLB (1.5s per color, 4.5s cycle)
// These are the panel logo color variants from Blender
let logoColorGroups = { blue: [], green: [], yellow: [] };
let logoColorCycleInterval = null;

function init3DLogoColorCycling(model) {
  // Reset groups (in case of re-init)
  logoColorGroups = { blue: [], green: [], yellow: [] };

  // Find meshes specifically for logo color cycling
  // Target: blue_74, green_74, yellow_74 (Blender naming convention)
  model.traverse((obj) => {
    if (obj.isMesh || obj.isGroup) {
      const nameLower = obj.name.toLowerCase();

      // Match blue_*, green_*, yellow_* patterns (the _74 is Blender's suffix)
      if (nameLower.startsWith("blue_") || nameLower === "blue") {
        logoColorGroups.blue.push(obj);
        console.log("🎨 Logo color mesh (blue):", obj.name);
      } else if (nameLower.startsWith("green_") || nameLower === "green") {
        logoColorGroups.green.push(obj);
        console.log("🎨 Logo color mesh (green):", obj.name);
      } else if (nameLower.startsWith("yellow_") || nameLower === "yellow") {
        logoColorGroups.yellow.push(obj);
        console.log("🎨 Logo color mesh (yellow):", obj.name);
      }
    }
  });

  const blueCount = logoColorGroups.blue.length;
  const greenCount = logoColorGroups.green.length;
  const yellowCount = logoColorGroups.yellow.length;
  const totalCount = blueCount + greenCount + yellowCount;

  console.log(
    `🎨 Logo color groups: blue=${blueCount}, green=${greenCount}, yellow=${yellowCount}`,
  );

  if (totalCount === 0) {
    console.log("🎨 No logo color meshes found - skipping color cycling");
    return;
  }

  // Initial state: blue visible, others hidden
  setLogoColorVisibility("blue");

  // Cycle colors every 1.5 seconds (matches SVG loading animation)
  let colorIndex = 0;
  const colors = ["blue", "green", "yellow"];

  // Clear any existing interval
  if (logoColorCycleInterval) {
    clearInterval(logoColorCycleInterval);
  }

  logoColorCycleInterval = setInterval(() => {
    colorIndex = (colorIndex + 1) % 3;
    setLogoColorVisibility(colors[colorIndex]);
  }, 1500);
}

function setLogoColorVisibility(activeColor) {
  const colors = ["blue", "green", "yellow"];
  colors.forEach((color) => {
    const isActive = color === activeColor;
    logoColorGroups[color].forEach((obj) => {
      obj.visible = isActive;
    });
  });
}

// Hide loading overlay
let modelReadyToHide = false;
let animationComplete = false;

function checkAndHideLoadingOverlay() {
  if (modelReadyToHide && animationComplete) {
    hideLoadingOverlay();
  }
}

function hideLoadingOverlay() {
  const loadingOverlay = document.getElementById("loading-overlay");
  if (loadingOverlay) {
    loadingOverlay.classList.add("hidden");
    setTimeout(() => {
      loadingOverlay.style.display = "none";
      // Stop the group animation when overlay is hidden
      if (window.loadingGroupAnimationInterval) {
        clearInterval(window.loadingGroupAnimationInterval);
        window.loadingGroupAnimationInterval = null;
      }
    }, 1000);
  }
}

// Listen for loading animation complete event
window.addEventListener("loadingAnimationComplete", () => {
  animationComplete = true;
  checkAndHideLoadingOverlay();
});

// Helper to signal model is ready
function signalModelReady() {
  modelReadyToHide = true;
  checkAndHideLoadingOverlay();
}

// Window resize handler with responsive adjustments
function onWindowResize() {
  const aspectRatio = window.innerWidth / window.innerHeight;
  const isPortrait = aspectRatio < 1;

  // 📱 Responsive FOV adjustment
  const baseFOV = 35;
  camera.fov = isPortrait ? baseFOV * 1.3 : baseFOV;
  camera.aspect = aspectRatio;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);

  // 📐 Resize CSS3D renderer too
  if (rendererCSS3D) {
    rendererCSS3D.setSize(window.innerWidth, window.innerHeight);
  }

  // Update mobile detection on resize (orientation change)
  isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    ) || isPortrait;
}

// Animation loop
let frameCount = 0;
function animate() {
  requestAnimationFrame(animate);
  frameCount++;

  // 🎬 Update GLB Animation Mixer (for logo color cycling etc.)
  if (mixer) {
    const delta = clock.getDelta();
    mixer.update(delta);
  }

  // Animate dynamic lights
  animateDynamicLights();

  // Animate galaxy effects
  animateGalaxyEffects();

  // 📐 Sync CSS3D panel with mesh position (for scene rotation)
  syncCSS3DWithMesh();

  updateWheelThumbs();
  // 🎮 Sync control bar sliders every 10 frames (performance optimization)
  if (frameCount % 10 === 0) {
    syncControlBarSliders();
  }

  renderer.render(scene, camera);

  // 📐 Render CSS3D layer (if active)
  if (rendererCSS3D) {
    rendererCSS3D.render(scene, camera);
  }
}

// Mouse move handler for cursor firefly
function onMouseMove(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  const mouseNDC = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );

  // Calculate target position for cursor light
  const targetPosition = new THREE.Vector3(
    mouseNDC.x * CURSOR_POSITION_MULTIPLIERS.x,
    mouseNDC.y * CURSOR_POSITION_MULTIPLIERS.y,
    CURSOR_POSITION_MULTIPLIERS.z,
  );

  // Update cursor follow target for dynamic light
  cursorFollowTarget.x = targetPosition.x;
  cursorFollowTarget.y = targetPosition.y;
  cursorFollowTarget.z = targetPosition.z;

  // Lerp cursor light position toward target
  if (cursorLight) {
    cursorLight.position.lerp(targetPosition, CURSOR_LERP_SPEED);
  }
}

// Load and setup data
export async function initializeApp() {
  try {
    // Initialize 3D scene
    initThreeJS();

    // Initialize Spatial Audio System
    initSpatialAudio();

    // Initialize Welcome System (TTS + Bottom Arrow)
    initWelcomeSystem();

    // Load collection data
    await loadCollectionData();
  } catch (error) {
    console.error("Error initializing app:", error);
  }
}

// Make functions globally available
window.closeModal = closeModal;

// Auto-initialize when module loads
document.addEventListener("DOMContentLoaded", () => {
  // Apply theme transformations first
  initThemeTransform();

  // NOTE: Loading logo animation is now handled by the inline script in index.html <head>
  // It controls both logo-a and logo-b in sync with favicon and title text
  // initLoadingLogoGroupAnimation(); // DISABLED - duplicate, causes extra color flash

  // Setup title click handler for active app display
  setupTitleClickHandler();

  // Then initialize app
  initializeApp();
});

// Setup click handler on header title to show active app
function setupTitleClickHandler() {
  const logoText = document.getElementById("glb-logo-text");
  const subtitle = document.getElementById("glb-subtitle");

  if (logoText) {
    logoText.addEventListener("click", () => {
      if (activeAppId && APP_DISPLAY_NAMES[activeAppId]) {
        // Show active app name
        const appName = APP_DISPLAY_NAMES[activeAppId];
        logoText.textContent = appName;
        if (subtitle) subtitle.textContent = "Currently Active";

        // 🗣️ TTS: Speak the active app name
        speakShort(appName);

        // Return to default after 3 seconds
        setTimeout(() => {
          logoText.textContent = "SmArt Collection Portal";
          if (subtitle) subtitle.textContent = "Interactive 3D Portal";
        }, 3000);
      } else {
        // No active app - show hint
        logoText.textContent = "No App Active";
        if (subtitle) subtitle.textContent = "Click a wheel to open an app";

        // 🗣️ TTS: Speak hint
        speakShort("No app active");

        setTimeout(() => {
          logoText.textContent = "SmArt Collection Portal";
          if (subtitle) subtitle.textContent = "Interactive 3D Portal";
        }, 2000);
      }
    });
  }
}

// Initialize loading logo group visibility animation - cycles through 3 color groups
function initLoadingLogoGroupAnimation() {
  // Get the inline SVG element
  const logoBSvg = document.querySelector(".loading-logo-b");

  if (!logoBSvg) {
    console.warn("Loading logo B SVG not found for group animation");
    return;
  }

  // Get the 3 color groups from the inline SVG
  const blueGroup = logoBSvg.querySelector("#blue");
  const greenGroup = logoBSvg.querySelector("#green");
  const yellowGroup = logoBSvg.querySelector("#yellow");

  if (!blueGroup || !greenGroup || !yellowGroup) {
    console.warn("Color groups not found in loading logo SVG");
    return;
  }

  // Animation settings: 3 colors, 1.5s each = 4.5s total cycle
  const cycleDuration = 4500; // 4.5 seconds total
  const colorDuration = cycleDuration / 3; // 1.5s per color

  // Initial state: show blue, hide others
  blueGroup.style.opacity = "1";
  greenGroup.style.opacity = "0";
  yellowGroup.style.opacity = "0";

  // Start animation cycle
  const startTime = Date.now();

  window.loadingColorCycleInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const cycleProgress = (elapsed % cycleDuration) / cycleDuration;

    // Determine which color to show based on cycle progress
    if (cycleProgress < 0.333) {
      // First third: show blue (cyan)
      blueGroup.style.opacity = "1";
      greenGroup.style.opacity = "0";
      yellowGroup.style.opacity = "0";
    } else if (cycleProgress < 0.666) {
      // Second third: show green (lime)
      blueGroup.style.opacity = "0";
      greenGroup.style.opacity = "1";
      yellowGroup.style.opacity = "0";
    } else {
      // Last third: show yellow
      blueGroup.style.opacity = "0";
      greenGroup.style.opacity = "0";
      yellowGroup.style.opacity = "1";
    }
  }, 50); // Check every 50ms for smooth transitions
}

// Focus camera on a specific mesh
export function focusMesh(mesh) {
  if (!mesh || !camera) return;

  // 🔊 Play zoom IN sound for auto-focus
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  isZoomedIn = true;
  window.isZoomedIn = true;

  // Calculate mesh center and size
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  // Calculate optimal camera position
  const distance = Math.max(maxDim * window.FOCUS_DISTANCE, 1.0);
  const targetPosition = center.clone();
  targetPosition.z += distance;

  // Animate camera to focus position
  gsap.to(camera.position, {
    duration: 1.0,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
  });

  // Optional: slightly rotate model for better view
  if (model) {
    gsap.to(model.rotation, {
      duration: 1.0,
      y: model.rotation.y + 0.2,
      ease: "power2.inOut",
    });
  }
}

// 🖱️ Mouse wheel zoom handler (limited 2 to 6)
function onMouseWheel(e) {
  e.preventDefault();

  if (!camera) return;

  // 🔒 Check if scene interaction is locked
  if (window.sceneInteractionLocked) return;

  // Allow zoom always (even when video is playing)
  // if (window.isZoomedIn) return; // ✅ Removed - allow zoom during video

  const zoomSpeed = 0.1;
  const minZoom = 1.0;
  const maxZoom = 9.0;

  const prevZ = camera.position.z;

  // Zoom in/out based on wheel direction
  if (e.deltaY < 0) {
    // Scroll up = zoom in (decrease Z)
    camera.position.z = Math.max(minZoom, camera.position.z - zoomSpeed);
  } else {
    // Scroll down = zoom out (increase Z)
    camera.position.z = Math.min(maxZoom, camera.position.z + zoomSpeed);
  }

  // 🔊 Play zoom sound if position changed
  if (camera.position.z !== prevZ && window.playSpatialSound) {
    const zoomingIn = e.deltaY < 0;
    window.playSpatialSound("zoom", zoomingIn ? 1 : -1);
  }

  // Update INITIAL_CAMERA_DISTANCE to match current zoom
  window.INITIAL_CAMERA_DISTANCE = camera.position.z;

  // Sync sliders (inverted: slider = 10 - camera.z)
  const zoomSlider = document.getElementById("zoom-slider");
  const mobileSlider = document.getElementById("mobile-zoom-range");
  const sliderValue = 10 - camera.position.z;
  if (zoomSlider) zoomSlider.value = sliderValue;
  if (mobileSlider) mobileSlider.value = sliderValue;
}

// Canvas click handler using mesh names only
function onCanvasClick(e) {
  releaseWheelThumbsOnClick();
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(mouse, camera);
  const allHits = raycaster.intersectObject(model, true);

  // 🔍 Filter out hidden meshes - only allow clicks on visible objects
  const hits = allHits.filter((hit) => {
    let obj = hit.object;
    // Check if object or any parent is hidden
    while (obj) {
      if (!obj.visible) return false;
      obj = obj.parent;
    }
    return true;
  });

  // 🌐 Chat panel: tap outside the chat HTML closes it + returns camera to center wheel
  // (clicks on the chat HTML itself don't reach the canvas, so any canvas click = outside)
  if (window.activeWidgetIsChat && window.activeWidgetMesh) {
    const closingMesh = window.activeWidgetMesh;
    closeWidgetPanel(closingMesh);
    return; // skip further raycast handling on this same click
  }

  if (hits.length === 0) return;

  const hit = hits[0];
  const mesh = hit.object;

  // 🔊 Play click sound with spatial positioning
  if (window.playSpatialSound) {
    window.playSpatialSound("click", mouse.x, mouse.y);
  }

  // Special effect for Header_1 mesh
  if (mesh.name === "Header_1") {
    createTitleTourbillionEffect(mesh);
    if (ENABLE_FOCUS_ON_CLICK) {
      focusMesh(mesh);
    }
    setTimeout(() => {
      returnCameraToOriginal();
    }, TITLE_EFFECT_DURATION * 1000);
    return;
  }

  // 🔷 Logo mesh - open Pipeline Assistant on Bottom panel
  // Logo uses color cycling animation with blue_*, green_*, yellow_* meshes
  // In GLB export, these become Mesh009, Mesh010, Mesh011
  const meshNameLower = mesh.name.toLowerCase();
  const isLogoMesh =
    meshNameLower.includes("smdeltart") ||
    meshNameLower.includes("logo") ||
    meshNameLower.startsWith("blue_") ||
    meshNameLower.startsWith("green_") ||
    meshNameLower.startsWith("yellow_") ||
    meshNameLower.startsWith("mesh009") ||
    meshNameLower.startsWith("mesh010") ||
    meshNameLower.startsWith("mesh011") ||
    mesh.name.includes("SM_DELTA") ||
    mesh.name.includes("SmDelta");

  if (isLogoMesh) {
    glowCyanHalo(mesh);

    // Find logo item in linkData OR use fallback
    const logoItem = window.linkData?.find(
      (item) => item.id === "00-collections-logo",
    );

    // Use logoItem if found, otherwise create fallback with hardcoded URL
    const itemToUse = logoItem || {
      id: "00-collections-logo",
      title: "Pipeline Assistant",
      info: "https://pipeline-assistant.on.websim.com/",
      "info-panel": "Bottom_info_panel1",
    };

    if (itemToUse.info) {
      setTimeout(() => {
        showBottomPanel(itemToUse);
      }, window.ACTION_DELAY * 1000);
    }
    return;
  }

  // 🌡️ Title mesh (path7*) - open Earth's Fever on Right_Perpendicular_modal_panel1
  if (
    mesh.name.startsWith("path7") ||
    mesh.name === "title" ||
    mesh.name.startsWith("title_")
  ) {
    glowCyanHalo(mesh);

    setTimeout(() => {
      showPerpendicularPanel(
        "Right_Perpendicular_modal_panel1",
        "../widgets/earth-s-fever.html",
        "Earth's Fever",
      );
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // 🔊 Header sound button - toggle ALL sounds (wind + spatial)
  if (mesh.name === "Header_btn1") {
    glowCyanHalo(mesh);

    // Auto un-zoom if zoomed
    if (window.isZoomed) {
      window.resetCameraToDefault?.();
    }

    // Toggle ALL sounds
    if (window.toggleAllSounds) {
      window.toggleAllSounds();
    }
    return;
  }

  // 🖥️ Header fullscreen button - toggle fullscreen mode
  if (mesh.name === "Header_btn2") {
    glowCyanHalo(mesh);

    // Auto un-zoom if zoomed
    if (window.isZoomed) {
      window.resetCameraToDefault?.();
    }

    // TTS announcement
    if ("speechSynthesis" in window && !window.isWindMuted) {
      const msg = new SpeechSynthesisUtterance("fullscreen");
      msg.rate = 0.9;
      msg.pitch = 0.8;
      msg.volume = 0.7;
      window.speechSynthesis.speak(msg);
    }

    setTimeout(() => {
      if (!document.fullscreenElement) {
        // Enter fullscreen
        document.documentElement.requestFullscreen().catch((err) => {
          console.log("Fullscreen error:", err);
        });
      } else {
        // Exit fullscreen
        document.exitFullscreen();
      }
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // 💬 Header chat button - render SmΔrt Chat as CSS3D on Bottom_info_panel1 (true 3D)
  if (mesh.name === "Header_btn3") {
    glowCyanHalo(mesh);
    const chatItem = window.linkData?.find(
      (item) => item.id === "header-chat",
    ) || {
      id: "header-chat",
      title: "SmΔrt Chat",
      icon: "💬",
      info: "https://chats.on.websim.com",
    };
    setTimeout(() => {
      showChatOnBottomPanel(chatItem);
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // 🌍 Earth lowpoly globe - open topic.earth in new tab
  // Walk parent chain because animated/skinned meshes are renamed on GLB export
  // (Blender: parent Object "earth_lowpoly" + child Mesh "earth_lowpoly" → GLTFLoader
  //  may produce "earth_lowpoly_1" for the mesh while parent keeps the name).
  {
    let node = mesh;
    let isEarth = false;
    while (node) {
      if (node.name && node.name.toLowerCase().startsWith("earth_lowpoly")) {
        isEarth = true;
        break;
      }
      node = node.parent;
    }
    if (isEarth) {
      glowCyanHalo(mesh);
      // Open immediately (no setTimeout) to preserve user gesture for mobile popup allowance
      window.open("https://www.topic.earth/", "_blank");
      return;
    }
  }

  // Always focus on the clicked mesh first (unless auto-unfocused)
  if (!isAutoUnfocused && ENABLE_FOCUS_ON_CLICK) {
    focusMesh(mesh);
  }

  const meshName = mesh.name;

  // 🎨 Widget wheels (Wheel_3-*)
  if (WIDGET_WHEEL_NAMES.includes(meshName)) {
    const rule = findMatchingRule(meshName);
    if (!rule) return;

    glowCyanHalo(mesh);

    // Determine widget index (W1, W2, W3) from wheel name
    const widgetIndex = WIDGET_WHEEL_NAMES.indexOf(meshName); // 0=W1, 1=W2, 2=W3

    // Keep the new window tied to the user's click so popup blockers allow it.
    if (rule.item.id === "tetrAIs-3d" && rule.item["widget-path"]) {
      showWidgetOnRightPanel(rule.item, widgetIndex);
      return;
    }


    setTimeout(() => {
      if (rule.item["widget-path"]) {
        showWidgetOnRightPanel(rule.item, widgetIndex);
      } else {
        showDraggableWidget(rule.item, rule.target);
      }
    }, window.WIDGET_FOCUS_DURATION * 1000);
    return;
  }

  // 🔵 Info button mesh (_btn_info)
  if (meshName.endsWith("_btn_info1") || meshName.endsWith("_btn_info")) {
    const rule = findMatchingRule(meshName.replace(/_btn_info1?$/, ""));
    if (!rule) return;

    glowCyanHalo(mesh);

    setTimeout(() => {
      showBottomPanel(rule.item);
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // 🔵 Right info button (_btn_InfoRight) - legacy
  if (
    meshName.endsWith("_btn_InfoRight1") ||
    meshName.endsWith("_btn_InfoRight")
  ) {
    const rule = findMatchingRule(meshName.replace(/_btn_InfoRight1?$/, ""));
    if (!rule) return;

    // Flash cyan halo for info buttons
    glowCyanHalo(mesh);

    // Show right info panel after delay
    setTimeout(() => {
      showInfoPanel(rule.item, "right");
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // Check if this is a video button mesh (_btn_video1 or _btn_Info2)
  if (meshName.endsWith("_btn_video1") || meshName.endsWith("_btn_Info2")) {
    const rule = findMatchingRule(meshName.replace(/_btn_(video1|Info2)$/, ""));
    if (!rule) return;

    // Flash cyan halo for video buttons
    glowCyanHalo(mesh);

    // Show video on left panel (Left_info_panel1) after delay
    setTimeout(() => {
      showVideoOnLeftPanel(rule.item);
    }, window.ACTION_DELAY * 1000);
    return;
  }

  // ❌ Check if this is the close button for video panel
  if (meshName === "Left_info_panel1_btn_close") {
    // Flash red halo for close button
    glowRedHalo(mesh);

    // Find the Left_info_panel1 mesh and close it
    if (model) {
      model.traverse((panelMesh) => {
        if (panelMesh.name === "Left_info_panel1") {
          setTimeout(() => {
            closeVideoPanel(panelMesh);
          }, window.ACTION_DELAY * 1000);
        }
      });
    }
    return;
  }

  // Check if this is a button mesh (_btn1 or _btn2)
  if (meshName.endsWith("_btn1") || meshName.endsWith("_btn2")) {
    const rule = findMatchingRule(meshName.replace(/_btn[12]$/, ""));
    if (!rule) return;

    // Flash cyan halo for buttons only
    glowCyanHalo(mesh);

    // Execute action after delay
    setTimeout(() => {
      if (meshName.endsWith("_btn2")) {
        // _btn2: open GitHub version (or Vercel fallback)
        const githubUrl = rule.item.github || rule.item.vercel || rule.target;
        if (githubUrl) {
          // Check if should open in new tab
          if (
            rule.item["open-new-tab"] === true ||
            rule.item["open-new-tab"] === "true"
          ) {
            window.open(githubUrl, "_blank");
          } else {
            openFullscreenApp(rule.item, githubUrl);
          }
        }
      } else {
        // _btn1: open modal with websim URL
        const websimUrl = rule.item.websim || rule.target;
        const isWidget = !rule.item["glb-object-btn1"];
        const dims = isWidget ? WIDGET_MODAL_SIZE : {};
        showInPageModal(rule.item, websimUrl, dims);
      }
    }, window.ACTION_DELAY * 1000);
  } else {
    // Non-button mesh: just focus, hold, then return
    if (ENABLE_FOCUS_ON_CLICK) {
      setTimeout(() => {
        if (!isAutoUnfocused) {
          returnCameraToOriginal();
        }
      }, window.FOCUS_HOLD_DURATION * 1000);
    }
  }
}

// Create enhanced title tourbillion effect for title
function createTitleTourbillionEffect(mesh) {
  // Create enhanced circle effect element
  const circleElement = document.createElement("div");
  circleElement.className = "title-tourbillion-enhanced";
  circleElement.style.width = `${TITLE_CIRCLE_SIZE}px`;
  circleElement.style.height = `${TITLE_CIRCLE_SIZE}px`;
  circleElement.style.animationDuration = `${TITLE_CIRCLE_DURATION}s`;

  document.body.appendChild(circleElement);

  // Animate the circle effect
  gsap.set(circleElement, { opacity: 0, scale: 0.5 });
  gsap.to(circleElement, {
    duration: 1.0,
    opacity: TITLE_EFFECT_INTENSITY,
    scale: 1,
    ease: "power2.out",
  });

  // Enhanced mesh glow for title
  if (mesh.material && mesh.material.emissive) {
    const originalEmissive = mesh.material.emissive.clone();
    mesh.material.emissive.set(0x00ffff);

    gsap.to(mesh.material.emissive, {
      duration: TITLE_EFFECT_DURATION,
      r: originalEmissive.r,
      g: originalEmissive.g,
      b: originalEmissive.b,
      ease: "power2.inOut",
    });
  }

  // Remove effect after duration
  setTimeout(() => {
    gsap.to(circleElement, {
      duration: 2.0,
      opacity: 0,
      scale: 0.3,
      ease: "power2.in",
      onComplete: () => {
        if (document.body.contains(circleElement)) {
          document.body.removeChild(circleElement);
        }
      },
    });
  }, TITLE_EFFECT_DURATION * 1000);
}

// Add glow function for cyan halo effect
function glowCyanHalo(mesh) {
  if (mesh.material && mesh.material.emissive) {
    mesh.material.emissive.set(0x00ffff);
    gsap.to(mesh.material.emissive, {
      r: 0,
      g: 0,
      b: 0,
      duration: window.GLOW_DURATION,
      delay: window.ACTION_DELAY,
    });
  }
}

// ❌ Red halo for close buttons
function glowRedHalo(mesh) {
  if (mesh.material && mesh.material.emissive) {
    mesh.material.emissive.set(0xff0000);
    gsap.to(mesh.material.emissive, {
      r: 0,
      g: 0,
      b: 0,
      duration: window.GLOW_DURATION,
      delay: window.ACTION_DELAY,
    });
  }
}

// ✨ Apply active glow to buttons/widgets
function applyActiveGlow(mesh, color, intensity) {
  if (mesh.material) {
    // Clone material to avoid affecting other meshes sharing same material
    if (!mesh.userData.originalMaterialCloned) {
      mesh.material = mesh.material.clone();
      mesh.userData.originalMaterialCloned = true;
    }

    if (mesh.material.emissive) {
      mesh.material.emissive.setHex(color);
      mesh.material.emissiveIntensity = intensity;

      // Store original values for animation
      mesh.userData.glowColor = color;
      mesh.userData.glowIntensity = intensity;

      // Track for pulse animation
      activeGlowMeshes.push(mesh);
    }
  }
}

// 💫 Start pulse animation for active glow meshes
let glowAnimationId = null;
function startActiveGlowAnimation() {
  // Stop any existing animation
  if (glowAnimationId) {
    cancelAnimationFrame(glowAnimationId);
  }

  if (activeGlowMeshes.length === 0) return;

  const animateGlow = () => {
    const time = performance.now() * 0.001; // Convert to seconds
    const pulse = 0.5 + 0.5 * Math.sin(time * ACTIVE_GLOW_PULSE_SPEED);

    activeGlowMeshes.forEach((mesh) => {
      if (
        mesh.material &&
        mesh.material.emissiveIntensity !== undefined &&
        mesh.userData.glowIntensity
      ) {
        // Pulse between 50% and 100% of original intensity
        mesh.material.emissiveIntensity =
          mesh.userData.glowIntensity * (0.5 + pulse * 0.5);
      }
    });

    glowAnimationId = requestAnimationFrame(animateGlow);
  };

  animateGlow();
}

// 🛑 Stop glow animation
function stopActiveGlowAnimation() {
  if (glowAnimationId) {
    cancelAnimationFrame(glowAnimationId);
    glowAnimationId = null;
  }

  // Reset all glow meshes
  activeGlowMeshes.forEach((mesh) => {
    if (mesh.material && mesh.material.emissive) {
      mesh.material.emissive.setHex(0x000000);
      mesh.material.emissiveIntensity = 0;
    }
  });

  activeGlowMeshes = [];
}

// Add function to return camera to original position
function returnCameraToOriginal() {
  // 🔊 Play zoom OUT sound for auto-unfocus
  if (window.playSpatialSound) window.playSpatialSound("zoom", -1);

  isZoomedIn = false;
  window.isZoomedIn = false;

  gsap.to(camera.position, {
    duration: window.CAMERA_RETURN_DURATION,
    x: 0,
    y: 0,
    z: window.INITIAL_CAMERA_DISTANCE,
    ease: "power2.out",
  });

  if (model) {
    gsap.to(model.rotation, {
      duration: window.CAMERA_RETURN_DURATION,
      x: 0,
      y: 0,
      z: 0,
      ease: "power2.out",
    });
  }

  // Remove any highlights
  scene.children.forEach((child) => {
    if (child.userData.isHighlight) {
      scene.remove(child);
    }
  });
}

// Clean modal function - single frame only
function showCleanModal(item, target) {
  const modal = document.getElementById("modal");
  const modalTitle = document.getElementById("modal-title");
  const modalContentArea = document.getElementById("modal-content-area");

  modalTitle.textContent = item.title;

  // Determine if this is a widget (no glb-object-btn1) or full app
  const isWidget = !item["glb-object-btn1"];

  if (isWidget) {
    modalContentArea.style.width = `${WIDGET_MODAL_SIZE.width}px`;
    modalContentArea.style.height = `${WIDGET_MODAL_SIZE.height}px`;
  } else {
    modalContentArea.style.width = `${FULL_APP_MODAL_PERCENTAGE}vw`;
    modalContentArea.style.height = `${FULL_APP_MODAL_PERCENTAGE}vh`;
  }

  // Clean single frame - just iframe and close button
  modalContentArea.innerHTML = `
        <iframe src="${target}" title="${item.title}" style="width: 100%; height: 100%; border: none; background: white;"></iframe>
    `;

  modal.style.display = "block";
  document.body.style.overflow = "hidden";
}

// New slim modal function
function showInPageModal(item, url, dimensions = {}, showUnextend = false) {
  const slimModal = document.getElementById("slim-modal");
  const iframe = slimModal.querySelector("iframe");
  const unextendBtn = document.getElementById("slim-unextend");

  // Track active app
  if (item && item.id) {
    activeAppId = item.id;

    // 🗣️ TTS: Speak the app/widget name on open
    const spokenName =
      APP_DISPLAY_NAMES[item.id] || item["short-title"] || item.title;
    if (spokenName) {
      speakShort(spokenName);
    }
  }

  // 🔇 Pause wind/spatial audio while modal is active
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Set iframe source and title
  iframe.src = url;
  iframe.src = url;
  iframe.title = item.title;

  // 📱 Mobile-responsive sizing
  const isMobileView = isMobile || window.innerWidth <= 768;

  // Apply custom dimensions if provided
  // For extended mode from bottom panel, use extended settings
  if (isMobileView) {
    // 📱 Mobile: Full width/height with small margins
    slimModal.style.width = "96vw";
    slimModal.style.height = "90vh";
    slimModal.style.transform = "translate(-50%, -50%)";
    slimModal.style.top = "50%";
    slimModal.style.left = "50%";
    slimModal.style.bottom = "auto";
    slimModal.style.transformOrigin = "center center";
  } else if (dimensions.w) {
    if (showUnextend && dimensions.useWidthPercentage) {
      // Use the debug-controllable EXTENDED width percentage
      const width = Math.max(window.BOTTOM_PANEL_EXTENDED_WIDTH, 25); // Min 25%
      slimModal.style.width = `${width}vw`;
    } else {
      slimModal.style.width = `${dimensions.w}px`;
    }

    if (dimensions.h) {
      slimModal.style.height = `${dimensions.h}px`;
    } else {
      slimModal.style.height = "90vh";
    }

    // Apply 3D rotation and position for extended mode
    if (showUnextend && dimensions.useWidthPercentage) {
      // Use EXTENDED mode settings
      const rotX = window.BOTTOM_PANEL_EXTENDED_ROTATION_X;
      const rotY = window.BOTTOM_PANEL_EXTENDED_ROTATION_Y;
      const bottomGap = window.BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION;

      // Position from bottom with proper gap (ensure top 50% is visible)
      slimModal.style.transform = `translate(-50%, 0) perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
      slimModal.style.bottom = `${bottomGap}vh`;
      slimModal.style.top = "auto";
      slimModal.style.left = "50%";
      slimModal.style.transformOrigin = "center bottom";
    } else {
      slimModal.style.transform = "translate(-50%, -50%)";
      slimModal.style.bottom = "auto";
      slimModal.style.top = "50%";
      slimModal.style.left = "50%";
      slimModal.style.transformOrigin = "center center";
    }
  } else {
    slimModal.style.width = "90vw";
    slimModal.style.height = "90vh";
    slimModal.style.transform = "translate(-50%, -50%)";
    slimModal.style.bottom = "auto";
    slimModal.style.top = "50%";
    slimModal.style.left = "50%";
    slimModal.style.transformOrigin = "center center";
  }

  // Show/hide unextend button
  // 📱 On mobile, don't show unextend - bottom panel also goes fullscreen
  const isMobileForUnextend = isMobile || window.innerWidth <= 768;
  if (showUnextend && !isMobileForUnextend) {
    unextendBtn.style.display = "flex";
    unextendBtn.title = "Return to Bottom Panel";
    unextendBtn.onclick = () => {
      // Close modal
      slimModal.style.display = "none";
      document.body.style.overflow = "auto";

      // Re-open bottom panel
      showBottomPanel(item, url);
    };
  } else {
    unextendBtn.style.display = "none";
  }

  // Show modal
  slimModal.style.display = "block";
  document.body.style.overflow = "hidden";

  // 🔊 Pause spatial audio (including wind) while iframe is active
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Wire close button
  document.getElementById("slim-close").onclick = () => {
    slimModal.style.display = "none";
    document.body.style.overflow = "auto";

    // Clear active app when modal closes
    activeAppId = null;

    // 🔊 Resume spatial audio (including wind) when iframe closes
    if (window.resumeSpatialAudio) window.resumeSpatialAudio();

    // 📷 Reset camera zoom when slim modal closes
    returnCameraToOriginal();

    // Reset focus state when modal closes
    if (RESET_FOCUS_ON_MODAL_CLOSE) {
      setTimeout(() => {
        isAutoUnfocused = false;
      }, FOCUS_RESET_DELAY * 1000);
    }
  };
}

// 🖥️ Fullscreen App Container - Opens apps in fullscreen overlay (btn2)
function openFullscreenApp(item, url) {
  const container = document.getElementById("fullscreen-app-container");
  const iframe = document.getElementById("fullscreen-app-iframe");
  const iconEl = document.getElementById("fullscreen-app-icon");
  const closeBtn = document.getElementById("fullscreen-close-btn");
  const backBtn = document.getElementById("fullscreen-back-btn");

  if (!container || !iframe) {
    console.warn("Fullscreen app container not found, falling back to new tab");
    window.open(url, "_blank");
    return;
  }

  // Track active app
  if (item && item.id) {
    activeAppId = item.id;

    // 🗣️ TTS: Speak the app name
    const spokenName =
      APP_DISPLAY_NAMES[item.id] || item["short-title"] || item.title || "App";
    speakShort(spokenName);
  }

  // Set icon display
  if (iconEl) {
    iconEl.innerHTML = `<span style="font-size: 24px;">${item.icon || "📱"}</span> <span>${item["short-title"] || item.title || "App"}</span>`;
  }

  // 🔇 Pause spatial audio while fullscreen app is active
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Load URL in iframe
  iframe.src = url;
  iframe.title = item.title || "Application";

  // Show container with animation
  container.style.display = "flex";
  document.body.classList.add("fullscreen-app-active");
  document.body.style.overflow = "hidden";

  // Wire close button
  const closeFullscreen = () => {
    container.style.display = "none";
    document.body.classList.remove("fullscreen-app-active");
    document.body.style.overflow = "auto";
    iframe.src = "";
    activeAppId = null;

    // 🔊 Resume spatial audio
    if (window.resumeSpatialAudio) window.resumeSpatialAudio();

    // Reset camera
    returnCameraToOriginal();
  };

  closeBtn.onclick = closeFullscreen;
  backBtn.onclick = closeFullscreen;

  // ESC key to close
  const escHandler = (e) => {
    if (e.key === "Escape") {
      closeFullscreen();
      document.removeEventListener("keydown", escHandler);
    }
  };
  document.addEventListener("keydown", escHandler);
}

// Modal functionality
export function closeModal() {
  // 🔊 Resume audio and play panel close sound
  if (window.resumeSpatialAudio) window.resumeSpatialAudio();
  if (window.playSpatialSound) {
    window.playSpatialSound("panelClose");
  }

  const modal = document.getElementById("modal");
  modal.style.display = "none";
  document.body.style.overflow = "auto";

  // Reset focus state when modal closes
  if (RESET_FOCUS_ON_MODAL_CLOSE) {
    setTimeout(() => {
      isAutoUnfocused = false;
    }, FOCUS_RESET_DELAY * 1000);
  }
}

// Determine action type based on item properties
function determineAction(item) {
  // Items without live URLs are focus only
  if (!item.live || item.live.trim() === "") {
    return "focusOnly";
  }

  // Default to modal for most tools
  return "modalHere";
}

// Match mesh name against glob patterns
function findMatchingRule(meshName) {
  if (!window.globRules) return null;

  for (const rule of window.globRules) {
    if (meshMatchesPattern(meshName, rule.pattern)) {
      return rule;
    }

    // Also check for button patterns
    if (meshName.includes("btn1") || meshName.includes("btn2")) {
      const baseName = meshName.replace(/_btn[12]$/, "");
      if (meshMatchesPattern(baseName, rule.pattern)) {
        return rule;
      }
    }
  }
  return null;
}

// Simple glob pattern matching
function meshMatchesPattern(meshName, pattern) {
  if (meshName === pattern) return true;

  // Handle wildcard patterns
  const regexPattern = pattern.replace(/\*/g, ".*");
  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(meshName);
}

// New function to show draggable widget
function showDraggableWidget(item, url) {
  // Remove any existing widget
  const existingWidget = document.getElementById("draggable-widget");
  if (existingWidget) {
    existingWidget.remove();
  }

  // 🗣️ TTS: Speak the widget name on open
  const spokenName =
    APP_DISPLAY_NAMES[item.id] || item["short-title"] || item.title;
  if (spokenName) {
    speakShort(spokenName);
  }

  // 🔊 Pause spatial audio + wind while widget is active
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Auto-unfocus when widget opens
  if (AUTO_UNFOCUS_ON_WIDGET) {
    setTimeout(() => {
      isAutoUnfocused = true;
      returnCameraToOriginal();
    }, window.WIDGET_AUTO_UNFOCUS_DELAY * 1000);
  }

  // Modify URL to include websim pin parameter
  let modifiedUrl = url;
  if (APPEND_WEBSIM_PIN_PARAM) {
    const separator = url.includes("?") ? "&" : "?";
    modifiedUrl = `${url}${separator}${WEBSIM_PIN_PARAM_NAME}=${WEBSIM_PIN_PARAM_VALUE}`;
  }

  // Create widget container
  const widget = document.createElement("div");
  widget.id = "draggable-widget";
  widget.className = "clipboard-widget";
  widget.style.width = `${WIDGET_PANEL_SIZE.width}px`;
  widget.style.height = `${WIDGET_PANEL_SIZE.height}px`;
  widget.style.left = `calc(50% + ${WIDGET_POSITION_OFFSET.x}px)`;
  widget.style.top = `calc(50% + ${WIDGET_POSITION_OFFSET.y}px)`;
  widget.style.transform = "translate(-50%, -50%)";

  // Create header
  const header = document.createElement("div");
  header.className = "clipboard-widget-header";
  header.innerHTML = `
        <div class="clipboard-widget-title">
            <span class="clipboard-icon">${item.icon || "📱"}</span>
            <span>${item.title}</span>
        </div>
        <div class="clipboard-widget-controls">
            <button class="widget-btn" id="widget-close">×</button>
        </div>
    `;

  // Create content
  const content = document.createElement("div");
  content.className = "clipboard-widget-content";
  content.innerHTML = `<iframe src="${modifiedUrl}" title="${item.title}" ${new URL(modifiedUrl, location.href).pathname === "/widgets/clipboard/" ? `allow="clipboard-read 'self'; clipboard-write 'self'"` : ""}></iframe>`;

  // Create resize handle
  const resizeHandle = document.createElement("div");
  resizeHandle.className = "clipboard-widget-resize-handle";
  resizeHandle.innerHTML = '<span class="resize-arrow">↘</span>';

  // Assemble widget
  widget.appendChild(header);
  widget.appendChild(content);
  widget.appendChild(resizeHandle);
  document.body.appendChild(widget);

  // Make draggable
  makeDraggable(widget, header);

  // Make resizable
  makeResizable(widget, resizeHandle);

  // Wire close button
  document.getElementById("widget-close").onclick = () => {
    widget.remove();
    document.body.style.overflow = "auto";

    // 🔊 Resume spatial audio
    if (window.resumeSpatialAudio) window.resumeSpatialAudio();

    // Reset focus state when widget closes
    if (RESET_FOCUS_ON_MODAL_CLOSE) {
      setTimeout(() => {
        isAutoUnfocused = false;
      }, FOCUS_RESET_DELAY * 1000);
    }
  };

  // Prevent body scroll
  document.body.style.overflow = "hidden";
}

// Make widget draggable
function makeDraggable(widget, handle) {
  let isDragging = false;
  let startX, startY, startLeft, startTop;

  handle.addEventListener("mousedown", (e) => {
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = widget.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    handle.style.cursor = "grabbing";
    e.preventDefault();
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;

    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;

    widget.style.left = `${startLeft + deltaX}px`;
    widget.style.top = `${startTop + deltaY}px`;
    widget.style.transform = "none";
  });

  document.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      handle.style.cursor = "grab";
    }
  });
}

// Make widget resizable
function makeResizable(widget, handle) {
  let isResizing = false;
  let startX, startY, startWidth, startHeight;

  handle.addEventListener("mousedown", (e) => {
    isResizing = true;
    startX = e.clientX;
    startY = e.clientY;
    startWidth = parseInt(
      document.defaultView.getComputedStyle(widget).width,
      10,
    );
    startHeight = parseInt(
      document.defaultView.getComputedStyle(widget).height,
      10,
    );
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener("mousemove", (e) => {
    if (!isResizing) return;

    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;

    const newWidth = Math.max(MIN_WIDGET_SIZE.width, startWidth + deltaX);
    const newHeight = Math.max(MIN_WIDGET_SIZE.height, startHeight + deltaY);

    widget.style.width = `${newWidth}px`;
    widget.style.height = `${newHeight}px`;
  });

  document.addEventListener("mouseup", () => {
    if (isResizing) {
      isResizing = false;
    }
  });
}

// Show info panel 2D overlay (legacy)
function showInfoPanel(item, panelSide = "left") {
  const panelName =
    panelSide === "left" ? "Left_info_panel1" : "Right_info_panel1";
  const infoUrl = panelSide === "left" ? item.info || "" : item.video || "";

  if (!infoUrl || infoUrl.trim() === "") {
    console.warn(`❌ No ${panelSide} URL:`, item);
    return;
  }

  // 🔊 Play panel open sound AND pause audio immediately
  if (window.playSpatialSound) {
    window.playSpatialSound("panelOpen");
  }
  // Pause spatial audio + wind IMMEDIATELY (not in setTimeout)
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Find and show the info panel mesh
  let infoPanelMesh = null;
  if (model) {
    model.traverse((mesh) => {
      if (mesh.name === panelName) {
        // mesh.visible = true; // 🙈 Keep panel hidden but allow zoom
        infoPanelMesh = mesh;
      }
    });
  }

  if (!infoPanelMesh) {
    console.warn(`${panelName} mesh not found`);
    return;
  }

  // Focus camera on the info panel
  focusInfoPanel(infoPanelMesh, panelSide);

  // Create 2D overlay container
  createInfoOverlay(item, panelSide, infoUrl);
}

// Focus camera on info panel mesh
function focusInfoPanel(mesh, panelSide = "left") {
  if (!mesh || !camera) return;

  // 🔊 Play zoom IN sound for panel focus
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  isZoomedIn = true;
  window.isZoomedIn = true;

  // Calculate mesh center and size
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  // Calculate optimal camera position for straight view
  const focusDistance =
    panelSide === "left"
      ? INFO_PANEL_FOCUS_DISTANCE
      : window.RIGHT_PANEL_FOCUS_DISTANCE;
  const distance = Math.max(maxDim * focusDistance, 1.0);
  const targetPosition = center.clone();
  targetPosition.z += distance;

  // Animate camera to focus position
  const transitionDuration =
    panelSide === "left"
      ? INFO_PANEL_TRANSITION_DURATION
      : RIGHT_PANEL_TRANSITION_DURATION;
  gsap.to(camera.position, {
    duration: transitionDuration,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
  });
}

// Create 2D overlay container that simulates display on the 3D panel
function createInfoOverlay(item, panelSide = "left", infoUrl = "") {
  // Remove any existing info overlay
  const existingOverlay = document.getElementById("info-panel-overlay");
  if (existingOverlay) {
    existingOverlay.remove();
  }

  // Calculate positioning based on panel side
  const horizontalOffset =
    panelSide === "left"
      ? INFO_PANEL_HORIZONTAL_OFFSET
      : window.RIGHT_INFO_PANEL_HORIZONTAL_OFFSET;
  const verticalOffset =
    panelSide === "left" ? 0 : window.RIGHT_INFO_PANEL_VERTICAL_OFFSET;
  const leftPosition =
    panelSide === "left"
      ? `calc(30% + ${horizontalOffset}px)`
      : `calc(70% + ${horizontalOffset}px)`;
  const overlayWidth = panelSide === "left" ? 60 : RIGHT_PANEL_OVERLAY_WIDTH;
  const overlayHeight = panelSide === "left" ? 70 : RIGHT_PANEL_OVERLAY_HEIGHT;

  // Create overlay container
  const overlay = document.createElement("div");
  overlay.id = "info-panel-overlay";
  overlay.style.cssText = `
        position: fixed;
        top: calc(50% + ${verticalOffset}px);
        left: ${leftPosition};
        transform: translate(-50%, -50%);
        width: ${overlayWidth}vw;
        height: ${overlayHeight}vh;
        background: rgba(0, 0, 0, ${OVERLAY_CONTAINER_OPACITY});
        backdrop-filter: blur(20px);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: ${OVERLAY_BORDER_RADIUS}px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);
        z-index: 1500;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        transition: all 0.3s ease;
        animation: overlaySlideIn 0.5s ease-out;
    `;

  // Track fullscreen state
  let isFullscreen = false;
  const normalWidth = `${overlayWidth}vw`;
  const normalHeight = `${overlayHeight}vh`;
  const fullscreenWidth = `${FULLSCREEN_MODE_WIDTH}vw`;
  const fullscreenHeight = `${FULLSCREEN_MODE_HEIGHT}vh`;

  // Create fullscreen button
  const fullscreenButton = document.createElement("button");
  fullscreenButton.style.cssText = `
        position: absolute;
        top: ${OVERLAY_CONTAINER_PADDING}px;
        right: ${OVERLAY_CONTAINER_PADDING}px;
        width: ${FULLSCREEN_BUTTON_SIZE}px;
        height: ${FULLSCREEN_BUTTON_SIZE}px;
        background: rgba(100, 255, 100, 0.3);
        border: 1px solid rgba(100, 255, 100, 0.5);
        border-radius: 50%;
        color: #66ff66;
        font-size: 16px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
        z-index: 10;
        font-weight: normal;
        line-height: 1;
    `;
  fullscreenButton.textContent = "⛶";
  fullscreenButton.title = "Toggle Fullscreen";

  // Fullscreen button hover effect
  fullscreenButton.addEventListener("mouseenter", (e) => {
    fullscreenButton.style.background = "rgba(100, 255, 100, 0.5)";
    fullscreenButton.style.transform = "scale(1.1)";
    // 🔊 Subtle hover sound
    if (window.playSpatialSound) {
      const rect = fullscreenButton.getBoundingClientRect();
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1;
      const y = ((rect.top + rect.height / 2) / window.innerHeight) * -2 + 1;
      window.playSpatialSound("hover", x, y);
    }
  });

  fullscreenButton.addEventListener("mouseleave", () => {
    fullscreenButton.style.background = "rgba(100, 255, 100, 0.3)";
    fullscreenButton.style.transform = "scale(1)";
  });

  // Fullscreen toggle functionality
  fullscreenButton.addEventListener("click", () => {
    isFullscreen = !isFullscreen;

    if (isFullscreen) {
      overlay.style.width = fullscreenWidth;
      overlay.style.height = fullscreenHeight;
      fullscreenButton.textContent = "⛶";
      fullscreenButton.title = "Exit Fullscreen";
    } else {
      overlay.style.width = normalWidth;
      overlay.style.height = normalHeight;
      fullscreenButton.textContent = "⛶";
      fullscreenButton.title = "Toggle Fullscreen";
    }
  });

  // Create close button
  const closeButton = document.createElement("button");
  closeButton.style.cssText = `
        position: absolute;
        top: ${OVERLAY_CONTAINER_PADDING}px;
        right: ${OVERLAY_CONTAINER_PADDING}px;
        width: ${OVERLAY_CLOSE_BUTTON_SIZE}px;
        height: ${OVERLAY_CLOSE_BUTTON_SIZE}px;
        background: rgba(255, 100, 100, 0.3);
        border: 1px solid rgba(255, 100, 100, 0.5);
        border-radius: 50%;
        color: #ff6666;
        font-size: 18px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
        z-index: 10;
        font-weight: normal;
        line-height: 1;
    `;
  closeButton.textContent = "×";
  closeButton.title = "Close Info Panel";

  // Close button hover effect
  closeButton.addEventListener("mouseenter", (e) => {
    closeButton.style.background = "rgba(255, 100, 100, 0.5)";
    closeButton.style.transform = "scale(1.1)";
    // 🔊 Subtle hover sound
    if (window.playSpatialSound) {
      const rect = closeButton.getBoundingClientRect();
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1;
      const y = ((rect.top + rect.height / 2) / window.innerHeight) * -2 + 1;
      window.playSpatialSound("hover", x, y);
    }
  });

  closeButton.addEventListener("mouseleave", () => {
    closeButton.style.background = "rgba(255, 100, 100, 0.3)";
    closeButton.style.transform = "scale(1)";
  });

  // Create iframe container
  const iframeContainer = document.createElement("div");
  iframeContainer.style.cssText = `
        flex: 1;
        padding: ${OVERLAY_CONTAINER_PADDING}px;
        position: relative;
    `;

  // Create iframe or video element depending on content type
  const isVideo = infoUrl.match(/\.(mp4|webm|ogg|mov)$/i);

  let mediaElement;
  if (isVideo) {
    // Create video element for video files
    mediaElement = document.createElement("video");
    mediaElement.src = infoUrl;
    mediaElement.title = `${item.title} - Info Panel`;
    mediaElement.controls = VIDEO_SHOW_CONTROLS;
    mediaElement.autoplay = VIDEO_AUTOPLAY;
    mediaElement.loop = VIDEO_LOOP;
    mediaElement.volume = VIDEO_DEFAULT_VOLUME;
    mediaElement.muted = VIDEO_MUTED_BY_DEFAULT;
    mediaElement.style.cssText = `
            width: 100%;
            height: 100%;
            border: none;
            border-radius: 8px;
            background: black;
            object-fit: contain;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
        `;

    // Handle video errors
    mediaElement.onerror = () => {
      console.error("Error loading video:", infoUrl);
    };
  } else {
    // Create iframe for other content
    mediaElement = document.createElement("iframe");
    mediaElement.src = infoUrl;
    mediaElement.title = `${item.title} - Info Panel`;
    mediaElement.style.cssText = `
            width: 100%;
            height: 100%;
            border: none;
            border-radius: 8px;
            background: white;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
        `;
  }

  // Assemble overlay
  iframeContainer.appendChild(mediaElement);
  overlay.appendChild(fullscreenButton);
  overlay.appendChild(closeButton);
  overlay.appendChild(iframeContainer);
  document.body.appendChild(overlay);

  // Close functionality
  const closeOverlay = () => {
    // 🔊 Resume audio and play panel close sound
    if (window.resumeSpatialAudio) window.resumeSpatialAudio();
    if (window.playSpatialSound) {
      window.playSpatialSound("panelClose");
    }

    overlay.style.animation = "overlaySlideOut 0.3s ease-in forwards";
    setTimeout(() => {
      if (document.body.contains(overlay)) {
        overlay.remove();
      }
    }, 300);

    // Hide the info panel mesh
    const panelName =
      panelSide === "left" ? "Left_info_panel1" : "Right_info_panel1";
    if (model) {
      model.traverse((mesh) => {
        if (mesh.name === panelName) {
          mesh.visible = false;
        }
      });
    }

    // Return camera to original position
    returnCameraToOriginal();

    // Reset focus state
    if (RESET_FOCUS_ON_MODAL_CLOSE) {
      setTimeout(() => {
        isAutoUnfocused = false;
      }, FOCUS_RESET_DELAY * 1000);
    }
  };

  closeButton.onclick = closeOverlay;

  // Add CSS animations
  if (!document.getElementById("info-overlay-styles")) {
    const style = document.createElement("style");
    style.id = "info-overlay-styles";
    style.textContent = `
            @keyframes overlaySlideIn {
                from {
                    opacity: 0;
                    transform: translate(-50%, -50%) scale(0.8);
                }
                to {
                    opacity: 1;
                    transform: translate(-50%, -50%) scale(1);
                }
            }
            
            @keyframes overlaySlideOut {
                from {
                    opacity: 1;
                    transform: translate(-50%, -50%) scale(1);
                }
                to {
                    opacity: 0;
                    transform: translate(-50%, -50%) scale(0.8);
                }
            }
        `;
    document.head.appendChild(style);
  }
}

// Show HTML right panel
function showHtmlOnRightPanel(item) {
  const infoUrl = item.info || "";

  if (!infoUrl || infoUrl.trim() === "") {
    console.warn("❌ No info URL:", item);
    return;
  }

  // 🔊 Play panel open sound AND pause audio immediately
  if (window.playSpatialSound) {
    window.playSpatialSound("panelOpen");
  }
  // Pause spatial audio + wind IMMEDIATELY
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // Find and show the right info panel mesh
  let rightPanelMesh = null;
  if (model) {
    model.traverse((mesh) => {
      if (mesh.name === "Right_info_panel1") {
        mesh.visible = true;
        rightPanelMesh = mesh;
      }
    });
  }

  if (!rightPanelMesh) {
    console.warn("❌ Right_info_panel1 not found");
    return;
  }

  // Focus camera on the right panel - zoom only
  focusRightHtmlPanel(rightPanelMesh);
}

// Focus camera on right HTML panel mesh
function focusRightHtmlPanel(mesh) {
  if (!mesh || !camera) return;

  // 🔊 Play zoom IN sound for right panel focus
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  isZoomedIn = true;
  window.isZoomedIn = true;

  // Calculate mesh center and size
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  // Calculate optimal camera position for straight view
  const distance = Math.max(
    maxDim * window.RIGHT_HTML_PANEL_FOCUS_DISTANCE,
    1.0,
  );
  const targetPosition = center.clone();
  targetPosition.z += distance;

  // Animate camera to focus position
  gsap.to(camera.position, {
    duration: window.RIGHT_HTML_PANEL_TRANSITION_DURATION,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
  });
}

// 📱 Show widget on right panel using CSS3D (matches 3D panel mesh)
function showWidgetOnRightPanel(item, widgetIndex = 2) {
  // W1/W2 open in the panel. TetrAIs opens its launcher in a new tab.
  const widgetPath = item["widget-path"] || "";

  if (!widgetPath || widgetPath.trim() === "") {
    console.warn("❌ No widget path:", item);
    return;
  }

  // 🎮 TetrAIs: always open in new tab (all browsers)
  // ⚠️ WebGL2 conflict: portal (Three.js) + TetrAIs (Three.js/WebGL2) inside a CSS3D iframe
  //    compete for GPU contexts → rendering bugs, context loss, black screens on ALL browsers.
  //    Solution: new tab = separate WebGL2 context, isolated localStorage, no CSS3D interference.
  const isTetrAIs =
    item.id === "tetrAIs-3d" || widgetPath.toLowerCase().includes("tetrais");

  if (isTetrAIs) {
    const tetraisUrl = item.vercel || widgetPath;
    console.log(
      `🎮 TetrAIs: opening in new tab (WebGL2 isolation) → ${tetraisUrl}`,
    );

    // 🗣️ TTS: Announce opening
    speakShort("Opening TetrAIs in new window");

    // 🔊 Play sound
    if (window.playSpatialSound) window.playSpatialSound("panelOpen");

    // Open in optimized popup window
    const popupWidth = 900;
    const popupHeight = 700;
    const left = (screen.width - popupWidth) / 2;
    const top = (screen.height - popupHeight) / 2;
    window.open(
      tetraisUrl,
      "_blank",
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`,
    );
    return; // Don't create CSS3D panel
  }

  // 🗣️ TTS: Speak the widget name on open
  const spokenName =
    APP_DISPLAY_NAMES[item.id] || item["short-title"] || item.title;
  if (spokenName) {
    speakShort(spokenName);
  }

  if (item.id === "Media-Player" && window.pauseSpatialAudio) {
    window.pauseSpatialAudio();
  }

  // 🔊 Play panel open sound (keep audio for 3D experience)
  if (window.playSpatialSound) {
    window.playSpatialSound("panelOpen");
  }

  // 👁️ Find right panel mesh
  let rightPanelMesh = null;
  if (model) {
    model.traverse((mesh) => {
      if (mesh.name === "Right_info_panel1") {
        rightPanelMesh = mesh;
      }
    });
  }

  if (!rightPanelMesh) {
    console.warn("❌ Right_info_panel1 not found");
    showDraggableWidget(item, widgetPath);
    return;
  }

  // Show the mesh
  rightPanelMesh.visible = true;

  // Get mesh world position and size
  const box = new THREE.Box3().setFromObject(rightPanelMesh);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Store original camera state
  if (!window.originalCameraState) {
    window.originalCameraState = {
      position: camera.position.clone(),
      target: new THREE.Vector3(0, 0, 0),
    };
  }

  // Store reference to active widget mesh
  window.activeWidgetMesh = rightPanelMesh;

  // Create CSS3D widget panel on the mesh (pass widgetIndex for color coding)
  createCSS3DWidgetPanel(
    widgetPath,
    item.title,
    item.icon,
    rightPanelMesh,
    center,
    size,
    widgetIndex,
  );

  // Focus camera on the widget panel
  focusWidgetPanel(center);
}

// 📷 Focus camera on widget panel
function focusWidgetPanel(center) {
  if (!camera) return;

  // 🔊 Play zoom sound
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  /* @tweakable Distance from widget panel when focused */
  const focusDistance = 3.0;

  const targetPosition = new THREE.Vector3(
    center.x * 0.3,
    center.y + 0.1,
    center.z + focusDistance,
  );

  gsap.to(camera.position, {
    duration: window.RIGHT_HTML_PANEL_TRANSITION_DURATION || 1.0,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
    onUpdate: () => {
      camera.lookAt(center);
    },
  });
}

// 🖼️ Create CSS3D widget panel (simpler, no drag/resize)
function createCSS3DWidgetPanel(
  htmlUrl,
  title,
  icon,
  panelMesh,
  center,
  size,
  widgetIndex = 2,
) {
  // Remove existing CSS3D object if any
  if (activeCSS3DObject) {
    scene.remove(activeCSS3DObject);
    activeCSS3DObject = null;
  }

  /* @tweakable CSS3D widget color schemes: W1=blue, W2=green, W3=yellow */
  const widgetColors = [
    { primary: "#3366ff", bg: "rgba(20, 40, 80, 0.95)" }, // W1 - Blue
    { primary: "#00ff88", bg: "rgba(10, 50, 35, 0.95)" }, // W2 - Green
    { primary: "#e6c832", bg: "rgba(8, 15, 22, 0.95)" }, // W3 - Yellow (default)
  ];
  const colorScheme = widgetColors[widgetIndex] || widgetColors[2];

  // Firefox/Safari: use dark solid background instead of transparent (transparency issues)
  const browserType = SmartBrowserDetect.getBrowser();
  const isFirefoxOrSafari =
    browserType === "firefox" || browserType === "safari";
  const btnBg = isFirefoxOrSafari ? "rgba(15, 20, 30, 0.9)" : "transparent";

  /* @tweakable CSS3D widget panel pixel dimensions (matches 5:7 Blender panel ratio) */
  const panelWidth = 500;
  const panelHeight = 700;

  // Create container div - clean design matching portal theme
  // Firefox/Safari: remove border-radius & backface-visibility (causes 3D transform artifacts)
  const container = document.createElement("div");
  container.id = "css3d-widget-container";
  container.style.cssText = `
        width: ${panelWidth}px;
        height: ${panelHeight}px;
        background: ${isFirefoxOrSafari ? colorScheme.bg.replace("0.95", "1") : colorScheme.bg};
        border: 2px solid ${colorScheme.primary};
        border-radius: ${isFirefoxOrSafari ? "0" : "8px"};
        overflow: hidden;
        display: flex;
        flex-direction: column;
        ${isFirefoxOrSafari ? "" : "backface-visibility: hidden;"}
    `;

  // Header with title and close button
  const header = document.createElement("div");
  header.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 12px;
        background: ${colorScheme.primary}22;
        border-bottom: 1px solid ${colorScheme.primary}66;
        pointer-events: auto;
    `;

  const titleEl = document.createElement("span");
  titleEl.innerHTML = `<span style="margin-right: 8px;">${icon || "📱"}</span>${title || "Widget"}`;
  titleEl.style.cssText = `
        color: ${colorScheme.primary};
        font-size: 14px;
        font-weight: bold;
        font-family: 'Segoe UI', Arial, sans-serif;
    `;

  // Button container for header buttons
  const btnContainer = document.createElement("div");
  btnContainer.style.cssText = `
        display: flex;
        gap: 6px;
        align-items: center;
    `;

  // Firefox/Safari: use rectangular buttons (border-radius causes 3D transform artifacts)
  const btnRadius = isFirefoxOrSafari ? "4px" : "50%";
  const btnSize = isFirefoxOrSafari ? "28px" : "26px";

  // 🔒 Scene Lock button
  const lockBtn = document.createElement("button");
  lockBtn.textContent = "🔓";
  lockBtn.title = "Lock/Unlock Scene Controls";
  lockBtn.style.cssText = `
        background: ${btnBg};
        border: 2px solid ${colorScheme.primary};
        color: ${colorScheme.primary};
        width: ${btnSize};
        height: ${btnSize};
        border-radius: ${btnRadius};
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
        pointer-events: auto;
    `;
  lockBtn.onmouseenter = () => {
    lockBtn.style.background = colorScheme.primary;
    lockBtn.style.filter = "brightness(1.2)";
  };
  lockBtn.onmouseleave = () => {
    lockBtn.style.background = window.sceneInteractionLocked
      ? colorScheme.primary
      : btnBg;
    lockBtn.style.filter = "none";
  };
  lockBtn.onclick = () => {
    window.sceneInteractionLocked = !window.sceneInteractionLocked;
    lockBtn.textContent = window.sceneInteractionLocked ? "🔒" : "🔓";
    lockBtn.style.background = window.sceneInteractionLocked
      ? colorScheme.primary
      : btnBg;
  };

  // 🆕 New Tab button (prominent on Firefox/Safari - better widget viewing option)
  const newTabBtn = document.createElement("button");
  newTabBtn.textContent = "🔗";
  newTabBtn.title = isFirefoxOrSafari
    ? "Open in New Tab (Recommended for Firefox/Safari)"
    : "Open in New Tab";
  newTabBtn.style.cssText = `
        background: ${isFirefoxOrSafari ? colorScheme.primary : btnBg};
        border: 2px solid ${colorScheme.primary};
        color: ${isFirefoxOrSafari ? "#000" : colorScheme.primary};
        width: ${btnSize};
        height: ${btnSize};
        border-radius: ${btnRadius};
        font-size: 14px;
        cursor: pointer;
        transition: all 0.2s;
        pointer-events: auto;
        ${isFirefoxOrSafari ? "animation: pulse-glow 2s infinite;" : ""}
    `;
  newTabBtn.onmouseenter = () => {
    newTabBtn.style.background = colorScheme.primary;
    newTabBtn.style.color = "#000";
  };
  newTabBtn.onmouseleave = () => {
    newTabBtn.style.background = isFirefoxOrSafari
      ? colorScheme.primary
      : btnBg;
    newTabBtn.style.color = isFirefoxOrSafari ? "#000" : colorScheme.primary;
  };
  newTabBtn.onclick = () => {
    // Open in minimal popup window
    const popupWidth = 520;
    const popupHeight = 720;
    const left = (screen.width - popupWidth) / 2;
    const top = (screen.height - popupHeight) / 2;
    window.open(
      htmlUrl,
      "_blank",
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`,
    );
  };

  // ❌ Close button
  const closeBtn = document.createElement("button");
  closeBtn.textContent = "✕";
  closeBtn.title = "Close Widget";
  closeBtn.style.cssText = `
        background: ${btnBg};
        border: 2px solid ${colorScheme.primary};
        color: ${colorScheme.primary};
        width: ${btnSize};
        height: ${btnSize};
        border-radius: ${btnRadius};
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
        pointer-events: auto;
    `;
  closeBtn.onmouseenter = () => {
    closeBtn.style.background = colorScheme.primary;
    closeBtn.style.color = "#000";
  };
  closeBtn.onmouseleave = () => {
    closeBtn.style.background = btnBg;
    closeBtn.style.color = colorScheme.primary;
  };
  closeBtn.onclick = () => closeWidgetPanel(panelMesh);

  btnContainer.appendChild(lockBtn);
  btnContainer.appendChild(newTabBtn);
  btnContainer.appendChild(closeBtn);

  header.appendChild(titleEl);
  header.appendChild(btnContainer);

  // Iframe container
  const iframeContainer = document.createElement("div");
  iframeContainer.style.cssText = `
        flex: 1;
        position: relative;
        overflow: hidden;
        pointer-events: auto;
    `;

  const iframe = document.createElement("iframe");
  iframe.src = htmlUrl;
  if (new URL(htmlUrl, location.href).pathname === "/widgets/clipboard/") {
    iframe.allow = "clipboard-read 'self'; clipboard-write 'self'";
  }
  iframe.style.cssText = `
        width: 100%;
        height: 100%;
        border: none;
        background: #0a1420;
    `;

  iframeContainer.appendChild(iframe);
  container.appendChild(header);
  container.appendChild(iframeContainer);

  // Create CSS3DObject
  const css3DObject = new CSS3DObject(container);

  // Position at mesh center
  css3DObject.position.copy(center);

  // Slight Y rotation for 3D look
  /* @tweakable CSS3D widget panel Y rotation */
  const panelYRotation = -0.2;
  css3DObject.rotation.set(0, panelYRotation, 0);

  // Scale to fit mesh (fill to edges)
  /* @tweakable CSS3D widget scale factor - 1.0 fills mesh completely */
  const scaleFillFactor = 1.0;
  const scaleX = (size.x * scaleFillFactor) / panelWidth;
  const scaleY = (size.y * scaleFillFactor) / panelHeight;
  const uniformScale = Math.min(scaleX, scaleY);
  css3DObject.scale.set(uniformScale, uniformScale, uniformScale);

  // Add to scene
  scene.add(css3DObject);
  activeCSS3DObject = css3DObject;

  // Store for sync
  window.activeWidgetCSS3D = css3DObject;
  window.activeWidgetBaseRotation = panelYRotation;
}

// ❌ Close widget panel
function closeWidgetPanel(panelMesh) {
  // 🔊 Play close sound
  if (window.playSpatialSound) {
    window.playSpatialSound("panelClose");
  }

  // 🔓 Unlock scene interaction
  window.sceneInteractionLocked = false;

  // Remove CSS3D object
  if (activeCSS3DObject) {
    scene.remove(activeCSS3DObject);
    activeCSS3DObject = null;
  }
  window.activeWidgetCSS3D = null;
  window.activeChatCSS3D = null;
  window.activeChatCenter = null;
  window.activeWidgetIsChat = false;
  window.activeChatMeshInitQuatInv = null;

  // Hide mesh
  if (panelMesh) panelMesh.visible = false;
  if (window.activeWidgetMesh) {
    window.activeWidgetMesh.visible = false;
    window.activeWidgetMesh = null;
  }

  // 🔄 Reset model rotation to initial state
  if (model && typeof initialModelRotationY !== "undefined") {
    gsap.to(model.rotation, {
      y: initialModelRotationY,
      duration: 1.0,
      ease: "power2.out",
    });
  }

  // Restore camera to centered position at zoom 3.0
  gsap.to(camera.position, {
    x: 0,
    y: 0,
    z: 3.0,
    duration: 1.0,
    ease: "power2.out",
    onUpdate: () => camera.lookAt(0, 0, 0),
    onComplete: () => {
      window.originalCameraState = null;
    },
  });

  // Resume audio
  if (window.resumeSpatialAudio) window.resumeSpatialAudio();
}

// 🎬 Show video left panel
function showVideoOnLeftPanel(item) {
  const videoUrl = item.video || "";

  if (!videoUrl || videoUrl.trim() === "") {
    console.warn("❌ No video URL:", item);
    return;
  }

  // 👁️ Show panel + close btn
  let leftPanelMesh = null;
  if (model) {
    model.traverse((mesh) => {
      if (mesh.name === "Left_info_panel1") {
        mesh.visible = true;
        leftPanelMesh = mesh;
      }
      if (mesh.name === "Left_info_panel1_btn_close") {
        mesh.visible = true;
      }
    });
  }

  if (!leftPanelMesh) {
    console.warn("Left_info_panel1 mesh not found");
    return;
  }

  // Create video element
  const video = document.createElement("video");
  const localVideoUrl = item["video-local"] || "";

  video.crossOrigin = "anonymous";
  video.loop = VIDEO_MESH_LOOP;
  video.muted = false;
  video.volume = VIDEO_MESH_VOLUME;
  video.playsInline = true;

  // Try online URL first, fallback to local on error
  video.src = videoUrl;

  video.addEventListener("error", () => {
    if (localVideoUrl && video.src !== localVideoUrl) {
      console.warn(
        "⚠️ Online video failed, falling back to local:",
        localVideoUrl,
      );
      video.src = localVideoUrl;
      video.crossOrigin = ""; // Remove CORS for local files
    } else {
      console.error("❌ Both online and local video failed to load");
    }
  });

  // Wait for video to be ready before creating texture
  video.addEventListener("loadeddata", () => {
    // Create video texture
    const videoTexture = new THREE.VideoTexture(video);
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.format = THREE.RGBAFormat;
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.needsUpdate = true;

    // 🔄 Mirror video vertically only (don't touch Blender texture)
    videoTexture.repeat.set(1, -1); // Flip Y-axis only
    videoTexture.offset.set(0, 1); // Shift back to visible area

    // Store original material
    const originalMaterial = leftPanelMesh.material;
    leftPanelMesh.userData.originalMaterial = originalMaterial;

    // Create video material with emissive properties for better visibility
    const videoMaterial = new THREE.MeshBasicMaterial({
      map: videoTexture,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    // Apply video material to mesh
    leftPanelMesh.material = videoMaterial;
    leftPanelMesh.material.needsUpdate = true;

    // Store video reference for cleanup
    leftPanelMesh.userData.videoElement = video;
    leftPanelMesh.userData.videoTexture = videoTexture;

    // Start video playback
    if (VIDEO_MESH_AUTOPLAY) {
      video.play().catch((err) => {
        console.warn(
          "Video autoplay failed, user interaction may be required:",
          err,
        );
      });
    }
  });

  // Add event listener for when video ends
  if (VIDEO_AUTO_CLOSE_ON_END) {
    video.addEventListener("ended", () => {
      setTimeout(() => {
        closeVideoPanel(leftPanelMesh);
      }, VIDEO_CLOSE_DELAY * 1000);
    });
  }

  // Focus camera on the mesh
  focusLeftVideoPanel(leftPanelMesh);
}

// Focus camera on left video panel with proper angle
function focusLeftVideoPanel(mesh) {
  if (!mesh || !camera) return;

  isZoomedIn = true;
  window.isZoomedIn = true;

  // Calculate mesh center and size
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  // Calculate optimal camera position
  const distance = Math.max(
    maxDim * window.LEFT_VIDEO_PANEL_FOCUS_DISTANCE,
    1.0,
  );
  const targetPosition = center.clone();

  // Apply angle offsets for better viewing
  targetPosition.x += window.LEFT_VIDEO_PANEL_CAMERA_ANGLE_X;
  targetPosition.y += window.LEFT_VIDEO_PANEL_CAMERA_ANGLE_Y;
  targetPosition.z += distance;

  // Animate camera to focus position
  gsap.to(camera.position, {
    duration: window.LEFT_VIDEO_PANEL_TRANSITION_DURATION,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
  });

  // Look at the mesh center
  gsap.to(camera.rotation, {
    duration: window.LEFT_VIDEO_PANEL_TRANSITION_DURATION,
    onUpdate: () => {
      camera.lookAt(center);
    },
    ease: "power2.inOut",
  });
}

// 🔘 Apply button visibility based on JSON display-btn* fields
function applyButtonVisibility(model, linkData) {
  // Clear previous active glow meshes
  activeGlowMeshes = [];

  linkData.forEach((item) => {
    // Check all possible button fields
    const buttonFields = [
      {
        display: "display-btn1",
        name:
          item["glb-object-1-1-btn1"] ||
          item["glb-object-1-2-btn1"] ||
          item["glb-object-1-3-btn1"] ||
          item["glb-object-2-4-btn1"] ||
          item["glb-object-2-5-btn1"] ||
          item["glb-object-2-6-btn1"],
        isMainBtn: true,
      },
      {
        display: "display-btn2",
        name:
          item["glb-object-1-1-btn2"] ||
          item["glb-object-1-2-btn2"] ||
          item["glb-object-1-3-btn2"] ||
          item["glb-object-2-4-btn2"] ||
          item["glb-object-2-5-btn2"] ||
          item["glb-object-2-6-btn2"],
        isMainBtn: true,
      },
      {
        display: "display-btn-video1",
        name: item["glb-object-1-1-btn-video1"],
      },
      {
        display: "display-btn-video2",
        name: item["glb-object-1-2-btn-video2"],
      },
      {
        display: "display-btn-video3",
        name: item["glb-object-1-3-btn-video3"],
      },
      {
        display: "display-btn-video4",
        name: item["glb-object-2-4-btn-video4"],
      },
      {
        display: "display-btn-video5",
        name: item["glb-object-2-5-btn-video5"],
      },
      {
        display: "display-btn-video6",
        name: item["glb-object-2-6-btn-video6"],
      },
      {
        display: "display-btn-video7",
        name: item["glb-object-3-7-btn-video7"],
      },
      {
        display: "display-btn-video8",
        name: item["glb-object-3-8-btn-video8"],
      },
      {
        display: "display-btn-video9",
        name: item["glb-object-3-9-btn-video9"],
      },
      { display: "display-btn-info1", name: item["glb-object-1-1-btn-info1"] },
      { display: "display-btn-info2", name: item["glb-object-1-2-btn-info2"] },
      { display: "display-btn-info3", name: item["glb-object-1-3-btn-info3"] },
      { display: "display-btn-info4", name: item["glb-object-2-4-btn-info4"] },
      { display: "display-btn-info5", name: item["glb-object-2-5-btn-info5"] },
      { display: "display-btn-info6", name: item["glb-object-2-6-btn-info6"] },
      { display: "display-btn-info7", name: item["glb-object-3-7-btn-info7"] },
      { display: "display-btn-info8", name: item["glb-object-3-8-btn-info8"] },
      { display: "display-btn-info9", name: item["glb-object-3-9-btn-info9"] },
    ];

    buttonFields.forEach((field) => {
      if (field.name && item[field.display] !== undefined) {
        const shouldDisplay =
          item[field.display] === "true" || item[field.display] === true;

        model.traverse((mesh) => {
          if (mesh.name === field.name) {
            mesh.visible = shouldDisplay;

            // Add glow effect to visible main buttons (btn1/btn2)
            if (shouldDisplay && field.isMainBtn && mesh.material) {
              applyActiveGlow(
                mesh,
                ACTIVE_BUTTON_GLOW_COLOR,
                ACTIVE_BUTTON_GLOW_INTENSITY,
              );
            }
          }
        });
      }
    });

    // Add glow to widget wheels (Wheel_3-7, 3-8, 3-9) if they have widget-path
    if (item["widget-path"] && item["glb-object"]) {
      model.traverse((mesh) => {
        if (mesh.name === item["glb-object"]) {
          applyActiveGlow(
            mesh,
            ACTIVE_WIDGET_GLOW_COLOR,
            ACTIVE_WIDGET_GLOW_INTENSITY,
          );
        }
      });
    }
  });

  // Start the glow pulse animation
  startActiveGlowAnimation();
}

// Helper function to close video panel and restore original state
function closeVideoPanel(mesh) {
  if (!mesh) return;

  // 🔊 Resume spatial audio when video panel closes
  if (window.resumeSpatialAudio) window.resumeSpatialAudio();

  // Stop and cleanup video completely
  if (mesh.userData.videoElement) {
    const video = mesh.userData.videoElement;
    video.pause();
    video.currentTime = 0;
    video.muted = true;
    video.src = "";
    video.load();
    if (video.parentNode) video.remove();
    mesh.userData.videoElement = null;
  }

  // Dispose video texture
  if (mesh.userData.videoTexture) {
    mesh.userData.videoTexture.dispose();
    mesh.userData.videoTexture = null;
  }

  // Restore original material
  if (mesh.userData.originalMaterial) {
    mesh.material = mesh.userData.originalMaterial;
    mesh.material.needsUpdate = true;
    mesh.userData.originalMaterial = null;
  }

  // 🙈 Hide panel + close btn
  mesh.visible = false;
  if (model) {
    model.traverse((m) => {
      if (m.name === "Left_info_panel1_btn_close") {
        m.visible = false;
      }
    });
  }

  // Return camera to original position
  returnCameraToOriginal();

  // Reset focus state
  if (RESET_FOCUS_ON_MODAL_CLOSE) {
    setTimeout(() => {
      isAutoUnfocused = false;
    }, FOCUS_RESET_DELAY * 1000);
  }
}

// Remove old showVideoOnMesh function
// New function to show video directly on 3D mesh
function showVideoOnMesh(item) {
  // This function is now replaced by showVideoOnLeftPanel
  showVideoOnLeftPanel(item);
}

// Update focusVideoMesh to use focusLeftVideoPanel
function focusVideoMesh(mesh) {
  // This function is now replaced by focusLeftVideoPanel
  focusLeftVideoPanel(mesh);
}

// 📐 Initialize CSS3D Renderer for HTML-in-3D panels
function initCSS3DRenderer() {
  // Create CSS3D renderer
  rendererCSS3D = new CSS3DRenderer();
  rendererCSS3D.setSize(window.innerWidth, window.innerHeight);
  rendererCSS3D.domElement.style.position = "absolute";
  rendererCSS3D.domElement.style.top = "0";
  rendererCSS3D.domElement.style.left = "0";
  rendererCSS3D.domElement.style.pointerEvents = "none"; // Let WebGL canvas handle mouse initially
  rendererCSS3D.domElement.style.zIndex = "100"; // High z-index to be above everything
  rendererCSS3D.domElement.style.overflow = "visible";
  rendererCSS3D.domElement.id = "css3d-container";

  // Append to body instead of canvas container for proper layering
  document.body.appendChild(rendererCSS3D.domElement);

  css3DContainer = rendererCSS3D.domElement;
}

// 📐 Sync CSS3D panels with their meshes (called every frame for scene rotation)
function syncCSS3DWithMesh() {
  // Sync perpendicular panel (Earth's Fever)
  if (activeCSS3DObject && window.activePerpendicularMesh) {
    const mesh = window.activePerpendicularMesh;
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    activeCSS3DObject.position.copy(center);

    if (model) {
      const baseYRotation = -0.3;
      activeCSS3DObject.rotation.set(0, baseYRotation + model.rotation.y, 0);
    }
  }

  // Sync widget panel (API Settings, Clipboard, etc.)
  if (window.activeWidgetCSS3D && window.activeWidgetMesh) {
    const mesh = window.activeWidgetMesh;
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());

    // 🌐 Chat panel: track mesh world rotation delta + apply user offsets
    if (window.activeWidgetIsChat) {
      window.activeWidgetCSS3D.position.set(
        center.x + (window.CHAT_3D_POS_X_OFFSET || 0),
        center.y + (window.CHAT_3D_POS_Y_OFFSET || 0),
        center.z + (window.CHAT_3D_POS_Z_OFFSET || 0),
      );
      // Delta = currentWorldQ * initialWorldQ^-1 (rotation applied since chat opened)
      const curQ = new THREE.Quaternion();
      mesh.getWorldQuaternion(curQ);
      const deltaQ = window.activeChatMeshInitQuatInv
        ? curQ.clone().multiply(window.activeChatMeshInitQuatInv)
        : new THREE.Quaternion();
      // User-defined offset in panel local space
      const userQ = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          THREE.MathUtils.degToRad(window.CHAT_3D_ROT_X_DEG || 0),
          THREE.MathUtils.degToRad(window.CHAT_3D_ROT_Y_DEG || 0),
          THREE.MathUtils.degToRad(window.CHAT_3D_ROT_Z_DEG || 0),
          "XYZ",
        ),
      );
      window.activeWidgetCSS3D.quaternion.copy(deltaQ).multiply(userQ);
    } else {
      window.activeWidgetCSS3D.position.copy(center);
      if (model) {
        const baseYRotation = window.activeWidgetBaseRotation || -0.2;
        window.activeWidgetCSS3D.rotation.set(
          0,
          baseYRotation + model.rotation.y,
          0,
        );
      }
    }
  }
}
// 📐 Show perpendicular panel with real 3D HTML (CSS3DObject)
function showPerpendicularPanel(meshName, htmlUrl, title = "") {
  if (!model) {
    console.warn("Model not loaded");
    return;
  }

  let targetMesh = null;
  model.traverse((mesh) => {
    if (mesh.isMesh && mesh.name === meshName) {
      targetMesh = mesh;
    }
  });

  if (!targetMesh) {
    console.warn(`Mesh ${meshName} not found in model`);
    // Also try window.panelModel if separate
    if (window.panelModel) {
      window.panelModel.traverse((mesh) => {
        if (mesh.isMesh && mesh.name === meshName) {
          targetMesh = mesh;
        }
      });
    }
    if (!targetMesh) {
      console.warn(`Mesh ${meshName} not found in panelModel either`);
      return;
    }
  }

  console.log(`📐 Showing perpendicular panel: ${meshName}`, targetMesh);

  // 🔊 Play panel open sound (but DON'T pause audio - keep 3D experience)
  if (window.playSpatialSound) {
    window.playSpatialSound("panelOpen");
  }

  // 👁️ Make mesh VISIBLE - show it during the whole interaction!
  targetMesh.visible = true;

  // Get mesh world position and rotation for CSS3D placement
  const meshWorldPos = new THREE.Vector3();
  targetMesh.getWorldPosition(meshWorldPos);

  const meshWorldQuat = new THREE.Quaternion();
  targetMesh.getWorldQuaternion(meshWorldQuat);

  // Get mesh size
  const box = new THREE.Box3().setFromObject(targetMesh);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  console.log(`📐 Panel center:`, center, `size:`, size);

  // Store original camera state
  if (!window.originalCameraState) {
    window.originalCameraState = {
      position: camera.position.clone(),
      target: new THREE.Vector3(0, 0, 0),
    };
  }

  // Store reference to active panel mesh
  window.activePerpendicularMesh = targetMesh;

  // Create CSS3D iframe element positioned at the mesh
  createCSS3DPanel(htmlUrl, title, targetMesh, center, size, meshWorldQuat);

  // Focus camera on the panel position (but keep controls active!)
  focusPerpendicularPanel(targetMesh, center);
}

// 📷 Focus camera on perpendicular panel (keeps scene interactive for zoom and rotation!)
function focusPerpendicularPanel(mesh, center) {
  if (!camera) return;

  // 🔊 Play zoom sound
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  // Keep scene fully interactive - don't lock zoom state
  // Scene stays active for mouse wheel zoom and left-click rotation

  /* @tweakable Distance from perpendicular panel when focused (higher = further back) */
  const focusDistance = 4.0;

  // Position camera in front of the panel - use a simple approach:
  // For right panel (positive X center), camera goes to positive Z and looks at panel
  // This gives a nice angled 3D view of the perpendicular panel
  const targetPosition = new THREE.Vector3(
    center.x * 0.3, // Slightly toward center
    center.y + 0.2, // Slightly above panel center
    center.z + focusDistance, // In front along Z
  );

  console.log(
    `📷 Focusing on perpendicular panel at:`,
    center,
    "-> camera:",
    targetPosition,
  );

  // Animate camera to focus position - scene remains interactive!
  gsap.to(camera.position, {
    duration: window.BOTTOM_PANEL_TRANSITION_DURATION,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
    onUpdate: () => {
      camera.lookAt(center);
    },
  });
}

// 🖼️ Create CSS3D panel with iframe (real 3D HTML - integrated into scene, no modal look)
function createCSS3DPanel(htmlUrl, title, panelMesh, center, size, meshQuat) {
  // Remove existing CSS3D object if any
  if (activeCSS3DObject) {
    scene.remove(activeCSS3DObject);
    activeCSS3DObject = null;
  }

  /* @tweakable CSS3D panel pixel dimensions (larger = more content visible) */
  const panelWidth = 1200;
  const panelHeight = 900;

  // Firefox/Safari: use dark solid background instead of transparent (transparency issues)
  const browserType = SmartBrowserDetect.getBrowser();
  const isFirefoxOrSafari =
    browserType === "firefox" || browserType === "safari";
  const btnBgPerp = isFirefoxOrSafari ? "rgba(15, 20, 30, 0.9)" : "transparent";

  // Create container div for the panel - CLEAN 3D look, no modal shadow
  // Firefox/Safari: remove border-radius & backface-visibility (causes 3D transform artifacts)
  const container = document.createElement("div");
  container.id = "css3d-panel-container";
  container.style.cssText = `
        width: ${panelWidth}px;
        height: ${panelHeight}px;
        background: ${isFirefoxOrSafari ? "rgb(8, 15, 22)" : "rgba(8, 15, 22, 0.95)"};
        border: 2px solid rgba(230, 200, 50, 0.9);
        border-radius: ${isFirefoxOrSafari ? "0" : "6px"};
        overflow: hidden;
        display: flex;
        flex-direction: column;
        ${isFirefoxOrSafari ? "" : "backface-visibility: hidden;"}
    `;

  // Header with title and close button - minimal design for 3D integration
  const header = document.createElement("div");
  header.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 10px;
        background: rgba(230, 200, 50, 0.15);
        border-bottom: 1px solid rgba(230, 200, 50, 0.4);
        pointer-events: auto;
    `;

  const titleEl = document.createElement("span");
  titleEl.textContent = title || "Widget";
  titleEl.style.cssText = `
        color: #e6c832;
        font-size: 14px;
        font-weight: bold;
        font-family: 'Segoe UI', Arial, sans-serif;
    `;

  // Button container
  const btnContainerPerp = document.createElement("div");
  btnContainerPerp.style.cssText = `display: flex; gap: 6px;`;

  // Firefox/Safari: use rectangular buttons (border-radius causes 3D transform artifacts)
  const btnRadiusPerp = isFirefoxOrSafari ? "4px" : "50%";
  const btnSizePerp = isFirefoxOrSafari ? "26px" : "24px";

  // 🔗 New Tab button (prominent on Firefox/Safari)
  const newTabBtnPerp = document.createElement("button");
  newTabBtnPerp.textContent = "🔗";
  newTabBtnPerp.title = isFirefoxOrSafari
    ? "Open in New Tab (Recommended)"
    : "Open in New Tab";
  newTabBtnPerp.style.cssText = `
        background: ${isFirefoxOrSafari ? "#e6c832" : btnBgPerp};
        border: 2px solid #e6c832;
        color: ${isFirefoxOrSafari ? "#000" : "#e6c832"};
        width: ${btnSizePerp};
        height: ${btnSizePerp};
        border-radius: ${btnRadiusPerp};
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
        pointer-events: auto;
        ${isFirefoxOrSafari ? "animation: pulse-glow 2s infinite;" : ""}
    `;
  newTabBtnPerp.onmouseenter = () => {
    newTabBtnPerp.style.background = "#e6c832";
    newTabBtnPerp.style.color = "#000";
  };
  newTabBtnPerp.onmouseleave = () => {
    newTabBtnPerp.style.background = isFirefoxOrSafari ? "#e6c832" : btnBgPerp;
    newTabBtnPerp.style.color = isFirefoxOrSafari ? "#000" : "#e6c832";
  };
  newTabBtnPerp.onclick = () => {
    const popupWidth = 1220;
    const popupHeight = 920;
    const left = (screen.width - popupWidth) / 2;
    const top = (screen.height - popupHeight) / 2;
    window.open(
      htmlUrl,
      "_blank",
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`,
    );
  };

  const closeBtn = document.createElement("button");
  closeBtn.textContent = "✕";
  closeBtn.style.cssText = `
        background: ${btnBgPerp};
        border: 2px solid #e6c832;
        color: #e6c832;
        width: ${btnSizePerp};
        height: ${btnSizePerp};
        border-radius: ${btnRadiusPerp};
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
        pointer-events: auto;
    `;
  closeBtn.onmouseenter = () => {
    closeBtn.style.background = "#e6c832";
    closeBtn.style.color = "#000";
  };
  closeBtn.onmouseleave = () => {
    closeBtn.style.background = btnBgPerp;
    closeBtn.style.color = "#e6c832";
  };
  closeBtn.onclick = () => closePerpendicularPanel(panelMesh);

  btnContainerPerp.appendChild(newTabBtnPerp);
  btnContainerPerp.appendChild(closeBtn);

  header.appendChild(titleEl);
  header.appendChild(btnContainerPerp);

  // Iframe container
  const iframeContainer = document.createElement("div");
  iframeContainer.style.cssText = `
        flex: 1;
        position: relative;
        overflow: hidden;
        pointer-events: auto;
    `;

  const iframe = document.createElement("iframe");
  iframe.src = htmlUrl;
  if (new URL(htmlUrl, location.href).pathname === "/widgets/clipboard/") {
    iframe.allow = "clipboard-read 'self'; clipboard-write 'self'";
  }
  iframe.style.cssText = `
        width: 100%;
        height: 100%;
        border: none;
        background: #0a1420;
    `;

  iframeContainer.appendChild(iframe);
  container.appendChild(header);
  container.appendChild(iframeContainer);

  // Create CSS3DObject
  const css3DObject = new CSS3DObject(container);

  // Position at mesh center
  css3DObject.position.copy(center);

  // Rotate to match the perpendicular panel angle (tilted back like a display board)
  // The mesh is angled, so we apply a Y rotation to match its orientation
  // For Right panel: rotate slightly to face the viewer from an angle
  /* @tweakable CSS3D panel Y rotation in radians (positive = rotate right) */
  const panelYRotation = -0.3; // Slight angle to match perpendicular look
  css3DObject.rotation.set(0, panelYRotation, 0);

  // Scale to match mesh size precisely
  // Panel mesh is about 2.7 units wide, CSS panel is 1200px
  /* @tweakable CSS3D panel scale multiplier (1.0 = exact fit, lower = smaller) */
  const scaleFillFactor = 1.0; // Exact fit
  const scaleX = (size.x * scaleFillFactor) / panelWidth;
  const scaleY = (size.y * scaleFillFactor) / panelHeight;
  const uniformScale = Math.min(scaleX, scaleY);
  css3DObject.scale.set(uniformScale, uniformScale, uniformScale);

  // Add to scene
  scene.add(css3DObject);
  activeCSS3DObject = css3DObject;

  // Keep CSS3D container pointer-events: none so scene stays interactive
  // The panel content itself has pointer-events: auto for iframe interaction
  // Scene rotation and zoom work through the WebGL canvas underneath

  console.log(
    `📐 CSS3D panel created at:`,
    center,
    `scale:`,
    uniformScale,
    `rotation applied`,
  );
}

// ❌ Close perpendicular panel and restore camera
function closePerpendicularPanel(panelMesh) {
  // 🔊 Play close sound
  if (window.playSpatialSound) {
    window.playSpatialSound("panelClose");
  }

  // 🔓 Unlock scene interaction
  window.sceneInteractionLocked = false;

  // Remove CSS3D object from scene
  if (activeCSS3DObject) {
    scene.remove(activeCSS3DObject);
    activeCSS3DObject = null;
  }

  // CSS3D container keeps pointer-events: none (scene stays interactive)

  // Hide the panel mesh
  if (panelMesh) {
    panelMesh.visible = false;
  }
  // Also check stored reference
  if (window.activePerpendicularMesh) {
    window.activePerpendicularMesh.visible = false;
    window.activePerpendicularMesh = null;
  }

  // 🔄 Reset model rotation to initial state
  if (model && typeof initialModelRotationY !== "undefined") {
    gsap.to(model.rotation, {
      y: initialModelRotationY,
      duration: 1.0,
      ease: "power2.out",
    });
  }

  // Restore camera to centered position at zoom 3.0
  gsap.to(camera.position, {
    x: 0,
    y: 0,
    z: 3.0,
    duration: 1.0,
    ease: "power2.out",
    onUpdate: () => {
      camera.lookAt(0, 0, 0);
    },
    onComplete: () => {
      window.originalCameraState = null;
    },
  });

  // Resume spatial audio
  if (window.resumeSpatialAudio) window.resumeSpatialAudio();

  console.log(
    "📐 Perpendicular panel closed - scene reset to zoom 3.0 & unlocked",
  );
}

// 📄 Show bottom panel overlay
// 💬 Render an info URL as CSS3D iframe attached to Bottom_info_panel1 mesh (true 3D, like Right panel)
function showChatOnBottomPanel(item) {
  const infoUrl = item.info || item.websim || "";
  if (!infoUrl) {
    console.warn("❌ showChatOnBottomPanel: no info URL", item);
    return;
  }

  let bottomPanelMesh = null;
  if (model) {
    model.traverse((m) => {
      if (m.name === "Bottom_info_panel1") bottomPanelMesh = m;
    });
  }
  if (!bottomPanelMesh) {
    console.warn("❌ Bottom_info_panel1 not found, falling back to overlay");
    showBottomPanel(item);
    return;
  }

  bottomPanelMesh.visible = true;

  // 🔊 Open sound
  if (window.playSpatialSound) window.playSpatialSound("panelOpen");

  const box = new THREE.Box3().setFromObject(bottomPanelMesh);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  if (!window.originalCameraState) {
    window.originalCameraState = {
      position: camera.position.clone(),
      target: new THREE.Vector3(0, 0, 0),
    };
  }

  window.activeWidgetMesh = bottomPanelMesh;

  // Reuse the CSS3D widget renderer (color scheme W1=blue index 0 for chat)
  createCSS3DWidgetPanel(
    infoUrl,
    item.title || "SmΔrt Chat",
    item.icon || "💬",
    bottomPanelMesh,
    center,
    size,
    0,
  );

  // 🎯 Align CSS3D plane with Bottom_info_panel1 — live tunable via debug panel (Ctrl+Shift+D)
  if (activeCSS3DObject) {
    activeCSS3DObject.rotation.set(
      THREE.MathUtils.degToRad(window.CHAT_3D_ROT_X_DEG),
      THREE.MathUtils.degToRad(window.CHAT_3D_ROT_Y_DEG),
      THREE.MathUtils.degToRad(window.CHAT_3D_ROT_Z_DEG),
    );
    // Apply position offset (added to mesh center)
    activeCSS3DObject.position.set(
      center.x + window.CHAT_3D_POS_X_OFFSET,
      center.y + window.CHAT_3D_POS_Y_OFFSET,
      center.z + window.CHAT_3D_POS_Z_OFFSET,
    );
    // Resize container div + apply user scale; mask = clip-path crop on all 4 edges
    // Use direct element reference from CSS3DObject (more reliable than getElementById)
    const container =
      activeCSS3DObject.element ||
      document.getElementById("css3d-widget-container");
    if (container) {
      container.style.width = window.CHAT_3D_WIDTH_PX + "px";
      container.style.height = window.CHAT_3D_HEIGHT_PX + "px";
      const applyMask = () => {
        const inset = window.CHAT_3D_FRAME_INSET_PX || 0;
        const clipVal = inset > 0 ? `inset(${inset}px)` : "none";
        container.style.setProperty("clip-path", clipVal, "important");
        container.style.setProperty("-webkit-clip-path", clipVal, "important");
        container.style.setProperty("overflow", "hidden", "important");
        console.log(`🎭 Chat mask applied: ${clipVal} on`, container);
      };
      applyMask();
      // Re-apply on next two frames in case CSS3DRenderer / layout overrides
      requestAnimationFrame(applyMask);
      requestAnimationFrame(() => requestAnimationFrame(applyMask));
    }
    const baseScale = activeCSS3DObject.scale.x; // uniform after createCSS3DWidgetPanel
    activeCSS3DObject.scale.setScalar(baseScale * window.CHAT_3D_SCALE);
    // Cache for live updates from debug-panel
    window.activeChatCSS3D = activeCSS3DObject;
    window.activeChatCenter = center.clone();
    window.activeChatBaseScale = baseScale;
    // Cache initial mesh world quaternion (inverted) to track delta rotation
    const initQ = new THREE.Quaternion();
    bottomPanelMesh.getWorldQuaternion(initQ);
    window.activeChatMeshInitQuatInv = initQ.invert();
    window.activeWidgetBaseRotation = THREE.MathUtils.degToRad(
      window.CHAT_3D_ROT_Y_DEG,
    );
    window.activeWidgetIsChat = true;
  }

  // Focus camera on the bottom panel
  focusBottomPanel(bottomPanelMesh);
}

function showBottomPanel(item) {
  const infoUrl = item.info || "";

  if (!infoUrl || infoUrl.trim() === "") {
    console.warn("❌ No info URL:", item);
    return;
  }

  // 🔊 Play panel open sound AND pause audio immediately
  if (window.playSpatialSound) {
    window.playSpatialSound("panelOpen");
  }
  // Pause spatial audio + wind IMMEDIATELY
  if (window.pauseSpatialAudio) window.pauseSpatialAudio();

  // 👁️ Find bottom panel mesh and make it visible
  let bottomPanelMesh = null;
  if (model) {
    model.traverse((mesh) => {
      if (mesh.name === "Bottom_info_panel1") {
        bottomPanelMesh = mesh;
        mesh.visible = true; // 👁️ Show panel during zoom
        console.log("👁️ Bottom panel visible for transition effect");
      }
    });
  }

  if (!bottomPanelMesh) {
    console.warn("Bottom_info_Panel1 mesh not found");
    return;
  }

  // Focus camera on the bottom panel (zoom in)
  focusBottomPanel(bottomPanelMesh);

  // Wait for camera zoom, then show iframe and hide mesh (creates "rising from bottom" effect)
  setTimeout(() => {
    createBottomPanelOverlay(item, infoUrl, bottomPanelMesh);
  }, window.BOTTOM_PANEL_TRANSITION_DURATION * 1000);
}

// Focus camera on bottom panel mesh
function focusBottomPanel(mesh) {
  if (!mesh || !camera) return;

  // 🔊 Play zoom IN sound for bottom panel focus
  if (window.playSpatialSound) window.playSpatialSound("zoom", 1);

  isZoomedIn = true;
  window.isZoomedIn = true;

  // Calculate mesh center and size
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  // Calculate optimal camera position for straight view
  const distance = Math.max(maxDim * window.BOTTOM_PANEL_FOCUS_DISTANCE, 1.0);
  const targetPosition = center.clone();
  targetPosition.z += distance;

  // Animate camera to focus position
  gsap.to(camera.position, {
    duration: window.BOTTOM_PANEL_TRANSITION_DURATION,
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    ease: "power2.inOut",
  });

  console.log("Focused camera on bottom panel");
}

// Create bottom panel overlay with adjustable width, 3D rotation, and position (🎛️ Debug controllable)
function createBottomPanelOverlay(item, infoUrl, panelMesh) {
  // Remove any existing bottom panel overlay
  const existingOverlay = document.getElementById("bottom-panel-overlay");
  if (existingOverlay) {
    existingOverlay.remove();
  }

  // 📱 Mobile-responsive sizing
  const isMobileView = isMobile || window.innerWidth <= 768;

  // Calculate width using debug panel percentage
  const overlayWidth = isMobileView ? 96 : window.BOTTOM_PANEL_WIDTH_PERCENTAGE; // 🎛️ Controllable: 50-100%
  const overlayHeight = isMobileView ? 85 : BOTTOM_PANEL_OVERLAY_HEIGHT;

  // Create overlay container with adjustable width, 3D perspective, and position
  const overlay = document.createElement("div");
  overlay.id = "bottom-panel-overlay";

  // 📱 Mobile: center in viewport, no 3D transform
  if (isMobileView) {
    overlay.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: ${overlayWidth}vw;
            height: ${overlayHeight}vh;
            background: rgba(0, 0, 0, 0.95);
            backdrop-filter: blur(10px);
            border: 2px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);
            z-index: 1500;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            opacity: 0;
            transition: opacity 0.5s ease-out, transform 0.5s ease-out;
        `;
  } else {
    overlay.style.cssText = `
            position: fixed;
            bottom: ${window.BOTTOM_PANEL_BOTTOM_POSITION}vh;
            left: calc(50% + ${window.BOTTOM_PANEL_HORIZONTAL_OFFSET}px);
            transform: translate(-50%, 0) perspective(1000px) rotateX(${window.BOTTOM_PANEL_ROTATION_X}deg) rotateY(${window.BOTTOM_PANEL_ROTATION_Y}deg);
            transform-origin: center bottom;
            width: ${overlayWidth}vw;
            height: ${overlayHeight}vh;
            background: rgba(0, 0, 0, 0.95);
            backdrop-filter: blur(10px);
            border: 2px solid rgba(102, 126, 234, 0.3);
            border-radius: 8px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8);
            z-index: 1500;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            opacity: 0;
            transition: opacity 0.5s ease-out, transform 0.5s ease-out;
        `;
  }

  // Create extend button (Slim Modal)
  const extendButton = document.createElement("button");
  extendButton.style.cssText = `
        position: absolute;
        top: 10px;
        right: 52px;
        width: 32px;
        height: 32px;
        background: rgba(102, 126, 234, 0.3);
        border: 1px solid rgba(102, 126, 234, 0.5);
        border-radius: 50%;
        color: #667eea;
        font-size: 18px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
        z-index: 10;
        font-weight: bold;
        line-height: 1;
    `;
  extendButton.innerHTML = "⛶";
  extendButton.title = "Open in Slim Modal (Full Screen)";

  // Extend button hover effect
  extendButton.addEventListener("mouseenter", (e) => {
    extendButton.style.background = "rgba(102, 126, 234, 0.6)";
    extendButton.style.transform = "scale(1.1)";
    // 🔊 Subtle hover sound
    if (window.playSpatialSound) {
      const rect = extendButton.getBoundingClientRect();
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1;
      const y = ((rect.top + rect.height / 2) / window.innerHeight) * -2 + 1;
      window.playSpatialSound("hover", x, y);
    }
  });

  extendButton.addEventListener("mouseleave", () => {
    extendButton.style.background = "rgba(102, 126, 234, 0.3)";
    extendButton.style.transform = "scale(1)";
  });

  // Extend button click - open in Slim Modal
  extendButton.addEventListener("click", () => {
    console.log("📄 Opening in Slim Modal:", infoUrl);

    // Close current overlay
    closeOverlay();

    // 🔄 Reload URL by adding cache-bust param
    const reloadUrl =
      infoUrl + (infoUrl.includes("?") ? "&" : "?") + "_t=" + Date.now();

    // Open in Slim Modal with width percentage control (min 25%)
    showInPageModal(
      item,
      reloadUrl,
      {
        w: window.innerWidth * 0.95,
        h: window.innerHeight * 0.95,
        useWidthPercentage: true, // Use BOTTOM_PANEL_WIDTH_PERCENTAGE
      },
      true,
    ); // Show unextend button
  });

  // Create close button
  const closeButton = document.createElement("button");
  closeButton.style.cssText = `
        position: absolute;
        top: 10px;
        right: 10px;
        width: 32px;
        height: 32px;
        background: rgba(255, 100, 100, 0.3);
        border: 1px solid rgba(255, 100, 100, 0.5);
        border-radius: 50%;
        color: #ff6666;
        font-size: 20px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
        z-index: 10;
        font-weight: normal;
        line-height: 1;
    `;
  closeButton.textContent = "×";
  closeButton.title = "Close";

  // Close button hover effect
  closeButton.addEventListener("mouseenter", (e) => {
    closeButton.style.background = "rgba(255, 100, 100, 0.6)";
    closeButton.style.transform = "scale(1.1)";
    // 🔊 Subtle hover sound
    if (window.playSpatialSound) {
      const rect = closeButton.getBoundingClientRect();
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1;
      const y = ((rect.top + rect.height / 2) / window.innerHeight) * -2 + 1;
      window.playSpatialSound("hover", x, y);
    }
  });

  closeButton.addEventListener("mouseleave", () => {
    closeButton.style.background = "rgba(255, 100, 100, 0.3)";
    closeButton.style.transform = "scale(1)";
  });

  // Create iframe
  const iframe = document.createElement("iframe");
  iframe.src = infoUrl;
  iframe.title = `${item.title} - Info`;
  iframe.style.cssText = `
        width: 100%;
        height: 100%;
        border: none;
        background: white;
        opacity: 0;
        transition: opacity 0.3s ease-in;
    `;

  // Wait for iframe to load completely before showing it and hiding panel mesh
  iframe.addEventListener("load", () => {
    console.log("📄 Iframe loaded completely");

    // Fade in the iframe content
    setTimeout(() => {
      iframe.style.opacity = "1";
      console.log("✨ Iframe content visible");

      // Hide the 3D panel mesh after iframe is fully visible
      setTimeout(() => {
        if (panelMesh) {
          panelMesh.visible = false;
          console.log("🙈 Panel mesh hidden after iframe display");
        }
      }, 300); // Wait for iframe fade-in to complete
    }, 100);
  });

  // Assemble overlay
  overlay.appendChild(extendButton);
  overlay.appendChild(closeButton);
  overlay.appendChild(iframe);
  document.body.appendChild(overlay);

  // Trigger the entrance animation
  requestAnimationFrame(() => {
    overlay.style.opacity = "1";
    console.log("🎭 Bottom panel overlay appearing with 3D perspective");
  });

  // Close functionality
  const closeOverlay = () => {
    // 🔊 Resume audio and play panel close sound
    if (window.resumeSpatialAudio) window.resumeSpatialAudio();
    if (window.playSpatialSound) {
      window.playSpatialSound("panelClose");
    }

    // 📱 Mobile-responsive close animation
    const isMobileView = isMobile || window.innerWidth <= 768;

    overlay.style.opacity = "0";
    if (isMobileView) {
      overlay.style.transform = "translate(-50%, -50%) scale(0.95)";
    } else {
      overlay.style.transform = `translate(-50%, 0) perspective(1000px) rotateX(${window.BOTTOM_PANEL_ROTATION_X}deg) rotateY(${window.BOTTOM_PANEL_ROTATION_Y}deg) scale(0.95)`;
    }
    overlay.style.transition = "all 0.3s ease";

    setTimeout(() => {
      if (document.body.contains(overlay)) {
        overlay.remove();
      }
    }, 300);

    // Return camera to original position
    returnCameraToOriginal();

    // Reset focus state
    if (RESET_FOCUS_ON_MODAL_CLOSE) {
      setTimeout(() => {
        isAutoUnfocused = false;
      }, FOCUS_RESET_DELAY * 1000);
    }
  };

  closeButton.onclick = closeOverlay;
}
