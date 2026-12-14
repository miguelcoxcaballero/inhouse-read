// Generated atomically versioned shell; no ebooks, model weights or auth.
(function createOfflineShell(scope, manifest) {
  const prefix = 'inhouse-read-shell-v1-'
  const cacheName = prefix + manifest.version
  const base = new URL(manifest.base, scope.location.href)
  const marker = new URL('.offline-shell-complete', base).href
  const entries = new Map(manifest.entries.map(entry => [new URL(entry.path, base).href, entry]))
  const hex = bytes => Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
  const canonical = url => { const parsed = new URL(url); parsed.search = ''; parsed.hash = ''; return parsed.href }
  const documents = ['', 'index.html', 'download-android.html']
  const retainedAsset = path => /^assets\/[\w.-]+-[\w-]+\.(?:js|mjs|css|wasm|webp|png|woff2?)$/.test(path) || /^assets\/atlas-[\w-]+\.(?:bin|json)$/.test(path)
  // A reload (no-cache) or a hard reload revalidates against the network, as
  // the HTTP cache would; every other launch of the app opens from the shell.
  const revalidates = request => ['no-cache', 'reload', 'no-store'].includes(request.cache)
  const verified = async (body, entry) => body.byteLength === entry.bytes && hex(await scope.crypto.subtle.digest('SHA-256', body)) === entry.sha256
  // One listing of the complete shells serves every file of a page load; each
  // navigation, install and activation lists them again.
  let shells = null
  const completeShells = () => shells ||= completeCaches().catch(error => { shells = null; throw error })
  async function completed(name) {
    const cache = await scope.caches.open(name)
    const response = await cache.match(marker)
    if (!response) return null
    try {
      const record = await response.json()
      return record.cacheName === name && Array.isArray(record.paths) && record.paths.includes(new URL('index.html', base).href)
        ? {cache, record} : null
    } catch { return null }
  }
  async function completeCaches() {
    const names = (await scope.caches.keys()).filter(name => name.startsWith(prefix))
    const caches = (await Promise.all(names.map(async name => ({name, value:await completed(name)})))).filter(entry => entry.value)
    return caches.sort((a, b) => b.value.record.at - a.value.record.at)
  }
  async function install() {
    const existing = await completed(cacheName)
    if (existing?.record.version === manifest.version) { await scope.skipWaiting(); return }
    const cache = await scope.caches.open(cacheName)
    const previous = (await completeCaches()).filter(({name}) => name !== cacheName)
    try {
      // Serial fetches bound peak memory (ORT is ~14 MB). The completion marker
      // is the only promotion: partially written shells are never fallbacks.
      for (const [url, entry] of entries) {
        // A file the deploy did not change (same path, size and hash) is copied
        // from a previous complete shell, so an update downloads only what changed.
        const kept = await reusable(previous, url, entry)
        if (kept) { await cache.put(url, kept); continue }
        const response = await scope.fetch(url, {cache:'no-store', credentials:'same-origin'})
        if (!response.ok || response.type === 'opaque') throw new Error(`Offline shell HTTP ${response.status}: ${entry.path}`)
        const body = await response.arrayBuffer()
        if (!await verified(body, entry)) throw new Error(`Offline shell checksum: ${entry.path}`)
        const headers = new Headers(response.headers)
        headers.delete('content-encoding'); headers.delete('transfer-encoding'); headers.set('content-length', String(body.byteLength))
        await cache.put(url, new Response(body, {status:response.status, statusText:response.statusText, headers}))
      }
      await cache.put(marker, new Response(JSON.stringify({cacheName, version:manifest.version, at:Date.now(), paths:[...entries.keys()]})))
    } catch (error) {
      await scope.caches.delete(cacheName).catch(() => {})
      throw error
    }
    // Promote only after the complete install. Do not reload any page. Exact
    // hashed chunks from the previous shell remain available to open readers.
    // New offline navigations must use the latest completed shell, even when
    // this worker is still briefly waiting behind an older active worker.
    shells = null
    await scope.skipWaiting()
  }
  async function reusable(previous, url, entry) {
    for (const {value} of previous) {
      const response = await value.cache.match(url)
      if (!response) continue
      const body = await response.arrayBuffer()
      if (await verified(body, entry)) return new Response(body, {status:response.status, statusText:response.statusText, headers:response.headers})
    }
    return null
  }
  async function activate() {
    if (!await completed(cacheName)) throw new Error('Offline shell is incomplete')
    const caches = await completeCaches()
    // Retain the current and immediately previous complete shell. Never touch
    // books, voice packages, dictionaries or another site's Cache Storage.
    const keep = new Set([cacheName, caches.find(entry => entry.name !== cacheName)?.name])
    for (const {name} of caches) if (!keep.has(name)) await scope.caches.delete(name)
    shells = null
    await scope.clients.claim()
  }
  async function cached(url) {
    for (const {value} of await completeShells()) {
      const response = await value.cache.match(url)
      if (response) return response
    }
    return null
  }
  function handles(request) {
    const url = new URL(request.url)
    if (request.method !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || request.headers?.has('range')) return false
    const path = url.pathname.slice(base.pathname.length)
    if (request.mode === 'navigate') return documents.includes(path)
    if (request.cache === 'no-store') return false
    return !documents.includes(path) &&
      (entries.has(canonical(url.href)) || retainedAsset(path))
  }
  async function handle(request) {
    if (!handles(request)) return null
    const url = new URL(request.url)
    const path = url.pathname.slice(base.pathname.length)
    // Only real app/document navigations get an HTML fallback. In particular,
    // content-freshness's no-store fetch is never answered with stale HTML.
    if (request.mode === 'navigate' && documents.includes(path)) {
      const shell = () => cached(new URL(path || 'index.html', base).href)
      shells = null
      // Launching the app never waits for the network: the newest complete
      // shell answers at once. content-freshness.js compares it with the
      // deployed index.html and reloads into a newer deploy, and that reload
      // revalidates here. The download page keeps asking the network first.
      if (path !== 'download-android.html' && !revalidates(request)) {
        const response = await shell()
        if (response) return response
      }
      try {
        const response = await scope.fetch(request, {cache:'no-store'})
        if (response.ok) return response
        return await shell() || response
      } catch (error) {
        const fallback = await shell()
        if (fallback) return fallback
        throw error
      }
    }
    const key = canonical(url.href)
    // The known shell and old hashed chunks are immutable. Metadata, callback
    // URLs, auth, dictionaries and model downloads deliberately pass through.
    if (!entries.has(key) && !retainedAsset(path)) return null
    if (request.cache === 'no-store') return null
    return await cached(key) || scope.fetch(request)
  }
  async function status() {
    return {ready:Boolean(await completed(cacheName)), version:manifest.version,
      entries:manifest.entries.length, bytes:manifest.entries.reduce((sum, entry) => sum + entry.bytes, 0)}
  }
  scope.addEventListener('install', event => event.waitUntil(install()))
  scope.addEventListener('activate', event => event.waitUntil(activate()))
  scope.addEventListener('fetch', event => {
    // Do not even take ownership of metadata/auth/freshness requests. Their
    // normal network headers, browser semantics and interception remain intact.
    if (!handles(event.request)) return
    event.respondWith(handle(event.request))
  })
  scope.addEventListener('message', event => {
    if (event.data?.type === 'offline-shell-status' && event.ports?.[0]) event.waitUntil(status().then(value => event.ports[0].postMessage(value)))
  })
  return {install, activate, handle, status, cacheName}
})(self,{"base":"/inhouse-read/","version":"04e790cfc29c688772ce11936a3b3ad16b9820f3d9d03804b41a716064dbb56d","entries":[{"path":"assets/androidDownload-CijoqWwG.js","bytes":2317,"sha256":"a97a11090583fe3e0db1e25db85f6cff429badc458d88502038e1ee5045b2157"},{"path":"assets/androidDownload-CpZmvn7k.css","bytes":3805,"sha256":"7fe878ceb7d00b3e80fe775d14785f8d5df94847f6df211386a4a4c986cc2275"},{"path":"assets/atlas-Bi_4ILBE.json","bytes":9575,"sha256":"77bc48400b88b3e507835f2e36e6782acde2eb2acd15330d1b46772a2db1f03a"},{"path":"assets/atlas-KlslRj6c.bin","bytes":4203880,"sha256":"42a370f790af414ab48cd5e59b4066ae68797dde16a1b73419acccf5532f5437"},{"path":"assets/client-plan-CJ8z-pXH.js","bytes":40644,"sha256":"8254733d2a5352a3d4ce2e00d98d2eb6ed32ae64aa8eb168061ab19796263345"},{"path":"assets/comfortaa-cyrillic-6b45c42465cc-BOAN1FIp.woff2","bytes":13684,"sha256":"6b45c42465ccac4ca027469cbeca91a22250be29aca6b1ce451e1f9f83e33671"},{"path":"assets/comfortaa-cyrillic-ext-55eb01e9760f-ChC7iG9O.woff2","bytes":11420,"sha256":"55eb01e9760f8ccf2c06c451960e23e5bafdf53613e02a45b3ef5f7c0d1f9a37"},{"path":"assets/comfortaa-greek-8842a6d24eab-CI18yx3q.woff2","bytes":10104,"sha256":"8842a6d24eabfbe8b6f258b31e4e7c3f22845ba1a854eac0886875c5516f0d49"},{"path":"assets/comfortaa-latin-6c73b639fbea-0N4kuzE-.woff2","bytes":22984,"sha256":"6c73b639fbea04e658ae383a352904d2ef3b0e0810043c78a04455d0fc3759a5"},{"path":"assets/comfortaa-latin-ext-04a638f620eb-CWxWgpTt.woff2","bytes":18952,"sha256":"04a638f620eb84c57aecc01f896349f490bd9ac5fe0e3127674daa86c8628ccf"},{"path":"assets/comfortaa-vietnamese-c3a1539ae148-OrPZY2lq.woff2","bytes":7636,"sha256":"c3a1539ae148d2665dd4f3f02a3388628ccbbe2fbfaa4ac32e20914e46b09ba6"},{"path":"assets/comic-book-bOB0jkeu.js","bytes":1425,"sha256":"851263e6f2dab42256ee8d4a6a27a6c34cb43a809f7af85717a0376a5a4213bc"},{"path":"assets/cormorant-garamond-cyrillic-017fab69b4be-BWCqVJN0.woff2","bytes":21168,"sha256":"017fab69b4be8ffc08ca312823327989ade6dc3d948f0afa125e12ec2e5e7ca1"},{"path":"assets/cormorant-garamond-cyrillic-ext-a4d7cf345b80-Bg62sWL9.woff2","bytes":23416,"sha256":"a4d7cf345b8091e1d2c8c5c8fa3bd0f9bb9d00bc8988185471db398ddb5ae4c4"},{"path":"assets/cormorant-garamond-latin-d80df8ff5aec-CUoBjw-S.woff2","bytes":37640,"sha256":"d80df8ff5aecd299a61549f9e29ab1ed0b9b05f4ea71d50fe978e07d5240b235"},{"path":"assets/cormorant-garamond-latin-ext-cfa9a397d86f-ltf1AbuM.woff2","bytes":33736,"sha256":"cfa9a397d86f66c5c51775a2500a712d5f632a04f0c5eca6930dfaf612d4566d"},{"path":"assets/cormorant-garamond-vietnamese-6252e819a766-CDLFB6hb.woff2","bytes":11220,"sha256":"6252e819a7665ae512c2d046308a9016ada63c06d0d8f96984c4b29f6c9e1bd2"},{"path":"assets/cover-encode-worker-_Wq_Gmsn.js","bytes":403,"sha256":"c264e654fdc031f7ec263b4797ff076ccebacc6f28be5adfcfa693c3fd15cf22"},{"path":"assets/dm-sans-latin-9fea608a947e-Xz1IZZA0.woff2","bytes":36932,"sha256":"9fea608a947e67020c33cad9a6fe3d60c54119dfb8cff87768a8117a15ed7543"},{"path":"assets/dm-sans-latin-ext-a5d38fe99f93-BOFOeGcA.woff2","bytes":18228,"sha256":"a5d38fe99f930275684999b462c7123faa063d9e44e73b4b241723d884aa0f49"},{"path":"assets/engine-DXo5-SFA.js","bytes":12500,"sha256":"162c67679ba9601756ab1d594c307cab402b14f59ffa5c3efc7c47d0ebd58dbb"},{"path":"assets/epub-BPgNXidu.js","bytes":21900,"sha256":"339f4f99c46a9b71876b5beb3a65d4d66193ee68e40173de56e1f9ae40b16f97"},{"path":"assets/fb2-BI95Dv4-.js","bytes":6995,"sha256":"7716a8cad079b782527865ee3049466feaa652fda215c7a80c63919408b2000d"},{"path":"assets/fflate-CtUkkcu7.js","bytes":3769,"sha256":"165df8eee6bd8c60cefdc67e51acb57335ba0e01762b2698b73c8972027c7991"},{"path":"assets/fixed-layout-DEDfRcVO.js","bytes":10996,"sha256":"a07dd1d1a6bbf532ec80743195f859ceab0883d7db89b90db0daa0c7869eb6e3"},{"path":"assets/foliate-reader-pMiDn7hQ.js","bytes":2677,"sha256":"48ac3f4dd88fb5ecb83628593bba1f7a103e69238d95205e21d1b56ba46663fc"},{"path":"assets/font-score-client-CDJL5x05.js","bytes":489,"sha256":"4080ffecae1910fcbaaf98f143f86c2ccaaee396472e44d7371f6d1331e460d4"},{"path":"assets/font-score-worker-C98780Dy.js","bytes":4867,"sha256":"011ea4d840a32c612018b0f82edcca161a447ac8958a47b9f66fdaa09d1b1d05"},{"path":"assets/index-DlBn3vG1.js","bytes":1702,"sha256":"46bc01b1b65fbb881007996cbd7f0717d96fc0a80f3532dc11a1429c1c6db178"},{"path":"assets/inhouse_read_core-B1JsFuRx.wasm","bytes":586083,"sha256":"31a12d704e6ac1396abd71157d2a6caaf84caf54ade9c09c958c29fd967ad4ac"},{"path":"assets/inhouse_read_decor-7OfrRt_z.wasm","bytes":117729,"sha256":"256babdf480a93ebcfaa07ee9e5818a5ce1c58e133bc38046a9256459ee49c62"},{"path":"assets/inhouse_read_shelf_bg-Bmuve55k.wasm","bytes":5770543,"sha256":"ce09e1ccbec8954b984079dce7feede4fbc5d35c47ef6c3d0436abb2f87c1432"},{"path":"assets/inhouse_read_ui_bg-DtKLJvc0.wasm","bytes":4297151,"sha256":"9eb529fc577736ddbd8ca7a62ead5566386e09915c70c2bb618737986bb894d0"},{"path":"assets/inhouse_read_ui-Ca3HMbJf.js","bytes":272945,"sha256":"92044b7f32f44e943edb92b941ec9626a2b5eabdda3ffffa8ddf94ab09657efb"},{"path":"assets/inhouse_read_voice_ui_bg-fFjQ-4Gi.wasm","bytes":341756,"sha256":"269870401b28e6433bb5ed7b5ecb9b3d9edd276b2fb7e30a402eec94afc365a3"},{"path":"assets/inhouse_read_voice-B1RMy9PK.wasm","bytes":98380,"sha256":"47d360faf42478d523fd034275e2f6c67e5137ea5eb58687278221e1e6a1756e"},{"path":"assets/lora-cyrillic-c57d9ca3bd42-UWPuZLjM.woff2","bytes":21232,"sha256":"c57d9ca3bd42e6bc093badc7744dd2059a78f66a3a4dc6ca40574480c870f553"},{"path":"assets/lora-cyrillic-ext-0e523e4bc3c6-YcVxMP-u.woff2","bytes":23636,"sha256":"0e523e4bc3c6308f002a3208ea2990cb4f64282d4fbb67c12f5726d13b66eef6"},{"path":"assets/lora-latin-ddb8c6603510-BiLcIKcI.woff2","bytes":37788,"sha256":"ddb8c66035104e233fc024669183aad3738b6daa16deee2ebb1241bd0f98ace1"},{"path":"assets/lora-latin-ext-2a2d9c22c986-C2Wlntb9.woff2","bytes":20088,"sha256":"2a2d9c22c9863086a23f5013fede1428585321812b25f2662542c39d02967c5e"},{"path":"assets/lora-math-a8c4cb778ab6-sOy7rEfW.woff2","bytes":29240,"sha256":"a8c4cb778ab6202d22bdea2ccc8d7e7caf802cfe0a7ce37df7b212f82341468f"},{"path":"assets/lora-symbols-2df52199eac5-DQ5VrUkH.woff2","bytes":17248,"sha256":"2df52199eac56e2ec7a735e609bb151bdab79422c3e73948f4b6580c66bb5a50"},{"path":"assets/lora-vietnamese-98c22de85f6e-CfJ7gtf3.woff2","bytes":8992,"sha256":"98c22de85f6e83bcd6ae1a443e12e256fbc8de7142bec4f76b059f8ff9c2797e"},{"path":"assets/main-aE-yhffc.js","bytes":614069,"sha256":"449f98d9542e715ba1181dfb38dc2aba28a774f9c3122b48ee7322b82fffdcbf"},{"path":"assets/main-Bc0OwLFH.css","bytes":197570,"sha256":"1388ad3d842653c462356523c160a42a9bf8683ed08640d639330e2f98ef3030"},{"path":"assets/mobi-Du_U6_-5.js","bytes":22189,"sha256":"07489df7094a7765536a6d6767d3d4eb601771705db1bde31dead49a15b60787"},{"path":"assets/montserrat-cyrillic-a187b077090f-EAA9jha_.woff2","bytes":23828,"sha256":"a187b077090fe8ae3fd2d7496aabbeae604819c718a282e0afc92df72b450766"},{"path":"assets/montserrat-cyrillic-ext-0f7f5f2fbb4e-CO5hGrJv.woff2","bytes":26368,"sha256":"0f7f5f2fbb4eae126790fe6f01659ab3ee0806e8038a941908e893020569f51a"},{"path":"assets/montserrat-latin-06b16db7a969-l_AIctKy.woff2","bytes":37956,"sha256":"06b16db7a969135d48d38c49183be7fb88d4452e2a3011957c7851941f4e4879"},{"path":"assets/montserrat-latin-ext-54d9a78b7ff6-BsZE-iaG.woff2","bytes":70688,"sha256":"54d9a78b7ff60b689ad9f3017ffac8547b5d871afec733f6c1c3ae36577ee504"},{"path":"assets/montserrat-vietnamese-26b2403f995e-k7S-YeeD.woff2","bytes":12928,"sha256":"26b2403f995ed65fb49037a6498c074d3ec3c36031a69fc368c4c2180e2c01fa"},{"path":"assets/nunito-latin-ba344451eab2-BzFMHfZw.woff2","bytes":39128,"sha256":"ba344451eab25b217a165363b1982048a5e5830a0daf36577973955a04cac793"},{"path":"assets/oswald-cyrillic-95c3d8d1db01-BSPNd759.woff2","bytes":11748,"sha256":"95c3d8d1db01b5ecd85b0d90aa81d39d24231f74de28c7418cfd8c08261fe929"},{"path":"assets/oswald-cyrillic-ext-fd48ff70d399-Bh-246-H.woff2","bytes":13964,"sha256":"fd48ff70d399cc905ec878993b1a72b6c0a4863c46118ec413e01e1fdc3127c3"},{"path":"assets/oswald-latin-571f3457dab5-9AWb_KF-.woff2","bytes":21472,"sha256":"571f3457dab507b6f2ce5394d593ca015251b69fea81ab7a546bd2368e9fc3ed"},{"path":"assets/oswald-latin-ext-99016932b273-0aIcqSua.woff2","bytes":19104,"sha256":"99016932b273efa7d55b3a0ae9fe4babc6dbdcd7539f58a742697054f89b1142"},{"path":"assets/oswald-vietnamese-0e6ae07493c5-JxfGVIrJ.woff2","bytes":6204,"sha256":"0e6ae07493c5ebae5e815123be8fe99b34f7b13dac4a0907e072e244dd7edcdd"},{"path":"assets/page-paper-tone-worker-C_7WBogu.js","bytes":2344,"sha256":"f42fc07f1a7170074ef53824052fab970f4a59f05f9d4db2ac4de20acc5ffbc0"},{"path":"assets/paginator-CSKtHAo3.js","bytes":26026,"sha256":"8ac87e73e4f818e2484757cafe6b634e41b1e645e09ff9bc3ea8a40d627f5aa4"},{"path":"assets/pdf-BG_D6BTp.js","bytes":495155,"sha256":"8ff1e199a833303635ac1e7b48e59d6ae8abc43fbdab34885a3ca2b9a3d816db"},{"path":"assets/pdf-reader-DVFJpeQ-.js","bytes":2983,"sha256":"3b53b730b2d7fbf4dcce2a739bd2b2decbf053fcbdaab532180d3901b57971b3"},{"path":"assets/pdf-reader-F60yyvDC.js","bytes":53,"sha256":"b8d5b8be0f90f251e389fc4530be0dec890668f3fc8530b1dd01b8331b969267"},{"path":"assets/pdf.worker.min-BmVo14Nb.mjs","bytes":1317034,"sha256":"a33cfe728c584fdba4fcc1fd54bcdc2f9f2f13889ddbb5b2bd1d0f8cbe49b84e"},{"path":"assets/pdf.worker.min-VdxCUbHz.js","bytes":81,"sha256":"c3dfd4f64bb25be19d875ee0da1cfc6401d6f10428dc9a17690ab8b73692ecf4"},{"path":"assets/plant-catalog-BblEkYQm.js","bytes":8008,"sha256":"3b015a89c809dad14c9ee94dcd3add8ff08fb83a41996e9f606915389a5e161b"},{"path":"assets/playfair-display-cyrillic-c108681cba6a-5WvUvBgz.woff2","bytes":21152,"sha256":"c108681cba6a9820bff52f4a1a4a1d9edf356b347bd79b7c61e916028e8a8b54"},{"path":"assets/playfair-display-latin-e0c764a8e9e1-BOwq7MWX.woff2","bytes":38404,"sha256":"e0c764a8e9e1cce92163c55bac4b2ad6cd4cf8c696ce2289ab5c41565e65b7e2"},{"path":"assets/playfair-display-latin-ext-42898ad49a6b-CT1r92Rl.woff2","bytes":21140,"sha256":"42898ad49a6b23f32b109243e1df596edf831015ed685f429e4dafbb181d599d"},{"path":"assets/playfair-display-vietnamese-ef6446229b59-Cabi7G8-.woff2","bytes":9112,"sha256":"ef6446229b59773e671021650ef3882cf35806dae723ce047de87c0a6633039a"},{"path":"assets/reader-experience-C07Dv9Im.js","bytes":6944,"sha256":"07a1fd4f48b08c5a6f82f3a4ec96968850e5a98631a108e9ceab0ada7afe20f8"},{"path":"assets/RectAreaLightUniformsLib-MwSiURPt.js","bytes":247271,"sha256":"f128f73c9545587d835f3eebe6414119ea1c29113edfdf81c148cc5fdd3eb957"},{"path":"assets/search-D7qEUpRP.js","bytes":2394,"sha256":"b04d9ae205229a59f572eddf2c8c98e89cef0ecd46a85a641415645758d0642f"},{"path":"assets/shelf-launch-B2hOm06r.js","bytes":1543,"sha256":"01483a95ad54bd4b7c4f944fa17047c7af8fbbda0ca63d0fd5437e447118b920"},{"path":"assets/shelf-launch-cache-SxrV_mpi.js","bytes":2831,"sha256":"820e0ed870cc371cf33bf85193ab1a84682c51889f9faf6fa8d8d3bdab44fb9d"},{"path":"assets/three-DNdb0SQD.js","bytes":704201,"sha256":"99ab658753e06350227ffe475f559bde64f24b2fb35a461dfbe2e0607c1f74ff"},{"path":"assets/tts-b9tpcooj.js","bytes":5036,"sha256":"e90677319d468f585344df45d30d064ba4b5cdb8a15a9e9f89043e65b81627c8"},{"path":"assets/updater-C3U25Qiw.css","bytes":3720,"sha256":"3ddfdbaa9379dc8d90b931554fc94bb48f7705a84a36269f8386cd5607e41008"},{"path":"assets/updater-C8NeUL7h.js","bytes":21138,"sha256":"a0b610f8bacb60630ef7ec8dd92aef955d96689ad3cd8a2959d611abc5da6046"},{"path":"assets/view-d6mabFC3.js","bytes":26159,"sha256":"2f39e9864debedf14342a1fd978abf0277a3a2e26ed5d36421c753a7a5c1f469"},{"path":"assets/walnut-Bvq0D-tr.webp","bytes":142822,"sha256":"516e6f79122cc87b88c3f65803fdffb824044c8246cc6ea6ceff75cf928676d0"},{"path":"assets/walnut-pbr-pbhFr_5Z.webp","bytes":209252,"sha256":"7a8435985aaf7415e5614b19b03588291f198dcfa564eec737abdf136b71f6a0"},{"path":"assets/walnut-surface-Doc91G_f.webp","bytes":151604,"sha256":"47cf86d782aebdfe790ff4fa2118a3a641a55af517cbf0259af286fb0f23a8b6"},{"path":"assets/worker-fICANJl0.js","bytes":45934,"sha256":"a2f10051b23f530a6354e46b2a47e46dd674a754b639786deeb3282444b84811"},{"path":"assets/zip-Y2spjjw9.js","bytes":55544,"sha256":"9654156c7b0b3da6c06520ef276652e9f3d5a17bccf5c6594a214f91fce12afe"},{"path":"download-android.html","bytes":4460,"sha256":"8c5a2f228fdb80b73b63dacc653c6aed532400b6f77a6a05b034488fd84f8969"},{"path":"icons/apple-touch-icon.png","bytes":3602,"sha256":"2b2fd9cd39a89440737c8e144b7477745b9531deffe8924b438e16f42300436d"},{"path":"icons/favicon-192.png","bytes":6959,"sha256":"5693ae639326acc86e0ac5a8a29e4c609fe6f60b111c1d81ae4df30a0b57ae0d"},{"path":"icons/favicon-32.png","bytes":1184,"sha256":"b3ea4daf9e1134fdd41b571729a08bd43fb6acb5e7a18996365064d71b75a65b"},{"path":"icons/inhouse-read-logo.png","bytes":31422,"sha256":"0d192d0a9bf4fe9d4a49d151dbd5e120f7d49ac5f6b54b84a102ae4a89c7c2ee"},{"path":"index.html","bytes":21572,"sha256":"6266abd355157d26e938913e3a63d3d3f580379c13df35738d59b19be09bee57"},{"path":"licenses/fonts/comfortaa-OFL.txt","bytes":4426,"sha256":"c1276722229ed1866c84a0ec9eb9db174f091c77ea3a605724ada55c476c0296"},{"path":"licenses/fonts/cormorantgaramond-OFL.txt","bytes":4387,"sha256":"60700d351cac4650c51f3f9db318d2a420f8b45052dba2715eb5fec41f0f6956"},{"path":"licenses/fonts/dmsans-OFL.txt","bytes":4389,"sha256":"2af94f4fb533be8fa23282eb33e08ca311ddf47c2f32777e2040b282deeec65c"},{"path":"licenses/fonts/lora-OFL.txt","bytes":4423,"sha256":"1d9a970809ac804b582a6ce7f0ebc4e7fefcbfd7ff6299cad35ee656a21be716"},{"path":"licenses/fonts/manifest.json","bytes":16762,"sha256":"e524e690ffe7f8e98331c0f1bdd2a317bd60ec759a46b656a0907957602549a9"},{"path":"licenses/fonts/montserrat-OFL.txt","bytes":4400,"sha256":"8b7141c03fa4f8d44e6345d5d4931709290f0f67875e452e95ac1fd3a027802e"},{"path":"licenses/fonts/oswald-OFL.txt","bytes":4390,"sha256":"0687c51a3126ae6963389181135a2eaea02f2e88f31230d27409952f28e84da5"},{"path":"licenses/fonts/playfairdisplay-OFL.txt","bytes":4449,"sha256":"566be814f8e96e93dfa16101331557eb6b5467e9e03f627c0910fe93ca12300e"},{"path":"licenses/fonts/README.txt","bytes":550,"sha256":"7880e14adddae57b267c7348f545c4cdb308ef59fee3b69f369503b2006a2a20"},{"path":"licenses/piper-extra-voices.txt","bytes":1086,"sha256":"e12142804cdd181bf62b3a4d613af27ab9e0fe15b664c5181bea1c75134694b0"},{"path":"licenses/rust-1.99.0-library.html","bytes":1499465,"sha256":"5647be074c8edf7339fd863055923a8fc80bc5610a8d4661ec3b767b9d392c27"},{"path":"licenses/sonic-Apache-2.0.txt","bytes":11358,"sha256":"cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"},{"path":"licenses/sonic-NOTICE.txt","bytes":650,"sha256":"160e5aa0c8e16a78ba7cc52b0a89b61aa6a0de1facfc41fbbff4d14772e68387"},{"path":"licenses/supertonic-sdk-MIT.txt","bytes":1070,"sha256":"0dfe0d0ba84416fe3879d9a34f4909d8d0137c78d1e95834177b0414ac096fa2"},{"path":"licenses/supertonic3-OpenRAIL-M.txt","bytes":15007,"sha256":"0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f"},{"path":"licenses/supertonic3-quantization-NOTICE.txt","bytes":1155,"sha256":"7870e7bd5d88d7ecf2a9b24d88bee80c5e0b73cc7b89406d966b41ee255abd9b"},{"path":"licenses/wasm-bindgen-Apache-2.0.txt","bytes":10847,"sha256":"a60eea817514531668d7e00765731449fe14d059d3249e0bc93b36de45f759f2"},{"path":"licenses/wasm-bindgen-MIT.txt","bytes":1057,"sha256":"378f5840b258e2779c39418f3f2d7b2ba96f1c7917dd6be0713f88305dbda397"},{"path":"licenses/wasm-bindgen-NOTICE.txt","bytes":318,"sha256":"ce401b22662c3bfd8dc42fd88ddaada8effe757699fe5445fba6ccdb425daa46"},{"path":"neural-voice/ort/ort-wasm-simd-threaded.mjs","bytes":24381,"sha256":"e13f7f94fc51b4ca72b12faeb1ee95f4ace6dfbc8939bc718aabdc0a27c4299b"},{"path":"neural-voice/ort/ort-wasm-simd-threaded.wasm","bytes":14239897,"sha256":"3398c10d07d229bd91b364548e130e0e51a8e5704b88c7c083ebbeb78842dee2"},{"path":"neural-voice/ort/ort.wasm.min.mjs","bytes":50126,"sha256":"219e6a1fc8a9938268d18efca3c91d310bd2f4a59bbd13744df5b2b7fc6cee3b"},{"path":"neural-voice/phon/piper_phonemize.data","bytes":2232748,"sha256":"d8c6e4fadf82d62414464163fb229738300bf2840e086c230ed6cc0c03a18e71"},{"path":"neural-voice/phon/piper_phonemize.mjs","bytes":107553,"sha256":"5240a0cbc1be87e29c6ffb32ada79252ebd38af100cc45c4f31a1e466c87c543"},{"path":"neural-voice/phon/piper_phonemize.wasm","bytes":629166,"sha256":"2189e43490744c95445e251c38a47063f2ca266bcc30bbb18f692c47ff2bfd23"}]});
