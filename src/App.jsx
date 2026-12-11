import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Layout from './components/Layout'
import Home from './pages/Home'
import MultiCard from './pages/MultiCard'
import CardTool from './pages/CardTool'
import SmartCropper from './pages/SmartCropper'
import PassportStudio from './pages/PassportStudio'
import Guides from './pages/Guides'
import GuidePage from './pages/GuidePage'
import About from './pages/About'
import Privacy from './pages/Privacy'
import Contact from './pages/Contact'
import NotFound from './pages/NotFound'
import IdMakerHub from './pages/IdMakerHub'
import Downloads from './pages/Downloads'
import PdfTools from './pages/PdfTools'
import AdminApp from './pages/admin/AdminApp'
import { CARD_TYPE_MAP } from './lib/cardConfig'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

// Wrapper that validates cardId
function CardToolRoute({ lang }) {
  return <CardTool lang={lang} />
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Admin route (separate from customer layout; requires server-side auth) */}
        <Route path="/admin/*" element={<AdminApp />} />

        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/id-maker" element={<IdMakerHub />} />
          <Route path="/downloads" element={<Downloads />} />
          <Route path="/pdf-tools" element={<PdfTools />} />
          <Route path="/multi-card" element={<MultiCard />} />
          <Route path="/smart-cropper-online" element={<SmartCropper />} />
          <Route path="/photocutter" element={<PassportStudio />} />
          <Route path="/guides" element={<Guides />} />
          <Route path="/guides/:slug" element={<GuidePage />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/contact" element={<Contact />} />

          {/* Localized card routes: /hi/aadhaar, /pa/pan etc. */}
          <Route path="/:lang/:cardId" element={<CardToolRoute />} />

          {/* Direct card routes: /aadhaar, /pan etc. */}
          <Route path="/:cardId" element={<CardToolRoute />} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}
