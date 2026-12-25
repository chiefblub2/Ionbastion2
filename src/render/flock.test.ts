import { BoxGeometry, Group, type InstancedMesh, Matrix4, MeshBasicMaterial } from "three";
import { expect, it } from "vitest";
import { Flock } from "./flock";

it("makes room for whoever comes and keeps those that were there", () => {
  const group = new Group();
  const flock = new Flock(group, new BoxGeometry(), new MeshBasicMaterial(), 2, { castShadow: true });
  flock.begin();
  for (let i = 0; i < 9; i++) flock.put(new Matrix4().makeTranslation(i, 0, 0));
  flock.end();
  expect(group.children).toHaveLength(1);
  const mesh = group.children[0] as InstancedMesh;
  expect(mesh).toMatchObject({ count: 9, visible: true, castShadow: true });
  const at = new Matrix4();
  expect(Array.from({ length: 9 }, (_, i) => (mesh.getMatrixAt(i, at), at.elements[12]))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  flock.begin();
  flock.end();
  expect(mesh.visible).toBe(false);
});
