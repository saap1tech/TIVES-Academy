import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigHand, moveHand} from '../src/lab/hand-rig.mjs'

// Load the shipped model with its original hierarchy and vertices. The test needs no textures.
async function guideGeometry() {
  const bytes = readFileSync(new URL('../web/assets/guide.glb', import.meta.url))
  const jsonEnd = 20 + bytes.readUInt32LE(12)
  const manifest = JSON.parse(bytes.toString('utf8', 20, jsonEnd))
  for (const mesh of manifest.meshes) {
    for (const primitive of mesh.primitives) delete primitive.material
  }
  const header = Buffer.from(JSON.stringify(manifest))
  const padded = Buffer.alloc(Math.ceil(header.length / 4) * 4, 32)
  header.copy(padded)
  const fixture = Buffer.concat([bytes.subarray(0, 20), padded, bytes.subarray(jsonEnd)])
  fixture.writeUInt32LE(fixture.length, 8)
  fixture.writeUInt32LE(padded.length, 12)
  const {scene} = await new GLTFLoader().parseAsync(
    fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.length), ''
  )
  return scene
}

for (const [name, right] of [['Wave_pivot', true], ['Hip_arm_pivot', false]]) {
  test(name + ' keeps its rest shape and shoulder seam during hand gestures', async () => {
    const scene = await guideGeometry()
    scene.position.set(-.3, 1, 2)
    scene.scale.setScalar(.46)
    const shoulder = scene.getObjectByName(name)
    const rig = rigHand(shoulder, right)
    scene.updateMatrixWorld(true)
    const meshes = []
    shoulder.traverse(part => { if (part.isSkinnedMesh) meshes.push(part) })
    assert.ok(meshes.length > 0)
    const samples = []
    for (const mesh of meshes) {
      const positions = mesh.geometry.attributes.position
      const weights = mesh.geometry.attributes.skinWeight
      for (let i = 0; i < positions.count; i++) {
        const rest = new T.Vector3().fromBufferAttribute(positions, i)
        assert.ok(rest.distanceTo(mesh.getVertexPosition(i, new T.Vector3())) < 1e-5)
        samples.push({mesh, i, rest, anchor: weights.getX(i) > .999})
      }
    }
    moveHand(rig, right, 'explain', .55, .9, 1)
    scene.updateMatrixWorld(true)
    let pinned = 0, travel = 0
    for (const {mesh, i, rest, anchor} of samples) {
      const delta = rest.distanceTo(mesh.getVertexPosition(i, new T.Vector3()))
      if (anchor) { assert.ok(delta < .001); pinned++ }
      else travel = Math.max(travel, delta)
    }
    assert.ok(pinned > 0)
    assert.ok(travel > .05)
    if (right) {
      const open = rig.thumb.rotation.z
      moveHand(rig, true, 'write', .55, .9, 1)
      assert.ok(rig.thumb.rotation.z < open - .3)
    }
  })
}
