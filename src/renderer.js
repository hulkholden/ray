import { Matrix4, Frustum, WebGPUCoordinateSystem } from 'three'
import { buildGeometry, createDrawList } from './bvh.js'
import { instruments, signage } from './deepspace/instruments.js'
import { lettering } from './deepspace/markings.js'
import { prepareLights } from './lighting.js'
import { createPipelines, bind, render, upload } from './pipelines.js'
import { sampleOffset } from './sampling.js'

async function readAlloy() {
  const response = await fetch(import.meta.env.BASE_URL + 'textures/alloy.png')
  if (!response.ok) throw Error('Unable to load the alloy texture')
  return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

function storage(device, data, usage = 0) {
  const buffer = device.createBuffer({
    size: data.byteLength,
    mappedAtCreation: true,
    usage: GPUBufferUsage.STORAGE | usage,
  })
  new data.constructor(buffer.getMappedRange()).set(data)
  buffer.unmap()
  return buffer
}

function createTargets(device, pipes, clamp, grade, width, height, stride) {
  const resources = []
  function target(w, h, format = 'rgba16float') {
    const tex = device.createTexture({
      size: [w, h],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    })
    resources.push(tex)
    return tex.createView()
  }
  const depth = target(width, height, 'depth32float')
  const gbuffer = Array.from({ length: 3 }, () => target(width, height, 'rgba8unorm'))
  const rays = Array.from({ length: 3 }, () => target(Math.ceil(width / stride), Math.ceil(height / stride)))
  const hdr = target(width, height)
  const history = device.createBuffer({ size: width * height * 16, usage: GPUBufferUsage.STORAGE })
  resources.push(history)
  const levels = []
  const filters = []
  let input = hdr
  for (let i = 0; i < 5; i++) {
    const filter = i ? pipes.blur : pipes.bright
    const scale = 2 ** (i + 1)
    const level = target(Math.ceil(width / scale), Math.ceil(height / scale))
    const bindings = bind(device, filter, 0, [clamp, input])
    levels.push(level)
    filters.push((enc) => render(enc, filter, [bindings], [level]))
    input = level
  }
  return {
    width,
    height,
    stride,
    depth,
    gbuffer,
    rays,
    hdr,
    filters,
    rayGroup: bind(device, pipes.rays, 2, { 0: gbuffer[0], 1: gbuffer[1], 3: depth }),
    rayMovingGroup: bind(device, pipes.raysMoving, 2, { 0: gbuffer[0], 1: gbuffer[1], 3: depth }),
    shadeGroup: bind(device, pipes.shade, 2, [...gbuffer, depth]),
    shadeMovingGroup: bind(device, pipes.shadeMoving, 2, [...gbuffer, depth]),
    accumulation: bind(device, pipes.shade, 3, [...rays, history]),
    accumulationMoving: bind(device, pipes.shadeMoving, 3, rays),
    lens: bind(device, pipes.present, 0, [clamp, hdr, ...levels, grade]),
    destroy: () => resources.forEach((resource) => resource.destroy()),
  }
}

function prepareDeck(device, pipes, world, geometry, shared) {
  const { frame, allTex, decals, markings, clamp, repeat, compare } = shared
  const { gallery = false, navigation } = world
  const { frusta, lampCore, lampProj, beams, cellTable, strips } = prepareLights(world)
  const { vertices, indices, nodes, gpuNodes, triangles, traceCount } = geometry
  const drawList = createDrawList(nodes, traceCount, vertices, indices)
  const vertex = storage(device, vertices, GPUBufferUsage.VERTEX)
  const index = storage(device, indices, GPUBufferUsage.INDEX)
  const tree = storage(device, gpuNodes)
  const tris = storage(device, triangles)
  const lamps = storage(device, lampCore)
  const proj = storage(device, lampProj)
  const clusters = storage(device, cellTable)
  const trench = storage(device, strips)
  const { displays } = instruments(gallery)
  const screens = upload(device, pipes.mip, clamp, displays.image)
  const n = indices.length
  const maps = device.createTexture({
    label: 'Spotlight depth',
    size: [512, 512, Math.max(1, frusta.length)],
    format: 'depth32float',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  })

  function draw(pass, frustum, layer = 0) {
    pass.setVertexBuffer(0, vertex)
    pass.setIndexBuffer(index, 'uint32')
    drawList(frustum, (first, count) => pass.drawIndexed(count, 1, first, 0, layer))
  }

  const encoder = device.createCommandEncoder()
  const shadowGroup = bind(device, pipes.shadow, 0, { 11: proj })
  frusta.forEach((frustum, i) => {
    const depth = maps.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 })
    render(encoder, pipes.shadow, [shadowGroup], [], depth, (pass) => draw(pass, frustum, i))
  })
  device.queue.submit([encoder.finish()])

  const surfaceBindings = [frame, repeat, allTex, screens.createView(), decals, markings]
  const primaryOpaque = bind(device, pipes.surfacesOpaque, 0, surfaceBindings)
  const primaryCutout = bind(device, pipes.surfaces, 0, surfaceBindings)

  function drawSurfaces(pass, frustum) {
    pass.setVertexBuffer(0, vertex)
    pass.setIndexBuffer(index, 'uint32')
    let cutoutBound = false
    drawList.split(
      frustum,
      (first, count) => pass.drawIndexed(count, 1, first, 0, 0),
      (first, count) => {
        if (!cutoutBound) {
          pass.setPipeline(pipes.surfaces)
          pass.setBindGroup(0, primaryCutout)
          cutoutBound = true
        }
        pass.drawIndexed(count, 1, first, 0, 0)
      },
    )
    if (n > traceCount) {
      if (!cutoutBound) {
        pass.setPipeline(pipes.surfaces)
        pass.setBindGroup(0, primaryCutout)
      }
      pass.drawIndexed(n - traceCount, 1, traceCount)
    }
  }

  const lightBindings = {
    0: frame,
    6: lamps,
    7: maps.createView({ dimension: '2d-array' }),
    8: compare,
    9: clusters,
    10: trench,
    11: proj,
  }
  const rayLightBindings = {
    0: frame,
    1: repeat,
    3: screens.createView(),
    6: lamps,
    7: maps.createView({ dimension: '2d-array' }),
    8: compare,
    9: clusters,
    10: trench,
    11: proj,
  }
  return {
    gallery,
    beams,
    navigation,
    decalRoot: geometry.decalRoot,
    bvhMin: geometry.bvhMin,
    bvhSpan: geometry.bvhSpan,
    drawSurfaces,
    traced: [
      bind(device, pipes.traced, 0, surfaceBindings),
      bind(device, pipes.traced, 1, [vertex, index, tree, tris]),
    ],
    primaryOpaque,
    rays: bind(device, pipes.rays, 0, rayLightBindings),
    raysMoving: bind(device, pipes.raysMoving, 0, rayLightBindings),
    geometry: bind(device, pipes.rays, 1, [vertex, index, tree, tris]),
    geometryMoving: bind(device, pipes.raysMoving, 1, [vertex, index, tree, tris]),
    shade: bind(device, pipes.shade, 0, lightBindings),
    shadeMoving: bind(device, pipes.shadeMoving, 0, lightBindings),
  }
}

