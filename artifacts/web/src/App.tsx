import { getGetMeQueryKey, useGetMe, type Me } from "@kynex/api-client-react";
import { Route, Switch } from "wouter";
import { ActivityPage } from "./pages/admin/ActivityPage.tsx";
import { AdminOverview } from "./pages/admin/AdminOverview.tsx";
import { AdminHome } from "./pages/AdminHome.tsx";
import { CalendarPage } from "./pages/care/CalendarPage.tsx";
import { DoctorHome } from "./pages/care/DoctorHome.tsx";
import { HoursPage } from "./pages/care/HoursPage.tsx";
import { PatientPage } from "./pages/care/PatientPage.tsx";
import { SessionPage } from "./pages/care/SessionPage.tsx";
import { ExercisePage } from "./pages/ExercisePage.tsx";
import { LibraryPage } from "./pages/LibraryPage.tsx";
import { MyReports } from "./pages/patient/MyReports.tsx";
import { CentreVisitPage } from "./pages/patient/CentreVisitPage.tsx";
import { PatientVisits } from "./pages/patient/PatientVisits.tsx";
import { SettingsPage } from "./pages/patient/SettingsPage.tsx";
import { SecurityPage } from "./pages/patient/SecurityPage.tsx";
import { SessionPlayer } from "./pages/patient/SessionPlayer.tsx";
import { PatientHome } from "./pages/PatientHome.tsx";
import { QuestionsPage } from "./pages/admin/QuestionsPage.tsx";
import { ConsentPage } from "./pages/onboarding/ConsentPage.tsx";
import { PermissionFlow } from "./components/permissions/PermissionFlow.tsx";
import { SecuritySteps } from "./components/onboarding/SecuritySteps.tsx";
import { permissionsDone } from "./lib/permissions.ts";
import { bindDiagnostics } from "./lib/camera-diag.ts";
import { cameraTestLink } from "./lib/camera-test-link.ts";
import { PermissionsStatus } from "./pages/patient/PermissionsStatus.tsx";
import { MobilityPage } from "./pages/patient/MobilityPage.tsx";
import { MobilityTestPage } from "./pages/patient/MobilityTestPage.tsx";
import { MovementTestsPage } from "./pages/patient/MovementTests.tsx";
import { DetailedPage } from "./pages/patient/DetailedAssessment.tsx";
import { QuestionnairePage } from "./pages/patient/QuestionnairePage.tsx";
import { ClinicPatientsPage } from "./pages/care/ClinicPatientsPage.tsx";
import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { applyLook, useSavedLook } from "./lib/look.ts";
import { Aura } from "./components/next/Aura.tsx";
import { AssistantProvider } from "./components/next/Assistant.tsx";
import { ProfilePage } from "./pages/onboarding/ProfilePage.tsx";
import { WelcomeIntro } from "./components/next/Welcome.tsx";
import { introDue, replayIntro } from "./lib/prefs.ts";
import { SignIn } from "./pages/SignIn.tsx";
import { StatusPage } from "./pages/StatusPage.tsx";
import { TalkPage } from "./pages/TalkPage.tsx";
import { TryItPage } from "./pages/TryItPage.tsx";
import { AccountPage, AchievementsPage, BandPage, CarePage, ChatPage, LearnPage, LifeGoalPage, PrivacyPage, ProgressPage, RecoveryBodyPage, StaffChatsPage } from "./pages/patient/V2Screens.tsx";
import { KinMemberPage, KinPage } from "./pages/patient/KinPages.tsx";
import { KinViewPage } from "./pages/patient/KinView.tsx";
import { NotificationsKeeper } from "./components/notify/Keeper.tsx";
import { NotificationSettingsPage, NotificationsPage } from "./pages/patient/NotificationPages.tsx";
import { FamilyHome } from "./pages/family/FamilyHome.tsx";
import { BasketPage, CheckoutPage, OrderPage, OrdersPage, PlacedPage, ProductPage, ShopPage } from "./pages/patient/ShopPages.tsx";
import { MyPlanPage, PlanCheck, PlanChoose, PlanOffer, PlanStarted } from "./pages/patient/PlanPages.tsx";

/**
 * Decides which screen to show: the status page at /status, otherwise the sign-in
 * screen, or the home page for the signed-in person's role. The server decides
 * what each role may see; this only picks the matching screen.
 */
/** Phase 5 Movement Lab: loaded only when a test account opens /lab (keeps it out of the main bundle). */
const MovementLabPage = lazy(() => import("./pages/lab/MovementLabPage.tsx").then((m) => ({ default: m.MovementLabPage })));

export function App() {
  if (window.location.pathname === "/status") return <StatusPage />;
  return <SignedInArea />;
}

