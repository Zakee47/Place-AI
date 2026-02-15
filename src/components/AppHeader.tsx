import { Link, useLocation } from "react-router-dom";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Wand2 } from "lucide-react";
import { NavLink } from "@/components/NavLink";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link to="/dashboard" className="flex items-center gap-2 font-bold tracking-tight">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
            <Wand2 className="h-3.5 w-3.5 text-primary-foreground" />
          </div>
          PlaceAI
        </Link>

        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-1">
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
