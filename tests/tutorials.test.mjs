import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { applyGreenKey } from "../W2-player-widget/chroma-key.js";
import { previewSource } from "../src/wheel-thumbs.js";

test("the wheel registry's media files exist, with distinct narrated clips", () => {
  const root = new URL("../", import.meta.url);
  const registry = JSON.parse(readFileSync(new URL("config/smart-collection-linked-data.json", root)));
  const wheels = registry.filter(row => /^Wheel_[1-3]-[1-9]$/.test(row["glb-object"]));
  assert.equal(new Set(wheels.map(row => row["glb-object"])).size, 9);
  for (const wheel of wheels) {
    const previews = [previewSource(wheel, 512), previewSource(wheel, 1024)];
    const tutorial = wheel.tutorial?.src;
    for (const path of [...previews, tutorial].filter(Boolean)) {
      assert.match(path, /^assets\/wheel\/.+\.(mp4|webm)$/i);
      assert.ok(existsSync(new URL(path, root)), path);
    }
    if (tutorial) assert.ok(!previews.includes(tutorial));
  }
});

test("preview settings support MP4 and legacy WebM and can explicitly clear a source", () => {
  const item = { "thumb-webm-512": "legacy.webm", "thumb-1024": "zoom.mp4" };
  assert.equal(previewSource(item, 512), "legacy.webm");
  assert.equal(previewSource(item, 1024), "zoom.mp4");
  assert.equal(previewSource({ ...item, "thumb-512": "" }, 512), "");
});

test("chroma key preserves neutral pixels and interpolates alpha and green spill at the edge", () => {
  const pixels = new Uint8ClampedArray([80, 80, 80, 255, 0, 255, 0, 255, 100, 151, 100, 255]);
  applyGreenKey(pixels, { tolerance: 0.1, softness: 0.2, spill: 1 });
  assert.deepEqual([...pixels], [80, 80, 80, 255, 0, 0, 0, 0, 100, 126, 100, 128]);
});

test("V003 GLB has all nine canonical wheel pairs, one TetrAIs rectangle and five preserved animation targets", () => {
  const root = new URL("../", import.meta.url);
  const file = readFileSync(new URL("assets/smrt-panels-support-v003.glb", root));
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  assert.equal(file.readUInt32LE(8), file.length);
  const data = JSON.parse(file.toString("utf8",20,20 + file.readUInt32LE(12)));
  const registry = JSON.parse(readFileSync(new URL("config/smart-collection-linked-data.json", root)));
  const names = new Set(data.nodes.map(node => node.name));
  assert.equal(names.size, data.nodes.length);
  for (const item of registry) {
    for (const [key, value] of Object.entries(item)) {
      if (/^glb-(object|layer)/.test(key) && typeof value === "string" && value) {
        assert.ok(names.has(value), value);
      }
    }
    for (const name of Object.keys(item["button-actions"] || {})) assert.ok(names.has(name), name);
  }
  for (let i = 1; i <= 9; i++) {
    const wheel = `Wheel_${Math.ceil(i/3)}-${i}`;
    for (const name of [wheel, `${wheel}_btn_video${i}`, `${wheel}_btn_info${i}`]) assert.ok(names.has(name),name);
  }
  const launch = data.nodes.find(n => n.name === "Wheel_3-9_btn_tetraAIs");
  const position = data.meshes[launch.mesh].primitives[0].attributes.POSITION;
  assert.equal(data.accessors[position].count, 4);
  assert.equal([...names].filter(n => n.startsWith("Wheel_3-9_btn_")).length, 3);
  assert.deepEqual(data.animations.flatMap(a => a.channels.map(c =>
    [data.nodes[c.target.node].name,c.target.path])), [
    ["earth_lowpoly","rotation"],["SmArt_Delta_Rotor","rotation"],
    ["blue_74","scale"],["green_74","scale"],["yellow_74","scale"],
  ]);
  const svg = data.nodes.find(n => n.name === "Wheel_2-4");
  const mat = data.materials[data.meshes[svg.mesh].primitives[0].material];
  const tex = data.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
  assert.equal(data.images[tex.source].name, "Wheel_2-4-thumb-fixed-512");
});

