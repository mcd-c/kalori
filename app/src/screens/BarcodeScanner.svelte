<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import AmountSheet from './AmountSheet.svelte'
  import FoodForm from './FoodForm.svelte'
  import { closeSheet, foods, openSheet } from '../lib/store.svelte'
  import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

  let { date }: { date?: string } = $props()

  let video: HTMLVideoElement | undefined = $state()
  let message = $state('Kamera açılıyor…')
  let manual = $state('')
  let stream: MediaStream | null = null
  let stopped = false
  type Detector = { detect(src: ImageBitmapSource): Promise<{ rawValue: string }[]> }
  let detector: Detector | null = null

  async function getDetector(): Promise<Detector> {
    if (detector) return detector
    const mod = await import('barcode-detector/ponyfill')
    // The wasm ships with the app, so scanning works offline.
    mod.prepareZXingModule({
      overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
    })
    detector = new mod.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    return detector
  }

  function found(code: string) {
    stop()
    closeSheet()
    const food = foods.byBarcode(code)
    if (food) openSheet(AmountSheet, { food, date, closeCount: 2 })
    else openSheet(FoodForm, { barcode: code, date, closeCount: 2 })
  }

  function stop() {
    stopped = true
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
  }

  async function loop() {
    const d = await getDetector()
    while (!stopped && video) {
      if (video.readyState >= 2) {
        try {
          const codes = await d.detect(video)
          if (codes.length) return found(codes[0].rawValue)
        } catch {
          /* keep trying on the next frame */
        }
      }
      await new Promise((r) => setTimeout(r, 250))
    }
  }

  $effect(() => {
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stopped) return stop()
        video!.srcObject = stream
        await video!.play()
        message = 'Barkodu çerçeveye getir'
        await loop()
      } catch (e) {
        message = `Kamera açılamadı (${(e as Error).name}). Fotoğraf çekerek ya da barkodu yazarak deneyebilirsin.`
      }
    })()
    return stop
  })

  async function fromPhoto(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    message = 'Fotoğraf okunuyor…'
    try {
      const bmp = await createImageBitmap(file)
      const codes = await (await getDetector()).detect(bmp)
      if (codes.length) found(codes[0].rawValue)
      else message = 'Fotoğrafta barkod bulunamadı. Daha yakından ve net çekmeyi dene.'
    } catch (err) {
      message = `Okunamadı: ${err}`
    }
  }

  function submitManual() {
    const code = manual.replace(/\D/g, '')
    if (code.length >= 8) found(code)
  }
</script>

<Sheet title="Barkod tara" onclose={() => { stop(); closeSheet() }}>
  <div class="viewer">
    <video bind:this={video} playsinline muted></video>
    <div class="frame" aria-hidden="true"></div>
  </div>
  <p class="small muted center">{message}</p>

  <label class="btn plain block photo">
    Fotoğraf çek / seç
    <input type="file" accept="image/*" capture="environment" onchange={fromPhoto} hidden />
  </label>

  <h2>Barkodu elle yaz</h2>
  <div class="manual">
    <input type="text" inputmode="numeric" bind:value={manual} placeholder="8690000000000" />
    <button class="btn" onclick={submitManual}>Ara</button>
  </div>
</Sheet>

<style>
  .viewer {
    position: relative;
    background: #000;
    border-radius: var(--radius);
    overflow: hidden;
    aspect-ratio: 4 / 3;
  }
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .frame {
    position: absolute;
    left: 12%;
    right: 12%;
    top: 32%;
    bottom: 32%;
    border: 2px solid rgba(255, 255, 255, 0.85);
    border-radius: 10px;
  }
  .center {
    text-align: center;
  }
  .photo {
    display: block;
    text-align: center;
  }
  .manual {
    display: flex;
    gap: 8px;
  }
</style>
