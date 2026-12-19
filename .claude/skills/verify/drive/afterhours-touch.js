(async () => {
  const clips = () => performance.getEntriesByType('resource').filter(({name}) => name.endsWith('.mp3'))
  if (clips().length) throw Error('The baths fetched sound before input')
  const connect = AudioNode.prototype.connect
  let meter, activated
  AudioNode.prototype.connect = function (node, ...args) {
    if (node === this.context.destination) {
      activated = navigator.userActivation.isActive
      meter = this.context.createAnalyser()
      connect.call(this, meter)
    }
    return connect.call(this, node, ...args)
  }
  try {
    await window.__input([{tap:[innerWidth * .79, innerHeight * .77]}])
  } finally {
    AudioNode.prototype.connect = connect
  }
  if (!meter || !activated) throw Error('The audio output did not start during the first touch gesture')
  const frame = () => new Promise(requestAnimationFrame)
  const samples = new Float32Array(meter.fftSize)
  async function signal() {
    for(let i = 0; i < 36; i++) await frame()
    let peak = 0
    for(let i = 0; i < 24; i++) {
      await frame()
      meter.getFloatTimeDomainData(samples)
      for(const sample of samples) peak = Math.max(peak, Math.abs(sample))
    }
    return peak
  }
  const first = await signal()
  await window.__input([{key:'m'}])
  const muted = await signal()
  await window.__input([{key:'m'}])
  const restored = await signal()
  if (!clips().some(({name}) => name.includes('pool-lapping'))) throw Error('The pool ambience was missing')
  if (first < 1e-6 || restored < 1e-6 || muted > first * .01) throw Error('Mute did not silence and restore the pool')
  return { first, muted, restored, recordings: clips().length }
})()
