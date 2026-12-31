import { Rubik } from 'next/font/google'
import LuckyDraw from '@/components/lucky-draw/LuckyDraw'
import { TEXT } from '@/components/lucky-draw/text'

const rubik = Rubik({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], preload: false })

// Reached by direct link only: not in the menu and not indexed.
export async function generateMetadata({ params }) {
  const { locale } = await params
  return { title: `${TEXT[locale]?.title ?? 'Lucky draw'} | K-Bridge`, robots: { index: false } }
}

export default async function LuckyDrawPage({ params }) {
  const { locale } = await params
  return <LuckyDraw locale={locale} font={rubik.style.fontFamily} />
}
