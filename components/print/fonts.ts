import { Newsreader } from "next/font/google"

// Police de la lettre (pages /m/...), chargee une seule fois.
export const letterFont = Newsreader({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], weight: ["400", "500", "600"] })
