"use client"

// Scene 3D de la boutique : le mug, le jeu de cartes et le jeu de dames cote a
// cote, sur un carrousel. On fait tourner l'objet avec le doigt ou la souris.
// Tout est construit en code (aucun modele a telecharger).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import * as THREE from "three"
import type { PrintProduct } from "@/lib/print"
import { BOARD_SIZE, CARD_SIZE, MUG_SIZE, PAWN_SIZE, drawBoard, drawCard, drawCardBack, drawMug, drawPawn, loadArt, type Persos } from "./art"
import type { Photo } from "./photo"
import { CAMPS, CARDS, type Names, type Photos, type SlotId } from "./stages"

const PI = Math.PI
const TAU = PI * 2
const PRODUCTS: PrintProduct[] = ["mug", "cartes", "dames"]
/** Place (largeur, hauteur) que chaque objet occupe, pour remplir tout ecran. */
const NEED: Record<PrintProduct, [number, number]> = { mug: [4.5, 3.9], cartes: [5.2, 4.3], dames: [8.5, 6.9] }

export interface SceneProps {
  product: PrintProduct
  photos: Photos
  names: Names
  phrase: string
  /** Couleur du QR code, ou rien si le mug est simple. */
  qr: string | null
  active: SlotId
  ink: string
  font: string
  still: boolean
  onPick: (id: SlotId) => void
  onReady: () => void
  capture: RefObject<(() => HTMLCanvasElement) | null>
}
interface Ctx extends SceneProps {
  persos: Persos
  spin: RefObject<Spin>
}

/* ------------------------------------------------------------------ outils */

interface Spin { a: number; v: number; down: boolean }
interface Axis { x: number; v: number }
const axis = (x = 0): Axis => ({ x, v: 0 })
/** Ressort : l'objet depasse un peu sa place puis s'y pose. */
function spring(s: Axis, to: number, dt: number, k = 90, c = 13) {
  s.v += ((to - s.x) * k - s.v * c) * dt
  s.x += s.v * dt
  return s.x
}

