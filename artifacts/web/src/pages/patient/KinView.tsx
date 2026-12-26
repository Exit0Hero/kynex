/**
 * "See what they see" (approved 26 Dec 2026): the patient opens a family person's page from Kin and sees exactly what
 * that person is sent, no more. The patient stays signed in as themselves; nobody's account is opened.
 * In the test app a cheer can be sent from here, so one phone can show both sides. For real patients it is for looking.
 */
import { getGetMyFamilyQueryKey, getViewAsFamilyMemberQueryKey, sendSampleCheer, useGetMyFamily, useViewAsFamilyMember, type Me } from "@kynex/api-client-react";
import { Link } from "wouter";
import { nameLabel } from "../../components/next/KinParts.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Loading } from "../../components/ui.tsx";
import { failed, must, ok } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { Follow } from "../family/FamilyHome.tsx";
import { useFromTop } from "./KinPages.tsx";

export function KinViewPage({ me, memberId }: { me: Me; memberId: string }) {
  useFromTop();
  const [lang] = useLang();
  const en = lang === "en";
  const family = useGetMyFamily({ query: { queryKey: getGetMyFamilyQueryKey() } });
  const member = ok(family)?.members.find((m) => m.id === memberId);
  const q = useViewAsFamilyMember(memberId, { query: { queryKey: getViewAsFamilyMemberQueryKey(memberId) } });
  const f = ok(q);
  return (
    <div className="min-h-dvh">
      <main className="nx-page mx-auto flex max-w-[860px] flex-col gap-3 px-4 pb-16 pt-5 lg:px-9 lg:pt-8">
        <header className="flex items-center gap-3">
          <Link href={member ? `/kin/${memberId}` : "/kin"} className="nx-rb nx-g" aria-label={en ? "Back" : "वापस"}>
            <NIco name="back" />
          </Link>
          {member && <span className="min-w-0 flex-1 text-[15px] font-semibold">{en ? `This is what ${member.name} sees` : `${nameLabel(member.name, en)} को यह दिखता है`}</span>}
        </header>
        {f ? (
          <Follow f={f} en={en} lang={lang} looking={{ cheer: me.testAccount ? (text) => must(sendSampleCheer(memberId, { text })) : undefined }} />
        ) : (
          q.isPending && <Loading />
        )}
        {failed(q) && <p role="alert" className="text-sm text-bad">{failed(q)}</p>}
      </main>
    </div>
  );
}
