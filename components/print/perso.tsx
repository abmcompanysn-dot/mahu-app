// Visages d'exemple, affiches tant que le visiteur n'a pas mis ses photos.
// Chaque portrait est une photo carree, le visage centre vers (50 %, 42 %) :
// le meme cadrage qu'avant (carre de 200 x 200, visage vers (100, 92)).

export type Perso = "papa" | "maman" | "fils" | "fille"
/** Photos de groupe : le couple (tableau d'amour, mug) et la famille (tableau d'union). */
export type Scene = "couple" | "famille"

export const PERSO_SRC: Record<Perso, string> = {
  papa: "/emotion/perso/papa.jpg",
  maman: "/emotion/perso/maman.jpg",
  fils: "/emotion/perso/fils.jpg",
  fille: "/emotion/perso/fille.jpg",
}
export const SCENE_SRC: Record<Scene, string> = {
  couple: "/emotion/couple.jpg",
  famille: "/emotion/famille.jpg",
}

/** Le portrait dans un carre de 200 x 200 (pour les dessins SVG). */
export function PersoArt({ who }: { who: Perso }) {
  return <image href={PERSO_SRC[who]} width="200" height="200" preserveAspectRatio="xMidYMid slice" />
}

async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = "async"
  img.src = src
  await img.decode()
  return img
}

/** Image du portrait, pour les textures 3D. */
export const persoImage = (who: Perso) => load(PERSO_SRC[who])
export const sceneImage = (what: Scene) => load(SCENE_SRC[what])