test("the wheel defaults to automatic zoom upgrades and the configured presentations exist", () => {
  const root = new URL("../", import.meta.url);
  const registry = JSON.parse(readFileSync(new URL("config/smart-collection-linked-data.json", root)));
  assert.equal(registry.find(row => row._wheel_thumbs)._wheel_thumbs.swap.release, "auto");
  for (const id of ["01-streaming-studio", "02-media-forge"]) {
    const item = registry.find(row => row.id === id);
    assert.equal(item["btn1-presentation"], false, id);
    const camera = Object.keys(item["button-actions"]).find(name => /_btn_video/.test(name));
    assert.equal(item["button-actions"][camera].mode, "presentation");
    assert.ok(existsSync(new URL(item.tutorial.src, root)), id);
  }
  const media = registry.find(row => row.id === "02-media-forge");
  const size = res => readFileSync(new URL(previewSource(media, res), root)).length;
  assert.ok(size(512) < size(1024) / 2);
});

test("wheel actions use the exact Blender name and validate URL and timing", async () => {
  const { ACTION_PANELS, panelSeconds, readWheelAction, safeActionUrl, wheelForMesh } = await import("../src/wheel-actions.js");
  const base = "http://127.0.0.1:5510/";
  const mesh = "Wheel_3-9_btn_tetraAIs";
  assert.equal(wheelForMesh(mesh), "Wheel_3-9");
  assert.equal(wheelForMesh("Wheel_3-9_bnt_video9"), "Wheel_3-9");
  assert.equal(wheelForMesh("Header_btn1"), "");
  assert.equal(panelSeconds(""), null);
  assert.equal(panelSeconds(-1), null);
  assert.equal(panelSeconds("7.5"), 7.5);
  assert.equal(safeActionUrl("javascript:void(0)", base), null);
  assert.equal(safeActionUrl(undefined, base), null);
  const item = { "button-actions": { [mesh]: { mode: "left-panel", url: "/W1-widgets/", seconds: 6 } } };
  assert.deepEqual(readWheelAction(item, mesh, base), {
    mode: "left-panel", url: base + "W1-widgets/", seconds: 6, panel: "Left_info_panel1",
  });
  assert.equal(readWheelAction(item, "Wheel_3-9_btn1", base), null);
  for (const panel of ACTION_PANELS) {
    item["button-actions"][mesh] = { mode: "panel", url: "/W1-widgets/", panel };
    assert.equal(readWheelAction(item, mesh, base).panel, panel);
  }
  item["button-actions"][mesh].panel = "Left_info_panel1_btn_close";
  assert.equal(readWheelAction(item, mesh, base), null);
  item["button-actions"][mesh] = { mode: "presentation", url: "https://example.test/a.mp4" };
  assert.equal(readWheelAction(item, mesh, base), null);
});

test("V003 button roles and visibility are registry-driven", async () => {
  const { wheelButtonBindings, wheelButtonRole, readWheelAction } = await import("../src/wheel-actions.js");
  const items = JSON.parse(readFileSync(new URL("../config/smart-collection-linked-data.json", import.meta.url)));
  const studio = items.find(i => i.id === "01-streaming-studio");
  assert.equal(wheelButtonRole(studio, "Wheel_1-1_btn_vercel"), "btn2");
  assert.equal(wheelButtonBindings(studio).find(b => b.role==="btn1").visible, false);
  assert.equal(wheelButtonBindings(studio).find(b => b.role==="btn-studio").visible, true);
  const tet = items.find(i => i.id === "tetrAIs-3d");
  assert.equal(readWheelAction(tet, "Wheel_3-9_btn_tetraAIs","http://localhost/").panel,"Right_Perpendicular_modal_panel1");
});
