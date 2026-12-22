// Les produits dessines : tableau, mug, jeu de cartes, jeu de dames, ludo. Tout
// est en SVG avec des attributs fixes, pour que l'apercu s'enregistre en image.
import { useMemo, type ReactNode, type Ref } from "react"
import QRCode from "qrcode"
import { PRINT_DEMO, printUrl } from "@/lib/print"
import { PersoArt, type Perso } from "./perso"
import { placePhoto, type Photo } from "./photo"
import styles from "./shop.module.css"

/** Un camp de pions : les deux du jeu de dames, les quatre du ludo. */
export type CampId = "camp1" | "camp2" | "rouge" | "vert" | "jaune" | "bleu"
export type BaseSlot = "tableau" | "tableau2" | "mug" | "roi" | "dame" | "valet" | "joker" | CampId | "damier"
/** Photo d'un pion en plus de celle du camp (pion 2, 3 ou 4). */
export type PionSlot = `${CampId}:${2 | 3 | 4}`
export type SlotId = BaseSlot | PionSlot
export type Photos = Partial<Record<SlotId, Photo>>
export type Names = Record<BaseSlot, string>
/** Les variantes du tableau : d'amour (un couple), un pour chacun (deux tableaux), d'union (famille). */
export type TableauKind = "amour" | "duo" | "union"

export const PIONS = 4
export const pionSlots = (camp: CampId): SlotId[] => [camp, `${camp}:2`, `${camp}:3`, `${camp}:4`]
/**
 * La photo du pion n d'un camp : la sienne, sinon celle du camp, sinon la
 * premiere photo mise dans le camp. Les pions se partagent ainsi 1 a 4 photos.
 */
export function pionPhoto(photos: Photos, camp: CampId, n: number): Photo | undefined {
  const ids = pionSlots(camp)
  return photos[ids[n % PIONS]] ?? ids.map((id) => photos[id]).find(Boolean)
}

const K = "#14161a"
const FONT = "Gabarito, 'Arial Rounded MT Bold', Arial, sans-serif"

export const PERSO: Partial<Record<SlotId, { who: Perso; bg: string }>> = {
  roi: { who: "papa", bg: "#ffdd00" },
  dame: { who: "maman", bg: "#00a3e4" },
  valet: { who: "fils", bg: "#ff9bcb" },
  joker: { who: "fille", bg: "#ffdd00" },
  camp1: { who: "papa", bg: "#ffdd00" },
  camp2: { who: "fille", bg: "#bfe9fb" },
  rouge: { who: "papa", bg: "#ffdd00" },
  vert: { who: "maman", bg: "#bfe9fb" },
  jaune: { who: "fils", bg: "#ff9bcb" },
  bleu: { who: "fille", bg: "#ffdd00" },
  tableau: { who: "maman", bg: "#ffd3e0" },
  tableau2: { who: "papa", bg: "#bfe9fb" },
}
/** Texte du tableau quand le visiteur n'a rien ecrit. */
export const TABLEAU_TITLE: Record<TableauKind, [string, string]> = {
  amour: ["Fatou & Moussa", ""],
  duo: ["Fatou", "Moussa"],
  union: ["Notre famille", ""],
}

/** Fenetre de w x h : la photo du visiteur, ou le portrait dessine. */
export function Portrait({ id, photo, x = 0, y = 0, w, h }: { id: SlotId; photo?: Photo; x?: number; y?: number; w: number; h: number }) {
  const art = PERSO[id]
  return (
    <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="hidden">
      <rect width={w} height={h} fill={photo ? "#fff" : art?.bg ?? "#fff"} />
      {photo ? (
        <image href={photo.src} preserveAspectRatio="none" {...placePhoto(photo, w, h)} />
      ) : id === "mug" ? (
        <Family w={w} h={h} />
      ) : art ? (
        <svg width={w} height={h} viewBox="2 8 196 140" preserveAspectRatio="xMidYMin slice"><PersoArt who={art.who} /></svg>
      ) : (
        <Checks w={w} h={h} />
      )}
    </svg>
  )
}

const Checks = ({ w, h }: { w: number; h: number }) => (
  <svg width={w} height={h} viewBox="0 0 4 4" preserveAspectRatio="xMidYMid slice">
    <path d="M0 0h1v1H0zM2 0h1v1H2zM1 1h1v1H1zM3 1h1v1H3zM0 2h1v1H0zM2 2h1v1H2zM1 3h1v1H1zM3 3h1v1H3z" fill={K} />
  </svg>
)

