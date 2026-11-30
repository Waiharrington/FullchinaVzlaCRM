import { useAuth } from '../context/auth-context'
import './Reportes.css'
import { BarChart3 } from 'lucide-react'
import { ReportExplorer } from '../components/ReportExplorer'

export function Reportes() {
  const { user } = useAuth()

  if (user?.role === 'cashier') {
    return (
      <div className="page rep-page animate-fade-in" key="reportes-restricted">
        <header className="page-header">
          <div className="rep-title-wrap">
            <h1 className="page-title"><BarChart3 size={22} className="page-title-icon" /> Reportes</h1>
            <p className="page-subtitle">Acceso restringido</p>
          </div>
          <span className="rep-art" aria-hidden="true"><img src="/optimized/pedir-v2/platos/a6d1d84a.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
        </header>
        <div className="card restricted-card">
          <p>No tiene permisos para ver reportes financieros.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page rep-page animate-fade-in" key="reportes-full">
      <header className="page-header">
        <div className="rep-title-wrap">
          <h1 className="page-title"><BarChart3 size={22} className="page-title-icon" /> Reportes</h1>
          <p className="page-subtitle">Análisis de ventas y rendimiento</p>
        </div>
        <span className="rep-art" aria-hidden="true"><img src="/optimized/pedir-v2/platos/a6d1d84a.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
      </header>

      <ReportExplorer />
    </div>
  )
}
