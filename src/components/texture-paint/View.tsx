// Texture Paint: a 3D model and its texture channels side by side, painted with the Draw engine.
import { Box, Check, Dices, Download, FileArchive, Grid3x3, Mountain, PaintBucket, RefreshCw, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { zipSync } from 'fflate'
import { importAssetFromBlob, resolveAssetPath } from '@/core/assets'
import { saveBinaryFile, safeFileName } from '@/core/export'
import { getFs } from '@/core/fs'
import { newId } from '@/core/model'
import type { PanelProps } from '@/core/registry'
import { flushDocument, useDocument, useIntentHandler, useProjectStore } from '@/core/state'
import { confirmDialog } from '@/shared/dialogs'
import { canvasBytes } from '@/shared/print'
import { createSketchDoc, SketchEditor, type SketchDoc, type SketchEditorHandle } from '@/shared/sketch'
import type * as THREE from 'three'
import { createTexturePaintDoc, MODEL_EXTENSIONS, TEXTURE_SIZES, uvFlipped, type TexturePaintDoc } from './model'
import { Viewer, type ChannelMaps, type PaintTarget, type ViewerHandle } from './Viewer'
import { channelInfo, copyCanvas, createChannel, drawMasked, grey, loadPending, normalCanvas, renderChannel, saveCanvas, tiled, type ChannelKey, type PendingLayer } from './channels'
import { ChannelBar, MaterialBar, type IncomingMaterial } from './ChannelBar'
import { bakeMap, coreAvailable, drawTriangles, FILL_MODES, fillPart, loadModel, packModel, pick, SHAPE_MAPS, toCanvas, unloadModel, WEARS, wearMask, type FillModeKey, type PackedModel, type ShapeMapKey, type WearKey } from './core'
import type { Id } from '@/core/model'
import './texture-paint.css'
import { SendMenu } from '@/shell/editor/SendMenu'
import { SAMPLE_NAMES, sampleObj, type SampleModel } from './sampleModels'

const UI = {
  title: 'Paint a 3D model',
  hint: 'Pick a model and a texture size. You paint on the model on the left or on its texture on the right, with every Draw brush. GLB works best; OBJ and FBX work too.',
  pick: 'Choose a model…',
  size: 'Texture size',
  start: 'Start painting',
  replace: 'Replace the model',
  uv: 'Show the UV layout as a layer',
  glb: 'Export the model with its texture (GLB)',
  noModel: 'Choose a model file first.',
  fill: 'Fill a part: click a piece of the model to fill it with the current colour on the current layer (Ctrl+Z undoes it)',
  maps: 'Add a map made from the model\'s shape as a new layer (Ctrl+Z undoes it)',
  noCore: 'Fill a part and shape maps need the installed app (desktop, tablet or phone).',
  preparing: 'Getting the model ready…',
  noLayer: 'Pick a visible, unlocked paint layer on the right first.',
  zip: 'Save every channel as images (ZIP): colour, roughness, metal, height and a normal map made from the height, for game engines',
  noModelYet: 'Start painting a model first, then send the material again.',
  wear: 'Add wear or dirt: a new layer in your current colour, with a mask that puts it where it belongs on the model (Ctrl+Z undoes it)',
}

/** The wear layer being tuned: its settings and where its mask is. */
interface WearEdit {
  kind: WearKey
  layerId: Id
  maskId: Id
  amount: number
  breakup: number
  seed: number
}

/** Copy a model file into the project (assets/models/<id>.<ext>). */
async function importModel(root: string): Promise<{ path: string; name: string } | null> {
  const fs = getFs()
  const [picked] = await fs.pickFiles('Choose a 3D model', MODEL_EXTENSIONS)
  if (!picked) return null
  const name = picked.split(/[\\/]/).pop() ?? 'model'
  const ext = name.split('.').pop()!.toLowerCase()
  const file = `${newId()}.${ext}`
  await fs.mkdir(await fs.join(root, 'assets', 'models'))
  await fs.writeBinaryAtomic(await fs.join(root, 'assets', 'models', file), await fs.readBinary(picked))
  return { path: `assets/models/${file}`, name }
}

/** A practice model (cube or ball) written into the project like an imported one. */
async function importSample(root: string, kind: SampleModel): Promise<{ path: string; name: string }> {
  const fs = getFs()
  const file = `${newId()}.obj`
  await fs.mkdir(await fs.join(root, 'assets', 'models'))
  await fs.writeBinaryAtomic(await fs.join(root, 'assets', 'models', file), new TextEncoder().encode(sampleObj(kind)))
  return { path: `assets/models/${file}`, name: SAMPLE_NAMES[kind] }
}

/** Texture Paint (v0.14): a 3D model and its texture side by side, painted with the Draw engine. */
export default function View({ documentId, active }: PanelProps) {
  const doc = useDocument<TexturePaintDoc>('texture-paint', documentId!, createTexturePaintDoc)
  const root = useProjectStore((s) => s.root)
  const title = useProjectStore((s) => s.meta?.documents.find((d) => d.id === documentId)?.title ?? 'Model')
  const editor = useRef<SketchEditorHandle>(null)
  const viewer = useRef<ViewerHandle>(null)
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // Experimental: say so every time the tool opens.
  const [warned, setWarned] = useState(false)
  const model = doc.data?.model ?? null
  // The Rust core's copy of the model, for Fill a part and shape maps.
  const packed = useRef<PackedModel | null>(null)
  const [core, setCore] = useState<'off' | 'loading' | 'ready'>('off')
  const [fillMode, setFillMode] = useState<FillModeKey | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [wear, setWear] = useState<WearEdit | null>(null)
  // Channels: the one being painted, and pictures of the others for the 3D view (refreshed on switch and on load).
  const [channel, setChannel] = useState<ChannelKey>('color')
  const pictures = useRef<Partial<Record<ChannelKey, HTMLCanvasElement>>>({})
  const gen = useRef(0)
  const [material, setMaterial] = useState<IncomingMaterial | null>(null)
  const [across, setAcross] = useState(4)
  const [materialClicks, setMaterialClicks] = useState(false)
  const activeChannel = useRef<ChannelKey>(channel)
  activeChannel.current = channel
  const hasChannel = useRef((k: ChannelKey) => k === 'color' || !!doc.data?.channels?.[k as Exclude<ChannelKey, 'color'>])
  hasChannel.current = (k: ChannelKey) => k === 'color' || !!doc.data?.channels?.[k as Exclude<ChannelKey, 'color'>]
  useEffect(() => () => void unloadModel(documentId!), [documentId])

  useEffect(() => {
    if (!root || !model) return
    let gone = false
    void resolveAssetPath(root, model)
      .then((abs) => getFs().readBinary(abs))
      .then((b) => !gone && setBytes(b.slice().buffer as ArrayBuffer))
      .catch(() => !gone && setBytes(null))
    return () => {
      gone = true
    }
  }, [root, model])

  const target = useMemo<PaintTarget | null>(() => {
    if (!doc.data) return null
    const size = { width: doc.data.width, height: doc.data.height }
    let fallback: HTMLCanvasElement | null = null
    const live = () => editor.current?.render() ?? null
    return {
      size,
      version: () => (editor.current?.engine.version ?? 0) + gen.current * 1e7,
      texture: () => (activeChannel.current === 'color' ? live() : pictures.current.color) ?? (fallback ??= Object.assign(document.createElement('canvas'), size)),
      maps: () => {
        const out: ChannelMaps = {}
        for (const k of ['roughness', 'metal', 'height'] as const) {
          const pic = activeChannel.current === k ? live() : pictures.current[k]
          if (pic && (k === activeChannel.current || hasChannel.current(k))) out[k] = pic
        }
        return out
      },
      down: (p, t) => editor.current?.paintDown(p, t) ?? false,
      move: (p, t) => editor.current?.paintMove(p, t),
      up: () => editor.current?.paintUp(),
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only the texture size matters here
  }, [doc.data?.width, doc.data?.height])

  // Waiting material layers go into a channel's editor once it is open, each as an undo step there.
  useEffect(() => {
    const list = doc.data?.pending?.[channel]
    if (!root || !list?.length || !editor.current) return
    const ed = editor.current
    doc.update((x) => ({ ...x, pending: { ...x.pending, [channel]: [] } }), { undoable: false })
    void (async () => {
      for (const p of list) {
        const { picture, mask } = await loadPending(root, p)
        if (picture) ed.insertPicture(picture, p.name, mask ? { mask } : undefined)
      }
    })()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per channel opened, and when layers arrive for it
  }, [channel, root, doc.data?.pending?.[channel]?.length])

  // Pictures of the channels not being painted, for the 3D view: made once when the tool opens.
  const started = !!doc.data?.started
  useEffect(() => {
    const d0 = doc.data
    if (!root || !d0?.started) return
    let gone = false
    for (const [k, c] of Object.entries(d0.channels ?? {}) as [ChannelKey, SketchDoc][]) {
      if (k === activeChannel.current || pictures.current[k]) continue
      void renderChannel(root, c, d0.pending?.[k]).then((pic) => {
        if (gone || activeChannel.current === k) return
        pictures.current[k] = pic
        gen.current++
      })
    }
    return () => {
      gone = true
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per open; switches keep the pictures fresh
  }, [root, started])

  useIntentHandler('texture-paint', (intent) => {
    if (intent.action !== 'add-material' || typeof intent.maps !== 'object' || !intent.maps) return
    if (!doc.data?.started) return setNote(UI.noModelYet)
    setMaterial({ name: String(intent.name ?? 'Material'), maps: intent.maps as IncomingMaterial['maps'] })
    setMaterialClicks(false)
  }, !!doc.data)


  /** Writes to one channel's layers (the colour channel is the document itself). */
  const updateChannel = useCallback(
    (key: ChannelKey) => (fn: (d: SketchDoc) => SketchDoc) =>
      doc.update(
        (x) => {
          if (key === 'color') return { ...x, ...fn(x) }
          const c = x.channels?.[key]
          return c ? { ...x, channels: { ...x.channels, [key]: { ...c, ...fn(c) } } } : x
        },
        { undoable: false },
      ),
    [doc],
  )

  if (!doc.data || !target) return null
  const d = doc.data
  const channelDoc: SketchDoc | undefined = channel === 'color' ? d : d.channels?.[channel]
  const present = (['color', 'roughness', 'metal', 'height'] as ChannelKey[]).filter((k) => hasChannel.current(k))

  /** Paint another channel: keeps a picture of the one left for the 3D view; adds the channel the first time. */
  const pickChannel = (key: ChannelKey) => {
    if (key === channel) return
    const pic = editor.current?.render()
    if (pic) pictures.current[channel] = copyCanvas(pic)
    if (key !== 'color' && !d.channels?.[key]) doc.update((x) => ({ ...x, channels: { ...x.channels, [key]: createChannel(key, x.width, x.height) } }), { undoable: false })
    delete pictures.current[key]
    gen.current++
    setChannel(key)
  }

  const removeChannel = async (key: ChannelKey) => {
    if (key === 'color') return
    const ok = await confirmDialog({ title: `Remove the ${channelInfo(key).label.toLowerCase()} channel?`, message: 'Everything painted on it goes. This cannot be undone.', confirmLabel: 'Remove', danger: true })
    if (!ok) return
    setChannel('color')
    delete pictures.current[key]
    gen.current++
    doc.update((x) => {
      const channels = { ...x.channels }
      delete channels[key]
      return { ...x, channels, pending: { ...x.pending, [key]: [] } }
    }, { undoable: false })
  }

  /**
   * Put the material on the model: in the channel being painted as a layer now, in the others as a waiting
   * layer that goes in when that channel opens. `mask` limits it to the clicked parts (bright = there).
   */
  const applyMaterial = async (mask: HTMLCanvasElement | null) => {
    if (!material || !root) return
    setBusy('Putting the material on…')
    try {
      const size = { width: d.width, height: d.height }
      const maskPath = mask ? await saveCanvas(root, mask, 'material-mask.png') : null
      const waiting: Partial<Record<ChannelKey, PendingLayer[]>> = {}
      const added: ChannelKey[] = []
      for (const [key, path] of Object.entries(material.maps) as [ChannelKey, string][]) {
        const { picture } = await loadPending(root, { name: '', image: path })
        if (!picture) continue
        const pic = tiled(picture, size, across)
        if (key === channel && editor.current) {
          editor.current.insertPicture(pic, material.name, mask ? { mask } : undefined)
          continue
        }
        const image = await saveCanvas(root, pic, `${key}.png`)
        if (!image) continue
        ;(waiting[key] ??= []).push({ name: material.name, image, mask: maskPath })
        if (key !== 'color' && !d.channels?.[key]) added.push(key)
        // The 3D view shows it right away.
        const base = pictures.current[key] ?? Object.assign(document.createElement('canvas'), size)
        if (!pictures.current[key]) {
          const g = base.getContext('2d')!
          g.fillStyle = channelInfo(key).fill
          g.fillRect(0, 0, size.width, size.height)
        }
        drawMasked(base.getContext('2d')!, pic, mask)
        pictures.current[key] = base
      }
      gen.current++
      doc.update((x) => {
        const channels = { ...x.channels }
        for (const k of added) channels[k as Exclude<ChannelKey, 'color'>] ??= createChannel(k, x.width, x.height)
        const pending = { ...x.pending }
        for (const [k, list] of Object.entries(waiting) as [ChannelKey, PendingLayer[]][]) pending[k] = [...(pending[k] ?? []), ...list]
        return { ...x, channels, pending }
      }, { undoable: false })
      setNote(null)
    } catch (e) {
      setNote(`The material could not be put on: ${String(e)}`)
    } finally {
      setBusy(null)
    }
  }

  /** Every channel as PNGs in a ZIP, plus a normal map made from the height. */
  const exportZip = async () => {
    setBusy('Exporting…')
    try {
      const pic = (k: ChannelKey) => (k === channel ? editor.current?.render() : pictures.current[k]) ?? null
      const files: Record<string, Uint8Array> = {}
      const name = safeFileName(title)
      for (const k of present) {
        const c = pic(k)
        if (!c) continue
        files[`${name}_${k}.png`] = await canvasBytes(copyCanvas(c))
        if (k === 'height') files[`${name}_normal.png`] = await canvasBytes(normalCanvas(copyCanvas(c)))
      }
      await saveBinaryFile({ title: 'Save the texture channels', defaultName: `${name}_maps.zip`, bytes: zipSync(files), filter: { name: 'ZIP', extensions: ['zip'] } })
    } finally {
      setBusy(null)
    }
  }
  const warning = !warned && (
    <div className="tp-warning" role="alert">
      <strong>Texture Paint is experimental.</strong> It can be slow with big models or textures, some model files may not load right, and things may still change. Keep a copy of your model files.
      <button className="btn btn-primary" onClick={() => setWarned(true)}>
        OK
      </button>
    </div>
  )

  if (!d.started) return <>{warning}<Start model={d.modelName} onPick={async () => {
    if (!root) return
    const m = await importModel(root)
    if (m) doc.update((x) => ({ ...x, model: m.path, modelName: m.name }))
  }} onSample={async (kind) => {
    if (!root) return
    const m = await importSample(root, kind)
    doc.update((x) => ({ ...x, model: m.path, modelName: m.name }))
  }} onStart={(size) => doc.update((x) => ({ ...x, ...createSketchDoc(size, size), backgroundColor: '#ffffff', started: true }))} /></>

  /** The model's own texture becomes the first layer, once, when the texture is still empty. */
  const onOriginal = async (img: CanvasImageSource) => {
    if (!root || d.layers.some((l) => l.image) || !editor.current) return
    const c = document.createElement('canvas')
    c.width = d.width
    c.height = d.height
    c.getContext('2d')!.drawImage(img, 0, 0, d.width, d.height)
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'))
    const asset = blob && (await importAssetFromBlob(root, blob, 'image', 'texture.png'))
    if (asset) await editor.current.insertImage(asset.path, 'Original texture', { fill: true })
  }

  const addUvLayer = async () => {
    const c = viewer.current?.uvLayout()
    if (!c || !root || !editor.current) return
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'))
    const asset = blob && (await importAssetFromBlob(root, blob, 'image', 'uv-layout.png'))
    if (!asset) return
    // A guide only: left out of exports and of the model, and locked against painting.
    await editor.current.insertImage(asset.path, 'UV layout', { fill: true, layer: { private: true, locked: true, opacity: 0.6 } })
  }

  const exportGlb = async () => {
    setBusy('Exporting…')
    try {
      const glb = await viewer.current?.exportGlb()
      if (glb) await saveBinaryFile({ title: 'Export the painted model', defaultName: `${safeFileName(title)}.glb`, bytes: new Uint8Array(glb), filter: { name: 'glTF binary', extensions: ['glb'] } })
    } finally {
      setBusy(null)
    }
  }

  const onModel = (meshes: THREE.Mesh[], materials: (THREE.Material | THREE.Material[])[]) => {
    packed.current = null
    if (!coreAvailable()) return setCore('off')
    const m = packModel(meshes, materials, uvFlipped(model ?? ''))
    setCore('loading')
    loadModel(documentId!, m)
      .then(() => {
        packed.current = m
        setCore('ready')
      })
      .catch((e) => {
        setCore('off')
        setNote(`The model could not be prepared: ${String(e)}`)
      })
  }

  const fillAt = async (origin: THREE.Vector3, dir: THREE.Vector3) => {
    const m = packed.current
    if (!m || !fillMode || !editor.current) return
    try {
      const hit = await pick(documentId!, origin, dir)
      if (!hit) return
      const tris = await fillPart(documentId!, fillMode, hit[0], hit[1])
      if (material && materialClicks) {
        const mask = Object.assign(document.createElement('canvas'), { width: d.width, height: d.height })
        const g = mask.getContext('2d')!
        g.fillStyle = '#000'
        g.fillRect(0, 0, d.width, d.height)
        drawTriangles(g, m, tris, { width: d.width, height: d.height }, '#fff')
        return void (await applyMaterial(mask))
      }
      const ok = editor.current.paintShape((ctx, color) => drawTriangles(ctx, m, tris, { width: d.width, height: d.height }, color))
      setNote(ok ? null : UI.noLayer)
    } catch (e) {
      setNote(String(e))
    }
  }

  const addShapeMap = async (key: ShapeMapKey) => {
    const info = SHAPE_MAPS.find((x) => x.key === key)
    if (!info || !root || !editor.current) return
    // shortcut: bakes at most 2048² and stretches up for 4096 textures; bake at full size once baking reports progress.
    const size = Math.min(d.width, 2048)
    setBusy('Baking…')
    try {
      const img = await bakeMap(documentId!, key, size)
      editor.current.insertPicture(toCanvas(img), info.label.replace(/ \(.*\)$/, ''), { layer: { blend: info.blend, visible: info.visible } })
      setNote(info.visible ? null : `Added as a hidden layer: turn on its eye on the right to see it.`)
    } catch (e) {
      setNote(`Baking failed: ${String(e)}`)
    } finally {
      setBusy(null)
    }
  }

  // shortcut: wear masks share the shape maps' 2048² cap.
  const wearSize = () => Math.min(d.width, 2048)

  const addWear = async (key: WearKey) => {
    const info = WEARS.find((w) => w.key === key)
    if (!info || !editor.current) return
    setBusy('Placing wear…')
    try {
      const seed = 1
      const mask = await wearMask(documentId!, wearSize(), key, info.amount, 0.5, seed)
      const { layerId, maskId } = editor.current.insertPicture(editor.current.color, info.label, { mask: toCanvas(mask) })
      if (maskId) setWear({ kind: key, layerId, maskId, amount: info.amount, breakup: 0.5, seed })
      setNote(null)
    } catch (e) {
      setNote(`Placing wear failed: ${String(e)}`)
    } finally {
      setBusy(null)
    }
  }

  /** New settings for the wear layer: its mask is made again (one undo step each). */
  const retune = async (next: WearEdit) => {
    // The layer was undone or deleted: nothing left to tune.
    if (!editor.current || !d.layers.some((l) => l.id === next.maskId)) return setWear(null)
    setWear(next)
    try {
      const mask = await wearMask(documentId!, wearSize(), next.kind, next.amount, next.breakup, next.seed)
      editor.current.replacePixels(next.maskId, toCanvas(mask))
    } catch (e) {
      setNote(String(e))
    }
  }

  const replace = async () => {
    if (!root) return
    const m = await importModel(root)
    if (m) doc.update((x) => ({ ...x, model: m.path, modelName: m.name }))
  }

  return (
    <div className="tp">
      {warning}
      <div className="tp-left">
        <div className="tp-bar">
          <span className="tp-name" title={d.modelName}>
            <Box size={14} /> {d.modelName || UI.noModel}
          </span>
          <button className="btn btn-ghost" title={UI.uv} onClick={() => void addUvLayer()} disabled={!bytes}>
            <Grid3x3 size={14} /> UV layout
          </button>
          <label className="tp-pick" title={core === 'off' ? UI.noCore : UI.fill}>
            <PaintBucket size={14} />
            <select value={fillMode ?? ''} disabled={core !== 'ready'} onChange={(e) => setFillMode((e.target.value || null) as FillModeKey | null)}>
              <option value="">Paint with the brush</option>
              {FILL_MODES.map((m) => (
                <option key={m.key} value={m.key}>
                  Fill: {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="tp-pick" title={core === 'off' ? UI.noCore : UI.maps}>
            <Mountain size={14} />
            <select value="" disabled={core !== 'ready' || !!busy} onChange={(e) => e.target.value && void addShapeMap(e.target.value as ShapeMapKey)}>
              <option value="">{core === 'loading' ? UI.preparing : 'Add a shape map…'}</option>
              {SHAPE_MAPS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="tp-pick" title={core === 'off' ? UI.noCore : UI.wear}>
            <Sparkles size={14} />
            <select value="" disabled={core !== 'ready' || !!busy} onChange={(e) => e.target.value && void addWear(e.target.value as WearKey)}>
              <option value="">Add wear…</option>
              {WEARS.map((w) => (
                <option key={w.key} value={w.key} title={w.hint}>
                  {w.label}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-ghost" title={UI.glb} onClick={() => void exportGlb()} disabled={!bytes || !!busy}>
            <Download size={14} /> {busy ?? 'GLB'}
          </button>
          <button className="btn btn-ghost" title={UI.zip} aria-label={UI.zip} onClick={() => void exportZip()} disabled={!!busy}>
            <FileArchive size={14} />
          </button>
          <button className="btn btn-ghost" title={UI.replace} onClick={() => void replace()}>
            <RefreshCw size={14} />
          </button>
        </div>
        {material && (
          <MaterialBar
            material={material} across={across} onAcross={setAcross} busy={!!busy}
            clicking={materialClicks} canClick={core === 'ready'}
            onWhole={() => void applyMaterial(null)}
            onClickParts={(on) => {
              setMaterialClicks(on)
              if (on && !fillMode) setFillMode('part')
            }}
            onDone={() => {
              setMaterial(null)
              setMaterialClicks(false)
            }}
          />
        )}
        {wear && <WearBar key={`${wear.layerId}:${wear.amount}:${wear.breakup}:${wear.seed}`} wear={wear} onChange={(w) => void retune(w)} onDone={() => setWear(null)} />}
        <Viewer bytes={bytes} path={model ?? ''} target={target} onOriginal={(img) => void onOriginal(img)} onModel={onModel} filling={!!fillMode && core === 'ready'} onFillAt={(o, dir) => void fillAt(o, dir)} handleRef={viewer} />
        <p className="tp-hint" role="status">
          {note ?? (fillMode ? 'Click a piece of the model to fill it with the current colour. Drag next to it or with the right button to turn.' : 'Paint on the model with the left button. Drag next to it or with the right button to turn, the middle button to move, the wheel to zoom.')}
        </p>
      </div>
      <div className="tp-right">
        <ChannelBar channel={channel} present={present} onPick={pickChannel} onRemove={(k) => void removeChannel(k)} onValue={(v) => editor.current?.setColor(grey(v))} />
        {channelDoc && (
          <SketchEditor
            key={channel}
            editorRef={editor}
            flushDoc={() => flushDocument('texture-paint', documentId!)}
            doc={channelDoc}
            update={updateChannel(channel)}
            historyId={channel === 'color' ? undefined : `${documentId}-${channel}`}
            active={active}
            title={channel === 'color' ? title : `${title} (${channelInfo(channel).label})`}
            actions={(flatten) => <SendMenu title={title} picture={flatten} label="Send the texture to…" />}
          />
        )}
      </div>
    </div>
  )
}

function Start({ model, onPick, onSample, onStart }: { model: string; onPick(): void; onSample(kind: SampleModel): void; onStart(size: number): void }) {
  const [size, setSize] = useState(2048)
  return (
    <div className="sketch-start">
      <h2>{UI.title}</h2>
      <p className="muted">{UI.hint}</p>
      <button className="btn" onClick={onPick}>
        <Box size={14} /> {model || UI.pick}
      </button>
      {/* No model of your own yet: practise on a ready-made one. */}
      <div className="sketch-start-presets">
        <span className="muted">No model? Try it on</span>
        <button className="btn btn-ghost" onClick={() => onSample('cube')}>a cube</button>
        <button className="btn btn-ghost" onClick={() => onSample('ball')}>a ball</button>
      </div>
      <div className="sketch-start-presets">
        {TEXTURE_SIZES.map((s) => (
          <button key={s} className={`btn${s === size ? ' btn-primary' : ''}`} onClick={() => setSize(s)}>
            {s} × {s}
          </button>
        ))}
      </div>
      <button className="btn btn-primary" disabled={!model} onClick={() => onStart(size)}>
        {UI.start}
      </button>
    </div>
  )
}

/** Tune the wear layer just added: sliders take effect when let go, each change one undo step. */
function WearBar({ wear, onChange, onDone }: { wear: WearEdit; onChange(w: WearEdit): void; onDone(): void }) {
  const [amount, setAmount] = useState(wear.amount)
  const [breakup, setBreakup] = useState(wear.breakup)
  const label = WEARS.find((w) => w.key === wear.kind)?.label ?? 'Wear'
  const commit = () => (amount !== wear.amount || breakup !== wear.breakup) && onChange({ ...wear, amount, breakup })
  return (
    <div className="tp-wear" role="group" aria-label={`${label} settings`}>
      <strong>{label}</strong>
      <label title="Less or more of it">
        How much
        <input type="range" min={0} max={1} step={0.01} value={amount} onChange={(e) => setAmount(+e.target.value)} onPointerUp={commit} onKeyUp={commit} />
      </label>
      <label title="Smooth edges, or broken up by noise">
        Break up
        <input type="range" min={0} max={1} step={0.01} value={breakup} onChange={(e) => setBreakup(+e.target.value)} onPointerUp={commit} onKeyUp={commit} />
      </label>
      <button className="btn btn-ghost" title="Another random pattern" onClick={() => onChange({ ...wear, seed: wear.seed + 1 })}>
        <Dices size={14} /> New pattern
      </button>
      <button className="btn btn-ghost" title="Done: paint the mask on the right to add or take away wear by hand" onClick={onDone}>
        <Check size={14} /> Done
      </button>
    </div>
  )
}