function Family({ w, h }: { w: number; h: number }) {
  return (
    <svg width={w} height={h} viewBox="0 0 300 200" preserveAspectRatio="xMidYMax slice">
      <rect width="300" height="200" fill="#ffdd00" />
      <circle cx="150" cy="110" r="104" fill="#fff" opacity=".55" />
      <svg x="-8" y="6" width="190" height="190" viewBox="0 0 200 200" overflow="visible"><PersoArt who="papa" /></svg>
      <svg x="118" y="10" width="190" height="190" viewBox="0 0 200 200" overflow="visible"><PersoArt who="maman" /></svg>
      <svg x="97" y="106" width="106" height="106" viewBox="0 0 200 200" overflow="visible"><PersoArt who="fille" /></svg>
    </svg>
  )
}

/** Points de trame d'imprimerie, qui diminuent vers le haut. */
function Halftone() {
  const dots = useMemo(() => {
    const out: ReactNode[] = []
    for (let r = 0; r < 11; r++) for (let c = 0; c < 21; c++) {
      const rad = 13 - r * 1.15 - Math.abs(c - 4) * 0.22
      if (rad > 0.8) out.push(<circle key={`${r}-${c}`} cx={c * 36 + (r % 2) * 18} cy={630 - r * 31} r={rad.toFixed(1)} />)
    }
    return out
  }, [])
  return <g fill={K} opacity=".1">{dots}</g>
}

export function Stage({ label, children, svgRef }: { label: string; children: ReactNode; svgRef: Ref<SVGSVGElement> }) {
  return (
    <svg ref={svgRef} className={styles.art} viewBox="0 0 720 620" role="img" aria-label={label} xmlns="http://www.w3.org/2000/svg">
      <Halftone />
      {children}
    </svg>
  )
}

/* ------------------------------------------------------------------ cartes */

export const SUITS = {
  pique: "M12 1.5C5 7.5 2 10.8 2 14.4 2 17.4 4.2 19 6.6 19c2 0 3.6-1 4.4-2.4 0 2.6-.8 4.4-2.6 5.8h7.2c-1.8-1.4-2.6-3.2-2.6-5.8.8 1.4 2.4 2.4 4.4 2.4 2.4 0 4.6-1.6 4.6-4.6 0-3.6-3-6.9-10-12.9z",
  coeur: "M12 21.5C4 15.5 1.5 11 1.5 7.4 1.5 4.2 4 2 6.8 2 9 2 11 3.2 12 5.2 13 3.2 15 2 17.2 2 20 2 22.5 4.2 22.5 7.4c0 3.6-2.5 8.1-10.5 14.1z",
  trefle: "M12 1.6a4.9 4.9 0 0 1 4 7.8 4.9 4.9 0 1 1-2.9 8.6c.1 2 .9 3.3 2.5 4.4H8.4c1.6-1.1 2.4-2.4 2.5-4.4A4.9 4.9 0 1 1 8 9.4a4.9 4.9 0 0 1 4-7.8z",
  etoile: "m12 1.6 3.1 6.9 7.4.8-5.5 5 1.5 7.4L12 18l-6.5 3.7L7 14.3l-5.5-5 7.4-.8z",
}
export type Suit = keyof typeof SUITS

export const CARDS: { id: BaseSlot; label: string; letter: string; suit: Suit; color: string; x: number; y: number; a: number }[] = [
  { id: "roi", label: "Roi", letter: "R", suit: "pique", color: K, x: 130, y: 352, a: -15 },
  { id: "dame", label: "Dame", letter: "D", suit: "coeur", color: "#d3062f", x: 281, y: 306, a: -5 },
  { id: "valet", label: "Valet", letter: "V", suit: "trefle", color: K, x: 437, y: 306, a: 5 },
  { id: "joker", label: "Joker", letter: "J", suit: "etoile", color: "#d3062f", x: 590, y: 352, a: 15 },
]
const CW = 224
const CH = 330

function Index({ letter, suit, color }: { letter: string; suit: Suit; color: string }) {
  return (
    <g fill={color}>
      <text x="18" y="36" textAnchor="middle" fontFamily={FONT} fontWeight="800" fontSize="27">{letter}</text>
      <svg x="8.5" y="42" width="19" height="19" viewBox="0 0 24 24"><path d={SUITS[suit]} /></svg>
    </g>
  )
}

