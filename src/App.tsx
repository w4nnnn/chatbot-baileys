import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/sonner"
import Dashboard from "./pages/Dashboard"

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark">
      <Dashboard />
      <Toaster richColors position="top-right" />
    </ThemeProvider>
  )
}

export default App
