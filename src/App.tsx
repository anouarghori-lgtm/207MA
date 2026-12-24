import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import RoleNav from "./components/RoleNav";
import LocalAuthGate from "./components/LocalAuthGate";
import Index from "./pages/Index";
import Driver from "./pages/Driver";
import Admin from "./pages/Admin";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <RoleNav />
        <Routes>
          <Route path="/" element={<LocalAuthGate role="rider">{(logout) => <Index onLogout={logout} />}</LocalAuthGate>} />
          <Route path="/driver" element={<LocalAuthGate role="driver">{(logout) => <Driver onLogout={logout} />}</LocalAuthGate>} />
          <Route path="/admin" element={<LocalAuthGate role="admin">{(logout) => <Admin onLogout={logout} />}</LocalAuthGate>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
