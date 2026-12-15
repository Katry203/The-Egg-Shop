import { useEffect, useRef, useState } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import Sidebar from './layout/Sidebar';
import TopNav from './layout/TopNav';
import AuthGate from './components/AuthGate';
import Toaster from './components/Toaster';
import Cashbox from './pages/Cashbox';
import Credit from './pages/Credit';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Inventory from './pages/Inventory';
import Products from './pages/Products';
import Purchases from './pages/Purchases';
import Reports from './pages/Reports';
import Sales from './pages/Sales';
import Settings from './pages/Settings';
import Stocktaking from './pages/Stocktaking';
import Suppliers from './pages/Suppliers';

function ScrollToTop({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const { pathname } = useLocation();
  useEffect(() => {
    target.current?.scrollTo(0, 0);
  }, [pathname, target]);
  return null;
}

export default function App() {
  const [menu, setMenu] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  return (
    <Toaster>
    <AuthGate>
      <HashRouter>
        <div className="flex h-full">
          <Sidebar open={menu} onClose={() => setMenu(false)} />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopNav onMenu={() => setMenu(true)} />
            <main ref={mainRef} className="flex-1 overflow-auto p-4 lg:p-6">
              <ScrollToTop target={mainRef} />
              <div className="mx-auto max-w-7xl">
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/sales" element={<Sales />} />
                  <Route path="/purchases" element={<Purchases />} />
                  <Route path="/expenses" element={<Expenses />} />
                  <Route path="/cashbox" element={<Cashbox />} />
                  <Route path="/suppliers" element={<Suppliers />} />
                  <Route path="/customers" element={<Customers />} />
                  <Route path="/credit" element={<Credit />} />
                  <Route path="/inventory" element={<Inventory />} />
                  <Route path="/stocktaking" element={<Stocktaking />} />
                  <Route path="/products" element={<Products />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<Dashboard />} />
                </Routes>
              </div>
            </main>
          </div>
        </div>
      </HashRouter>
    </AuthGate>
    </Toaster>
  );
}
