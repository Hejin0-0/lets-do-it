/** Pictures of one size (their names next to the page) as one texture array with mipmaps, scaled down by the browser level
 * by level; their colour comes multiplied by its alpha (straight: it does not, the alpha being something of its own). Fetched next to the page, so the build works under any path (the
 * hub serves it from /p/rubber-duck-pool/). */
export async function loadLayers(device, names, [w, h], format, { straight = false } = {}) {
  const levels = Math.floor(Math.log2(Math.min(w, h))) + 1;
  const texture = device.createTexture({ size: [w, h, names.length], format, mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  await Promise.all(names.map(async (name, layer) => {
    const r = await fetch(new URL(name, document.baseURI)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const blob = await r.blob();
    for (let l = 0; l < levels; l++) {
      const size = [w >> l, h >> l], bmp = await createImageBitmap(blob, { resizeWidth: size[0], resizeHeight: size[1], resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: straight ? 'none' : 'default' });
      device.queue.copyExternalImageToTexture({ source: bmp }, { texture, mipLevel: l, origin: [0, 0, layer], premultipliedAlpha: !straight }, size);
      bmp.close();
    }
  }));
  return texture;
}
