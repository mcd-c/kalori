<script lang="ts">
  import ProfileForm from './ProfileForm.svelte'
  import TargetsEditor from './TargetsEditor.svelte'
  import RecipeForm from './RecipeForm.svelte'
  import FoodForm from './FoodForm.svelte'
  import { exportAll, importAll, type Backup } from '../lib/db'
  import { ACTIVITY_LEVELS } from '../lib/targets'
  import { fmt } from '../lib/nutrients'
  import { changed, foods, openSheet, recents, settings } from '../lib/store.svelte'

  let message = $state('')
  const p = $derived(settings.profile)
  const c = $derived(settings.computed)
  const myFoods = $derived(foods.all.filter((f) => f.src === 'custom' || f.src === 'recipe'))
  const manualCount = $derived(Object.keys(settings.overrides).length)

  // The service worker activates only after every file is cached, so a controlled page works offline.
  let offlineReady = $state(false)
  $effect(() => {
    navigator.serviceWorker?.ready.then(() => (offlineReady = !!navigator.serviceWorker.controller))
  })

  async function doExport() {
    const backup = await exportAll()
    const name = `kalori-yedek-${backup.exportedAt.slice(0, 10)}.json`
    const file = new File([JSON.stringify(backup)], name, { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        // iOS: the share sheet offers "Dosyalara Kaydet".
        await navigator.share({ files: [file], title: name })
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(file)
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      }
      await settings.markBackup()
      message = `Yedek hazırlandı: ${backup.entries.length} kayıt, ${backup.foods.length} besin/tarif.`
    } catch (e) {
      if ((e as Error).name !== 'AbortError') message = `Yedek alınamadı: ${e}`
    }
  }

  async function doImport(ev: Event) {
    const input = ev.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const backup = JSON.parse(await file.text()) as Backup
      const ok = confirm(
        `Bu yedekte ${backup.entries?.length ?? 0} kayıt var (${backup.exportedAt?.slice(0, 10) ?? '?'}). ` +
          'Geri yüklemek şu anki tüm verilerin yerine geçer ve geri alınamaz. Devam edilsin mi?',
      )
      if (!ok) return
      await importAll(backup)
      await Promise.all([settings.load(), foods.refreshCustom(), recents.refresh()])
      changed()
      message = 'Yedek geri yüklendi.'
    } catch (e) {
      message = `Geri yüklenemedi: ${(e as Error).message}`
    }
  }

  async function persist() {
    const granted = await navigator.storage?.persist?.()
    message = granted ? 'Kalıcı depolama açık: tarayıcı verileri kendiliğinden silmez.' : 'Kalıcı depolama izni verilmedi.'
  }
</script>

<div class="page">
  <h1>Ayarlar</h1>

  <h2>Profil</h2>
  <div class="list">
    <button class="row" onclick={() => openSheet(ProfileForm, {})}>
      <div class="grow">
        {#if p}
          <div>{p.sex === 'm' ? 'Erkek' : 'Kadın'}, {c?.age} yaş · {fmt(p.heightCm)} cm · {fmt(p.weightKg)} kg</div>
          <div class="sub">{ACTIVITY_LEVELS.find((a) => a.value === p.activity)?.label} · {p.goal === 'lose' ? `kilo ver ${fmt(p.rateKgPerWeek)} kg/hafta` : p.goal === 'gain' ? `kilo al ${fmt(p.rateKgPerWeek)} kg/hafta` : 'kiloyu koru'}</div>
        {:else}
          <div>Profil oluştur</div>
        {/if}
      </div>
      <span class="muted">›</span>
    </button>
    <button class="row" onclick={() => openSheet(TargetsEditor, {})}>
      <div class="grow">
        <div>Günlük hedefler</div>
        <div class="sub">{fmt(settings.targets.energy?.min)} kcal{manualCount ? ` · ${manualCount} hedef elle ayarlı` : ' · tümü otomatik'}</div>
      </div>
      <span class="muted">›</span>
    </button>
  </div>

  <h2>Besinlerim ve tariflerim</h2>
  <div class="list">
    {#each myFoods as f (f.id)}
      <button class="row" onclick={() => (f.src === 'recipe' ? openSheet(RecipeForm, { recipe: f }) : openSheet(FoodForm, { food: f }))}>
        <span class="grow ellipsis">{f.n}</span>
        <span class="pill">{f.src === 'recipe' ? 'Tarif' : 'Besin'}</span>
      </button>
    {/each}
    <button class="row link" onclick={() => openSheet(FoodForm, {})}>+ Yeni besin</button>
    <button class="row link" onclick={() => openSheet(RecipeForm, {})}>+ Yeni tarif</button>
  </div>

  <h2>Yedekleme</h2>
  <div class="card">
    <p class="small muted">
      Veriler yalnızca bu telefonda durur. Uygulamayı ana ekrandan silersen kayıtlar da silinir; düzenli yedek al ve dosyayı Dosyalar'a kaydet.
      {#if settings.lastBackup}Son yedek: {new Date(settings.lastBackup).toLocaleDateString('tr-TR')}.{/if}
    </p>
    <div class="grid2">
      <button class="btn" onclick={doExport}>Yedeği dışa aktar</button>
      <label class="btn plain center">Yedekten yükle<input type="file" accept="application/json,.json" onchange={doImport} hidden /></label>
    </div>
    <button class="link" onclick={persist}>Kalıcı depolama iste</button>
    {#if message}<div class="note">{message}</div>{/if}
  </div>

  <h2>Veri kaynakları</h2>
  <div class="card small">
    <p><b>USDA FoodData Central, SR Legacy (2018)</b> — temel çiğ ve pişmiş besinlerin kalori, makro, vitamin ve mineral değerleri. ABD Tarım Bakanlığı, kamuya açık veri.</p>
    <p><b>Hazır Türk yemekleri</b> — ortalama ev tariflerinden, malzemelerin USDA değerleriyle hesaplandı (pişirme kaybı ve yönteme göre vitamin kaybı dahil). Her yemekte kullanılan tarif görülebilir.</p>
    <p><b>Open Food Facts</b> — Türkiye'deki paketli ürünlerin etiket değerleri ve barkodları. Open Database License (ODbL), openfoodfacts.org. Gönüllü verisidir; tutarsız kayıtlar elendi.</p>
    <p class="muted">
      Hedefler: ABD Ulusal Akademileri günlük alım referansları (RDA/AI ve üst limitler), Mifflin-St Jeor / Katch-McArdle.
      Bu uygulama tıbbi tavsiye vermez.
    </p>
    <p class="muted">Veritabanı sürümü {foods.meta?.version ?? '–'} · {foods.all.length.toLocaleString('tr-TR')} besin</p>
    <p class:muted={!offlineReady}>
      {offlineReady ? '✓ Çevrimdışı kullanıma hazır' : 'Çevrimdışı kullanım hazırlanıyor… İlk açılışta internete bağlı kal.'}
    </p>
  </div>
</div>

<style>
  .center {
    display: grid;
    place-items: center;
  }
  p {
    margin: 0 0 10px;
  }
</style>
