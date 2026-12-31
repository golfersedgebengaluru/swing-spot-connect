import { BirdieRenewal } from "@/components/BirdieRenewal";
import { useMemberCategories } from "@/hooks/useMemberCategories";
import { useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { PhoneInput } from "@/components/ui/phone-input";
import { User, MapPin, Clock, Gift, Trophy, Target, Pencil, Check, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile, useUserHoursBalance, useCities } from "@/hooks/useBookings";
import { useUserPoints } from "@/hooks/usePoints";
import { EmailPreferencesCard } from "@/components/EmailPreferencesCard";
import { PrivacyDataCard } from "@/components/PrivacyDataCard";
import { NominationCard } from "@/components/NominationCard";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { usePageVisibility } from "@/hooks/usePageVisibility";
import { shouldShowLoyalty, shouldShowRewardPoints } from "@/lib/rewards-visibility";


export default function Profile() {
  const { data: memberCategories } = useMemberCategories();
  const { user, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading, isError } = useUserProfile();
  const { data: balance } = useUserHoursBalance();
  const { data: currentPoints = 0 } = useUserPoints();
  const { data: cities } = useCities();
  const { data: visibility } = usePageVisibility();
  const showRewardPoints = shouldShowRewardPoints(visibility);
  const showLoyalty = shouldShowLoyalty(visibility);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [preferredCity, setPreferredCity] = useState("");
  const [phone, setPhone] = useState("");

  const startEditing = () => {
    setDisplayName(profile?.display_name || "");
    setPreferredCity(profile?.preferred_city || "");
    setPhone((profile as any)?.phone || "");
    setEditing(true);
  };

  const cancelEditing = () => setEditing(false);

  const saveProfile = async () => {
    if (!user) return;
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName, preferred_city: preferredCity, phone: phone } as any)
      .eq("user_id", user.id);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Profile updated" });
      queryClient.invalidateQueries({ queryKey: ["user_profile"] });
      setEditing(false);
    }
  };

  const initials = (profile?.display_name || user?.email || "U")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  if (authLoading || profileLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Loading...</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Unable to load profile. Please try refreshing.</p>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />

      <main className="flex-1 py-8">
        <div className="container mx-auto max-w-4xl px-4">
          <h1 className="font-display text-3xl font-bold text-foreground mb-8">My Profile</h1>

          {/* Profile Info Card */}
          <Card className="shadow-md rounded-xl mb-6">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-xl flex items-center gap-2">
                <User className="h-5 w-5 text-primary" />
                Personal Information
              </CardTitle>
              {!editing ? (
                <Button variant="ghost" size="sm" onClick={startEditing}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button variant="default" size="sm" onClick={saveProfile}>
                    <Check className="mr-1 h-4 w-4" />
                    Save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={cancelEditing}>
                    <X className="mr-1 h-4 w-4" />
                    Cancel
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <Avatar className="h-20 w-20">
                  <AvatarImage src={profile?.avatar_url || undefined} />
                  <AvatarFallback className="text-xl font-display bg-primary/10 text-primary">
                    {initials}
                  </AvatarFallback>
                </Avatar>

                <div className="flex-1 space-y-4 w-full">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label className="text-muted-foreground text-xs uppercase tracking-wide">Display Name</Label>
                      {editing ? (
                        <Input
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="mt-1"
                        />
                      ) : (
                        <p className="font-medium text-foreground mt-1">{profile?.display_name || "Not set"}</p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground text-xs uppercase tracking-wide">Email</Label>
                      <p className="font-medium text-foreground mt-1">{profile?.email || user?.email}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground text-xs uppercase tracking-wide">Preferred City</Label>
                      {editing ? (
                        <Select value={preferredCity} onValueChange={setPreferredCity}>
                          <SelectTrigger className="mt-1">
                            <SelectValue placeholder="Select city" />
                          </SelectTrigger>
                          <SelectContent>
                            {(cities ?? []).map((city) => (
                              <SelectItem key={city} value={city}>{city}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <p className="font-medium text-foreground mt-1 flex items-center gap-1">
                          <MapPin className="h-4 w-4 text-primary" />
                          {profile?.preferred_city || "Not set"}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground text-xs uppercase tracking-wide">Phone</Label>
                      {editing ? (
                        <div className="mt-1">
                          <PhoneInput
                            value={phone}
                            onChange={setPhone}
                          />
                        </div>
                      ) : (
                        <p className="font-medium text-foreground mt-1">{(profile as any)?.phone || "Not set"}</p>
                      )}
                    </div>
                    {showLoyalty && (
                      <div>
                        <Label className="text-muted-foreground text-xs uppercase tracking-wide">Tier</Label>
                        <p className="font-medium text-foreground mt-1 capitalize">{profile?.tier || "Bronze"}</p>
                      </div>
                    )}
                    <div>
                      <Label className="text-muted-foreground text-xs uppercase tracking-wide">Membership</Label>
                      <p className="font-medium text-foreground mt-1 capitalize">
                        {memberCategories?.find(c => c.key === (profile?.user_type || "registered"))?.name || profile?.user_type || "Registered"}
                      </p>
                      {profile && <BirdieRenewal city={profile.preferred_city} profileId={profile.id} isBirdie={profile.user_type === "birdie"} />}
                      {(profile as any)?.extended_hours_access && (
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary">
                          <Clock className="h-3 w-3" /> Extended hours access
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Stats Cards */}
          <div className={`grid gap-4 sm:grid-cols-2 ${showRewardPoints ? "lg:grid-cols-4" : "lg:grid-cols-3"} mb-6`}>
            <Card className="bg-card shadow-md rounded-xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Hours Balance</p>
                    <p className="font-display text-2xl font-bold text-foreground mt-1">{balance?.remaining ?? 0}h</p>
                    <p className="text-xs text-muted-foreground">{balance?.purchased ?? 0}h purchased · {balance?.used ?? 0}h used</p>
                  </div>
                  <div className="rounded-xl bg-primary/10 p-3">
                    <Clock className="h-5 w-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>
            {showRewardPoints && (
              <Card className="bg-card shadow-md rounded-xl">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Reward Points</p>
                      <p className="font-display text-2xl font-bold text-foreground mt-1">{currentPoints.toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-primary/10 p-3">
                      <Gift className="h-5 w-5 text-primary" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
            <Card className="bg-card shadow-md rounded-xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Handicap</p>
                    <p className="font-display text-2xl font-bold text-foreground mt-1">{profile?.handicap ?? "—"}</p>
                  </div>
                  <div className="rounded-xl bg-primary/10 p-3">
                    <Target className="h-5 w-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-card shadow-md rounded-xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Total Rounds</p>
                    <p className="font-display text-2xl font-bold text-foreground mt-1">{profile?.total_rounds ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-primary/10 p-3">
                    <Trophy className="h-5 w-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>


          {/* Email Preferences */}
          <div className="mt-6">
            <EmailPreferencesCard />
          </div>

          {/* Privacy & Data (DPDP) */}
          <div className="mt-6">
            <PrivacyDataCard />
          </div>

          {/* Nominee (DPDP §13) */}
          <div className="mt-6">
            <NominationCard />
          </div>

        </div>
      </main>

      <Footer />
    </div>
  );
}
