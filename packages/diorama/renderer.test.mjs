import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDioramaRenderer, UO } from './renderer.js';
import { noiseLevels, NOISE } from './wgsl.js';

globalThis.GPUBufferUsage ??= { VERTEX: 1, INDEX: 2, UNIFORM: 4, STORAGE: 8, COPY_DST: 16 };
globalThis.GPUTextureUsage ??= { COPY_DST: 1, TEXTURE_BINDING: 2, RENDER_ATTACHMENT: 4 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2 };

function makeStubGPU() {
  let nextId = 1, texViews = 0, swapViews = 0, passes = [], halves = [];
  const pipelines = [];
  const noop = () => {};
  const device = {
    limits: { maxTextureDimension2D: 8192 },
    pushErrorScope: noop,
    popErrorScope: async () => null,
    createShaderModule: () => ({ getCompilationInfo: async () => ({ messages: [] }) }),
    createBuffer: (desc) => ({ ...desc, destroy: noop }),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createRenderPipeline: (desc) => { pipelines.push(desc); return {}; },
    createSampler: () => ({}),
    createBindGroup: (desc) => ({ desc }),
    createTexture(desc) {
      const texId = nextId++;
      return {
        texId,
        mipLevelCount: desc.mipLevelCount || 1,
        destroy: noop,
        createView(viewDesc) {
          texViews++;
          return { viewId: nextId++, texId, viewDesc };
        },
      };
    },
    queue: { writeBuffer: noop, writeTexture: noop, submit: noop },
    createCommandEncoder: () => ({
      beginRenderPass(desc) {
        passes.push(desc);
        return {
          setBindGroup: noop, setPipeline: noop, setVertexBuffer: noop,
          setIndexBuffer: noop, setViewport: (x) => halves.push(x), setScissorRect: noop, setBlendConstant: noop, draw: noop, drawIndexed: noop, end: noop,
        };
      },
      finish: () => ({}),
    }),
  };
  const context = {
    getCurrentTexture: () => ({
      createView() {
        swapViews++;
        return { viewId: nextId++, swapchain: true };
      },
    }),
  };
  const counts = () => ({ texViews, swapViews, total: texViews + swapViews });
  const reset = () => { texViews = 0; swapViews = 0; passes = []; halves = []; };
  return { gpu: { device, context, format: 'bgra8unorm' }, counts, reset, pipelines, get passes() { return passes; }, get halves() { return halves; } };
}

function makeFrame(N, withPost) {
  return {
    U: new Float32Array(UO.SIZE),
    cam: new Float32Array(48),
    sun: new Float32Array(48),
    water: new Float32Array(N * N * 4),
    nBubbles: 0,
    post: withPost ? { ao: 1, dof: 1 } : undefined,
  };
}

const passViews = (passes) => passes.flatMap((p) => [
  ...(p.colorAttachments || []).flatMap((a) => [a.view, a.resolveTarget].filter(Boolean)),
  ...(p.depthStencilAttachment ? [p.depthStencilAttachment.view] : []),
]);

test('render makes only the swapchain view per frame and remakes target views on resize', async () => {
  for (const withPost of [true, false]) {
    const stub = makeStubGPU(), N = 4;
    const renderer = await createDioramaRenderer(stub.gpu, { width: 0, height: 0 }, {
      N,
      half: 1,
      terrainH: () => 0,
      terrainNormal: (_x, _z, out) => { out[0] = 0; out[1] = 1; out[2] = 0; },
      wgsl: '',
      post: withPost ? { quality: 'high' } : undefined,
    });
    renderer.resize(320, 180);

    const frame = makeFrame(N, withPost);
    const frameViews = [];
    for (let i = 0; i < 3; i++) {
      stub.reset();
      renderer.render(frame);
      assert.deepEqual(stub.counts(), { texViews: 0, swapViews: 1, total: 1 });
      frameViews.push(passViews(stub.passes));
    }
    // Same non-swapchain views reused across all three frames.
    assert.deepEqual(frameViews[1].slice(0, -1), frameViews[0].slice(0, -1));
    assert.deepEqual(frameViews[2].slice(0, -1), frameViews[0].slice(0, -1));

    stub.reset();
    renderer.resize(640, 360);
    assert.ok(stub.counts().texViews > 0, 'resize remakes texture views');

    stub.reset();
    renderer.render(frame);
    assert.deepEqual(stub.counts(), { texViews: 0, swapViews: 1, total: 1 });
    const afterResize = passViews(stub.passes);
    // Fixed targets (shadow, caustic: indices 0, 1) stay the same; resized targets (indices 2..-2) are new.
    assert.equal(afterResize[0], frameViews[0][0]);
    assert.equal(afterResize[1], frameViews[0][1]);
    for (let k = 2; k < afterResize.length - 1; k++) {
      assert.notEqual(afterResize[k], frameViews[0][k], `pass view ${k} should be remade on resize`);
    }
  }
});

