import React from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Layout from "@/components/layout";
import MapPage from "@/pages/map";
import DashboardPage from "@/pages/dashboard";
import FlightsPage from "@/pages/flights";
import EmergenciesPage from "@/pages/emergencies";
import { UnitSystemProvider } from "@/lib/units";
import 'leaflet/dist/leaflet.css';

const queryClient = new QueryClient();

// Add dark mode class forcefully
if (typeof document !== 'undefined') {
  document.documentElement.classList.add('dark');
}

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={MapPage} />
        <Route path="/dashboard" component={DashboardPage} />
        <Route path="/flights" component={FlightsPage} />
        <Route path="/emergencies" component={EmergenciesPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  // Vite normally supplies /ftrl/ through BASE_URL on GitHub Pages.
  // Keep a runtime fallback if the build was produced with the default "/" base.
  const configuredBase = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
  const basePath =
    configuredBase ||
    (typeof window !== "undefined" &&
    (window.location.pathname === "/ftrl" ||
      window.location.pathname.startsWith("/ftrl/"))
      ? "/ftrl"
      : "");

  return (
    <QueryClientProvider client={queryClient}>
      <UnitSystemProvider>
        <TooltipProvider>
          <WouterRouter base={basePath}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </UnitSystemProvider>
    </QueryClientProvider>
  );
}

export default App;
