import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { WheelThumbs, wheelCell } from "../src/wheel-thumbs.js";
import { wheelButtonBindings } from "../src/wheel-actions.js";

const path = name => new URL("../" + name, import.meta.url);
const registry = JSON.parse(readFileSync(path("config/smart-collection-linked-data.json")));
const glb = readFileSync(path("assets/smrt-panels-support-v003.glb"));
const model = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
const nodes = new Map(model.nodes.map(node=>[node.name,node]));
const { intro, transport } = registry[0]._presentation;

test("the intro timeline addresses real, enabled controls and local clips", () => {
  const hidden = new Set(registry.flatMap(wheelButtonBindings).filter(b=>!b.visible).map(b=>b.name));
  assert.equal(intro.clips.length,2);
  for (const clip of intro.clips) {
    assert.ok(existsSync(path(clip.src)));
    let last = 0;
    for(const [a,b,target,label] of clip.cues) {
      assert.ok(a>=last && b>a && label);
      assert.ok(nodes.has(target) && !hidden.has(target),target);
      last=b;
    }
  }
});

test("the GLB has five invisible hit targets, with play and pause sharing one slot", () => {
  const group=nodes.get(transport.group);
  const items=group.children.map(i=>model.nodes[i]);
  for(const name of Object.values(transport.controls)) assert.ok(items.includes(nodes.get(name)));
  const hits=items.filter(node=>node.extras?.hitFor);
  assert.equal(hits.length,5);
  for(const node of hits) {
    assert.ok(items.includes(nodes.get(node.extras.hitFor)));
    const material=model.materials[model.meshes[node.mesh].primitives[0].material];
    assert.equal(material.pbrMetallicRoughness.baseColorFactor[3],0);
  }
  assert.deepEqual(nodes.get(transport.controls.play).translation,nodes.get(transport.controls.pause).translation);
});

test("Studio body and camera no longer open the same movie", () => {
  const item=registry.find(r=>r.id==="01-streaming-studio");
  assert.ok(item["preview-targets"].includes("Wheel_1-1_btn_studio"));
  assert.equal(item["button-actions"]["Wheel_1-1_btn_studio"],undefined);
  assert.match(item["button-actions"]["Wheel_1-1_btn_video1"].url,/63s.*mp4$/);
  assert.match(item["thumb-1024"],/1024.webm$/);
  assert.equal(registry[0]._wheel_thumbs.swap.trigger,"focus-complete");
  assert.equal(registry[0]._wheel_thumbs.hires.loop,false);
  assert.equal(registry[0]._wheel_thumbs.hires.muted,false);
});

test("the idle clock stays inside each readable range, including after a long pause", () => {
  const ctrl=Object.create(WheelThumbs.prototype);
  const settings={rate:1,pattern:"diagonal",offsetStep:.25};
  for(const item of registry.filter(row=>row["thumb-loop-range"])) {
    const [a,b]=item["thumb-loop-range"];
    const wheel={item,cell:wheelCell(item["glb-object"])};
    for(const t of [0,.5,9,180.7,3599]) {
      const now=ctrl.idleTime(wheel,{duration:10.1},t,settings);
      assert.ok(now>=a && now<b);
    }
  }
  const w2=registry.find(r=>r["glb-object"]==="Wheel_3-8");
  assert.ok(existsSync(path(w2["thumb-fixed"])) && existsSync(path(w2["thumb-512"])));
  assert.equal(w2["thumb-1024"],undefined);
});

test("a foreground texture stays in place until the player restores the 512 loop", () => {
  const ctrl=Object.create(WheelThumbs.prototype);
  const lo={ready:true,texture:{},video:{pause(){this.paused=true;}}};
  const wheel={key:"Wheel_1-1",mesh:{material:{}},lo,originalMap:{}};
  ctrl.wheels=[wheel];
  ctrl.seek=()=>{};
  ctrl.play=handle=>{handle.video.paused=false;};
  const hi={texture:{}};
  ctrl.present(wheel.key,hi);
  ctrl.show(wheel);
  assert.equal(wheel.mesh.material.map,hi.texture);
  assert.equal(lo.video.paused,true);
  ctrl.restore(wheel.key);
  assert.equal(wheel.mesh.material.map,lo.texture);
  assert.equal(lo.video.paused,false);
  assert.equal(wheel.hi,null);
});

test("the two widget posters in the GLB match the supplied 512 files byte for byte",()=>{
  const offset = glb.readUInt32LE(12)+28;
  for (const id of ["Wheel_3-7","Wheel_3-8"]) {
    const row=registry.find(r=>r["glb-object"]===id);
    assert.ok(existsSync(path(row["thumb-512"])));
    const material=model.meshes[nodes.get(id).mesh].primitives[0].material;
    const texture=model.materials[material].pbrMetallicRoughness.baseColorTexture.index;
    const image=model.textures[texture].extensions.EXT_texture_webp.source;
    const view=model.bufferViews[model.images[image].bufferView];
    const start=offset+view.byteOffset;
    assert.deepEqual(glb.subarray(start,start+view.byteLength),readFileSync(path(row["thumb-fixed"])));
  }
});

test("every tile has its own 512 loop and only six have narrated previews",()=>{
  const tiles=registry.filter(r=>wheelCell(r["glb-object"]));
  assert.equal(tiles.length,9);
  assert.equal(new Set(tiles.map(r=>r["thumb-512"])).size,9);
  for(const item of tiles) {
    assert.ok(existsSync(path(item["thumb-512"])));
    assert.equal(Boolean(item["thumb-1024"]),!item["widget-path"]);
  }
});
