import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  prune,
  weld,
  simplify,
  dedup,
  cloneDocument,
  mergeDocuments,
  unpartition,
} from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";

// Input: the unmodified Poly Haven fir_sapling_medium glTF and its dependencies.
// Only the optimized, single-tree output is shipped to the browser.
const input = process.argv[2];
if (!input)
  throw new Error("Pass the path to the source fir_sapling_medium glTF.");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
for (const node of doc.getRoot().listNodes().slice(1)) node.dispose();
for (const node of doc.getRoot().listNodes()) node.setTranslation([0, 0, 0]);
for (const material of doc.getRoot().listMaterials())
  material.setAlphaMode("OPAQUE");
await MeshoptSimplifier.ready;
await doc.transform(
  prune(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.035, error: 0.02 }),
  dedup(),
  prune(),
);
doc.getRoot().listScenes()[0].setName("near");
const distant = cloneDocument(doc);
distant.getRoot().listScenes()[0].setName("far");
await distant.transform(
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.12, error: 0.06 }),
);
mergeDocuments(doc, distant);
await doc.transform(dedup(), unpartition());
for (const mesh of doc.getRoot().listMeshes()) {
  const triangles = mesh
    .listPrimitives()
    .reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(Math.round(triangles), "triangles");
}
await io.write("public/assets/fir.glb", doc);
