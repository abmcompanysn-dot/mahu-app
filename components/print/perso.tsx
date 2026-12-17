// Portraits dessines, affiches tant que le visiteur n'a pas mis ses photos.
// Chaque portrait tient dans un carre de 200 x 200, visage centre vers (100, 92).
// En texte SVG fixe : le meme dessin sert a l'ecran et aux textures 3D.

export type Perso = "papa" | "maman" | "fils" | "fille"

const DARK = "#1d1411"

const face = (skin: string) =>
  `<ellipse cx="61" cy="97" rx="8" ry="12" fill="${skin}" /><ellipse cx="139" cy="97" rx="8" ry="12" fill="${skin}" /><ellipse cx="139" cy="97" rx="8" ry="12" fill="#000" opacity=".2" /><path d="M84 128h32v32c-8 9-24 9-32 0z" fill="${skin}" /><path d="M84 138c10 9 22 9 32-2v24c-8 9-24 9-32 0z" fill="#000" opacity=".28" /><path d="M62 84c0-42 76-42 76 0 0 34-16 60-38 60S62 118 62 84z" fill="${skin}" /><path d="M138 84c0 34-16 60-38 60 18-10 25-32 25-62 0-14-5-24-12-29 16 4 25 15 25 31z" fill="#000" opacity=".15" /><path d="M76 82c5-5 13-5 18-1M106 81c5-4 13-4 18 1" fill="none" stroke="${DARK}" stroke-width="4" stroke-linecap="round" /><ellipse cx="85" cy="94" rx="7" ry="5.4" fill="#fff" /><ellipse cx="115" cy="94" rx="7" ry="5.4" fill="#fff" /><circle cx="86" cy="94" r="4.4" fill="${DARK}" /><circle cx="114" cy="94" r="4.4" fill="${DARK}" /><circle cx="87.6" cy="92.2" r="1.4" fill="#fff" /><circle cx="115.6" cy="92.2" r="1.4" fill="#fff" /><path d="M94 110c2 4 10 4 12 0" fill="none" stroke="#000" stroke-opacity=".42" stroke-width="3" stroke-linecap="round" />`

const smile = (lip: string) =>
  `<path d="M83 118c9 4 25 4 34 0-2 11-9 17-17 17s-15-6-17-17z" fill="#fff" stroke="${lip}" stroke-width="3" stroke-linejoin="round" />`

const DRAW: Record<Perso, { skin: string; art: (skin: string) => string }> = {
  papa: {
    skin: "#74452c",
    art: (skin) =>
      `<path d="M6 204c4-34 40-44 76-50h36c36 6 72 16 76 50z" fill="#fff" /><path d="M118 154c36 6 72 16 76 50h-52c2-22-6-40-24-50z" fill="#cfd9e2" /><path d="M80 154c4 20 12 34 20 50 8-16 16-30 20-50" fill="none" stroke="#0b5fa5" stroke-width="7" />${face(skin)}<path d="M62 94c0 34 18 54 38 54s38-20 38-54c-3 13-9 19-17 19-12-5-30-5-42 0-8 0-14-6-17-19z" fill="${DARK}" />${smile("#5a2a20")}<path d="M60 77c-4-48 84-48 80 0-22-9-58-9-80 0z" fill="#0b5fa5" /><path d="M120 46c14 6 21 16 20 31-5-2-11-4-17-5 2-10 1-19-3-26z" fill="#000" opacity=".2" /><path d="m66 69 8-8 8 6 9-8 9 7 9-7 9 8 8-6 8 8" fill="none" stroke="#ffdd00" stroke-width="4" stroke-linejoin="round" />`,
  },
  maman: {
    skin: "#8a5535",
    art: (skin) =>
      `<path d="M10 204c4-32 42-42 74-48h32c32 6 70 16 74 48z" fill="#ffdd00" /><path d="M118 156c32 6 68 16 72 48h-50c2-22-6-38-22-48z" fill="#e9a800" /><path d="M78 156c6 18 38 18 44 0" fill="none" stroke="#c4005f" stroke-width="7" stroke-linecap="round" />${face(skin)}${smile("#b3123f")}<path d="M142 40c12-22 38-20 40-4 1 12-12 16-22 14 10 6 12 18 2 23-12 5-24-10-24-24z" fill="#c4005f" /><path d="M56 84C38 46 62 10 102 12c44 0 60 38 42 72-18-25-70-25-88 0z" fill="#e5007d" /><path d="M124 17c30 10 34 42 20 67-5-7-12-12-20-15 8-18 8-36 0-52z" fill="#000" opacity=".2" /><path d="M62 66c16-24 44-36 74-34M70 34c18-8 38-8 56 2" fill="none" stroke="#ff8cc6" stroke-width="4" stroke-linecap="round" /><circle cx="60" cy="118" r="7" fill="none" stroke="#ffc400" stroke-width="4" /><circle cx="140" cy="118" r="7" fill="none" stroke="#ffc400" stroke-width="4" />`,
  },
  fils: {
    skin: "#7d4b2f",
    art: (skin) =>
      `<path d="M12 204c4-32 40-40 72-48h32c32 8 68 16 72 48z" fill="#00a3e4" /><path d="M118 156c32 8 66 16 70 48h-50c2-22-4-38-20-48z" fill="#0078ad" /><path d="M78 157c4 16 40 16 44 0" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" /><path d="M60 86c-8-40 8-60 42-60 32 0 46 22 38 60z" fill="${DARK}" />${face(skin)}${smile("#5a2a20")}<path d="M62 80c-4-32 12-46 40-46s40 16 36 46c-4-16-14-22-38-22s-34 6-38 22z" fill="${DARK}" />`,
  },
  fille: {
    skin: "#93593a",
    art: (skin) =>
      `<path d="M14 204c4-30 40-40 70-47h32c30 7 66 17 70 47z" fill="#e5007d" /><path d="M118 157c30 7 64 17 68 47h-48c2-20-4-38-20-47z" fill="#a8005c" /><path d="m76 158 12 15 12-13 12 13 12-15" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" /><circle cx="48" cy="46" r="27" fill="${DARK}" /><circle cx="152" cy="46" r="27" fill="${DARK}" /><path d="M60 88c-8-42 10-60 40-60s48 18 40 60z" fill="${DARK}" />${face(skin)}${smile("#a3123f")}<path d="M62 82c-4-32 12-46 38-46s42 14 38 46c-6-14-18-24-38-26-20 2-32 12-38 26z" fill="${DARK}" /><path d="M100 36v20" stroke="${skin}" stroke-width="2.5" /><circle cx="69" cy="54" r="8" fill="#ffdd00" /><circle cx="131" cy="54" r="8" fill="#ffdd00" />`,
  },
}

const svgOf = (who: Perso) => DRAW[who].art(DRAW[who].skin)

export function PersoArt({ who }: { who: Perso }) {
  return <g dangerouslySetInnerHTML={{ __html: svgOf(who) }} />
}

/** Image du portrait (fond transparent), pour les textures 3D. */
export async function persoImage(who: Perso): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 200 200">${svgOf(who)}</svg>`)}`
  await img.decode()
  return img
}