function Card({ card, photo, name }: { card: (typeof CARDS)[number]; photo?: Photo; name: string }) {
  const { id, label, letter, suit, color } = card
  const joker = id === "joker"
  const half = 124
  const text = name.trim() || label
  return (
    <>
      <rect x="5" y="9" width={CW} height={CH} rx="15" fill="#000" opacity=".2" />
      <rect width={CW} height={CH} rx="15" fill="#fff" />
      <Index letter={letter} suit={suit} color={color} />
      <g transform={`rotate(180 ${CW / 2} ${CH / 2})`}><Index letter={letter} suit={suit} color={color} /></g>
      {joker ? (
        <Portrait id={id} photo={photo} x={35} y={25} w={CW - 70} h={CH - 50} />
      ) : (
        <>
          <Portrait id={id} photo={photo} x={35} y={25} w={CW - 70} h={half} />
          <g transform={`rotate(180 ${CW / 2} ${CH / 2})`}><Portrait id={id} photo={photo} x={35} y={25} w={CW - 70} h={half} /></g>
        </>
      )}
      <rect x="35" y="25" width={CW - 70} height={CH - 50} fill="none" stroke={color} strokeWidth="2.5" />
      <rect x="35" y={joker ? CH - 57 : 25 + half} width={CW - 70} height="32" fill={color} />
      <text x={CW / 2} y={(joker ? CH - 57 : 25 + half) + 22.5} textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize={text.length > 11 ? 15 : 19} fill="#fff">{text}</text>
    </>
  )
}

