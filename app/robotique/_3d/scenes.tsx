"use client"

// Scenes React Three Fiber du site MAHU Robotique : l'accueil (les 3 machines
// cote a cote) et la visionneuse (une machine a la fois, a faire tourner).
import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { createKit, makeStudio, PAINTS, type PaintName, type ProductKey } from "./kit"

const PI = Math.PI
export type ViewKey = "face" | "tq" | "cote" | "dos"

const FRAME: Record<ProductKey, { ty: number; fit: [number, number]; tall: boolean }> = {
  b10: { ty: 0.72, fit: [1.6, 0.85], tall: true },
  b21: { ty: 0.86, fit: [1.85, 0.95], tall: true },
  at: { ty: 0.44, fit: [1.85, 1.65], tall: false },
}
const VIEWS_TALL: Record<ViewKey, [number, number]> = { face: [0, 1.42], tq: [0.62, 1.3], cote: [PI / 2, 1.4], dos: [PI, 1.36] }
const VIEWS_LOW: Record<ViewKey, [number, number]> = { face: [0, 1.22], tq: [0.72, 1.12], cote: [PI / 2, 1.2], dos: [PI, 1.15] }
const views = (k: ProductKey) => (FRAME[k].tall ? VIEWS_TALL : VIEWS_LOW)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function useReducedMotion() {
  const [r, setR] = useState(false)
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setR(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return r
}

// Les textures dessinees ont besoin de la police deja chargee.
function useFontsReady(font: string) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let live = true
    const f = document.fonts
    const p = f ? Promise.all(["800 100px", "700 30px", "500 30px"].map((w) => f.load(`${w} ${font}`))) : Promise.resolve()
    p.catch(() => undefined).then(() => {
      if (live) setOk(true)
    })
    return () => {
      live = false
    }
  }, [font])
  return ok
}

// On arrete de dessiner quand la scene n'est plus a l'ecran.
function useInView(ref: RefObject<Element | null>) {
  const [v, setV] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setV(e.isIntersecting), { rootMargin: "120px" })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return v
}

function Studio({ shadow }: { shadow: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const room = makeStudio()
    const env = pm.fromScene(room, 0.035).texture
    scene.environment = env
    pm.dispose()
    room.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    })
    return () => {
      scene.environment = null
      env.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={[0xffffff, 0x8090a8, 0.95]} />
      <directionalLight position={[1.6, 3.2, 2.2]} intensity={3.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.01}>
        <orthographicCamera attach="shadow-camera" args={[-shadow, shadow, shadow, -shadow, 0.5, 9]} />
      </directionalLight>
      <mesh rotation-x={-PI / 2} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <shadowMaterial opacity={0.16} />
      </mesh>
    </>
  )
}

const GL = { antialias: true, alpha: true }
// PCFSoftShadowMap n'existe plus dans three r18x : on demande PCF directement.
const SHADOWS = { type: THREE.PCFShadowMap }
const CAM = { fov: 32, near: 0.05, far: 60, position: [0, 1, 4] as [number, number, number] }

// ---------------- Accueil ----------------

function HeroContent({ font, reduce }: { font: string; reduce: boolean }) {
  const { gl, camera, size } = useThree()
  const kit = useMemo(() => createKit(font, gl.capabilities.getMaxAnisotropy()), [font, gl])
  useEffect(() => () => kit.dispose(), [kit])
  const line = useMemo(() => {
    const g = new THREE.Group()
    const add = (k: ProductKey, x: number, z: number, ry: number) => {
      const b = kit.build(k, kit.makePaint(), { floor: false })
      b.group.position.set(x, 0, z)
      b.group.rotation.y = ry
      g.add(b.group)
    }
    add("b10", -0.95, 0.12, 0.28)
    add("b21", 0, -0.12, 0)
    add("at", 1.02, 0.1, -0.55)
    return g
  }, [kit])
  const mouse = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const on = (e: PointerEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth) * 2 - 1
      mouse.current.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener("pointermove", on)
    return () => window.removeEventListener("pointermove", on)
  }, [])
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    // Les machines descendent sous le titre (plus bas sur un telephone en hauteur).
    const down = size.width / size.height < 0.8 ? 0.27 : 0.2
    cam.setViewOffset(size.width, size.height, 0, -size.height * down, size.width, size.height)
    return () => cam.clearViewOffset()
  }, [camera, size])
  const st = useRef({ th: 0.1, ph: 1.36 })
  const tgt = useMemo(() => new THREE.Vector3(0.1, 0.85, 0), [])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const cam = camera as THREE.PerspectiveCamera
    const m = reduce ? { x: 0, y: 0 } : mouse.current
    const gth = (reduce ? 0.1 : 0.1 + 0.2 * Math.sin(t * 0.13)) + m.x * 0.12
    const gph = 1.36 + m.y * 0.04
    st.current.th += (gth - st.current.th) * 0.04
    st.current.ph += (gph - st.current.ph) * 0.04
    const tan = Math.tan((cam.fov * PI) / 360)
    const rad = Math.max(1.8 / tan, 1.62 / (tan * cam.aspect))
    const { th, ph } = st.current
    cam.position.set(tgt.x + rad * Math.sin(ph) * Math.sin(th), tgt.y + rad * Math.cos(ph), tgt.z + rad * Math.sin(ph) * Math.cos(th))
    cam.lookAt(tgt)
    kit.pulse(t, !reduce)
  })
  return <primitive object={line} />
}

