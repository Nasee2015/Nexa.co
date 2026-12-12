import * as React from "react"
import { useNavigate } from "react-router-dom"
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Shield,
  User,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { initialCompanies, currentUser } from "@/config/site"
import type { Company } from "@/types"
import { useAuth } from "@/hooks/use-auth"
import { toast } from "@/hooks/use-toast"

interface HeaderProps {
  onToggleMobileSidebar: () => void
  activeCompany: Company
  onSelectCompany: (company: Company) => void
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileSidebar,
  activeCompany,
  onSelectCompany,
}) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const displayName = user?.name ?? currentUser.name
  const displayEmail = user?.email ?? currentUser.email
  const displayRole = user?.role ?? currentUser.role
  const displayInitials = user?.initials ?? "AV"

  const handleSignOut = async () => {
    await logout()
    toast.info("Signed out", {
      description: "Your temporary mock session has been cleared.",
    })
    navigate("/login", { replace: true })
  }
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Hamburger & Company Switcher */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onToggleMobileSidebar}
          aria-label="Toggle navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {/* Company Switcher Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="flex items-center gap-2 border-border/80 bg-background px-3 py-1.5 text-xs font-medium sm:text-sm shadow-2xs hover:bg-muted/50"
            >
              <div className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-primary">
                <Building2 className="h-3.5 w-3.5" />
              </div>
              <span className="max-w-[140px] truncate font-semibold sm:max-w-[200px]">
                {activeCompany.name}
              </span>
              <Badge variant="outline" className="hidden text-[10px] md:inline-flex">
                {activeCompany.code}
              </Badge>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64 p-1.5">
            <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">
              Switch Active Entity
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {initialCompanies.map((company) => {
              const isSelected = company.id === activeCompany.id
              return (
                <DropdownMenuItem
                  key={company.id}
                  onClick={() => {
                    onSelectCompany(company)
                    toast.info(`Switched to ${company.name}`, {
                      description: `Active scope: ${company.code} (${company.currency})`,
                    })
                  }}
                  className="flex items-center justify-between cursor-pointer py-2"
                >
                  <div className="flex flex-col">
                    <span className="font-medium text-sm text-foreground">
                      {company.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {company.code} • {company.currency} • {company.role}
                    </span>
                  </div>
                  {isSelected && <Check className="h-4 w-4 text-primary" />}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Middle: Global Quick Search (Responsive) */}
      <div className="hidden max-w-xs flex-1 px-4 md:flex lg:max-w-md">
        <div className="relative w-full">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Quick search across modules, documents..."
            className="w-full bg-muted/40 pl-9 text-xs focus-visible:bg-background"
          />
        </div>
      </div>

      {/* Right: Actions, Notifications, User */}
      <div className="flex items-center gap-2">
        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative text-muted-foreground hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-primary" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 p-2">
            <div className="flex items-center justify-between px-2 py-1.5">
              <span className="text-sm font-semibold">Notifications</span>
              <Badge variant="info">3 New</Badge>
            </div>
            <DropdownMenuSeparator />
            <div className="space-y-1 py-1">
              <div className="rounded-md p-2 hover:bg-muted/50 cursor-pointer">
                <p className="text-xs font-medium">Q4 Consolidation Ready</p>
                <p className="text-[11px] text-muted-foreground">
                  Apex Holdings auto-consolidation prepared for review.
                </p>
              </div>
              <div className="rounded-md p-2 hover:bg-muted/50 cursor-pointer">
                <p className="text-xs font-medium">New Entity Onboarding</p>
                <p className="text-[11px] text-muted-foreground">
                  Apex Digital Solutions tax credentials verified.
                </p>
              </div>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex items-center gap-2 pl-2 pr-1 hover:bg-muted/50"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                {displayInitials}
              </div>
              <div className="hidden flex-col items-start text-left sm:flex">
                <span className="text-xs font-semibold leading-tight text-foreground">
                  {displayName}
                </span>
                <span className="text-[11px] leading-tight text-muted-foreground">
                  {displayRole}
                </span>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden sm:inline-block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="text-sm font-medium">{displayName}</span>
                <span className="text-xs text-muted-foreground font-normal">
                  {displayEmail}
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() =>
                toast.info("Mock Profile", {
                  description: `${displayName} (${displayRole})`,
                })
              }
            >
              <User className="mr-2 h-4 w-4" />
              <span>User Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() => navigate("/settings")}
            >
              <Shield className="mr-2 h-4 w-4" />
              <span>Security & Roles</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer text-destructive focus:text-destructive"
              onClick={handleSignOut}
            >
              <LogOut className="mr-2 h-4 w-4" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
