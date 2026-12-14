// Observe recorded pixels only. Sampling and compression run after the test.
// Wall time here has no bearing on the product's presentation rate.
export async function videoIndex(page, bytes) {
  return page.evaluate(async data => {
    const video = document.createElement('video')
    video.muted = true
    video.src = 'data:video/webm;base64,' + data
    video.playbackRate = 2
    const frames = []
    // Examine each decoded callback, including frames omitted from the sheet.
    // These are sampled video pixels, never a measure of display cadence.
    const probe = document.createElement('canvas')
    probe.width = 32
    probe.height = 18
    const pixels = probe.getContext('2d', {willReadFrequently:true})
    const audit = {samples:0, darkSeen:false, flashes:0, firstFlash:null}

    let next = 0
    function sample(_, { mediaTime }) {
      pixels.drawImage(video,0,0,32,18)
      const rgba = pixels.getImageData(0,0,32,18).data
      let white = 0, dark = 0
      for (let i=0; i<rgba.length; i+=4) {
        if (Math.min(rgba[i],rgba[i+1],rgba[i+2]) > 220) white++
        if (Math.max(rgba[i],rgba[i+1],rgba[i+2]) < 90) dark++
      }
      audit.samples++
      if (dark > 32*18*.7) audit.darkSeen = true
      if (audit.darkSeen && white > 32*18*.6) {
        audit.flashes++
        audit.firstFlash ??= mediaTime
      }
      if (mediaTime >= next) {
        const frame = document.createElement('canvas')
        const scale = Math.min(256/video.videoWidth, 240/video.videoHeight)
        frame.width = Math.round(video.videoWidth*scale)
        frame.height = Math.round(video.videoHeight*scale)
        const ctx = frame.getContext('2d')
        ctx.drawImage(video,0,0,frame.width,frame.height)
        ctx.fillStyle = '#222'
        ctx.fillRect(0,0,53,16)
        ctx.fillStyle = '#fff'
        ctx.font = '12px monospace'
        ctx.fillText(mediaTime.toFixed(2)+'s',3,12)
        frames.push(frame)
        next = mediaTime + .32
      }
      video.requestVideoFrameCallback(sample)
    }
    const playback = new Promise((resolve,reject) => {
      video.onended = resolve
      video.onerror = () => reject(Error('Video decode failed'))
      video.requestVideoFrameCallback(sample)
      video.play().catch(reject)
    })
    let timer
    try {
      await Promise.race([playback,new Promise((_,reject) => {
        timer = setTimeout(()=>reject(Error('Video preview timed out')),30000)
      })])
    } finally { clearTimeout(timer); video.pause() }
    if (!frames.length) throw Error('Empty video')
    const columns = frames[0].width > frames[0].height ? 3 : 6
    const count = Math.min(12, frames.length)
    const sheet = document.createElement('canvas')
    const width = frames[0].width+2, height = frames[0].height+2
    sheet.width = columns*width
    sheet.height = Math.ceil(count/columns)*height
    const ctx = sheet.getContext('2d')
    for(let i=0;i<count;i++) {
      const index = Math.round(i*(frames.length-1)/Math.max(count-1,1))
      ctx.drawImage(frames[index], (i%columns)*width, Math.floor(i/columns)*height)
    }
    return {audit, jpeg:sheet.toDataURL('image/jpeg',.72).split(',')[1]}
  },bytes.toString('base64'))
}
