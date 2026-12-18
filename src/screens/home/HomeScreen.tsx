import { useState } from "react";
import { MagicWandIcon } from "@radix-ui/react-icons";
import { MobileScroll, useFlow } from "../../mobile";
import { rememberedPace } from "../../practice/feedbackMemory";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { showsGuestJournal } from "../../app/predicates";
import { hasStoredAuthSession } from "../../backend/supabase";
import { DemoNote, Eyebrow } from "../../app/ui/controls";
import { chutRegion, type ChutRegionId } from "../../chut/sequences";
import { dayLabel } from "../../chut/practiceLog";
import { ChutCard } from "../chut/ChutCard";
import { ProgrammeHomeCard } from "../programme/ProgrammeCards";
import { useChutSuggestion } from "../chut/useChutSuggestion";
import { useZeroStopNotice } from "../../chut/chutRun";
import { msg } from "../../i18n";
import { usePracticeWeek, WeekBlock } from "../chut/PracticeWeek";
import { PracticeOfferSheet } from "../chut/PracticeOfferSheet";
import { MeasureAskSheet } from "../../measure/MeasureAskSheet";
import { InviteWeekCard } from "../../share/InviteWeekCard";
import { latestAnswerWorse } from "../../share/invitePrompt";
import { EarlyAccessHomeCard } from "../../earlyAccess/EarlyAccessEntry";

// X0 (plan 2026-11-29, Owner 29/11): the Chút card is the one main path. A new learner also sees the photo and the three
// steps; a returning learner sees the last session and this week instead. Check-in stays optional, as a link.
export function HomeScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const practice = usePracticeWeek();
  const guest = showsGuestJournal(state, hasStoredAuthSession());
  const answers = [...state.history, ...(guest ? state.guestJournal : [])];
  const previousFeedback = answers.some(item => item.kind === "Sau tập");
  const returning = practice.sessions.length > 0 || previousFeedback;
  const suggestion = useChutSuggestion();
  // CL1 (c1, Owner 5/12): "Lần trước" only while no rule gives a reason (R6); R1–R5 already say what happened last time.
  const last = suggestion.rule === "R6" ? practice.last : null;
  const lastArea = last && practice.areasAllowed ? chutRegion(last.regionId) : null;
  // CL1 screen 8 (Owner 3/12): after a stop with no clip finished, one status line, gone at the next touch.
  const zeroStop = useZeroStopNotice();
  // CL2 N1 (Owner 5/12): the weekly invite card under "Tuần này"; its topic is the latest session's area, else whole body.
  const [offerOpen, setOfferOpen] = useState(false);
  const inviteRegion: ChutRegionId = (practice.areasAllowed ? chutRegion(practice.last?.regionId)?.id : null) ?? "whole-body";
  const paceMemory = rememberedPace(state.history, state.saveFeedbackConsent && state.rememberPace);
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-home-page">
    <div role="status" className={zeroStop ? "mcy-chut-zero-stop" : undefined} data-testid="chut-zero-stop">{zeroStop ? msg(state.locale, "chut.zeroStop") : null}</div>
    <Eyebrow>{returning ? "MỘT LẦN QUAY LẠI, KHÔNG CẦN VỘI" : "MỖI BUỔI BẮT ĐẦU TỪ HÔM NAY"}</Eyebrow>
    <h1>{returning ? "Hôm nay bạn muốn bắt đầu thế nào?" : "Một chút thời gian cho chính mình."}</h1>
    {last && <p className="mcy-home-last" data-testid="home-last">Lần trước: <b>{lastArea ? `${lastArea.label} · ${dayLabel(last.day)}` : dayLabel(last.day)}</b></p>}
    <ChutCard suggestion={suggestion} />
    <ProgrammeHomeCard />
    <EarlyAccessHomeCard />
    {paceMemory ? <div className="mcy-memory-hint"><MagicWandIcon /><span>Lần trước bạn nói nhịp hơi nhanh. Lần này bạn có thể chọn chậm hơn.</span></div> : null}
    {returning
      ? <>
        <WeekBlock week={practice.week} light focusId="home-week" />
        <InviteWeekCard regionId={inviteRegion} weekCount={practice.week.count} latestWorse={suggestion.rule === "R1" || latestAnswerWorse(answers)} zeroStop={zeroStop} offerOpen={offerOpen} focusId="home-week" />
      </>
      : <>
        <div className="mcy-home-photo"><img src="/assets/today-neck-stretch-1200.webp" srcSet="/assets/today-neck-stretch-600.webp 600w, /assets/today-neck-stretch-1200.webp 1200w" sizes="(min-width: 700px) 450px, 100vw" alt="Hình minh họa buổi tập yoga tại nhà" loading="lazy" decoding="async" /><span>Một bài học miễn phí, do bạn tự chọn</span></div>
        <div className="mcy-section-label">BẠN SẼ ĐI QUA</div>
        <div className="mcy-steps-list"><div><b>01</b><span>Chọn một vùng ở thẻ Chút</span></div><div><b>02</b><span>Tập theo nhịp của bạn, dừng lúc nào cũng được</span></div><div><b>03</b><span>Ghi nhận nếu bạn muốn</span></div></div>
      </>}
    <button type="button" className="mcy-quiet-link mcy-home-checkin-link" onClick={() => flow.push(routes.checkin)}>{returning ? "Ghi nhận hôm nay" : "Bắt đầu check-in"}</button>
    <DemoNote>Khi đăng nhập, hồ sơ, lựa chọn quyền và check-in đã đồng ý lưu sẽ được kết nối với tài khoản của bạn.</DemoNote>
    <PracticeOfferSheet entries={practice.entries} account={practice.account} onOpenChange={setOfferOpen} />
    <MeasureAskSheet ready={returning && !offerOpen && !zeroStop} />
  </main></MobileScroll>;
}
