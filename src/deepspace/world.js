import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { group } from './geometry.js'

export async function world(names) {
  const loader = new GLTFLoader()
  const models = {}
  await Promise.all(
    names.map(async (name) => {
      const gltf = await loader.loadAsync(import.meta.env.BASE_URL + 'models/' + name + '.glb')
      models[name] = gltf.scene
    }),
  )
  const root = new T.Group(),
    lamps = [],
    obstacles = []
  function light(pos, color, intensity, range, aim = null, fov = 120, radius = 0.105, scatter = 0) {
    const rgb = new T.Color(color).multiplyScalar(intensity).toArray()
    lamps.push({ pos, rgb, range, aim, fov, radius, scatter })
  }
  function block(x, z, w, d) {
    obstacles.push({ x, z, w: w / 2, d: d / 2 })
  }
  function add(p, name, x, y, z, yaw = 0) {
    const obj = group(p, x, y, z, yaw)
    obj.add(models[name].clone())
    return obj
  }

  return { root, lamps, obstacles, light, block, add }
}
