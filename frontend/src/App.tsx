import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import LoginGate from './components/Login'
import Dashboard from './pages/Dashboard'
import Customers from './pages/Customers'
import CustomerDetail from './pages/CustomerDetail'
import Inventory from './pages/Inventory'
import SalesHistory from './pages/SalesHistory'
import NewSale from './pages/NewSale'
import SaleBill from './pages/SaleBill'
import Appointments from './pages/Appointments'
import BookAppointment from './pages/BookAppointment'
import AppointmentDetail from './pages/AppointmentDetail'
import WorkOrders from './pages/WorkOrders'
import WorkOrder from './pages/WorkOrder'
import ServiceBill from './pages/ServiceBill'
import Catalog from './pages/Catalog'
import SalesReport from './pages/SalesReport'
import CustomerReport from './pages/CustomerReport'
import DurationReport from './pages/DurationReport'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <LoginGate><BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="sales" element={<SalesHistory />} />
          <Route path="sales/new" element={<NewSale />} />
          <Route path="sales/:vid/:pid/bill" element={<SaleBill />} />
          <Route path="appointments" element={<Appointments />} />
          <Route path="appointments/new" element={<BookAppointment />} />
          <Route path="appointments/:id" element={<AppointmentDetail />} />
          <Route path="appointments/:id/workorder" element={<WorkOrder />} />
          <Route path="appointments/:id/bill" element={<ServiceBill />} />
          <Route path="workorders" element={<WorkOrders />} />
          <Route path="catalog" element={<Catalog />} />
          <Route path="reports/sales" element={<SalesReport />} />
          <Route path="reports/customers" element={<CustomerReport />} />
          <Route path="reports/service-durations" element={<DurationReport />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter></LoginGate>
  )
}