function SignedInArea() {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 60_000 } });
  // The next look (version 3.2, approved 11 Dec 2026) is the patient app and the sign-in page.
  // Doctor and admin screens have not been redrawn and keep the earlier look.
  const signedIn = me.data?.status === 200 ? me.data.data : null;
  const account = me.isError ? null : signedIn;
  const accountId = account?.id, role = account?.role, testAccount = account?.testAccount;
  useLayoutEffect(() => {
    bindDiagnostics(accountId && role ? { id: accountId, role, testAccount: testAccount === true } : null);
    return () => bindDiagnostics(null);
  }, [accountId, role, testAccount]);
  const nextLook = !me.isPending && (!signedIn || signedIn.role === "patient" || signedIn.role === "family");
  useEffect(() => applyLook(nextLook ? "next" : "current"), [nextLook]);

  if (me.isPending) {
    return <p className="grid min-h-dvh place-items-center text-ink-soft">Loading…</p>;
  }
  return (
    <>
      {nextLook && <Aura />}
      <Screens key={signedIn?.id} />
    </>
  );
}

function Screens() {
  // The same request as above (one fetch, shared by the query cache).
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 60_000 } });
  const [, redraw] = useState(0);
  if (me.isPending) return null;
  if (me.isError) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-medium">Can't reach Kynex right now.</p>
          <button className="mt-3 font-semibold text-accent-600 underline underline-offset-2" onClick={() => me.refetch()}>
            Try again
          </button>
        </div>
      </main>
    );
  }
  if (me.data.status !== 200) return <SignIn />;

  const user = me.data.data;
  // A family member sees only their own pages: what the patient they follow has allowed.
  if (user.role === "family") return <FamilyHome me={user} />;
  const staff = user.role === "clinician" || user.role === "admin";
  const patient = user.role === "patient";
  // Kynex sits above every patient page, so its microphone stays on while the patient moves around.
  const withVoice = (page: ReactNode) => (patient ? <AssistantProvider me={user}>{page}</AssistantProvider> : <>{page}</>);
  // Signup steps for patients: consent, then the profile, then their home page.
  if (patient && !user.onboarding.consented && introDue()) {
    return (
      <WelcomeIntro
        onStart={() => {
          replayIntro(false);
          redraw((n) => n + 1);
        }}
      />
    );
  }
  if (patient && !user.onboarding.consented) return <ConsentPage />;
  if (patient && !user.onboarding.profileDone) return <ProfilePage me={user} />;
  // After the questionnaire (or straight after the dashboard for centre patients): the four permission pop-ups.
  if (patient && !user.onboarding.questionnaireNeeded) {
    return (
      <PermissionGate>
        <SecuritySteps>{withVoice(<PatientRoutes me={user} />)}</SecuritySteps>
      </PermissionGate>
    );
  }
  return withVoice(<PatientRoutes me={user} />);
}

