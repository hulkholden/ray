import common from './shaders/common.wgsl?raw'
import bvh from './shaders/bvh.wgsl?raw'
import material from './shaders/material.wgsl?raw'
import lights from './shaders/lights.wgsl?raw'
import shadow from './shaders/shadow.wgsl?raw'
import primary from './shaders/primary.wgsl?raw'
import rays from './shaders/rays.wgsl?raw'
import resolve from './shaders/resolve.wgsl?raw'
import post from './shaders/post.wgsl?raw'

const byte = 'rgba8unorm'
const hdr = 'rgba16float'
const depth = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' }
const attributes = ['float32x3', 'uint32', 'uint32', 'uint32', 'unorm8x4', 'unorm8x4'].map(
  (format, shaderLocation) => ({ format, shaderLocation, offset: [0, 12, 16, 20, 24, 28][shaderLocation] }),
)

async function compile(device, label, source) {
  const module = device.createShaderModule({ label, code: source })
  const { messages } = await module.getCompilationInfo()
  for (const m of messages) {
    if (m.type === 'error') throw Error(label + ' line ' + m.lineNum + ' — ' + m.message)
  }
  return module
}

export async function createPipelines(device, format) {
  const [scene, lens] = await Promise.all([
    compile(
      device,
      'Light transport',
      [common, bvh, material, lights, shadow, primary, rays, resolve].join('\n'),
    ),
    compile(device, 'Optics', post),
  ])
  function pipeline(module, vert, frag, formats, mesh = false, writesDepth = mesh) {
    const buffers = mesh ? [{ arrayStride: 32, attributes: frag ? attributes : attributes.slice(0, 1) }] : []
    return device.createRenderPipelineAsync({
      label: frag || vert,
      layout: 'auto',
      vertex: { module, entryPoint: vert, buffers },
      fragment: frag
        ? { module, entryPoint: frag, targets: formats.map((format) => ({ format })) }
        : undefined,
      primitive: { cullMode: mesh && frag ? 'back' : 'none' },
      depthStencil: writesDepth ? depth : undefined,
    })
  }
  const passes = {
    shadow: pipeline(scene, 'shadow', null, [], true),
    surfacesOpaque: pipeline(scene, 'primary', 'surfaceOpaque', [byte, byte, byte], true),
    surfaces: pipeline(scene, 'primary', 'surface', [byte, byte, byte], true),
    traced: pipeline(scene, 'fullscreen', 'tracePrimary', [byte, byte, byte], false, true),
    rays: pipeline(scene, 'fullscreen', 'trace', [hdr, hdr, hdr]),
    raysMoving: pipeline(scene, 'fullscreen', 'traceMoving', [hdr, hdr, hdr]),
    shade: pipeline(scene, 'fullscreen', 'resolve', [hdr]),
    shadeMoving: pipeline(scene, 'fullscreen', 'resolveMoving', [hdr]),
    mip: pipeline(lens, 'vertex', 'mip', [byte]),
    bright: pipeline(lens, 'vertex', 'bright', [hdr]),
    blur: pipeline(lens, 'vertex', 'blur', [hdr]),
    present: pipeline(lens, 'vertex', 'present', [format]),
  }
  return Object.fromEntries(await Promise.all(Object.entries(passes).map(async ([key, p]) => [key, await p])))
}

export function bind(device, pipeline, index, bindings) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(index),
    entries: Object.entries(bindings).map(([key, resource]) => ({
      binding: Number(key),
      resource: resource instanceof GPUBuffer ? { buffer: resource } : resource,
    })),
  })
}

export function render(encoder, pipeline, groups, views, depth, draw, timestampWrites) {
  const pass = encoder.beginRenderPass({
    label: pipeline.label,
    timestampWrites,
    colorAttachments: views.map((view) => ({ view, loadOp: 'clear', storeOp: 'store' })),
    depthStencilAttachment: depth && {
      view: depth,
      depthLoadOp: 'clear',
      depthClearValue: 1,
      depthStoreOp: 'store',
    },
  })
  pass.setPipeline(pipeline)
  groups.forEach((group, i) => pass.setBindGroup(i, group))
  if (draw) draw(pass)
  else pass.draw(3)
  pass.end()
}

// Copy the source without colour space or alpha conversion. The alpha
// channel of the alloy map contains roughness.
export function upload(device, mip, sampler, image) {
  const size = [image.width, image.height]
  const mipLevelCount = 1 + Math.floor(Math.log2(Math.max(...size)))
  const texture = device.createTexture({
    size,
    mipLevelCount,
    format: byte,
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  })
  device.queue.copyExternalImageToTexture(
    { source: image, flipY: true },
    { texture, premultipliedAlpha: false },
    size,
  )
  const encoder = device.createCommandEncoder()
  const view = (level) => texture.createView({ baseMipLevel: level, mipLevelCount: 1 })
  for (let i = 1; i < mipLevelCount; i++) {
    render(encoder, mip, [bind(device, mip, 0, [sampler, view(i - 1)])], [view(i)])
  }
  device.queue.submit([encoder.finish()])
  return texture
}
