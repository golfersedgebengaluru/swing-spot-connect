import { useState } from "react";
import { Menu, Search, Settings, LogOut, MapPin, User, Pencil, Check, X } from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { PhoneInput } from "@/components/ui/phone-input";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useAdminCity } from "@/contexts/AdminCityContext";
import { useUserProfile, useCities } from "@/hooks/useBookings";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { usePageVisibility } from "@/hooks/usePageVisibility";
import { shouldShowLoyalty } from "@/lib/rewards-visibility";

interface AdminTopbarProps {
  title: string;
  onMenuClick: () => void;
  onSettingsClick: () => void;
}

const tabTitles: Record<string, string> = {
  dashboard: "Dashboard",
  events: "Events",
  products: "Products",
  edgerewards: "EDGE Rewards",
  leagues: "Leagues",
  
  allusers: "All Users",
  pages: "Page Settings",
  bayconfig: "Locations",
  bookinglogs: "Bookings",
  payments: "Payments",
  pricing: "Pricing",
  emails: "Emails",
  salesinvoices: "Sales & Invoices",
  expenses: "Expenses",
  reports_revenue: "Revenue",
  reports_expense_reports: "Expense Reports",
  reports_pnl: "P&L",
  reports_profitability: "Product Profitability",
  reports_gstr1: "GSTR-1",
  finance: "Finance Settings",
  coupons: "Coupons",
  coaching: "Training",
  corporate: "Corporate Accounts",
  grievances: "Grievances",
  retention: "Data Retention",
  settings: "General Settings",
  qcsaas: "QC SaaS",
};

export function getTabTitle(tab: string) {
  return tabTitles[tab] ?? "Admin";
}

