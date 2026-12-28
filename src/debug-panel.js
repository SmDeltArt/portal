import { appendWheelMediaControls } from "./wheel-media-controls.js?v=panel-picker";
// 🎛️ Debug Control Panel for SmΔrt Collection Portal
// Real-time adjustment of camera and panel constants

/**
 * Safely resolve an initial debug value from the global window scope.
 * Falls back to the provided default when the global is missing or not numeric.
 * @param {string} name - The global property name to read.
 * @param {number} fallback - The default value when the global is unavailable.
 * @returns {number} Resolved numeric value for initializing controls.
 */
function getInitialValue(name, fallback) {
  const value = window?.[name];
  return typeof value === "number" ? value : fallback;
}

class DebugPanel {
  constructor() {
    this.values = {};
    this.panel = null;
    this.createPanel();
    this.setupToggle();
  }

  /**
   * Build the debug panel container and all control sections.
   * Keeps values in sync with globally exposed runtime constants.
   */
  createPanel() {
    this.panel = document.createElement("div");
    this.panel.id = "debug-panel";
    this.panel.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            width: min(540px, calc(100vw - 32px));
            box-sizing: border-box;
            max-height: 90vh;
            background: rgba(20, 20, 40, 0.95);
            border: 2px solid rgba(102, 126, 234, 0.5);
            border-radius: 12px;
            padding: 20px;
            font-family: 'Courier New', monospace;
            font-size: 11px;
            color: #e0e0e0;
            z-index: 10000;
            overflow-y: auto;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.8);
            backdrop-filter: blur(10px);
            display: none;
        `;

    // 🎯 Title
    const title = document.createElement("div");
    title.textContent = "🎛️ Debug Control Panel";
    title.style.cssText = `
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 15px;
            padding-bottom: 10px;
            border-bottom: 1px solid rgba(102, 126, 234, 0.3);
            text-align: center;
            color: #667eea;
        `;
    const heading = document.createElement("header");
    heading.className = "portal-debug-heading";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close Debug Control Panel");
    close.addEventListener("click", () => this.toggle());
    const audio = document.createElement("button");
    audio.id = "portal-sound-off";
    audio.type = "button";
    audio.textContent = "🔊";
    audio.setAttribute("aria-label", "Turn Portal sound off");
    audio.addEventListener("click", () => window.toggleAllSounds?.());
    heading.append(title, audio, close);
    this.panel.appendChild(heading);

    // 📹 Camera settings
    this.addSection("📹 Camera", [
      {
        name: "INITIAL_CAMERA_DISTANCE",
        value: getInitialValue("INITIAL_CAMERA_DISTANCE", 3.5),
        min: 1,
        max: 30,
        step: 0.5,
      },
      {
        name: "ZOOM_TRANSITION_DURATION",
        value: getInitialValue("ZOOM_TRANSITION_DURATION", 3.0),
        min: 0.5,
        max: 10,
        step: 0.1,
      },
      {
        name: "CAMERA_RETURN_DURATION",
        value: getInitialValue("CAMERA_RETURN_DURATION", 1.5),
        min: 0.5,
        max: 5,
        step: 0.1,
      },
      {
        name: "FOCUS_DISTANCE",
        value: getInitialValue("FOCUS_DISTANCE", 2.0),
        min: 1,
        max: 5,
        step: 0.1,
      },
    ]);

    // 🎞️ Wheel thumbnails (webm 512 → 1024); defaults come from smart-collection-linked-data.json
    const wheelMedia = this.addSection(
      "🎞️ Wheel Media",
      [
        { name: "WHEEL_THUMB_ENABLED", value: getInitialValue("WHEEL_THUMB_ENABLED", 1), min: 0, max: 1, step: 1 },
        { name: "WHEEL_THUMB_HIRES_ZOOM_Z", value: getInitialValue("WHEEL_THUMB_HIRES_ZOOM_Z", 2.2), min: 1, max: 9, step: 0.1 },
        { label: "Zoom release (0 click, 1 auto)", name: "WHEEL_THUMB_RELEASE_MODE", value: getInitialValue("WHEEL_THUMB_RELEASE_MODE", 0), min: 0, max: 1, step: 1 },
        { name: "WHEEL_THUMB_MAX_HIRES", value: getInitialValue("WHEEL_THUMB_MAX_HIRES", 2), min: 1, max: 9, step: 1 },
        { label: "Phase pattern (0–6)", name: "WHEEL_THUMB_ANIM_PATTERN", value: getInitialValue("WHEEL_THUMB_ANIM_PATTERN", 3), min: 0, max: 6, step: 1 },
        { name: "WHEEL_THUMB_OFFSET_STEP", value: getInitialValue("WHEEL_THUMB_OFFSET_STEP", 0.25), min: 0, max: 2, step: 0.05 },
        { name: "WHEEL_THUMB_PLAYBACK_RATE", value: getInitialValue("WHEEL_THUMB_PLAYBACK_RATE", 1), min: 0.25, max: 2, step: 0.05 },
      ],
    );

    this.selectWheel = appendWheelMediaControls(wheelMedia, this.panel, () => this.toggle());

    // 🎬 Left Video Panel
    this.addSection("🎬 Left Video Panel", [
      {
        name: "LEFT_VIDEO_PANEL_FOCUS_DISTANCE",
        value: getInitialValue("LEFT_VIDEO_PANEL_FOCUS_DISTANCE", 1.7),
        min: 1,
        max: 5,
        step: 0.1,
      },
      {
        name: "LEFT_VIDEO_PANEL_TRANSITION_DURATION",
        value: getInitialValue("LEFT_VIDEO_PANEL_TRANSITION_DURATION", 1.2),
        min: 0.3,
        max: 3,
        step: 0.1,
      },
      {
        name: "LEFT_VIDEO_PANEL_CAMERA_ANGLE_Y",
        value: getInitialValue("LEFT_VIDEO_PANEL_CAMERA_ANGLE_Y", 0),
        min: -45,
        max: 45,
        step: 1,
      },
      {
        name: "LEFT_VIDEO_PANEL_CAMERA_ANGLE_X",
        value: getInitialValue("LEFT_VIDEO_PANEL_CAMERA_ANGLE_X", 0),
        min: -45,
        max: 45,
        step: 1,
      },
    ]);

    // 📱 Right Info Panel
    this.addSection("📱 Right Info Panel", [
      {
        name: "RIGHT_INFO_PANEL_HORIZONTAL_OFFSET",
        value: getInitialValue("RIGHT_INFO_PANEL_HORIZONTAL_OFFSET", 70),
        min: 0,
        max: 200,
        step: 5,
      },
      {
        name: "RIGHT_INFO_PANEL_VERTICAL_OFFSET",
        value: getInitialValue("RIGHT_INFO_PANEL_VERTICAL_OFFSET", 0),
        min: -100,
        max: 100,
        step: 5,
      },
      {
        name: "RIGHT_PANEL_TRANSITION_DURATION",
        value: getInitialValue("RIGHT_PANEL_TRANSITION_DURATION", 1.0),
        min: 0.3,
        max: 3,
        step: 0.1,
      },
      {
        name: "RIGHT_PANEL_FOCUS_DISTANCE",
        value: getInitialValue("RIGHT_PANEL_FOCUS_DISTANCE", 2.5),
        min: 1,
        max: 5,
        step: 0.1,
      },
      {
        name: "RIGHT_HTML_PANEL_FOCUS_DISTANCE",
        value: getInitialValue("RIGHT_HTML_PANEL_FOCUS_DISTANCE", 1.8),
        min: 1,
        max: 5,
        step: 0.1,
      },
      {
        name: "RIGHT_HTML_PANEL_TRANSITION_DURATION",
        value: getInitialValue("RIGHT_HTML_PANEL_TRANSITION_DURATION", 1.0),
        min: 0.3,
        max: 3,
        step: 0.1,
      },
    ]);

    // 📄 Bottom Panel (Small Mode)
    this.addSection("📄 Bottom Panel", [
      {
        name: "BOTTOM_PANEL_HORIZONTAL_OFFSET",
        value: getInitialValue("BOTTOM_PANEL_HORIZONTAL_OFFSET", 0),
        min: -100,
        max: 100,
        step: 5,
      },
      {
        name: "BOTTOM_PANEL_VERTICAL_OFFSET",
        value: getInitialValue("BOTTOM_PANEL_VERTICAL_OFFSET", 0),
        min: -100,
        max: 100,
        step: 5,
      },
      {
        name: "BOTTOM_PANEL_FOCUS_DISTANCE",
        value: getInitialValue("BOTTOM_PANEL_FOCUS_DISTANCE", 2.1),
        min: 1,
        max: 5,
        step: 0.1,
      },
      {
        name: "BOTTOM_PANEL_TRANSITION_DURATION",
        value: getInitialValue("BOTTOM_PANEL_TRANSITION_DURATION", 1.1),
        min: 0.3,
        max: 3,
        step: 0.1,
      },
      {
        name: "BOTTOM_PANEL_CONTAINER_OPACITY",
        value: getInitialValue("BOTTOM_PANEL_CONTAINER_OPACITY", 0.2),
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        name: "BOTTOM_PANEL_WIDTH_PERCENTAGE",
        value: getInitialValue("BOTTOM_PANEL_WIDTH_PERCENTAGE", 41),
        min: 25,
        max: 100,
        step: 1,
        label: "Modal Width (%)",
      },
      {
        name: "BOTTOM_PANEL_ROTATION_X",
        value: getInitialValue("BOTTOM_PANEL_ROTATION_X", -6),
        min: -15,
        max: 15,
        step: 0.5,
        label: "Modal Rotation X (deg)",
      },
      {
        name: "BOTTOM_PANEL_ROTATION_Y",
        value: getInitialValue("BOTTOM_PANEL_ROTATION_Y", 6),
        min: -15,
        max: 15,
        step: 0.5,
        label: "Modal Rotation Y (deg)",
      },
      {
        name: "BOTTOM_PANEL_BOTTOM_POSITION",
        value: getInitialValue("BOTTOM_PANEL_BOTTOM_POSITION", 7),
        min: 0,
        max: 20,
        step: 0.5,
        label: "Modal Bottom Gap (vh)",
      },
    ]);

    // 📄 Bottom Panel Extended Mode
    this.addSection("📄 Extended Mode", [
      {
        name: "BOTTOM_PANEL_EXTENDED_WIDTH",
        value: getInitialValue("BOTTOM_PANEL_EXTENDED_WIDTH", 70),
        min: 25,
        max: 100,
        step: 1,
        label: "Extended Width (%)",
      },
      {
        name: "BOTTOM_PANEL_EXTENDED_ROTATION_X",
        value: getInitialValue("BOTTOM_PANEL_EXTENDED_ROTATION_X", 0),
        min: -15,
        max: 15,
        step: 0.5,
        label: "Extended Rotation X (deg)",
      },
      {
        name: "BOTTOM_PANEL_EXTENDED_ROTATION_Y",
        value: getInitialValue("BOTTOM_PANEL_EXTENDED_ROTATION_Y", 0),
        min: -15,
        max: 15,
        step: 0.5,
        label: "Extended Rotation Y (deg)",
      },
      {
        name: "BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION",
        value: getInitialValue("BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION", 2),
        min: 0,
        max: 20,
        step: 0.5,
        label: "Extended Bottom Gap (vh)",
      },
    ]);

    // � 3D Chat Panel (CSS3D rendered on Bottom_info_panel1 mesh)
    this.addSection("🌐 3D Chat Panel (CSS3D)", [
      {
        name: "CHAT_3D_ROT_X_DEG",
        value: getInitialValue("CHAT_3D_ROT_X_DEG", 25),
        min: -90,
        max: 90,
        step: 1,
        label: "3D Chat Rot X (deg)",
      },
      {
        name: "CHAT_3D_ROT_Y_DEG",
        value: getInitialValue("CHAT_3D_ROT_Y_DEG", 0),
        min: -90,
        max: 90,
        step: 1,
        label: "3D Chat Rot Y (deg)",
      },
      {
        name: "CHAT_3D_ROT_Z_DEG",
        value: getInitialValue("CHAT_3D_ROT_Z_DEG", 0),
        min: -180,
        max: 180,
        step: 1,
        label: "3D Chat Rot Z (deg)",
      },
      {
        name: "CHAT_3D_POS_X_OFFSET",
        value: getInitialValue("CHAT_3D_POS_X_OFFSET", 0),
        min: -5,
        max: 5,
        step: 0.05,
        label: "3D Chat Pos X (m)",
      },
      {
        name: "CHAT_3D_POS_Y_OFFSET",
        value: getInitialValue("CHAT_3D_POS_Y_OFFSET", 0),
        min: -5,
        max: 5,
        step: 0.05,
        label: "3D Chat Pos Y (m)",
      },
      {
        name: "CHAT_3D_POS_Z_OFFSET",
        value: getInitialValue("CHAT_3D_POS_Z_OFFSET", 0.1),
        min: -5,
        max: 5,
        step: 0.05,
        label: "3D Chat Pos Z (m)",
      },
      {
        name: "CHAT_3D_WIDTH_PX",
        value: getInitialValue("CHAT_3D_WIDTH_PX", 510),
        min: 200,
        max: 1200,
        step: 10,
        label: "3D Chat Width (px)",
      },
      {
        name: "CHAT_3D_HEIGHT_PX",
        value: getInitialValue("CHAT_3D_HEIGHT_PX", 710),
        min: 200,
        max: 1400,
        step: 10,
        label: "3D Chat Height (px)",
      },
      {
        name: "CHAT_3D_SCALE",
        value: getInitialValue("CHAT_3D_SCALE", 1.2),
        min: 0.2,
        max: 3,
        step: 0.05,
        label: "3D Chat Scale",
      },
      {
        name: "CHAT_3D_FRAME_INSET_PX",
        value: getInitialValue("CHAT_3D_FRAME_INSET_PX", 56),
        min: 0,
        max: 200,
        step: 1,
        label: "3D Chat Frame Mask (px)",
      },
    ]);

    // �🎮 Widget
    this.addSection("🎮 Widget", [
      {
        name: "WIDGET_FOCUS_DURATION",
        value: getInitialValue("WIDGET_FOCUS_DURATION", 1.0),
        min: 0.3,
        max: 3,
        step: 0.1,
      },
      {
        name: "WIDGET_AUTO_UNFOCUS_DELAY",
        value: getInitialValue("WIDGET_AUTO_UNFOCUS_DELAY", 0.3),
        min: 0,
        max: 2,
        step: 0.1,
      },
    ]);

    // ⏱️ Timing
    this.addSection("⏱️ Timing", [
      {
        name: "ACTION_DELAY",
        value: getInitialValue("ACTION_DELAY", 0.4),
        min: 0,
        max: 2,
        step: 0.1,
      },
      {
        name: "FOCUS_HOLD_DURATION",
        value: getInitialValue("FOCUS_HOLD_DURATION", 3.0),
        min: 0.5,
        max: 10,
        step: 0.5,
      },
      {
        name: "GLOW_DURATION",
        value: getInitialValue("GLOW_DURATION", 0.5),
        min: 0.1,
        max: 2,
        step: 0.1,
      },
    ]);

    // 🔄 Action buttons
    const actionsDiv = document.createElement("div");
    actionsDiv.style.cssText = `
            margin-top: 20px;
            padding-top: 15px;
            border-top: 1px solid rgba(102, 126, 234, 0.3);
            display: flex;
            gap: 10px;
        `;

    const resetBtn = document.createElement("button");
    resetBtn.textContent = "🔄 Reset All";
    resetBtn.style.cssText = `
            flex: 1;
            padding: 8px;
            background: rgba(234, 102, 102, 0.2);
            border: 1px solid rgba(234, 102, 102, 0.5);
            border-radius: 6px;
            color: #ea6666;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
        `;
    resetBtn.onclick = () => this.resetAll();
    actionsDiv.appendChild(resetBtn);

    const exportBtn = document.createElement("button");
    exportBtn.textContent = "📋 Export";
    exportBtn.style.cssText = `
            flex: 1;
            padding: 8px;
            background: rgba(102, 234, 147, 0.2);
            border: 1px solid rgba(102, 234, 147, 0.5);
            border-radius: 6px;
            color: #66ea93;
            cursor: pointer;
            font-family: inherit;
            font-size: 11px;
        `;
    exportBtn.onclick = () => this.exportValues();
    actionsDiv.appendChild(exportBtn);

    this.panel.appendChild(actionsDiv);
    document.body.appendChild(this.panel);
  }

  /**
   * Append a titled section of slider controls to the panel.
   * @param {string} title - Section heading.
   * @param {Array<Object>} controls - Collection of control definitions.
   */
  addSection(title, controls) {
    const section = document.createElement("div");
    section.style.cssText = `
            margin-bottom: 20px;
            padding-bottom: 15px;
            border-bottom: 1px solid rgba(102, 126, 234, 0.2);
        `;

    const sectionTitle = document.createElement("div");
    sectionTitle.textContent = title;
    sectionTitle.style.cssText = `
            font-size: 12px;
            font-weight: bold;
            margin-bottom: 12px;
            color: #667eea;
        `;
    section.appendChild(sectionTitle);

    const container = document.createElement("div");
    controls.forEach((control) => {
      this.addControl(container, control);
    });
    section.appendChild(container);

    this.panel.appendChild(section);
    return section;
  }

  /**
   * Build a single slider control and wire it to update global constants.
   * @param {HTMLElement} container - Parent element to receive the control.
   * @param {Object} param1 - Slider configuration.
   * @param {string} param1.name - Global constant name.
   * @param {number} param1.value - Initial numeric value.
   * @param {number} param1.min - Minimum slider value.
   * @param {number} param1.max - Maximum slider value.
   * @param {number} param1.step - Slider increment step.
   * @param {string} [param1.label] - Optional human-readable label.
   */
  addControl(container, { name, value, min, max, step, label: customLabel }) {
    this.values[name] = value;

    const controlDiv = document.createElement("div");
    controlDiv.style.cssText = `
            margin-bottom: 10px;
        `;

    const label = document.createElement("label");
    label.style.cssText = `
            display: flex;
            justify-content: space-between;
            margin-bottom: 5px;
            color: #a0a0a0;
            font-size: 10px;
        `;

    const nameSpan = document.createElement("span");
    nameSpan.textContent = customLabel || name;
    nameSpan.style.cssText = `
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        `;

    const valueSpan = document.createElement("span");
    valueSpan.textContent = value.toFixed(2);
    valueSpan.style.cssText = `
            color: #667eea;
            font-weight: bold;
            margin-left: 10px;
        `;

    label.appendChild(nameSpan);
    label.appendChild(valueSpan);

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = min;
    slider.max = max;
    slider.step = step;
    slider.value = value;
    slider.dataset.default = value;
    slider.dataset.constant = name;
    slider.style.cssText = `
            width: 100%;
            height: 4px;
            background: rgba(102, 126, 234, 0.2);
            border-radius: 2px;
            outline: none;
            -webkit-appearance: none;
        `;

    slider.oninput = (e) => {
      const newValue = parseFloat(e.target.value);
      this.values[name] = newValue;
      valueSpan.textContent = newValue.toFixed(2);
      this.updateConstant(name, newValue);
    };

    controlDiv.appendChild(label);
    controlDiv.appendChild(slider);
    container.appendChild(controlDiv);
  }

  /**
   * Reflect slider updates into global constants and live UI elements.
   * @param {string} name - Global constant name being adjusted.
   * @param {number} value - New value to apply.
   */
  updateConstant(name, value) {
    // WHEEL_THUMB_* are created by the wheel-thumbs module from the JSON policy, possibly after this panel
    if (window[name] !== undefined || name.startsWith("WHEEL_THUMB_")) {
      window[name] = value;
      console.log(`🎛️ Updated: ${name} = ${value}`);

      // ⚡ Special handling for camera position - update immediately
      if (name === "INITIAL_CAMERA_DISTANCE" && window.camera) {
        // Only update Z to avoid breaking camera animations
        if (!window.isZoomedIn) {
          window.camera.position.z = value;
          console.log(`📷 Camera Z position updated to ${value}`);
        }
      }

      // ⚡ Real-time update for bottom panel overlay appearance
      if (
        name === "BOTTOM_PANEL_WIDTH_PERCENTAGE" ||
        name === "BOTTOM_PANEL_ROTATION_X" ||
        name === "BOTTOM_PANEL_ROTATION_Y" ||
        name === "BOTTOM_PANEL_BOTTOM_POSITION"
      ) {
        const overlay = document.getElementById("bottom-panel-overlay");
        const slimModal = document.getElementById("slim-modal");
        const unextendBtn = document.getElementById("slim-unextend");

        if (overlay) {
          if (name === "BOTTOM_PANEL_WIDTH_PERCENTAGE") {
            const minWidth = Math.max(value, 25); // Min 25%
            overlay.style.width = `${minWidth}vw`;
            console.log(`📐 Bottom panel width updated to ${minWidth}vw`);
          } else if (
            name === "BOTTOM_PANEL_ROTATION_X" ||
            name === "BOTTOM_PANEL_ROTATION_Y"
          ) {
            const rotX = window.BOTTOM_PANEL_ROTATION_X;
            const rotY = window.BOTTOM_PANEL_ROTATION_Y;
            overlay.style.transform = `translate(-50%, 0) perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
            console.log(
              `🔄 Bottom panel rotation updated to X=${rotX}° Y=${rotY}°`,
            );
          } else if (name === "BOTTOM_PANEL_BOTTOM_POSITION") {
            overlay.style.bottom = `${value}vh`;
            console.log(`📍 Bottom panel position updated to ${value}vh`);
          }
        }

        // ⚠️ Small panel controls should NOT affect extended mode
        // Extended mode has its own separate controls (BOTTOM_PANEL_EXTENDED_*)
      }

      // ⚡ Real-time update for EXTENDED mode settings
      if (
        name === "BOTTOM_PANEL_EXTENDED_WIDTH" ||
        name === "BOTTOM_PANEL_EXTENDED_ROTATION_X" ||
        name === "BOTTOM_PANEL_EXTENDED_ROTATION_Y" ||
        name === "BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION"
      ) {
        const slimModal = document.getElementById("slim-modal");
        const unextendBtn = document.getElementById("slim-unextend");

        // Only update if Slim Modal is open in extended mode
        if (
          slimModal &&
          slimModal.style.display === "block" &&
          unextendBtn &&
          unextendBtn.style.display === "flex"
        ) {
          if (name === "BOTTOM_PANEL_EXTENDED_WIDTH") {
            const minWidth = Math.max(value, 25);
            slimModal.style.width = `${minWidth}vw`;
            console.log(`📐 Extended mode width updated to ${minWidth}vw`);
          } else if (
            name === "BOTTOM_PANEL_EXTENDED_ROTATION_X" ||
            name === "BOTTOM_PANEL_EXTENDED_ROTATION_Y"
          ) {
            const rotX = window.BOTTOM_PANEL_EXTENDED_ROTATION_X;
            const rotY = window.BOTTOM_PANEL_EXTENDED_ROTATION_Y;
            slimModal.style.transform = `translate(-50%, 0) perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
            console.log(
              `🔄 Extended mode rotation updated to X=${rotX}° Y=${rotY}°`,
            );
          } else if (name === "BOTTOM_PANEL_EXTENDED_BOTTOM_POSITION") {
            slimModal.style.bottom = `${value}vh`;
            slimModal.style.top = "auto";
            console.log(
              `📍 Extended mode bottom position updated to ${value}vh`,
            );
          }
        }
      }
      // ⚡ Live update for 3D CSS3D chat panel (rendered on Bottom_info_panel1 mesh)
      if (name.startsWith("CHAT_3D_")) {
        const obj = window.activeChatCSS3D;
        if (obj) {
          const deg2rad = (d) => (d * Math.PI) / 180;
          if (
            name === "CHAT_3D_ROT_X_DEG" ||
            name === "CHAT_3D_ROT_Y_DEG" ||
            name === "CHAT_3D_ROT_Z_DEG"
          ) {
            obj.rotation.set(
              deg2rad(window.CHAT_3D_ROT_X_DEG),
              deg2rad(window.CHAT_3D_ROT_Y_DEG),
              deg2rad(window.CHAT_3D_ROT_Z_DEG),
            );
            console.log(
              `🎯 3D Chat rotation → X=${window.CHAT_3D_ROT_X_DEG}° Y=${window.CHAT_3D_ROT_Y_DEG}° Z=${window.CHAT_3D_ROT_Z_DEG}°`,
            );
          } else if (
            name === "CHAT_3D_POS_X_OFFSET" ||
            name === "CHAT_3D_POS_Y_OFFSET" ||
            name === "CHAT_3D_POS_Z_OFFSET"
          ) {
            const c = window.activeChatCenter;
            if (c) {
              obj.position.set(
                c.x + window.CHAT_3D_POS_X_OFFSET,
                c.y + window.CHAT_3D_POS_Y_OFFSET,
                c.z + window.CHAT_3D_POS_Z_OFFSET,
              );
              console.log(
                `📍 3D Chat position offset → X=${window.CHAT_3D_POS_X_OFFSET} Y=${window.CHAT_3D_POS_Y_OFFSET} Z=${window.CHAT_3D_POS_Z_OFFSET}`,
              );
            }
          } else if (
            name === "CHAT_3D_WIDTH_PX" ||
            name === "CHAT_3D_HEIGHT_PX" ||
            name === "CHAT_3D_FRAME_INSET_PX"
          ) {
            const container = document.getElementById("css3d-widget-container");
            if (container) {
              container.style.width = window.CHAT_3D_WIDTH_PX + "px";
              container.style.height = window.CHAT_3D_HEIGHT_PX + "px";
              const inset = window.CHAT_3D_FRAME_INSET_PX || 0;
              container.style.clipPath =
                inset > 0 ? `inset(${inset}px)` : "none";
              console.log(
                `📏 3D Chat size → ${window.CHAT_3D_WIDTH_PX}×${window.CHAT_3D_HEIGHT_PX}px (mask=${inset}px)`,
              );
            }
          } else if (name === "CHAT_3D_SCALE") {
            const baseScale = window.activeChatBaseScale || 1.0;
            obj.scale.setScalar(baseScale * window.CHAT_3D_SCALE);
            console.log(`🔍 3D Chat scale → ×${window.CHAT_3D_SCALE}`);
          }
        }
      }
    }
  }

  /**
   * Reset all controls back to their initial default values.
   */
  resetAll() {
    document
      .querySelectorAll('#debug-panel input[type="range"]')
      .forEach((slider) => {
        const name =
          slider.previousElementSibling.querySelector(
            "span:first-child",
          ).textContent;
        const defaultValue = parseFloat(
          slider.getAttribute("data-default") || slider.value,
        );
        slider.value = defaultValue;
        const valueSpan =
          slider.previousElementSibling.querySelector("span:last-child");
        valueSpan.textContent = defaultValue.toFixed(2);
        this.updateConstant(name, defaultValue);
      });
    console.log("🔄 All values reset to defaults");
  }

  /**
   * Copy the current control values as window assignments to the clipboard.
   */
  exportValues() {
    let output = "// 🎛️ Debug Panel Export\n";
    for (const [name, value] of Object.entries(this.values)) {
      output += `window.${name} = ${value};\n`;
    }
    navigator.clipboard.writeText(output).then(() => {
      console.log("📋 Values copied to clipboard!");
      alert("✅ Debug values copied to clipboard!");
    });
  }

  /**
   * Register the keyboard shortcut (Ctrl+Shift+D) to show or hide the panel.
   */
  setupToggle() {
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === "KeyD" && !e.repeat) {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  /**
   * Show the effective WHEEL_THUMB_* values (JSON policy defaults are applied after this panel is built).
   */
  syncWheelThumbSliders() {
    this.panel.querySelectorAll('input[type="range"]').forEach((slider) => {
      const label = slider.previousElementSibling;
      const name = slider.dataset.constant || "";
      if (!name.startsWith("WHEEL_THUMB_") || typeof window[name] !== "number") return;
      slider.value = window[name];
      this.values[name] = window[name];
      label.querySelector("span:last-child").textContent = window[name].toFixed(2);
    });
  }

  /**
   * Toggle the panel visibility state.
   */
  isOpen() {
    return this.panel.style.display !== "none";
  }

  toggle() {
    const opening = !this.isOpen();
    if (opening) this.syncWheelThumbSliders();
    this.panel.style.display = opening ? "block" : "none";
    document.getElementById("portal-debug-toggle")?.setAttribute("aria-expanded", String(opening));

  }
}

/**
 * Initialize and return a new debug panel instance.
 * @returns {DebugPanel} Configured debug panel.
 */
export function initDebugPanel() {
  const debugPanel = new DebugPanel();
  return debugPanel;
}