function PermissionGate({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(permissionsDone());
  return done ? <>{children}</> : <PermissionFlow onDone={() => setDone(true)} />;
}

function PatientRoutes({ me }: { me: Me }) {
  const user = me;
  const staff = user.role === "clinician" || user.role === "admin";
  const patient = user.role === "patient";
  // Opt-in patient-camera diagnostics (24 Dec 2026): test accounts only, from a link (?camdiag=1 on, ?camdiag=0 off).
  // Skeleton-stability side-by-side (24 Dec 2026): ?camstab=1 draws through the display stabiliser, ?camstab=0 the
  // shipped drawing. Test accounts only; drawing only.
  useEffect(() => {
    const next = cameraTestLink(location.href, patient && user.testAccount);
    if (next) location.replace(next);
  }, [patient, user.testAccount]);
  return (
    <>
    {patient && <NotificationsKeeper me={user} />}
    <Switch>
      {/* "Talk to Kynex" voice trial: open to every signed-in tester while the app is in internal testing. */}
      <Route path="/talk">{<TalkPage me={user} />}</Route>
      {staff && <Route path="/library">{<LibraryPage me={user} />}</Route>}
      {staff && <Route path="/library/:slug">{(p) => <ExercisePage me={user} slug={p.slug} />}</Route>}
      {staff && <Route path="/library/:slug/try">{(p) => <TryItPage slug={p.slug} />}</Route>}
      {staff && <Route path="/patients/:id">{(p) => <PatientPage me={user} patientId={p.id} />}</Route>}
      {staff && <Route path="/sessions/:id">{(p) => <SessionPage me={user} sessionId={p.id} />}</Route>}
      {staff && <Route path="/calendar">{<CalendarPage me={user} />}</Route>}
      {staff && <Route path="/clinic">{<ClinicPatientsPage me={user} />}</Route>}
      {staff && <Route path="/hours">{<HoursPage me={user} />}</Route>}
      {user.role === "admin" && <Route path="/activity">{<ActivityPage me={user} />}</Route>}
      {user.role === "admin" && <Route path="/accounts">{<AdminHome me={user} />}</Route>}
      {user.role === "admin" && <Route path="/questions">{<QuestionsPage me={user} />}</Route>}
      {staff && <Route path="/chats">{<StaffChatsPage me={user} />}</Route>}
      {patient && <Route path="/progress">{<ProgressPage me={user} />}</Route>}
      {patient && <Route path="/progress/body">{<RecoveryBodyPage me={user} />}</Route>}
      {patient && <Route path="/progress/achievements">{<AchievementsPage me={user} />}</Route>}
      {patient && <Route path="/progress/goal">{<LifeGoalPage me={user} />}</Route>}
      {patient && <Route path="/care">{<CarePage me={user} />}</Route>}
      {patient && <Route path="/care/chat">{<ChatPage me={user} />}</Route>}
      {patient && <Route path="/kin">{<KinPage me={user} />}</Route>}
      {patient && <Route path="/kin/:memberId">{(p) => <KinMemberPage me={user} memberId={p.memberId} />}</Route>}
      {patient && <Route path="/kin/:memberId/view">{(p) => <KinViewPage memberId={p.memberId} />}</Route>}
      {patient && <Route path="/learn">{<LearnPage me={user} />}</Route>}
      {patient && <Route path="/learn/:slug">{(p) => <ExercisePage me={user} slug={p.slug} />}</Route>}
      {patient && <Route path="/learn/:slug/try">{(p) => <TryItPage slug={p.slug} patient />}</Route>}
      {patient && <Route path="/account">{<AccountPage me={user} />}</Route>}
      {patient && <Route path="/privacy">{<PrivacyPage me={user} />}</Route>}
      {patient && <Route path="/account/band">{<BandPage me={user} />}</Route>}
      {patient && <Route path="/session">{<SessionPlayer me={user} />}</Route>}
      {patient && <Route path="/reports">{<MyReports me={user} />}</Route>}
      {patient && <Route path="/reports/:id">{(p) => <SessionPage me={user} sessionId={p.id} />}</Route>}
      {patient && <Route path="/visit">{<CentreVisitPage me={user} />}</Route>}
      {patient && <Route path="/visits">{<PatientVisits me={user} />}</Route>}
      {patient && <Route path="/settings">{<SettingsPage me={user} />}</Route>}
      {/* Mobility test and baseline report: test accounts only until the owner has checked it on a phone. */}
      {patient && user.testAccount && <Route path="/mobility">{<MobilityPage />}</Route>}
      {patient && user.testAccount && <Route path="/mobility/test">{<MobilityTestPage />}</Route>}
      {patient && user.testAccount && (
        <Route path="/lab">
          <Suspense fallback={<p className="grid min-h-dvh place-items-center text-ink-soft">Loading Movement Lab…</p>}>
            <MovementLabPage me={user} />
          </Suspense>
        </Route>
      )}
      {patient && <Route path="/account/profile">{<ProfilePage editing={user} />}</Route>}
      {patient && <Route path="/account/security">{<SecurityPage me={user} />}</Route>}
      {patient && <Route path="/notifications">{<NotificationsPage me={user} />}</Route>}
      {patient && <Route path="/account/notifications">{<NotificationSettingsPage me={user} />}</Route>}
      {patient && <Route path="/permissions">{<PermissionsStatus me={user} />}</Route>}
      {patient && <Route path="/questionnaire">{<QuestionnairePage me={user} />}</Route>}
      {patient && <Route path="/questionnaire/detailed">{<DetailedPage me={user} />}</Route>}
      {patient && <Route path="/care/shop">{<ShopPage me={user} />}</Route>}
      {patient && <Route path="/care/shop/p/:slug">{(p) => <ProductPage me={user} slug={p.slug} />}</Route>}
      {patient && <Route path="/care/shop/basket">{<BasketPage />}</Route>}
      {patient && <Route path="/care/shop/checkout">{<CheckoutPage me={user} />}</Route>}
      {patient && <Route path="/care/shop/placed/:id">{(p) => <PlacedPage id={p.id} />}</Route>}
      {patient && <Route path="/care/shop/orders">{<OrdersPage me={user} />}</Route>}
      {patient && <Route path="/care/shop/orders/:id">{(p) => <OrderPage me={user} id={p.id} />}</Route>}
      {patient && <Route path="/plan">{<PlanOffer />}</Route>}
      {patient && <Route path="/plan/choose">{<PlanChoose />}</Route>}
      {patient && <Route path="/plan/check">{<PlanCheck />}</Route>}
      {patient && <Route path="/plan/started">{<PlanStarted me={user} />}</Route>}
      {patient && <Route path="/account/plan">{<MyPlanPage me={user} />}</Route>}
      {patient && <Route path="/movement-tests">{<MovementTestsPage me={user} />}</Route>}
      <Route>
        <Home me={user} />
      </Route>
    </Switch>
    </>
  );
}

/** Any other address shows the person's home page. */
function Home({ me }: { me: Me }) {
  switch (me.role) {
    case "patient":
      return <PatientHome me={me} />;
    case "clinician":
      return <DoctorHome me={me} />;
    case "admin":
      return <AdminOverview me={me} />;
    case "family":
      return <FamilyHome me={me} />;
  }
}