function useTexture(size: readonly [number, number], draw: (g: CanvasRenderingContext2D) => void, deps: unknown[]) {
  const aniso = useThree((s) => Math.min(8, s.gl.capabilities.getMaxAnisotropy()))
  const tex = useMemo(() => {
    const c = document.createElement("canvas")
    c.width = size[0]
    c.height = size[1]
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    return t
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    draw((tex.image as HTMLCanvasElement).getContext("2d")!)
    tex.needsUpdate = true
  }, [tex, ...deps]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/** Appelle `then` quand une photo change, pas au premier affichage. */
function usePhotoChange(photo: Photo | undefined, then: () => void) {
  const last = useRef(photo?.src)
  useEffect(() => {
    if (last.current === photo?.src) return
    last.current = photo?.src
    then()
  })
}

const isTap = (e: ThreeEvent<MouseEvent>) => e.delta < 8
const hand = { onPointerOver: () => { document.body.style.cursor = "pointer" }, onPointerOut: () => { document.body.style.cursor = "" } }

function Ground({ y }: { y: number }) {
  return (
    <mesh rotation-x={-PI / 2} position-y={y} receiveShadow>
      <planeGeometry args={[30, 30]} />
      <shadowMaterial transparent opacity={0.24} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ cartes */

const CW = 1.25
const CH = 1.842

const CR = 0.084

/**
 * Une face de carte aux coins arrondis, legerement bombee comme une vraie carte
 * tenue en main. Construite en colonnes : la courbure ne depend que de x.
 */
function cardFace(kind: "front" | "back" | "flat") {
  const xs: [number, number][] = []
  const X = CW / 2
  const Y = CH / 2
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (PI / 2)
    xs.push([-X + CR - CR * Math.cos(a), Y - CR + CR * Math.sin(a)])
  }
  for (let i = 1; i < 16; i++) xs.push([-X + CR + ((CW - 2 * CR) * i) / 16, Y])
  for (let i = 8; i >= 0; i--) xs.push([-xs[i][0], xs[i][1]])
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  xs.forEach(([x, top], i) => {
    const z = kind === "flat" ? 0 : -0.055 * (x / X) ** 2 - (kind === "back" ? 0.009 : 0)
    for (const y of [top, -top]) {
      pos.push(x, y, z)
      uv.push(kind === "back" ? 0.5 - x / CW : x / CW + 0.5, y / CH + 0.5)
    }
    if (!i) return
    const [a, b, c, d] = [i * 2 - 2, i * 2 - 1, i * 2, i * 2 + 1]
    index.push(...(kind === "back" ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Plaque aux coins arrondis, posee a plat, dessus a y = 0. */
function slab(w: number, d: number, radius: number, thick: number, bevel = 0) {
  const x = w / 2 - bevel
  const y = d / 2 - bevel
  const sh = new THREE.Shape()
  sh.moveTo(-x + radius, -y).lineTo(x - radius, -y).quadraticCurveTo(x, -y, x, -y + radius).lineTo(x, y - radius).quadraticCurveTo(x, y, x - radius, y)
    .lineTo(-x + radius, y).quadraticCurveTo(-x, y, -x, y - radius).lineTo(-x, -y + radius).quadraticCurveTo(-x, -y, -x + radius, -y)
  return new THREE.ExtrudeGeometry(sh, { depth: thick - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 })
    .rotateX(-PI / 2).translate(0, bevel - thick, 0)
}

const HAND = [
  { x: -1.63, y: -0.14, z: 0, r: 0.25 },
  { x: -0.55, y: 0.1, z: 0.1, r: 0.085 },
  { x: 0.55, y: 0.1, z: 0.2, r: -0.085 },
  { x: 1.63, y: -0.14, z: 0.3, r: -0.25 },
]

function PlayingCard({ i, ctx, back, faces, deal }: { i: number; ctx: Ctx; back: THREE.Texture; faces: [THREE.BufferGeometry, THREE.BufferGeometry]; deal: RefObject<number> }) {
  const { id } = CARDS[i]
  const ref = useRef<THREE.Group>(null)
  const m = useRef({ x: axis(0), y: axis(-1.6), z: axis(-0.4), tilt: axis(-PI / 2), flip: axis(PI), roll: axis(0) })
  const photo = ctx.photos[id]
  const name = ctx.names[id]
  const map = useTexture(CARD_SIZE, (g) => drawCard(g, i, photo, name, ctx.persos, ctx.font), [photo, name, ctx.persos])
  usePhotoChange(photo, () => { if (!ctx.still) m.current.flip.x -= TAU })

  useFrame((st, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const t = st.clock.elapsedTime
    const s = m.current
    const h = HAND[i]
    const on = ctx.active === id
    const waiting = !ctx.still && t - deal.current < 0.35 + i * 0.13
    if (ctx.still) {
      Object.assign(s, { x: axis(h.x), y: axis(h.y + (on ? 0.16 : 0)), z: axis(h.z + (on ? 0.5 : 0)), tilt: axis(0), flip: axis(0), roll: axis(h.r) })
    } else if (waiting) {
      Object.assign(s, { x: axis(0), y: axis(-1.62 + i * 0.012), z: axis(-0.4), tilt: axis(-PI / 2), flip: axis(PI), roll: axis(0) })
    } else {
      spring(s.x, h.x, dt, 70, 12)
      spring(s.y, h.y + (on ? 0.16 : 0) + Math.sin(t * 1.3 + i * 0.9) * 0.035, dt, 80, 11)
      spring(s.z, h.z + (on ? 0.5 : 0), dt, 80, 12)
      spring(s.tilt, Math.sin(t * 0.9 + i) * 0.03, dt, 60, 11)
      spring(s.flip, Math.sin(t * 0.7 + i * 1.4) * 0.05, dt, 34, 8.5)
      spring(s.roll, h.r, dt, 70, 11)
    }
    ref.current?.position.set(s.x.x, s.y.x, s.z.x)
    ref.current?.rotation.set(s.tilt.x, s.flip.x, s.roll.x)
  })

  const paper = { roughness: 0.55, specularIntensity: 0.35, clearcoat: 0.12, clearcoatRoughness: 0.3, shadowSide: THREE.DoubleSide, envMapIntensity: 0.4 }
  return (
    <group ref={ref} onClick={(e) => { if (isTap(e)) { e.stopPropagation(); ctx.onPick(id) } }} {...hand}>
      <mesh geometry={faces[0]} castShadow receiveShadow><meshPhysicalMaterial map={map} {...paper} /></mesh>
      <mesh geometry={faces[1]} castShadow><meshPhysicalMaterial map={back} {...paper} /></mesh>
    </group>
  )
}

function Cartes({ ctx, live }: { ctx: Ctx; live: boolean }) {
  const clock = useThree((s) => s.clock)
  const deal = useRef(0)
  const turn = useRef<THREE.Group>(null)
  const back = useTexture(CARD_SIZE, drawCardBack, [])
  const edge = useTexture([8, 128], (g) => {
    g.fillStyle = "#fff"
    g.fillRect(0, 0, 8, 128)
    g.fillStyle = "#c3cad1"
    for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 8, 1.4)
  }, [])
  edge.wrapS = edge.wrapT = THREE.RepeatWrapping
  edge.repeat.y = 2.6
  const faces = useMemo<[THREE.BufferGeometry, THREE.BufferGeometry]>(() => [cardFace("front"), cardFace("back")], [])
  const [flat, deck] = useMemo(() => [cardFace("flat").rotateX(-PI / 2), slab(CW, CH, CR, 0.3)], [])
  // Les cartes se distribuent a chaque fois qu'on arrive sur le jeu.
  useLayoutEffect(() => { if (live) deal.current = clock.getElapsedTime() }, [live, clock])
  useFrame(() => { if (turn.current) turn.current.rotation.y = ctx.spin.current.a })
  return (
    <group ref={turn} position-y={0.42}>
      <group position={[0, -1.78, -0.4]}>
        <mesh geometry={deck} position-y={0.15} castShadow receiveShadow><meshStandardMaterial map={edge} roughness={0.8} /></mesh>
        <mesh geometry={flat} position-y={0.153} receiveShadow><meshStandardMaterial map={back} roughness={0.5} /></mesh>
      </group>
      {CARDS.map((c, i) => <PlayingCard key={c.id} i={i} ctx={ctx} back={back} faces={faces} deal={deal} />)}
      <Ground y={-1.94} />
    </group>
  )
}

/* ------------------------------------------------------------------- dames */

const CELL = 0.54
const PAWNS = (["camp1", "camp2"] as const).map((camp) => {
  const list: { x: number; z: number }[] = []
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) {
    if ((r + c) % 2 && (camp === "camp2" ? r < 4 : r > 5)) list.push({ x: (c - 4.5) * CELL, z: (r - 4.5) * CELL })
  }
  return { camp, list }
})

/** Corps d'un pion : flancs arrondis et rebord, rayon 1, hauteur `h`. */
function pawnBody(h: number) {
  const pts: [number, number][] = [[0, 0], [0.93, 0], [0.98, 0.02], [1, 0.07], [1, h - 0.08], [0.985, h - 0.025], [0.94, h], [0.88, h], [0.865, h - 0.025], [0, h - 0.025]]
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48)
}

interface Wave { t0: number; x: number; z: number; flip: "camp1" | "camp2" | null }

function Camp({ camp, list, map, body, wave, onTap }: { camp: "camp1" | "camp2"; list: { x: number; z: number }[]; map: THREE.Texture; body: THREE.BufferGeometry; wave: RefObject<Wave>; onTap: (x: number, z: number) => void }) {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const tops = useRef<THREE.InstancedMesh>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  const top = useMemo(() => new THREE.CircleGeometry(0.87, 40).rotateX(-PI / 2).translate(0, 0.546, 0), [])
  const moving = useRef(true)
  useFrame((st) => {
    if (!bodies.current || !tops.current) return
    const w = wave.current
    const age = st.clock.elapsedTime - w.t0
    if (age > 2.6 && !moving.current) return
    moving.current = age <= 2.6
    list.forEach((p, i) => {
      const t = THREE.MathUtils.clamp((age - Math.hypot(p.x - w.x, p.z - w.z) * 0.17) / 0.62, 0, 1)
      const up = Math.sin(t * PI)
      const ease = t * t * (3 - 2 * t)
      o.position.set(p.x, up * (w.flip === camp ? 1 : 0.5), p.z)
      o.rotation.set(w.flip === camp ? ease * TAU : 0, 0, 0)
      o.scale.setScalar(0.232)
      o.updateMatrix()
      bodies.current!.setMatrixAt(i, o.matrix)
      tops.current!.setMatrixAt(i, o.matrix)
    })
    bodies.current.instanceMatrix.needsUpdate = true
    tops.current.instanceMatrix.needsUpdate = true
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (!isTap(e) || e.instanceId === undefined) return
    e.stopPropagation()
    onTap(list[e.instanceId].x, list[e.instanceId].z)
  }
  return (
    <>
      <instancedMesh ref={bodies} args={[body, undefined, list.length]} castShadow receiveShadow frustumCulled={false} onClick={tap} {...hand}>
        <meshPhysicalMaterial color={CAMPS[camp].ring} roughness={0.35} clearcoat={0.6} clearcoatRoughness={0.25} envMapIntensity={0.6} />
      </instancedMesh>
      <instancedMesh ref={tops} args={[top, undefined, list.length]} frustumCulled={false} receiveShadow>
        <meshPhysicalMaterial map={map} roughness={0.6} specularIntensity={0.3} envMapIntensity={0.35} />
      </instancedMesh>
    </>
  )
}

/** Grand pion debout, face a la personne : on reconnait tout de suite le visage. */
function BigPawn({ camp, at, size, map, body, ctx, live, delay }: { camp: "camp1" | "camp2"; at: [number, number, number]; size: number; map: THREE.Texture; body: THREE.BufferGeometry; ctx: Ctx; live: boolean; delay: number }) {
  const ref = useRef<THREE.Group>(null)
  const m = useRef({ s: axis(0), spin: axis(-TAU), z: axis(0) })
  const start = useRef(0)
  const clock = useThree((s) => s.clock)
  useLayoutEffect(() => {
    if (!live) return
    start.current = clock.getElapsedTime()
    if (!ctx.still) m.current = { s: axis(0), spin: axis(-TAU), z: axis(0) }
  }, [live, clock, ctx.still])
  usePhotoChange(ctx.photos[camp], () => { if (!ctx.still) m.current.spin.x -= TAU })
  useFrame((st, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const t = st.clock.elapsedTime
    const s = m.current
    const on = ctx.active === camp
    if (ctx.still) Object.assign(s, { s: axis(1), spin: axis(0), z: axis(0) })
    else if (t - start.current > delay) {
      spring(s.s, on ? 1.06 : 1, dt, 90, 11)
      spring(s.spin, Math.sin(t * 0.8 + delay * 9) * 0.13, dt, 30, 8)
      spring(s.z, on ? 0.3 : 0, dt)
    }
    const g = ref.current
    if (!g) return
    g.position.set(at[0], at[1] + (ctx.still ? 0 : Math.sin(t * 1.15 + delay * 12) * 0.07), at[2] + s.z.x)
    g.scale.setScalar(Math.max(0.001, s.s.x) * size)
    g.rotation.set(-0.05, s.spin.x + 0.16 * (at[0] < 0 ? 1 : -1) + ctx.spin.current.a, 0)
  })
  return (
    <group ref={ref} onClick={(e) => { if (isTap(e)) { e.stopPropagation(); m.current.spin.x -= ctx.still ? 0 : TAU; ctx.onPick(camp) } }} {...hand}>
      <group rotation-x={PI / 2}>
        <mesh geometry={body} castShadow receiveShadow>
          <meshPhysicalMaterial color={CAMPS[camp].ring} roughness={0.32} clearcoat={0.7} clearcoatRoughness={0.2} envMapIntensity={0.7} />
        </mesh>
        <mesh position-y={0.402} rotation-x={-PI / 2}>
          <circleGeometry args={[0.87, 64]} />
          <meshPhysicalMaterial map={map} roughness={0.55} specularIntensity={0.35} clearcoat={0.15} envMapIntensity={0.4} />
        </mesh>
        {/* dos du pion : le meme visage, pour qu'il n'y ait jamais de face vide */}
        <mesh position-y={-0.004} rotation-x={PI / 2}>
          <circleGeometry args={[0.87, 64]} />
          <meshPhysicalMaterial map={map} roughness={0.55} specularIntensity={0.35} clearcoat={0.15} envMapIntensity={0.4} />
        </mesh>
      </group>
    </group>
  )
}

function Dames({ ctx, live }: { ctx: Ctx; live: boolean }) {
  const clock = useThree((s) => s.clock)
  const turn = useRef<THREE.Group>(null)
  const wave = useRef<Wave>({ t0: -10, x: 0, z: 0, flip: null })
  const { photos, names, persos, font } = ctx
  const map1 = useTexture([PAWN_SIZE, PAWN_SIZE], (g) => drawPawn(g, "camp1", photos.camp1, names.camp1, persos, font), [photos.camp1, names.camp1, persos])
  const map2 = useTexture([PAWN_SIZE, PAWN_SIZE], (g) => drawPawn(g, "camp2", photos.camp2, names.camp2, persos, font), [photos.camp2, names.camp2, persos])
  const top = useTexture([BOARD_SIZE, BOARD_SIZE], (g) => drawBoard(g, photos.damier, persos), [photos.damier, persos])
  const small = useMemo(() => pawnBody(0.56), [])
  const big = useMemo(() => pawnBody(0.42), [])
  const board = useMemo(() => slab(6.04, 6.04, 0.16, 0.28, 0.04), [])
  const hop = (x: number, z: number, flip: Wave["flip"] = null) => {
    if (!ctx.still) wave.current = { t0: clock.getElapsedTime(), x, z, flip }
  }
  useEffect(() => { if (live) { const id = setTimeout(() => hop(-2.6, 2.6), 650); return () => clearTimeout(id) } }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  usePhotoChange(photos.camp1, () => hop(0, 2.6, "camp1"))
  usePhotoChange(photos.camp2, () => hop(0, -2.6, "camp2"))
  useFrame(() => { if (turn.current) turn.current.rotation.y = -0.32 + ctx.spin.current.a })
  return (
    <group>
      <group position={[0.78, 0.4, -0.9]} rotation-x={0.78}>
        <group ref={turn}>
          <mesh geometry={board} castShadow receiveShadow>
            <meshPhysicalMaterial color="#0c0e12" roughness={0.6} specularIntensity={0.5} envMapIntensity={0.3} />
          </mesh>
          <mesh rotation-x={-PI / 2} position-y={0.004} receiveShadow onClick={(e) => { if (isTap(e)) { const p = e.eventObject.worldToLocal(e.point.clone()); hop(p.x, -p.y); ctx.onPick("damier") } }}>
            <planeGeometry args={[CELL * 10, CELL * 10]} />
            <meshPhysicalMaterial map={top} roughness={0.7} specularIntensity={0.3} envMapIntensity={0.3} />
          </mesh>
          {PAWNS.map(({ camp, list }) => (
            <Camp key={camp} camp={camp} list={list} map={camp === "camp1" ? map1 : map2} body={small} wave={wave} onTap={(x, z) => { hop(x, z); ctx.onPick(camp) }} />
          ))}
        </group>
      </group>
      <BigPawn camp="camp2" at={[-2.5, 1.0, 1.4]} size={0.9} map={map2} body={big} ctx={ctx} live={live} delay={0.45} />
      <BigPawn camp="camp1" at={[-1.7, -1.3, 2.3]} size={1.1} map={map1} body={big} ctx={ctx} live={live} delay={0.3} />
      <Ground y={-3.05} />
    </group>
  )
}

/* --------------------------------------------------------------------- mug */

const ARC = (MUG_SIZE[0] / MUG_SIZE[1]) * (2.3 / 1.056)

function Mug({ ctx, live }: { ctx: Ctx; live: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const m = useRef({ spin: axis(-TAU), y: axis(0) })
  const map = useTexture(MUG_SIZE, (g) => drawMug(g, ctx.photos.mug, ctx.phrase, ctx.qr, ctx.persos, ctx.font), [ctx.photos.mug, ctx.phrase, ctx.qr, ctx.persos])
  const body = useMemo(() => {
    const pts: [number, number][] = [[0, -1.24], [0.9, -1.24], [0.92, -1.27], [0.98, -1.27], [1.03, -1.22], [1.05, -1.14], [1.05, 1.19], [1.044, 1.23], [1.025, 1.255], [1, 1.264], [0.975, 1.255], [0.957, 1.23], [0.95, 1.19], [0.95, -0.98], [0.9, -1.06], [0, -1.08]]
    return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96)
  }, [])
  const handle = useMemo(() => {
    const path = new THREE.CatmullRomCurve3([[0.985, 0.74], [1.12, 0.75], [1.44, 0.76], [1.76, 0.56], [1.86, 0.1], [1.74, -0.4], [1.42, -0.7], [1.12, -0.74], [0.985, -0.74]].map(([x, y]) => new THREE.Vector3(x, y, 0)))
    return new THREE.TubeGeometry(path, 64, 0.125, 20).scale(1, 1, 1.25)
  }, [])
  useLayoutEffect(() => { if (live && !ctx.still) m.current.spin = axis(-TAU) }, [live, ctx.still])
  const hadQr = useRef(!!ctx.qr)
  useEffect(() => {
    if (hadQr.current === !!ctx.qr) return
    hadQr.current = !!ctx.qr
    if (!ctx.still) m.current.spin.x -= TAU
  }, [ctx.qr, ctx.still])
  usePhotoChange(ctx.photos.mug, () => { if (!ctx.still) { m.current.spin.x -= TAU; m.current.y.v = 3.4 } })
  useFrame((st, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const t = st.clock.elapsedTime
    const s = m.current
    if (ctx.still) s.spin = axis(0)
    else spring(s.spin, Math.sin(t * 0.6) * 0.2, dt, 16, 6.2)
    spring(s.y, ctx.still ? 0 : Math.sin(t * 1.1) * 0.04 + 0.04, dt, 70, 9)
    if (ref.current) {
      ref.current.rotation.y = -0.12 + s.spin.x + ctx.spin.current.a
      ref.current.position.y = s.y.x
    }
  })
  const ceramic = { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.75 }
  return (
    <group position={[-0.36, 0.04, 0]} rotation-x={0.27}>
      <group ref={ref} onClick={(e) => { if (isTap(e) && !ctx.still) { m.current.spin.x -= TAU; m.current.y.v = 3 } }} {...hand}>
        <mesh geometry={body} castShadow receiveShadow><meshPhysicalMaterial color="#fbfcfd" side={THREE.DoubleSide} {...ceramic} /></mesh>
        <mesh geometry={handle} castShadow receiveShadow><meshPhysicalMaterial color="#fbfcfd" {...ceramic} /></mesh>
        <mesh>
          <cylinderGeometry args={[1.056, 1.056, 2.3, 96, 1, true, -ARC / 2, ARC]} />
          <meshPhysicalMaterial map={map} transparent polygonOffset polygonOffsetFactor={-2} {...ceramic} roughness={0.5} specularIntensity={0.4} clearcoat={0.35} envMapIntensity={0.4} />
        </mesh>
        <mesh rotation-x={-PI / 2} position-y={1.06}>
          <circleGeometry args={[0.952, 64]} />
          <meshPhysicalMaterial color="#2c1308" roughness={0.3} specularIntensity={0.25} envMapIntensity={0.3} />
        </mesh>
      </group>
      <Ground y={-1.36} />
    </group>
  )
}

/* ------------------------------------------------------------------- scene */

/** Studio photo pour les reflets : piece claire et neutre, panneaux lumineux. */
function studio() {
  const s = new THREE.Scene()
  const add = (geo: THREE.BufferGeometry, v: number, side: THREE.Side) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side }))
    s.add(m)
    return m
  }
  add(new THREE.BoxGeometry(12, 8, 12), 0.2, THREE.BackSide)
  for (const [w, h, x, y, z, v] of [[6, 4, 0, 3.9, 0, 4], [1.3, 5, -5.8, 0.5, 2, 7], [1, 4, 5.8, 0, -1, 5], [5, 2.4, 1, 2, 5.8, 2.6]]) {
    const m = add(new THREE.PlaneGeometry(w, h), v, THREE.DoubleSide)
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
  }
  return s
}

function Lights({ ink }: { ink: string }) {
  const bounce = useMemo(() => new THREE.Color(ink).lerp(new THREE.Color("#fff"), 0.5), [ink])
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const room = studio()
    const env = pm.fromScene(room, 0.035).texture
    scene.environment = env
    pm.dispose()
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    return () => {
      scene.environment = null
      env.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={["#ffffff", bounce, 1.35]} />
      <directionalLight position={[-3.4, 6.5, 6]} intensity={2.15} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-normalBias={0.025} shadow-radius={5}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 0.5, 22]} />
      </directionalLight>
    </>
  )
}

/** Rotation au doigt : elan, puis retour doux de face. Le defilement de la page reste libre. */
function useDrag(spin: RefObject<Spin>) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    let last = 0
    let at = 0
    const down = (e: PointerEvent) => {
      spin.current.down = true
      spin.current.v = 0
      last = e.clientX
      at = e.timeStamp
    }
    const move = (e: PointerEvent) => {
      const s = spin.current
      if (!s.down) return
      const d = ((e.clientX - last) / el.clientWidth) * 5.5
      const dt = Math.max(0.008, (e.timeStamp - at) / 1000)
      s.a += d
      s.v = THREE.MathUtils.clamp(d / dt, -9, 9)
      last = e.clientX
      at = e.timeStamp
    }
    const up = () => { spin.current.down = false }
    el.addEventListener("pointerdown", down)
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
    return () => {
      el.removeEventListener("pointerdown", down)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
    }
  }, [gl, spin])
  useFrame((_, raw) => {
    const s = spin.current
    if (s.down) return
    const dt = Math.min(raw, 1 / 30)
    s.a += s.v * dt
    s.v = THREE.MathUtils.damp(s.v, 0, 2.6, dt)
    if (Math.abs(s.v) < 1.2) s.a = THREE.MathUtils.damp(s.a, Math.round(s.a / TAU) * TAU, 2.4, dt)
  })
}

