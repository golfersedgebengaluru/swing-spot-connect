import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdmin } from "@/hooks/useAdmin";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TrendingUp, Trophy, Gift, Target, Clock, ArrowRight, HelpCircle, Loader2, CalendarDays, Wallet, GraduationCap } from "lucide-react";
import { Link } from "react-router-dom";
import { useUserPoints } from "@/hooks/usePoints";
import { useUserHoursBalance, useUserProfile, useMyBookings } from "@/hooks/useBookings";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { usePageVisibility } from "@/hooks/usePageVisibility";
import { EmailPreferencesCard } from "@/components/EmailPreferencesCard";
import { supabase } from "@/integrations/supabase/client";
import { shouldShowRewardPoints } from "@/lib/rewards-visibility";
import { useAdvanceBalance } from "@/hooks/useAdvanceAccount";
import { useDefaultCurrency } from "@/hooks/useCurrency";
import { bookingTimeDisplay } from "@/lib/booking-time";
import { hasUsableBalance, nextMemberBookings } from "@/lib/member-dashboard";
import { BirdieRenewal } from "@/components/BirdieRenewal";

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { hasAdminAccess, loading: adminLoading } = useAdmin();

  useEffect(() => {
    if (!adminLoading && hasAdminAccess) {
      navigate("/admin", { replace: true });
    }
  }, [adminLoading, hasAdminAccess, navigate]);
  const { data: currentPoints = 0, isLoading: loadingPoints, isError: pointsError } = useUserPoints();
  const { data: balance, isLoading: loadingHours, isError: hoursError } = useUserHoursBalance();
  const { data: profile } = useUserProfile();
  const { data: cashBalance, isLoading: loadingCash, isError: cashError } = useAdvanceBalance(user?.id);
  const currency = useDefaultCurrency();
  const { data: bookings = [], isLoading: loadingBookings, error: bookingsError, refetch: refetchBookings } = useMyBookings();
  const upcomingBookings = nextMemberBookings(bookings);
  const { data: visibility } = usePageVisibility();
  const userCity = profile?.preferred_city;
  const { data: coachingHoursPerSession } = useQuery({
    queryKey: ["coaching_hours_city", userCity],
    queryFn: async () => {
      if (!userCity) return null;
      const { data } = await supabase
        .from("bays")
        .select("coaching_hours")
        .eq("city", userCity)
        .eq("is_active", true)
        .limit(1)
        .single();
      return data?.coaching_hours ?? null;
    },
    enabled: !!userCity,
  });
  const displayName = user?.user_metadata?.full_name || user?.user_metadata?.name || "Golfer";

  // Fetch recent completed bookings with points earned
  const { data: recentVisits = [], isLoading: loadingVisits } = useQuery({
    queryKey: ["recent_visits", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data: bookings } = await supabase
        .from("bookings")
        .select("id, start_time, bay_id, bays(name)")
        .eq("user_id", user.id)
        .eq("status", "confirmed")
        .order("start_time", { ascending: false })
        .limit(5);
      if (!bookings?.length) return [];

      // Get points earned around those booking times
      const { data: points } = await supabase
        .from("points_transactions")
        .select("points, created_at")
        .eq("user_id", user.id)
        .eq("type", "earn")
        .order("created_at", { ascending: false })
        .limit(50);

      return bookings.map((b: any) => {
        const bookingDate = new Date(b.start_time);
        // Match points earned within 24h of booking
        const matched = points?.find((p: any) => {
          const diff = Math.abs(new Date(p.created_at).getTime() - bookingDate.getTime());
          return diff < 24 * 60 * 60 * 1000;
        });
        return {
          date: bookingDate.toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
          bay: b.bays?.name || "Bay",
          points: matched?.points ?? 0,
        };
      });
    },
    enabled: !!user,
  });

  const allStats = [
    { key: "dashboard_handicap_visible", label: "Current Handicap", value: "12.4", change: "-0.8", icon: Target, positive: true, tooltip: "" },
    { key: "dashboard_hours_balance_visible", label: "Hours Balance", value: `${balance?.remaining ?? 0}`, change: "", icon: Clock, positive: true, tooltip: "Used to book practice sessions. 1 hour = 1 booking slot." },
    { key: "dashboard_leaderboard_rank_visible", label: "Leaderboard Rank", value: "#12", change: "+3", icon: Trophy, positive: true, tooltip: "" },
    { key: "dashboard_reward_points_visible", label: "Reward Points", value: currentPoints.toLocaleString(), change: "", icon: Gift, positive: true, tooltip: "Earned through activity. Redeem for perks in the Rewards section." },
  ];
  const showRewardPoints = shouldShowRewardPoints(visibility) && hasUsableBalance(currentPoints);
  const showHours = hasUsableBalance(balance?.remaining);
  const showCash = hasUsableBalance(cashBalance);
  const walletCount = Number(showHours) + Number(showCash) + Number(showRewardPoints);
  const loadingWallet = loadingHours || loadingCash || (shouldShowRewardPoints(visibility) && loadingPoints);
  const walletError = hoursError || cashError || (shouldShowRewardPoints(visibility) && pointsError);
  const stats = allStats.filter((s) => s.key === "dashboard_reward_points_visible" ? showRewardPoints : visibility?.[s.key] !== false);
  const showRecentVisits = visibility?.dashboard_recent_visits_visible !== false;
  const showUpcomingEvents = visibility?.page_events_visible === true;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4">
          {/* Welcome Header */}
          <div className="mb-8 grid items-center gap-6 lg:grid-cols-2">
            <div>
            <h1 className="font-display text-3xl font-bold text-foreground">
              Welcome back, <span className="text-primary">{displayName}</span>
            </h1>
            <p className="mt-1 text-muted-foreground">
              Your next session starts here.
            </p>
            <Button asChild className="mt-4 w-full sm:w-auto">
              <Link to="/bookings"><CalendarDays className="mr-2 h-4 w-4" />Book a bay</Link>
            </Button>
            </div>
            {profile?.id && <BirdieRenewal city={profile.preferred_city} profileId={profile.id} isBirdie={profile.user_type === "birdie"} featured />}
          </div>

          {/* Quick Actions */}
          {(visibility?.page_shop_visible === true || visibility?.page_events_visible === true) && (
          <div className="mb-8 flex flex-wrap gap-2 sm:gap-3">
            {visibility?.page_shop_visible === true && (
              <Link to="/shop">
                <Button variant="outline">Order Beverages</Button>
              </Link>
            )}
            {visibility?.page_events_visible === true && (
              <Link to="/events">
                <Button variant="outline">View Events</Button>
              </Link>
            )}
          </div>
          )}

          {/* Your Wallet */}
          <Card className="mb-8 shadow-md rounded-xl">
            <CardHeader>
              <CardTitle className="font-display text-xl">Your Wallet</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingWallet && <p role="status" className="mb-3 text-sm text-muted-foreground">Loading wallet balances…</p>}
              {walletError && <p role="alert" className="mb-3 text-sm text-muted-foreground">Some wallet balances could not be loaded. Please refresh to try again.</p>}
              {!loadingWallet && !walletError && walletCount === 0 && <p className="text-sm text-muted-foreground">No wallet balance yet</p>}
              <div className={walletCount === 3 ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : walletCount === 2 ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
                {showHours && (
                 <div className="flex items-start gap-4 rounded-lg p-4 bg-muted/30">
                  <div className="rounded-xl bg-primary/10 p-3">
                    <Clock className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">Bay Hours</p>
                    <p className="font-display text-3xl font-bold text-primary">{balance?.remaining ?? 0}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Used to book practice sessions. 1 hour = 1 booking slot.</p>
                    {coachingHoursPerSession != null && (
                      <p className="mt-0.5 text-xs text-muted-foreground flex items-center gap-1">
                        <GraduationCap className="h-3 w-3" />
                        Coaching consumes {coachingHoursPerSession}h per session
                      </p>
                    )}
                  </div>
                </div>
                )}
                {showCash && (
                  <div className="flex items-start gap-4 rounded-lg p-4 bg-muted/30">
                    <div className="rounded-xl bg-primary/10 p-3"><Wallet className="h-5 w-5 text-primary" /></div>
                    <div>
                      <p className="font-medium text-foreground">Cash Balance</p>
                      <p className="font-display text-3xl font-bold text-primary break-words">{currency.format(cashBalance)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Available credit in your account.</p>
                    </div>
                  </div>
                )}
                {showRewardPoints && (
                  <div className="flex items-start gap-4 rounded-lg p-4 bg-muted/30">
                    <div className="rounded-xl bg-accent/10 p-3">
                      <Gift className="h-5 w-5 text-accent" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Reward Points</p>
                      <p className="font-display text-3xl font-bold text-member-gold">{currentPoints.toLocaleString()}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Earned through activity. Redeem for perks in the Rewards section.</p>
                      <Link to="/rewards">
                        <Button variant="link" size="sm" className="mt-1 h-auto p-0 text-xs">View rewards <ArrowRight className="ml-1 h-3 w-3" /></Button>
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="mb-8 shadow-md rounded-xl">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="font-display text-xl">Your Upcoming Bookings</CardTitle>
              <Button asChild variant="ghost" size="sm" className="shrink-0"><Link to="/my-bookings">View all <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
            </CardHeader>
            <CardContent>
              {loadingBookings ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading upcoming bookings…</p> : bookingsError ? (
                <div role="alert" className="space-y-2"><p className="text-sm text-muted-foreground">Could not load your upcoming bookings.</p><Button variant="outline" size="sm" onClick={() => refetchBookings()}>Try again</Button></div>
              ) : upcomingBookings.length === 0 ? <p className="py-4 text-sm text-muted-foreground">No upcoming bookings</p> : (
                <div className="divide-y divide-border">
                  {upcomingBookings.map((booking) => {
                    const display = bookingTimeDisplay(booking.start_time, booking.end_time, booking.timezone);
                    return <div key={booking.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{display.mobileDate} · {display.timeRange}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{[booking.city, booking.bay_name || "Bay"].filter(Boolean).join(" · ")}</p>
                        <p className="mt-1 text-xs text-muted-foreground break-words">{display.timezoneLabel}</p>
                      </div>
                      <span className="self-start rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary capitalize sm:self-center">{booking.session_type || "Practice"}</span>
                    </div>;
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Stats Grid */}
          <TooltipProvider>
            <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((stat) => (
                <Card key={stat.label} className="bg-card shadow-md rounded-xl">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1">
                          <p className="text-sm text-muted-foreground">{stat.label}</p>
                          {stat.tooltip && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/60 cursor-help" />
                              </TooltipTrigger>
                              <TooltipContent side="top" className="max-w-48 text-xs">
                                {stat.tooltip}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <p className="mt-1 font-display text-3xl font-bold text-foreground">
                          {stat.value}
                        </p>
                        {stat.change && (
                          <p className={`mt-1 text-sm ${stat.positive ? "text-primary" : "text-destructive"}`}>
                            {stat.change} this month
                          </p>
                        )}
                      </div>
                      <div className="rounded-xl bg-primary/10 p-3">
                        <stat.icon className="h-5 w-5 text-primary" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TooltipProvider>

          {/* Content Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recent Visits */}
            {showRecentVisits && (
              <Card className="shadow-md rounded-xl">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="font-display text-xl">Recent Visits</CardTitle>
                  <Link to="/my-bookings">
                    <Button variant="ghost" size="sm" className="text-member-gold hover:text-member-gold/80">View All</Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  {loadingVisits ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : recentVisits.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center">
                      <Clock className="mx-auto h-8 w-8 text-muted-foreground/40" />
                      <p className="mt-2 text-sm text-muted-foreground">No visits yet</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {recentVisits.map((visit, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between rounded-lg p-4 transition-colors hover:bg-muted/40 bg-muted/20"
                        >
                          <div>
                            <p className="font-medium text-foreground">{visit.bay}</p>
                            <p className="text-sm text-muted-foreground">{visit.date}</p>
                          </div>
                          {showRewardPoints && (
                            <div className="text-right">
                              <p className="font-display text-2xl font-bold text-member-gold">
                                +{visit.points}
                              </p>
                              <p className="text-sm text-muted-foreground">points earned</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Upcoming Events — only shown when events page is enabled */}
            {showUpcomingEvents && (
              <Card className="shadow-md rounded-xl">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="font-display text-xl">Upcoming Events</CardTitle>
                  <Link to="/events">
                    <Button variant="ghost" size="sm" className="text-member-gold hover:text-member-gold/80">View All</Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">Check the Events page for upcoming tournaments and clinics.</p>
                </CardContent>
              </Card>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card className="shadow-md rounded-xl">
              <CardHeader>
                <CardTitle className="font-display text-xl flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  Your Progress
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex h-64 items-center justify-center rounded-lg border-2 border-dashed border-muted">
                  <p className="text-muted-foreground">
                    Score progression chart coming soon
                  </p>
                </div>
              </CardContent>
            </Card>

            <EmailPreferencesCard />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
