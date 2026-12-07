export async function runChunkedBoot({
  initRenderer,
  coreSpec,
  restSpecs = [],
  loadChunk,
  onCoreReady,
  onChunkLoaded,
  onChunkError,
  onFinalize,
  onFatalError,
}) {
  const loadedChunks = [];
  const failedChunks = [];
  let coreRes;
  try {
    [, coreRes] = await Promise.all([
      initRenderer(),
      loadChunk(coreSpec),
    ]);
    loadedChunks.push(coreSpec.id);
    await onCoreReady?.(coreRes);
  } catch (err) {
    failedChunks.push({ id: coreSpec.id, error: err });
    onFatalError?.(err);
    return { ok: false, coreReady: false, loadedChunks, failedChunks };
  }

  await Promise.allSettled(
    restSpecs.map(async (spec) => {
      try {
        const res = await loadChunk(spec);
        loadedChunks.push(spec.id);
        await onChunkLoaded?.(spec, res, loadedChunks);
      } catch (err) {
        failedChunks.push({ id: spec.id, error: err });
        onChunkError?.(spec, err);
      }
    })
  );

  try {
    await onFinalize?.({ loadedChunks, failedChunks });
  } catch (err) {
    onFatalError?.(err);
    return { ok: false, coreReady: true, loadedChunks, failedChunks };
  }

  return { ok: failedChunks.length === 0, coreReady: true, loadedChunks, failedChunks };
}