test('a layer casts into the sun map through its shadowFs, so it can let light through; without one it casts solid', async () => {
  const stub = makeStubGPU(), N = 4, tri = { vert: new Float32Array(9), index: new Uint32Array([0, 1, 2]) };
  await createDioramaRenderer(stub.gpu, { width: 0, height: 0 }, {
    N, half: 1, terrainH: () => 0, terrainNormal: (_x, _z, out) => { out[0] = 0; out[1] = 1; out[2] = 0; }, wgsl: '',
    layers: [{ vs: 'vsGlass', fs: 'fsGlass', shadowFs: 'fsGlassShadow', shadow: true, ...tri }, { vs: 'vsSolid', fs: 'fsSolid', shadow: true, ...tri }],
  });
  const shadowPipe = (vs) => stub.pipelines.find((d) => d.vertex.entryPoint === vs && d.depthStencil?.format === 'depth32float');
  assert.equal(shadowPipe('vsGlass').fragment?.entryPoint, 'fsGlassShadow');
  assert.deepEqual(shadowPipe('vsGlass').fragment.targets, [], 'the sun map has no colour target');
  assert.equal(shadowPipe('vsSolid').fragment, undefined);
});

test('two sun maps are both drawn at first and when the sun jumps, else in turn, and each is read by the matrix it was drawn with', async () => {
  const stub = makeStubGPU(), N = 4;
  const renderer = await createDioramaRenderer(stub.gpu, { width: 0, height: 0 }, {
    N, half: 1, terrainH: () => 0, terrainNormal: (_x, _z, out) => { out[0] = 0; out[1] = 1; out[2] = 0; }, wgsl: '', cascades: true, shadowTexels: 2,
  });
  renderer.resize(320, 180);
  const frame = { ...makeFrame(N, false), sunFar: new Float32Array(48) }, maps = [], read = [];
  for (let i = 1; i <= 5; i++) {
    stub.reset(); frame.U.fill(i); frame.U.set(i < 5 ? [0, 1, 0] : [0, 0.6, 0.8], UO.SUN); renderer.render(frame);
    maps.push(stub.halves.map((x) => (x ? 'far' : 'near')).join()); read.push([frame.U[UO.SUNVP], frame.U[UO.SUNFAR]]);
  }
  assert.deepEqual(maps, ['near,far', 'far', 'near', 'far', 'near,far']);
  assert.deepEqual(read, [[1, 1], [1, 2], [3, 2], [3, 4], [5, 5]]);
});

test("the noise's table is hash21 at each corner, its second channel the layer above, and it fades to its mean", () => {
  const levels = noiseLevels(), f = Math.fround, fract = (x) => f(x - Math.floor(x));
  const hash = (i, j) => { let x = fract(f(i * f(123.34))), y = fract(f(j * f(456.21))); const d = f(f(x * f(x + f(45.32))) + f(y * f(y + f(45.32)))); x = f(x + d); y = f(y + d); return fract(f(x * y)); };
  const at = (i, j) => 2 * ((j & (NOISE - 1)) * NOISE + (i & (NOISE - 1)));
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, -1], [200, -256], [-37, 211]]) {
    assert.equal(levels[0][at(i, j)], Math.round(255 * hash(i, j)), `corner ${i}, ${j}`);
    assert.equal(levels[0][at(i, j) + 1], levels[0][at(i + 17, j + 31)], 'the layer above');
  }
  const mean = levels[0].reduce((a, b) => a + b) / levels[0].length;
  assert.deepEqual(levels.map((l) => l.length), Array.from({ length: 10 }, (_, k) => 2 * (NOISE >> k) ** 2));
  assert.ok(levels.at(-1).every((v) => Math.abs(v - mean) < 1), `ends at ${levels.at(-1)}, the mean is ${mean}`);
});