export function CartesStage({ photos, names, active, onPick, qr }: { photos: Photos; names: Names; active: SlotId; onPick: (id: SlotId) => void; qr: string | null }) {
  return (
    <>
      {qr && (
        <g transform="translate(560 26) rotate(6)">
          <rect x="4" y="7" width="132" height="152" rx="14" fill="#000" opacity=".18" />
          <rect width="132" height="152" rx="14" fill="#fff" />
          <Qr x={14} y={12} s={104} color={qr} />
          <text x="66" y="138" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="15" fill={K}>Au dos des cartes</text>
        </g>
      )}
      {CARDS.map((card) => (
        <g key={card.id}>
          <g transform={`translate(${card.x} ${card.y - (active === card.id ? 26 : 0)}) rotate(${card.a}) scale(1.1)`} className={styles.card} onClick={() => onPick(card.id)}>
            <g transform={`translate(${-CW / 2} ${-CH / 2})`}><Card card={card} photo={photos[card.id]} name={names[card.id]} /></g>
          </g>
        </g>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------- dames */

const CELL = 54
const BOARD = CELL * 10
export const CAMPS: Record<CampId, { ring: string; side: string; label: string }> = {
  camp1: { ring: "#00a3e4", side: "#00719e", label: "Bleus" },
  camp2: { ring: "#e5007d", side: "#9c0055", label: "Roses" },
  rouge: { ring: "#e3262f", side: "#9e1219", label: "Rouges" },
  vert: { ring: "#11a157", side: "#05602f", label: "Verts" },
  jaune: { ring: "#ffcc00", side: "#b38f00", label: "Jaunes" },
  bleu: { ring: "#1f6fe0", side: "#123f91", label: "Bleus" },
}

/** Les quatre dessins de pions d'un camp (un par photo possible). */
function PawnDefs({ camp, photos, uid }: { camp: CampId; photos: Photos; uid: string }) {
  return (
    <>
      {pionSlots(camp).map((_, k) => (
        <g key={k} id={`${uid}-${camp}-${k}`}><Pawn id={camp} photo={pionPhoto(photos, camp, k)} uid={uid} /></g>
      ))}
    </>
  )
}

function Pawn({ id, photo, uid }: { id: CampId; photo?: Photo; uid: string }) {
  const { ring, side } = CAMPS[id]
  return (
    <>
      <path d="M-100 0v26a100 100 0 0 0 200 0V0z" fill={side} />
      <path d="M0 126A100 100 0 0 0 100 26V0H60c0 60-20 110-60 126z" fill="#000" opacity=".2" />
      <circle r="100" fill={ring} />
      <circle r="88" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="3" />
      <g clipPath={`url(#${uid}-rond)`}><Portrait id={id} photo={photo} x={-80} y={-80} w={160} h={160} /></g>
    </>
  )
}

export function DamesStage({ photos, names, onPick, uid }: { photos: Photos; names: Names; onPick: (id: SlotId) => void; uid: string }) {
  const dark: [number, number][] = []
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if ((r + c) % 2) dark.push([c, r])
  return (
    <>
      <defs>
        <clipPath id={`${uid}-rond`}><circle r="80" /></clipPath>
        <PawnDefs camp="camp1" photos={photos} uid={uid} />
        <PawnDefs camp="camp2" photos={photos} uid={uid} />
      </defs>
      <g>
        <g transform="translate(150 6) rotate(7)" className={styles.card} onClick={() => onPick("damier")}>
          <rect x="-12" y="-8" width={BOARD + 44} height={BOARD + 44} rx="10" fill="#000" opacity=".18" />
          <rect x="-22" y="-22" width={BOARD + 44} height={BOARD + 44} rx="10" fill={K} />
          <rect width={BOARD} height={BOARD} fill="#fff" />
          {photos.damier && <Portrait id="damier" photo={photos.damier} w={BOARD} h={BOARD} />}
          <path d={dark.map(([c, r]) => `M${c * CELL} ${r * CELL}h${CELL}v${CELL}h${-CELL}z`).join("")} fill={K} opacity={photos.damier ? 0.78 : 1} />
          {dark.filter(([, r]) => r < 4 || r > 5).map(([c, r], i) => (
            <use key={`${c}-${r}`} href={`#${uid}-${r < 4 ? "camp2" : "camp1"}-${i % PIONS}`} transform={`translate(${(c + 0.5) * CELL} ${(r + 0.5) * CELL - 2}) scale(.228)`} />
          ))}
        </g>
      </g>
      {([["camp2", 118, 258, 0.98], ["camp1", 236, 438, 1.22]] as const).map(([id, x, y, s]) => (
        <g key={id}>
          <g className={styles.card} onClick={() => onPick(id)}>
            <ellipse cx={x + 16} cy={y + 40 * s} rx={106 * s} ry={98 * s} fill="#000" opacity=".2" />
            <use href={`#${uid}-${id}-0`} transform={`translate(${x} ${y}) scale(${s})`} />
            {names[id].trim() && (
              <g transform={`translate(${x} ${y + 84 * s})`}>
                <rect x={-(names[id].trim().length * 6.6 + 20)} y="-19" width={names[id].trim().length * 13.2 + 40} height="38" rx="19" fill={K} />
                <text y="8" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="23" fill="#fff">{names[id].trim()}</text>
              </g>
            )}
          </g>
        </g>
      ))}
    </>
  )
}

/* --------------------------------------------------------------------- mug */

function wrap(words: string[], perLine: number) {
  const lines: string[] = []
  for (const word of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && `${last} ${word}`.length <= perLine) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** Coupe la phrase en lignes equilibrees ; la taille baisse jusqu'a ce que tout tienne. */
function fit(text: string, width: number, height: number, max: number) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const longest = Math.max(0, ...words.map((w) => w.length))
  for (let size = max; size >= 13; size -= 1) {
    let perLine = Math.floor(width / (size * 0.52))
    const { length } = wrap(words, perLine)
    if (longest > perLine || length * size * 1.14 > height) continue
    while (perLine > longest && wrap(words, perLine - 1).length === length) perLine--
    return { size, lines: wrap(words, perLine) }
  }
  return { size: 13, lines: [text.trim().slice(0, 36)] }
}

function Qr({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  const { d, n } = useMemo(() => {
    const { size, data } = QRCode.create(printUrl(PRINT_DEMO.code), { errorCorrectionLevel: "M" }).modules
    let path = ""
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (data[r * size + c]) path += `M${c + 3} ${r + 3}h1v1h-1z`
    return { d: path, n: size + 6 }
  }, [])
  return (
    <svg x={x} y={y} width={s} height={s} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill={color} />
    </svg>
  )
}

export function MugStage({ photo, phrase, qr, uid }: { photo?: Photo; phrase: string; qr: string | null; uid: string }) {
  const { size, lines } = fit(phrase, qr ? 206 : 306, 82, 46)
  const cx = qr ? 248 : 303
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-corps`} x1="0" x2="1">
          <stop offset="0" stopColor="#b7c3cc" /><stop offset=".13" stopColor="#f1f4f6" /><stop offset=".45" stopColor="#fff" />
          <stop offset=".82" stopColor="#e6ebee" /><stop offset="1" stopColor="#9fb0bb" />
        </linearGradient>
        <linearGradient id={`${uid}-ombre`} x1="0" x2="1">
          <stop offset="0" stopColor="#0c2a3a" stopOpacity=".42" /><stop offset=".14" stopColor="#0c2a3a" stopOpacity=".04" /><stop offset=".3" stopColor="#fff" stopOpacity=".2" />
          <stop offset=".42" stopColor="#fff" stopOpacity="0" /><stop offset=".8" stopColor="#0c2a3a" stopOpacity=".07" /><stop offset="1" stopColor="#0c2a3a" stopOpacity=".46" />
        </linearGradient>
        <linearGradient id={`${uid}-creux`} x1="0" x2="1"><stop offset="0" stopColor="#71828e" /><stop offset="1" stopColor="#d6dee4" /></linearGradient>
        <clipPath id={`${uid}-photo`}><path d="M103 134c34 26 112 38 200 38s166-12 200-38v226c-34 26-112 38-200 38s-166-12-200-38z" /></clipPath>
      </defs>
      <ellipse cx="350" cy="566" rx="290" ry="26" fill="#000" opacity=".2" />
      <path d="M496 208c96-22 152 30 142 122-8 86-66 130-148 124" fill="none" stroke="#a9b9c4" strokeWidth="50" strokeLinecap="round" />
      <path d="M494 200c98-22 150 34 140 124-8 82-62 124-144 120" fill="none" stroke="#f3f6f8" strokeWidth="32" strokeLinecap="round" />
      <path d="M103 84v436c0 34 92 56 200 56s200-22 200-56V84z" fill={`url(#${uid}-corps)`} />
      <g clipPath={`url(#${uid}-photo)`}><Portrait id="mug" photo={photo} x={103} y={128} w={400} h={272} /></g>
      <text textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight="800" fill={K}>
        {lines.map((line, i) => <tspan key={i} x={cx} y={470 - ((lines.length - 1) * size * 1.14) / 2 + size * 0.34 + i * size * 1.14}>{line}</tspan>)}
      </text>
      {qr && <Qr x={368} y={418} s={100} color={qr} />}
      <path d="M103 84v436c0 34 92 56 200 56s200-22 200-56V84z" fill={`url(#${uid}-ombre)`} />
      <ellipse cx="303" cy="84" rx="200" ry="36" fill="#fff" />
      <ellipse cx="303" cy="86" rx="185" ry="28" fill={`url(#${uid}-creux)`} />
      <ellipse cx="303" cy="97" rx="162" ry="17" fill="#4a2413" />
      <path d="M145 93c40-12 100-14 158-13-40 6-60 18-120 25-20-3-32-7-38-12z" fill="#6d3a20" />
    </g>
  )
}

/* ----------------------------------------------------------------- tableau */

const TW = 576
const TH = 384

/** Le dessin du tableau sans photo : le couple, la famille, ou une personne. */
function TableauArt({ id, kind, w, h }: { id: "tableau" | "tableau2"; kind: TableauKind; w: number; h: number }) {
  if (kind === "union") return <Family w={w} h={h} />
  if (kind === "duo") {
    const art = PERSO[id]!
    return (
      <svg width={w} height={h} viewBox="0 0 300 200" preserveAspectRatio="xMidYMax slice">
        <rect width="300" height="200" fill={art.bg} />
        <circle cx="150" cy="112" r="96" fill="#fff" opacity=".5" />
        <svg x="55" y="4" width="196" height="196" viewBox="0 0 200 200" overflow="visible"><PersoArt who={art.who} /></svg>
      </svg>
    )
  }
  return (
    <svg width={w} height={h} viewBox="0 0 300 200" preserveAspectRatio="xMidYMax slice">
      <rect width="300" height="200" fill="#ffd3e0" />
      <path d="M150 182C64 124 40 88 40 58c0-26 20-44 44-44 26 0 42 16 66 40 24-24 40-40 66-40 24 0 44 18 44 44 0 30-24 66-110 124z" fill="#fff" opacity=".6" />
      <svg x="-2" y="8" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="papa" /></svg>
      <svg x="116" y="12" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="maman" /></svg>
    </svg>
  )
}

/** Un tableau encadre : la photo, le texte, et le QR code qui ouvre la conversation. */
function Tableau({ id, kind, photo, title, qr, uid }: { id: "tableau" | "tableau2"; kind: TableauKind; photo?: Photo; title: string; qr: string; uid: string }) {
  const { size, lines } = fit(title, 360, 96, 50)
  const shade = `${uid}-${id}-ombre`
  return (
    <>
      <defs>
        <linearGradient id={shade} x1="0" x2="0" y1="0" y2="1">
          <stop offset=".45" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".62" />
        </linearGradient>
      </defs>
      <rect x="-12" y="-4" width={TW + 48} height={TH + 48} rx="6" fill="#000" opacity=".2" />
      <rect x="-22" y="-22" width={TW + 44} height={TH + 44} rx="5" fill="#241812" />
      <rect x="-10" y="-10" width={TW + 20} height={TH + 20} fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="3" />
      <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} overflow="hidden">
        {photo ? (
          <>
            <rect width={TW} height={TH} fill="#fff" />
            <image href={photo.src} preserveAspectRatio="none" {...placePhoto(photo, TW, TH)} />
          </>
        ) : (
          <TableauArt id={id} kind={kind} w={TW} h={TH} />
        )}
      </svg>
      <rect width={TW} height={TH} fill={`url(#${shade})`} />
      <text fontFamily={FONT} fontWeight="800" fontSize={size} fill="#fff">
        {lines.map((line, i) => <tspan key={i} x="28" y={TH - 30 - (lines.length - 1 - i) * size * 1.1}>{line}</tspan>)}
      </text>
      <rect x={TW - 134} y={TH - 150} width="114" height="132" rx="12" fill="#fff" />
      <Qr x={TW - 128} y={TH - 146} s={102} color={qr} />
      <text x={TW - 77} y={TH - 28} textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="13" fill={K}>Écrivez-vous</text>
    </>
  )
}

const HEART = "M0 30C-26 12-34 0-34-12c0-10 8-18 18-18 8 0 12 5 16 10 4-5 8-10 16-10 10 0 18 8 18 18 0 12-8 24-34 42z"

export function TableauStage({ kind, photos, names, active, onPick, qr, uid }: { kind: TableauKind; photos: Photos; names: Names; active: SlotId; onPick: (id: SlotId) => void; qr: string; uid: string }) {
  const titles = TABLEAU_TITLE[kind]
  const title = (id: "tableau" | "tableau2", i: number) => names[id].trim() || titles[i]
  if (kind !== "duo") {
    return (
      <g transform="translate(360 300) rotate(-2) translate(-288 -192) scale(1)" className={styles.card} onClick={() => onPick("tableau")}>
        <Tableau id="tableau" kind={kind} photo={photos.tableau} title={title("tableau", 0)} qr={qr} uid={uid} />
      </g>
    )
  }
  return (
    <>
      {(["tableau", "tableau2"] as const).map((id, i) => (
        <g key={id} transform={`translate(${i ? 524 : 196} ${i ? 340 : 300}) rotate(${i ? 5 : -5}) scale(${active === id ? 0.6 : 0.56}) translate(-288 -192)`} className={styles.card} onClick={() => onPick(id)}>
          <Tableau id={id} kind={kind} photo={photos[id]} title={title(id, i)} qr={qr} uid={uid} />
        </g>
      ))}
      <path d={HEART} transform="translate(360 150) scale(1.3)" fill="#fff" />
      <path d={HEART} transform="translate(360 152) scale(1)" fill="#d3062f" />
    </>
  )
}

/* -------------------------------------------------------------------- ludo */

const LC = 36
const LUDO = LC * 15
/** Les quatre camps du ludo et le coin (colonne, rangee) de leur maison. */
export const LUDO_CAMPS: { id: CampId; col: number; row: number; ask: string }[] = [
  { id: "rouge", col: 0, row: 0, ask: "Qui joue avec les rouges ?" },
  { id: "vert", col: 9, row: 0, ask: "Qui joue avec les verts ?" },
  { id: "jaune", col: 9, row: 9, ask: "Qui joue avec les jaunes ?" },
  { id: "bleu", col: 0, row: 9, ask: "Qui joue avec les bleus ?" },
]
/** Places des quatre pions dans la maison, en cases depuis son coin. */
export const LUDO_HOME: [number, number][] = [[2, 2], [4, 2], [2, 4], [4, 4]]
/** Case de depart et couloir d'arrivee de chaque camp (colonne, rangee). */
export const LUDO_PATHS: Record<string, { start: [number, number]; home: [number, number][] }> = {
  rouge: { start: [1, 6], home: [1, 2, 3, 4, 5].map((c) => [c, 7]) },
  vert: { start: [8, 1], home: [1, 2, 3, 4, 5].map((r) => [7, r]) },
  jaune: { start: [13, 8], home: [9, 10, 11, 12, 13].map((c) => [c, 7]) },
  bleu: { start: [6, 13], home: [9, 10, 11, 12, 13].map((r) => [7, r]) },
}
/** Les cases blanches du parcours. */
export const LUDO_TRACK: [number, number][] = (() => {
  const out: [number, number][] = []
  for (let r = 0; r < 15; r++) for (let c = 0; c < 15; c++) {
    const midC = c >= 6 && c <= 8
    const midR = r >= 6 && r <= 8
    if (midC !== midR) out.push([c, r])
  }
  return out
})()

export function LudoStage({ photos, names, active, onPick, uid }: { photos: Photos; names: Names; active: SlotId; onPick: (id: SlotId) => void; uid: string }) {
  const on = active.split(":")[0]
  return (
    <>
      <defs>
        <clipPath id={`${uid}-rond`}><circle r="80" /></clipPath>
        {LUDO_CAMPS.map(({ id }) => <PawnDefs key={id} camp={id} photos={photos} uid={uid} />)}
      </defs>
      <g transform="translate(118 30) rotate(5)">
        <rect x="-12" y="-8" width={LUDO + 44} height={LUDO + 44} rx="12" fill="#000" opacity=".18" />
        <rect x="-22" y="-22" width={LUDO + 44} height={LUDO + 44} rx="12" fill={K} />
        <rect width={LUDO} height={LUDO} fill="#fff" />
        <g fill="none" stroke="#c9cfd6" strokeWidth="1.5">
          {LUDO_TRACK.map(([c, r]) => <rect key={`${c}-${r}`} x={c * LC} y={r * LC} width={LC} height={LC} />)}
        </g>
        {LUDO_CAMPS.map(({ id, col, row }) => {
          const { ring } = CAMPS[id]
          const path = LUDO_PATHS[id]
          const name = names[id as BaseSlot].trim()
          return (
            <g key={id} className={styles.card} onClick={() => onPick(id)}>
              {[path.start, ...path.home].map(([c, r]) => <rect key={`${c}-${r}`} x={c * LC} y={r * LC} width={LC} height={LC} fill={ring} />)}
              <rect x={col * LC} y={row * LC} width={LC * 6} height={LC * 6} fill={ring} />
              <rect x={(col + 1) * LC} y={(row + 1) * LC} width={LC * 4} height={LC * 4} rx="14" fill="#fff" stroke={on === id ? K : "none"} strokeWidth="5" />
              {name && <text x={(col + 3) * LC} y={(row + 0.5) * LC + 7} textAnchor="middle" fontFamily={FONT} fontWeight="800" fontSize="20" fill={id === "jaune" ? K : "#fff"}>{name}</text>}
              {LUDO_HOME.map(([x, y], k) => (
                <use key={k} href={`#${uid}-${id}-${k}`} transform={`translate(${(col + x) * LC} ${(row + y) * LC - 2}) scale(.29)`} />
              ))}
            </g>
          )
        })}
        {LUDO_CAMPS.map(({ id }, i) => {
          const c = 7.5 * LC
          const pts = [[6, 6], [9, 6], [9, 9], [6, 9]].map(([x, y]) => [x * LC, y * LC])
          // gauche rouge, haut vert, droite jaune, bas bleu
          const [a, b] = [[pts[3], pts[0]], [pts[0], pts[1]], [pts[1], pts[2]], [pts[2], pts[3]]][i]
          return <path key={id} d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}L${c} ${c}z`} fill={CAMPS[id].ring} />
        })}
      </g>
      <g transform="translate(92 520) rotate(-14)">
        <rect x="-38" y="-30" width="80" height="80" rx="16" fill="#000" opacity=".2" />
        <rect x="-44" y="-44" width="88" height="88" rx="18" fill="#fff" stroke="#d6dbe0" strokeWidth="2" />
        {[[-22, -22], [22, -22], [0, 0], [-22, 22], [22, 22]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill={K} />)}
      </g>
    </>
  )
}