export function HeroScene({ font }: { font: string }) {
  const box = useRef<HTMLDivElement>(null)
  const inView = useInView(box)
  const ready = useFontsReady(font)
  const reduce = useReducedMotion()
  return (
    <div ref={box} className="absolute inset-0" role="img" aria-label="La Borne MAHU 10 pouces, la Borne MAHU 21,5 pouces et le Robot MAHU Atelier, côte à côte">
      {ready && (
        <Canvas shadows={SHADOWS} dpr={[1, 1.75]} gl={GL} camera={CAM} frameloop={inView ? "always" : "never"}>
          <Studio shadow={2.2} />
          <HeroContent font={font} reduce={reduce} />
        </Canvas>
      )}
    </div>
  )
}

// ---------------- Visionneuse ----------------

export interface ViewerProps {
  font: string
  product: ProductKey
  paints: Record<ProductKey, PaintName>
  view: ViewKey | null
  viewNonce: number
  auto: boolean
  zoom: number
  drive: boolean
  onInteract: () => void
  label: string
  /** Pixels du bas de la vue couverts par les boutons. */
  inset: number
}

function ViewerContent(p: ViewerProps & { reduce: boolean }) {
  const { gl, camera, size } = useThree()
  const kit = useMemo(() => createKit(p.font, gl.capabilities.getMaxAnisotropy()), [p.font, gl])
  useEffect(() => () => kit.dispose(), [kit])
  const paints = useMemo(() => ({ b10: kit.makePaint(), b21: kit.makePaint(), at: kit.makePaint() }), [kit])
  const built = useMemo(() => ({ b10: kit.build("b10", paints.b10), b21: kit.build("b21", paints.b21), at: kit.build("at", paints.at) }), [kit, paints])
  const keys = ["b10", "b21", "at"] as const

  useEffect(() => {
    keys.forEach((k) => paints[k].color.set(PAINTS[p.paints[k]]))
  }, [paints, p.paints]) // eslint-disable-line react-hooks/exhaustive-deps

  const st = useRef({ th: VIEWS_TALL.tq[0], ph: VIEWS_TALL.tq[1], gth: VIEWS_TALL.tq[0], gph: VIEWS_TALL.tq[1], rad: 0, zf: 1, ty: FRAME.b21.ty, snap: true })
  // La machine se cadre dans la partie libre, au-dessus des boutons.
  const inset = Math.min(p.inset, size.height * 0.4)
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.setViewOffset(size.width, size.height, 0, inset / 2, size.width, size.height)
    return () => cam.clearViewOffset()
  }, [camera, size, inset])
  const freeH = useRef(1)
  freeH.current = size.height > 0 ? (size.height - inset) / size.height : 1
  const fitR = () => {
    const cam = camera as THREE.PerspectiveCamera
    const f = FRAME[p.product].fit
    const t = Math.tan((cam.fov * PI) / 360)
    return Math.max(f[0] / 2 / t / freeH.current, f[1] / 2 / (t * cam.aspect))
  }

  // Changement de machine : la page fait un fondu, on recadre d'un coup.
  useEffect(() => {
    keys.forEach((k) => (built[k].group.visible = k === p.product))
    const s = st.current
    s.ty = FRAME[p.product].ty
    const v = views(p.product)[p.view ?? "tq"]
    if (p.view) s.gth = s.th + wrap(v[0] - s.th)
    s.gph = s.ph = v[1]
    s.snap = true
  }, [built, p.product]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!p.view) return
    const s = st.current
    const v = views(p.product)[p.view]
    s.gth = s.th + wrap(v[0] - s.th)
    s.gph = v[1]
  }, [p.view, p.viewNonce]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tourner au doigt ou a la souris ; Ctrl + molette pour zoomer.
  const interact = useRef(p.onInteract)
  interact.current = p.onInteract
  const zoomRef = useRef(p.zoom)
  zoomRef.current = p.zoom
  const extraZoom = useRef(1)
  useEffect(() => {
    extraZoom.current = 1
  }, [p.zoom])
  useEffect(() => {
    const el = gl.domElement
    const pts = new Map<number, [number, number]>()
    let pinch = 0
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, [e.clientX, e.clientY])
      try {
        el.setPointerCapture(e.pointerId)
      } catch {}
      interact.current()
    }
    const move = (e: PointerEvent) => {
      const q = pts.get(e.pointerId)
      if (!q) return
      const dx = e.clientX - q[0]
      const dy = e.clientY - q[1]
      pts.set(e.pointerId, [e.clientX, e.clientY])
      const s = st.current
      if (pts.size === 1) {
        s.gth -= dx * 0.008
        s.gph = Math.min(1.55, Math.max(0.4, s.gph - dy * 0.006))
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a[0] - b[0], a[1] - b[1])
        if (pinch) extraZoom.current = Math.min(2.2, Math.max(0.35, (extraZoom.current * pinch) / d))
        pinch = d
      }
    }
    const lift = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = 0
    }
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      extraZoom.current = Math.min(2.2, Math.max(0.35, extraZoom.current * (1 + e.deltaY * 0.004)))
    }
    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", lift)
    el.addEventListener("pointercancel", lift)
    el.addEventListener("wheel", wheel, { passive: false })
    return () => {
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", lift)
      el.removeEventListener("pointercancel", lift)
      el.removeEventListener("wheel", wheel)
    }
  }, [gl])

  const tgt = useMemo(() => new THREE.Vector3(), [])
  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta)
    const s = st.current
    const live = !p.reduce
    if (p.auto && live) s.gth += 0.21 * dt
    const goalZ = zoomRef.current * extraZoom.current
    if (s.snap) {
      s.th = s.gth
      s.ph = s.gph
      s.zf = goalZ
      s.rad = fitR() * goalZ
      tgt.set(0, s.ty, 0)
      s.snap = false
    }
    s.th += wrap(s.gth - s.th) * 0.08
    s.ph += (s.gph - s.ph) * 0.08
    s.zf += (goalZ - s.zf) * 0.1
    s.rad += (fitR() * s.zf - s.rad) * 0.12
    tgt.y += (s.ty - tgt.y) * 0.1
    camera.position.set(tgt.x + s.rad * Math.sin(s.ph) * Math.sin(s.th), tgt.y + s.rad * Math.cos(s.ph), tgt.z + s.rad * Math.sin(s.ph) * Math.cos(s.th))
    camera.lookAt(tgt)
    kit.pulse(state.clock.elapsedTime, live)
    built.at.tick?.(dt, p.drive && live && p.product === "at")
  })

  return (
    <>
      <primitive object={built.b10.group} />
      <primitive object={built.b21.group} />
      <primitive object={built.at.group} />
    </>
  )
}

export function ViewerScene(props: ViewerProps) {
  const box = useRef<HTMLDivElement>(null)
  const inView = useInView(box)
  const ready = useFontsReady(props.font)
  const reduce = useReducedMotion()
  return (
    <div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" style={{ touchAction: "pan-y" }} role="img" aria-label={props.label}>
      {ready && (
        <Canvas shadows={SHADOWS} dpr={[1, 1.75]} gl={GL} camera={CAM} frameloop={inView ? "always" : "never"}>
          <Studio shadow={1.7} />
          <ViewerContent {...props} reduce={reduce} />
        </Canvas>
      )}
    </div>
  )
}