// Measure just the first visibility pass. A single asynchronous readback
// every few frames keeps the comparison independent of display refresh and
// never delays frame pacing or adaptive resolution measurements.
function primaryTimer(device, onTiming) {
  const querySet = device.createQuerySet({ type: 'timestamp', count: 2 })
  const resolve = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
  })
  const readback = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
  let counter = 0
  return {
    begin() {
      if (counter++ % 4 || readback.mapState !== 'unmapped') return
      return { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 }
    },
    resolve(encoder) {
      encoder.resolveQuerySet(querySet, 0, 2, resolve, 0)
      encoder.copyBufferToBuffer(resolve, 0, readback, 0, 16)
    },
    read(epoch, width, height) {
      readback
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const [start, end] = new BigUint64Array(readback.getMappedRange())
          readback.unmap()
          if (end >= start) onTiming?.(Number(end - start) / 1e6, epoch, width, height)
        })
        .catch(() => {})
    },
  }
}

export async function createRenderer(canvas, fail, onTiming) {
  if (!navigator.gpu) throw Error('WebGPU unavailable')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw Error('WebGPU unavailable')
  const timestamps = adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice({ requiredFeatures: timestamps ? ['timestamp-query'] : [] })
  const timer = timestamps ? primaryTimer(device, onTiming) : null
  device.lost.then((info) => fail(Error(info.message || 'The GPU connection was lost')))
  device.addEventListener('uncapturederror', (event) => fail(event.error))
  const context = canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const [pipes, alloy] = await Promise.all([createPipelines(device, format), readAlloy()])
  const linear = { magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }
  const clamp = device.createSampler(linear)
  const repeat = device.createSampler({ ...linear, addressModeU: 'repeat', addressModeV: 'repeat' })
  const compare = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' })
  const uniform = (size) =>
    device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const params = new Float32Array(56)
  const gradeParams = new Float32Array(4)
  const frame = uniform(params.byteLength)
  const grade = uniform(16)
  const atlas = (image) => upload(device, pipes.mip, clamp, image).createView()
  const shared = {
    frame,
    repeat,
    clamp,
    compare,
    allTex: atlas(alloy),
    decals: atlas(signage().image),
    markings: atlas(lettering().image),
  }
  alloy.close()
  const empty = bind(device, pipes.shade, 1, [])
  const emptyMoving = bind(device, pipes.shadeMoving, 1, [])
  const pv = new Matrix4(),
    inverse = new Matrix4(),
    frustum = new Frustum()
  let targets

  async function prepare(world) {
    const geometry = await buildGeometry(world.root)
    return prepareDeck(device, pipes, world, geometry, shared)
  }

  function draw(scene, camera, plan, settings) {
    const { width, height, stride, sample, moving } = plan
    if (targets?.width !== width || targets.height !== height || targets.stride !== stride) {
      const stale = targets
      targets = createTargets(device, pipes, clamp, grade, width, height, stride)
      if (stale) device.queue.onSubmittedWorkDone().then(() => stale.destroy())
    }
    const t = targets
    const [dx, dy, sx, sy] = sampleOffset(sample, stride, moving)
    pv.copy(camera.projectionMatrix)
    pv.elements[8] += (dx * 2) / width
    pv.elements[9] += (dy * 2) / height
    pv.multiply(camera.matrixWorldInverse)
    pv.toArray(params)
    inverse.copy(pv).invert().toArray(params, 16)
    camera.position.toArray(params, 32)
    const pixelAngle = 2 / (height * camera.projectionMatrix.elements[5])
    params.set(
      [
        sample,
        width,
        height,
        pixelAngle,
        Number(scene.gallery),
        Number(moving),
        stride,
        settings.fog,
        scene.beams,
        sx,
        sy,
        scene.decalRoot,
        0,
        scene.bvhMin[0],
        scene.bvhMin[1],
        scene.bvhMin[2],
        0,
        scene.bvhSpan[0],
        scene.bvhSpan[1],
        scene.bvhSpan[2],
        0,
      ],
      35,
    )
    device.queue.writeBuffer(frame, 0, params)
    gradeParams[0] = settings.exposure
    gradeParams[1] = settings.bloom
    gradeParams[2] = Number(moving)
    device.queue.writeBuffer(grade, 0, gradeParams)

    const encoder = device.createCommandEncoder()
    const measure = timer?.begin()
    if (plan.traced) {
      render(encoder, pipes.traced, scene.traced, t.gbuffer, t.depth, undefined, measure)
    } else {
      frustum.setFromProjectionMatrix(pv, WebGPUCoordinateSystem)
      render(
        encoder,
        pipes.surfacesOpaque,
        [scene.primaryOpaque],
        t.gbuffer,
        t.depth,
        (pass) => scene.drawSurfaces(pass, frustum),
        measure,
      )
    }
    if (moving) {
      render(encoder, pipes.raysMoving, [scene.raysMoving, scene.geometryMoving, t.rayMovingGroup], t.rays)
      render(
        encoder,
        pipes.shadeMoving,
        [scene.shadeMoving, emptyMoving, t.shadeMovingGroup, t.accumulationMoving],
        [t.hdr],
      )
    } else {
      render(encoder, pipes.rays, [scene.rays, scene.geometry, t.rayGroup], t.rays)
      render(encoder, pipes.shade, [scene.shade, empty, t.shadeGroup, t.accumulation], [t.hdr])
    }
    for (const filter of t.filters) filter(encoder)
    render(encoder, pipes.present, [t.lens], [context.getCurrentTexture().createView()])
    if (measure) timer.resolve(encoder)
    device.queue.submit([encoder.finish()])
    if (measure) timer.read(plan.epoch, width, height)
    return device.queue.onSubmittedWorkDone()
  }
  return { prepare, draw }
}
