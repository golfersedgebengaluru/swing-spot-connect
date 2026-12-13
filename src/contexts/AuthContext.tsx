import { createContext, useContext, useEffect, useState, useRef, useCallback, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AppleProfileCompletionModal } from "@/components/AppleProfileCompletionModal";
import { PhoneCompletionModal } from "@/components/PhoneCompletionModal";
import { AgeConsentCompletionModal } from "@/components/AgeConsentCompletionModal";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  profileIncomplete: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  profileIncomplete: false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

interface ProfileCheck {
  needed: boolean;
  displayName: string;
  email: string;
}

function isRelayEmail(email: string | null | undefined): boolean {
  return !!email && email.includes("privaterelay.appleid.com");
}

async function checkAppleProfile(user: User): Promise<ProfileCheck> {
  const isApple = user.app_metadata?.provider === "apple" ||
    user.identities?.some((i) => i.provider === "apple");

  if (!isApple) return { needed: false, displayName: "", email: "" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, email")
    .eq("user_id", user.id)
    .single();

  if (!profile) return { needed: false, displayName: "", email: "" };

  const nameOk = !!profile.display_name && profile.display_name.trim().length > 0;
  const emailOk = !!profile.email && !isRelayEmail(profile.email);

  return {
    needed: !nameOk || !emailOk,
    displayName: profile.display_name || "",
    email: profile.email || "",
  };
}

async function checkPhoneMissing(user: User): Promise<boolean> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("phone")
    .eq("user_id", user.id)
    .single();

  return !profile?.phone || profile.phone.trim().length === 0;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileCheck, setProfileCheck] = useState<ProfileCheck>({
    needed: false,
    displayName: "",
    email: "",
  });
  const [phoneMissing, setPhoneMissing] = useState(false);
  const [ageConsentCompletedFor, setAgeConsentCompletedFor] = useState<string | null>(null);
  const [profileCheckedFor, setProfileCheckedFor] = useState<string | null>(null);
  const userId = user?.id;
  const phoneCheckedRef = useRef<string | null>(null);
  const autoGiftFiredRef = useRef<Set<string>>(new Set());
  const hadSessionRef = useRef(false);

  useEffect(() => {
    // Get the initial session first so we know if this is a restore
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (initialSession?.user) {
        hadSessionRef.current = true;
      }
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      setLoading(false);

      if (!initialSession?.user) {
        setProfileCheck({ needed: false, displayName: "", email: "" });
        setPhoneMissing(false);
        phoneCheckedRef.current = null;
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        setLoading(false);

        // Only fire auto-gifts on a genuine fresh sign-in, not session restores
        if (
          event === "SIGNED_IN" &&
          nextSession?.user &&
          !hadSessionRef.current &&
          !autoGiftFiredRef.current.has(nextSession.user.id)
        ) {
          autoGiftFiredRef.current.add(nextSession.user.id);
          supabase.functions.invoke("process-auto-gifts", {
            body: { trigger_event: "signup" },
          }).catch((err) => console.error("Auto-gift error:", err));
        }

        // Auto-claim legacy league email invites on every successful sign-in / restore
        if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && nextSession?.access_token) {
          const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/league-service/leagues/legacy/claim-invites`;
          fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${nextSession.access_token}`,
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
            body: "{}",
          }).catch(() => { /* non-fatal */ });
        }

        // After first SIGNED_IN event, mark that we have a session
        if (event === "SIGNED_IN") {
          hadSessionRef.current = true;
        }

        if (!nextSession?.user) {
          setProfileCheck({ needed: false, displayName: "", email: "" });
          setPhoneMissing(false);
          phoneCheckedRef.current = null;
          hadSessionRef.current = false;
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId || !user) {
      setAgeConsentCompletedFor(null);
      setProfileCheckedFor(null);
      return;
    }

    setAgeConsentCompletedFor(null);
    setProfileCheckedFor(null);
    phoneCheckedRef.current = null;
    let cancelled = false;

    const runProfileChecks = async () => {
      const check = await checkAppleProfile(user);
      if (cancelled) return;

      setProfileCheck(check);

      if (check.needed) {
        setPhoneMissing(false);
        return;
      }

      if (phoneCheckedRef.current === user.id) return;
      phoneCheckedRef.current = user.id;

      const noPhone = await checkPhoneMissing(user);
      if (!cancelled) {
        setPhoneMissing(noPhone);
        setProfileCheckedFor(user.id);
      }
    };

    void runProfileChecks();

    return () => {
      cancelled = true;
    };
    // Auth emits new User objects on focus/token refresh. Completion belongs to
    // the signed-in identity, not the object reference; new logins still check.
  }, [userId]);

  const signOut = async () => {
    setProfileCheck({ needed: false, displayName: "", email: "" });
    setPhoneMissing(false);
    setAgeConsentCompletedFor(null);
    setProfileCheckedFor(null);
    phoneCheckedRef.current = null;
    await supabase.auth.signOut();
  };

  const handlePhoneComplete = useCallback(() => {
    setPhoneMissing(false);
  }, []);

  const handleAgeConsentComplete = useCallback(() => {
    if (userId) setAgeConsentCompletedFor(userId);
  }, [userId]);

  // Keep account completion ordered: Apple details, mobile number, then age/consent.
  const showAppleModal = user && profileCheck.needed;
  const showPhoneModal = user && !profileCheck.needed && phoneMissing;
  const showAgeConsentModal = user && !profileCheck.needed && !phoneMissing &&
    profileCheckedFor === user.id && ageConsentCompletedFor !== user.id;

  return (
    <AuthContext.Provider
      value={{ user, session, loading, profileIncomplete: profileCheck.needed || phoneMissing || (!!user && ageConsentCompletedFor !== user.id), signOut }}
    >
      {children}
      {showAppleModal && (
        <AppleProfileCompletionModal
          open={true}
          userId={user.id}
          currentName={profileCheck.displayName}
          currentEmail={profileCheck.email}
        />
      )}
      {showPhoneModal && (
        <PhoneCompletionModal
          open={true}
          userId={user.id}
          onComplete={handlePhoneComplete}
        />
      )}
      {showAgeConsentModal && (
        <AgeConsentCompletionModal open={true} onComplete={handleAgeConsentComplete} />
      )}
    </AuthContext.Provider>
  );
}
