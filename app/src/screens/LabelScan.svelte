<script lang="ts">
  import Sheet from '../components/Sheet.svelte'
  import FoodForm from './FoodForm.svelte'
  import { parseLabel, type ParsedLabel } from '../lib/labelParser'
  import { NUTRIENT_BY_KEY, fmt, type NutrientKey } from '../lib/nutrients'
  import { closeSheet, openSheet } from '../lib/store.svelte'

  let { date }: { date?: string } = $props()

  let text = $state('')
  let busy = $state(false)
  let progress = $state(0)
  let error = $state('')
  let parsed = $derived<ParsedLabel | null>(text.trim() ? parseLabel(text) : null)

  /** Shrink large photos and turn them gray: faster OCR, same accuracy. */
  async function prepare(file: File): Promise<HTMLCanvasElement> {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale)
    c.height = Math.round(bmp.height * scale)
    const ctx = c.getContext('2d')!
    ctx.filter = 'grayscale(1) contrast(1.3)'
    ctx.drawImage(bmp, 0, 0, c.width, c.height)
    return c
  }

  async function ocr(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    busy = true
    error = ''
    progress = 0
    try {
      const mod = await import('tesseract.js')
      const createWorker = mod.createWorker ?? (mod as unknown as { default: typeof mod }).default.createWorker
      const base = new URL('tesseract/', document.baseURI).href
      const worker = await createWorker(['tur', 'eng'], 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base + 'lang',
        gzip: true,
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') progress = m.progress
        },
      })
      const { data } = await worker.recognize(await prepare(file))
      await worker.terminate()
      text = data.text
      if (!parseLabel(text).found.length) error = 'Tabloda değer bulunamadı. Daha net, düz ve yakından çekmeyi dene.'
    } catch (err) {
      error = `Okuma başarısız: ${err}`
    } finally {
      busy = false
    }
  }

  function useValues() {
    if (!parsed) return
    closeSheet()
    openSheet(FoodForm, { prefill: { v: parsed.v, perMl: parsed.perMl }, date, closeCount: 2 })
  }
</script>

<Sheet title="Etiket tara">
  <p class="small muted">Ambalajdaki besin değerleri tablosunun fotoğrafını çek. Yazı cihazında okunur; internet gerekmez.</p>
  <label class="btn block photo" class:disabled={busy}>
    {busy ? `Okunuyor… %${Math.round(progress * 100)}` : 'Fotoğraf çek / seç'}
    <input type="file" accept="image/*" capture="environment" onchange={ocr} disabled={busy} hidden />
  </label>
  {#if error}<div class="note warn">{error}</div>{/if}

  {#if parsed && parsed.found.length}
    <h2>Okunan değerler (100 {parsed.perMl ? 'ml' : 'g'} için)</h2>
    <div class="card">
      {#each Object.entries(parsed.v) as [k, x] (k)}
        <div class="line"><span>{NUTRIENT_BY_KEY[k as NutrientKey].label}</span><span class="num">{fmt(x, NUTRIENT_BY_KEY[k as NutrientKey].unit)}</span></div>
      {/each}
    </div>
    {#if parsed.rejected.length}
      <div class="note warn">Okunamayan satırlar: {parsed.rejected.join(', ')}. Sonraki ekranda elle gir.</div>
    {/if}
    <button class="btn block" onclick={useValues}>Bu değerlerle besin oluştur</button>
    <p class="small muted">Bir sonraki ekranda her değeri kontrol edip düzeltebilirsin.</p>
  {/if}

  <h2>Metin</h2>
  <textarea rows="8" bind:value={text} placeholder="Okunan metin burada görünür. İstersen iPhone'un Canlı Metin özelliğiyle etiketten kopyaladığın metni de buraya yapıştırabilirsin."></textarea>
</Sheet>

<style>
  .photo {
    display: block;
    text-align: center;
    margin: 8px 0;
  }
  .photo.disabled {
    opacity: 0.6;
  }
  .line {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
  }
  .line + .line {
    border-top: 0.5px solid var(--sep);
  }
</style>
