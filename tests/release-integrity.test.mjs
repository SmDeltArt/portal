import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("../", import.meta.url);
const file = path => new URL(path, root);
const read = path => readFileSync(file(path), "utf8");
const registry = JSON.parse(read("config/smart-collection-linked-data.json"));

test("release has one active model and its vendored Three.js entry", () => {
  const models = readdirSync(file("assets/")).filter(name=>name.endsWith(".glb"));
  assert.deepEqual(models, ["smrt-panels-support-v003.glb"]);
  assert.match(read("src/main.js"), /assets\/smrt-panels-support-v003\.glb/);
  const three=readFileSync(file("lib/vendor/three-0.160.0/build/three.module.min.js"));
  const blob=createHash("sha1").update(`blob ${three.length}\0`).update(three).digest("hex");
  assert.equal(blob, "9807b610d02fd0a1833fa7ceae44239652c78f3c");
  assert.ok(!existsSync(file("config/smart-collection-linked-data-v003.json")));
});

test("registered local paths, tutorial playlist, and all six final media sets exist", () => {
  for (const item of registry) {
    for (const key of ["widget-path","websim","github","info","video-local","thumb-512","thumb-1024"]) {
      const value=item[key];
      if (!value || /^https?:/.test(value)) continue;
      const path=value.replace(/^\//,"");
      assert.ok(existsSync(file(path.endsWith("/")?path+"index.html":path)), `${item.id}: ${key} ${value}`);
    }
    for (const action of Object.values(item["button-actions"] || {})) {
      if (!action.url.startsWith("/")) continue;
      assert.ok(existsSync(file(action.url.slice(1))), action.url);
    }
  }
  const wheels=registry.filter(x=>x["thumb-512"]&&x["thumb-1024"]);
  assert.equal(wheels.length,6);
  for (const item of wheels) {
    const poster=item["thumb-512"].replace("-thumb-512.webm","-thumb-fixed-512.jpg");
    assert.ok(existsSync(file(poster)), poster);
  }
  const playlist=JSON.parse(read("W2-player-widget/widget_playlist.json"));
  for (const entry of playlist.files) assert.ok(existsSync(file(entry.url.slice(1))),entry.url);
});

test("release avoids old duplicate source trees and broken local launch links", () => {
  for (const path of ["widgets/","api-settings/","smart-color-picker/","tetrais/","assets/architecture_report.json"]) {
    assert.ok(!existsSync(file(path)),path);
  }
  assert.match(read("W1-widgets/index.html"), /https:\/\/studio\.caddeltai\.com/);
  assert.doesNotMatch(read("W1-widgets/index.html"), /href="\/(01-streaming-studio|02-media-forge)\//);
  assert.match(read("00-api-settings/src/api-settings.js"), /"\/00-api-settings\/data\/old-eu-june2026-price-2-Now\.json"/);
});