function AdminProfilePopover() {
  const { user } = useAuth();
  const { data: profile } = useUserProfile();
  const { data: cities } = useCities();
  const { data: visibility } = usePageVisibility();
  const showLoyalty = shouldShowLoyalty(visibility);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredCity, setPreferredCity] = useState("");
  const [saving, setSaving] = useState(false);

  const initials = (profile?.display_name || user?.email || "A")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const startEditing = () => {
    setDisplayName(profile?.display_name || "");
    setPhone(profile?.phone || "");
    setPreferredCity(profile?.preferred_city || "");
    setEditing(true);
  };

  const cancelEditing = () => setEditing(false);

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName, phone, preferred_city: preferredCity })
      .eq("user_id", user.id);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Profile updated" });
      queryClient.invalidateQueries({ queryKey: ["user_profile"] });
      setEditing(false);
    }
    setSaving(false);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="min-h-[44px] min-w-[44px]">
          <Avatar className="h-7 w-7">
            <AvatarImage src={profile?.avatar_url || undefined} />
            <AvatarFallback className="text-xs bg-primary/10 text-primary font-medium">
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-foreground">My Profile</h4>
            {!editing ? (
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={startEditing}>
                <Pencil className="h-3 w-3 mr-1" /> Edit
              </Button>
            ) : (
              <div className="flex gap-1">
                <Button variant="default" size="sm" className="h-7 text-xs" onClick={saveProfile} disabled={saving}>
                  <Check className="h-3 w-3 mr-1" /> Save
                </Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={cancelEditing}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 mb-4">
            <Avatar className="h-12 w-12">
              <AvatarImage src={profile?.avatar_url || undefined} />
              <AvatarFallback className="text-sm bg-primary/10 text-primary font-medium">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {profile?.display_name || "Admin"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {profile?.email || user?.email}
              </p>
            </div>
          </div>

          <Separator className="mb-3" />

          <div className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Display Name</Label>
              {editing ? (
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 h-8 text-sm"
                />
              ) : (
                <p className="text-sm text-foreground mt-0.5">{profile?.display_name || "Not set"}</p>
              )}
            </div>

            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Phone</Label>
              {editing ? (
                <div className="mt-1">
                  <PhoneInput value={phone} onChange={setPhone} />
                </div>
              ) : (
                <p className="text-sm text-foreground mt-0.5">{profile?.phone || "Not set"}</p>
              )}
            </div>

            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Preferred City</Label>
              {editing ? (
                <Select value={preferredCity} onValueChange={setPreferredCity}>
                  <SelectTrigger className="mt-1 h-8 text-sm">
                    <SelectValue placeholder="Select city" />
                  </SelectTrigger>
                  <SelectContent>
                    {(cities ?? []).map((city) => (
                      <SelectItem key={city} value={city}>{city}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-foreground mt-0.5">{profile?.preferred_city || "Not set"}</p>
              )}
            </div>

            <div className={showLoyalty ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3"}>
              {showLoyalty && (
                <div>
                  <Label className="text-xs text-muted-foreground uppercase tracking-wide">Tier</Label>
                  <p className="text-sm text-foreground mt-0.5 capitalize">{profile?.tier || "Bronze"}</p>
                </div>
              )}
              <div>
                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Membership</Label>
                <p className="text-sm text-foreground mt-0.5 capitalize">{profile?.user_type || "Registered"}</p>
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AdminTopbar({ title, onMenuClick, onSettingsClick }: AdminTopbarProps) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { selectedCity, setSelectedCity, availableCities, isLoadingCities } = useAdminCity();
  const { isAdmin, hasAdminAccess } = useAdmin();

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  return (
    <header className="sticky top-0 z-30 flex h-[52px] items-center gap-2 sm:gap-3 border-b border-[hsl(0_0%_91%)] bg-white px-2 sm:px-4">
      <button
        onClick={onMenuClick}
        className="flex lg:hidden items-center justify-center rounded-md border border-[hsl(0_0%_91%)] p-2 text-muted-foreground hover:bg-accent hover:text-foreground min-h-[40px] min-w-[40px] shrink-0"
        aria-label="Toggle menu"
      >
        <Menu className="h-4 w-4" />
      </button>

      {/* Title — hidden on very small screens to free horizontal space */}
      <h1 className="hidden sm:block text-lg font-display font-medium text-[hsl(0_0%_13%)] truncate max-w-[140px] md:max-w-none">
        {title}
      </h1>

      {/* City / Instance selector */}
      {!isLoadingCities && availableCities.length > 0 && (
        <div className="flex items-center gap-1.5 sm:ml-2 min-w-0">
          <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden sm:block" />
          <Select value={selectedCity || "__all__"} onValueChange={(v) => setSelectedCity(v === "__all__" ? "" : v)}>
            <SelectTrigger className="h-8 w-[110px] sm:w-[160px] text-xs border-[hsl(0_0%_91%)] bg-accent rounded-full">
              <SelectValue placeholder="All Cities" />
            </SelectTrigger>
            <SelectContent>
              {isAdmin && <SelectItem value="__all__">All Cities (Global)</SelectItem>}
              {availableCities.map((city) => (
                <SelectItem key={city} value={city}>{city}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Right actions */}
      <div className="ml-auto flex items-center gap-0.5 sm:gap-2 shrink-0">
        <div className="relative hidden md:block">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search"
            className="h-9 w-40 md:w-56 pl-8 text-sm rounded-lg border-[hsl(0_0%_91%)] bg-accent"
          />
        </div>

        <NotificationBell />

        <AdminProfilePopover />

        {hasAdminAccess && (
          <Button variant="ghost" size="icon" className="hidden sm:inline-flex min-h-[44px] min-w-[44px]" onClick={onSettingsClick}>
            <Settings className="h-4 w-4" />
            <span className="sr-only">Settings</span>
          </Button>
        )}

        <Button variant="ghost" size="icon" className="min-h-[36px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] text-muted-foreground hover:text-destructive shrink-0" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" />
          <span className="sr-only">Sign Out</span>
        </Button>
      </div>
    </header>
  );
}