function World(props: SceneProps & { persos: Persos }) {
  const { product, still, capture, onReady } = props
  const spin = useRef<Spin>({ a: 0, v: 0, down: false })
  const index = PRODUCTS.indexOf(product)
  const at = useRef(index)
  const rail = useRef<THREE.Group>(null)
  const { gl, scene, camera, size } = useThree()
  const ctx: Ctx = { ...props, spin }
  useDrag(spin)

  useEffect(() => { spin.current.v = 0; spin.current.a = 0 }, [product])
  useEffect(() => {
    camera.lookAt(0, 0, 0)
    // Laisse partir deux images (compilation des materiaux) avant de montrer la 3D.
    let n = requestAnimationFrame(() => { n = requestAnimationFrame(onReady) })
    return () => cancelAnimationFrame(n)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    capture.current = () => {
      const before = gl.getPixelRatio()
      gl.setPixelRatio(Math.max(before, 1440 / size.width))
      gl.render(scene, camera)
      const copy = document.createElement("canvas")
      copy.width = gl.domElement.width
      copy.height = gl.domElement.height
      copy.getContext("2d")!.drawImage(gl.domElement, 0, 0)
      gl.setPixelRatio(before)
      gl.render(scene, camera)
      return copy
    }
    return () => { capture.current = null }
  }, [gl, scene, camera, size, capture])

  // Telephone lent : on baisse la finesse, puis on coupe les ombres.
  const pace = useRef({ n: 0, t: 0, level: 0 })
  useFrame((st, raw) => {
    const p = pace.current
    if (raw < 0.3 && p.level < 2) {
      p.n++
      p.t += raw
      if (p.n === 50) {
        if (p.t / p.n > 1 / 32) {
          p.level++
          if (p.level === 1) st.setDpr(1)
          else {
            gl.shadowMap.autoUpdate = false
            scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight) o.castShadow = false })
          }
        }
        p.n = p.t = 0
      }
    }
    const dt = Math.min(raw, 1 / 30)
    at.current = still ? index : THREE.MathUtils.damp(at.current, index, 5.2, dt)
    const { width, height } = st.viewport
    rail.current?.children.forEach((g, i) => {
      const off = i - at.current
      const [w, h] = NEED[PRODUCTS[i]]
      const k = Math.min(width / w, height / h)
      g.visible = Math.abs(off) < 0.97
      g.position.x = off * (width * 0.6 + w * k * 0.6)
      g.position.y = -Math.abs(off) * 0.6
      g.rotation.y = off * 1.3 + (still ? 0 : st.pointer.x * 0.1)
      g.rotation.x = still ? 0 : -st.pointer.y * 0.06
      g.scale.setScalar(k)
    })
  })

  return (
    <>
      <Lights ink={props.ink} />
      <group ref={rail}>
        <group><Mug ctx={ctx} live={product === "mug"} /></group>
        <group><Cartes ctx={ctx} live={product === "cartes"} /></group>
        <group><Dames ctx={ctx} live={product === "dames"} /></group>
      </group>
    </>
  )
}

export default function PrintScene(props: SceneProps) {
  const box = useRef<HTMLDivElement>(null)
  const [persos, setPersos] = useState<Persos | null>(null)
  const [seen, setSeen] = useState(true)
  useEffect(() => {
    let live = true
    loadArt(props.font).then((p) => { if (live) setPersos(p) }, () => undefined)
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "80px" })
    if (box.current) io.observe(box.current)
    return () => {
      live = false
      io.disconnect()
    }
  }, [props.font])
  return (
    <div ref={box} style={{ position: "absolute", inset: 0 }}>
      {persos && (
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          frameloop={seen ? "always" : "never"}
          camera={{ fov: 28, position: [0, 1.15, 11], near: 1, far: 40 }}
          gl={{ alpha: true, antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
          style={{ touchAction: "pan-y", cursor: "grab" }}
        >
          <World {...props} persos={persos} />
        </Canvas>
      )}
    </div>
  )
}
